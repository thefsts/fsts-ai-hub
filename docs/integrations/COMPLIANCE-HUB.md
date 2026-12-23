# FSTS AI Hub — Compliance Hub Integration

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 — decision gate implemented and tested; live connection pending (Compliance Hub repository not accessible — see §9)

## 1. Purpose

This document defines the boundary between the FSTS AI Hub and the Compliance
Hub. The Compliance Hub is the compliance **authority**: it owns policy,
applicability, controls, and the decision. The AI Hub is the **enforcement
point**: it must hold an explicit `allow` decision, bound to the exact action,
before any governed execution reaches a provider or an external system.

The Compliance Hub does not execute product actions, and the AI Hub does not
recreate compliance logic. Every decision the AI Hub acts on is a signed,
versioned, runtime-validated contract.

**Ownership boundary (Phase 2).** Compliance Core owns compliance evaluations;
ARMA API Hub owns shared connectivity. Approved direct bridges are preserved
unless a migration is explicitly approved. This integration is **mocked**: the
pinned producer contract mismatches the AI Hub consumer contract and the current
producer has not been independently verified (issue #11). Live
compliance-dependent execution stays blocked until that is resolved.

## 2. Division of Responsibility

| Concern                      | Owner          |
| ---------------------------- | -------------- |
| Regulatory policy definition | Compliance Hub |
| Policy applicability         | Compliance Hub |
| Control references           | Compliance Hub |
| Decision (allow/deny)        | Compliance Hub |
| Decision signature           | Compliance Hub |
| Policy enforcement           | AI Hub         |
| Decision gate and binding    | AI Hub         |
| Evidence production          | AI Hub         |
| Audit records                | AI Hub         |

## 3. The Connector

The AI Hub consumes the Compliance Hub through `connectors/compliance-hub`. It
exposes two surfaces:

- **Policy surface (Phase 1)** — `ComplianceHubConnector.getApplicablePolicies()`
  requests applicable policy references for a tenant, connected system, and data
  classification, validating each against `ComplianceHubPolicyReferenceSchema`.
- **Decision surface (Phase 2)** — `ComplianceHubConnector.requestDecision()`
  submits a `ComplianceDecisionRequest` to `POST /v1/decisions` and validates the
  response against `ComplianceDecisionSchema` (strict; signature required).

Both surfaces fail closed: any transport error, non-2xx response, timeout, or
contract violation results in an error, never a partial result.

## 4. Decision Request Contract (`v1`)

`ComplianceDecisionRequestSchema` (strict, `contractVersion: "v1"`) carries:

- `decisionRequestId`
- tenant, organization, environment, connected system
- `aiIdentityId`, `agentVersionId`
- `action`: `actionId` (dotted lower-case), `actionFingerprint` (SHA-256 over the
  canonicalized action material), `operationId`
- `dataClassification`
- `policyVersionId` — the policy version the AI Hub believes applies
- `correlationId`, `idempotencyKey`, `requestedAt`

The **action fingerprint** is computed by the AI Hub over the canonical JSON of
tenant, organization, environment, connected system, operation ID, credential
reference, action ID, data classification, and parameters. Changing any bound
field yields a different fingerprint, so an approval can never be reused for a
materially different action.

## 5. Decision Contract (`v1`)

`ComplianceDecisionSchema` (strict, `contractVersion: "v1"`) carries:

- `decisionId`, `decisionRequestId`
- `decision`: `allow` | `deny` | `require_approval` | `allow_with_redaction`
- `reasonCode` (upper-case machine-readable code)
- `policyId`, `policyVersionId`, `policyVersion` (semantic version)
- `scope`: tenant, organization, environment, connected system, action ID,
  action fingerprint, data classification
- `correlationId`, `decidedAt`, `expiresAt`
- `obligations`, `evidenceRequirements`
- `signature`: `algorithm` (`HMAC-SHA256` | `ED25519` | `ECDSA-P256-SHA256`),
  `keyId`, opaque `value`, optional `keyVersion`

The signature is **required**. An unsigned decision is not a decision; it is
untrusted input and is rejected at validation time.

## 6. The Decision Gate

`authorizeComplianceDecision()` in `connectors/compliance-hub/src/gate.ts` is the
single point where a Compliance Hub decision becomes usable authority. It is
fail-closed and applies these checks in order:

1. **Request validation** — the request must satisfy the strict contract.
2. **Decision retrieval** — any client failure is classified:
   `timeout`, `unavailable` (including an open circuit), or `malformed_response`.
3. **Defensive re-validation** — the returned decision is re-parsed against the
   strict schema.
4. **Signature verification** — an injected verifier (owned by Chat 1) must
   confirm the signature. No verifier configured means **every decision is
   rejected** (`invalid_signature`).
5. **Scope binding** — tenant, organization, environment, connected system,
   action ID, action fingerprint, data classification, decision request ID and
   correlation ID must all match the request exactly.
6. **Freshness** — the decision must not be expired, future-dated beyond clock
   skew, or older than the configured maximum age.
7. **Policy-version compatibility** — checked explicitly (see §7).
8. **Outcome** — only `allow` and `allow_with_redaction` authorize execution.
   `deny` (with `missing_policy` when the reason code indicates no applicable
   policy), `require_approval`, and any unrecognized outcome deny.

On success the gate mints a **frozen, non-forgeable** `ComplianceAuthorization`.
It is registered in a module-private `WeakSet`; only the gate can create one.
Before delivery the gateway re-checks `authorizationMatchesRequest()` so a
stale or mismatched authorization can never be replayed.

Every denial carries a machine-readable code:

`invalid_request`, `denied`, `require_approval`, `timeout`, `unavailable`,
`malformed_response`, `invalid_signature`, `scope_mismatch`, `stale_decision`,
`policy_version_mismatch`, `missing_policy`, `ambiguous_decision`.

### 6.1 `require_approval` Enforcement

`require_approval` is a **denial for execution**. The gate returns
`authorized: false`, `code: "require_approval"`, and — so the caller can bind an
approval to the exact action — the validated `decision` on the denial result.
No provider call is dispatched on this path.

The single governed provider path (`services/integration-gateway/src/provider-execution.ts`)
treats a `require_approval` denial as follows:

1. If no approval is supplied, the call fails closed with failure code
   `require_approval` (audited at stage `approval_verification`). Zero provider
   calls.
2. If an approval is supplied, `verifyApprovalForRequireApproval()` (in
   `connectors/compliance-hub/src/approval.ts`) must return `verified`. It
   requires that the decision outcome is `require_approval`, the approval state
   is `approved`, the approver is independent of the requesting AI identity, the
   approval is not expired, the approval's `parametersIntegrityHash` equals the
   decision's `actionFingerprint`, the tenant/organization/environment/connected
   system match, and the approval's `requiredByPolicyVersionId` equals the
   decision's `policyVersionId`. Any failure yields failure code
   `approval_not_verified` and zero provider calls.
3. A **verified approval is not permission**. It permits exactly **one**
   re-evaluation of the decision gate, with a fresh `decisionRequestId` and
   `idempotencyKey` derived from the original and the same action material. Only
   a subsequent signed `allow` / `allow_with_redaction` bound to the same
   `actionFingerprint` authorizes dispatch. If the re-evaluation still returns
   `require_approval` or `deny`, the call fails closed with zero provider calls.

The re-evaluation request is the object the final `authorizationMatchesRequest()`
binding check is performed against, so an authorization can never be replayed
against the pre-approval request.

The producer does not yet expose a verdict operation with these semantics; the
Core-owned proposal for one is in
[`COMPLIANCE-CORE-VERDICT-PROPOSAL.md`](./COMPLIANCE-CORE-VERDICT-PROPOSAL.md).

## 7. Policy-Version Compatibility

`checkPolicyVersionCompatibility(actual, expectation)` is explicit by design:

- exact match with `requiredPolicyVersion` → compatible;
- exact match with an entry in `acceptedPolicyVersions` → compatible;
- a **major**-version drift → never compatible;
- a newer **minor** or **patch** release → compatible only when
  `allowNewerMinor` / `allowNewerPatch` is explicitly enabled;
- an unparseable version → incompatible.

Configuration maps directly to these rules:

| Environment variable                      | Meaning                                      |
| ----------------------------------------- | -------------------------------------------- |
| `COMPLIANCE_HUB_REQUIRED_POLICY_VERSION`  | Required semantic version (e.g. `1.2.0`)     |
| `COMPLIANCE_HUB_ACCEPTED_POLICY_VERSIONS` | Comma-separated explicitly accepted versions |
| `COMPLIANCE_HUB_ALLOW_NEWER_PATCH`        | Accept newer patch of same major.minor       |
| `COMPLIANCE_HUB_ALLOW_NEWER_MINOR`        | Accept newer minor of same major             |
| `COMPLIANCE_HUB_MAX_DECISION_AGE_MS`      | Max age of a decision (default 300000)       |

If no required version is configured the caller must fail closed rather than
guess.

## 8. Receipts, Audit, and Sensitive Content

For every decision that is acted on (allow or deny), the gate builds a
`ComplianceDecisionReceipt` containing identifiers, scope bindings, the policy
version, a `decisionHash` (SHA-256 over the canonical decision excluding its
signature), and timestamps — **never** the action payload. Receipts are
preserved for audit without storing unnecessary sensitive content.

The integration gateway records `compliance_decision`, `integration_request`,
`integration_delivery`, and `integration_failure` audit events. Every payload is
redacted through `@fsts/redaction` before it is recorded or hashed.

## 9. Connector Health, Retry, and Circuit Breaker

Decision requests are wrapped by `@fsts/resilience`:

- **Timeout** — per-attempt timeout (default 10 s, configurable via
  `COMPLIANCE_HUB_DECISION_TIMEOUT_MS`).
- **Retry** — bounded exponential backoff with jitter; default 2 attempts,
  hard ceiling 5 (`COMPLIANCE_HUB_MAX_ATTEMPTS`). Only retryable failures
  (network errors, 5xx, 429, timeouts) are retried; 4xx contract errors are not.
- **Circuit breaker** — opens after a configurable number of consecutive
  failures (`COMPLIANCE_HUB_CIRCUIT_FAILURE_THRESHOLD`, default 5) and stays
  open for a cooldown (`COMPLIANCE_HUB_CIRCUIT_COOLDOWN_MS`, default 30 s)
  before allowing a half-open probe. An open circuit produces an `unavailable`
  denial — never a bypass.

## 10. Current Implementation Status

> **P0 status:** Compliance Core is **mocked**; the pinned producer contract is a
> **mismatch**; the current producer is **not independently verified** (HTTP 404).
> Live compliance-dependent execution is **disabled** and tracked as a blocker by
> Chat 1.

- **Implemented and tested** — contracts, decision client, decision gate,
  receipts, non-forgeable authorization, resilience, gateway integration.
- **Tested, not connected** — all decision-gate behavior is exercised against
  injected transports and verifiers; no live Compliance Hub connection exists.
- **Blocked by repository access + contract mismatch** — the canonical
  Compliance Hub repository is `thefsts/FSTS-COMPLIANCE-CORE` @
  `c7ac04b2d40624bef1742f819a9f7eee43e3d12c`, but it is not accessible from this
  environment: `gh api repos/thefsts/FSTS-COMPLIANCE-CORE` returns **HTTP 404
  "Not Found"** (the token is scoped to `thefsts/fsts-ai-hub` only). The
  producer artifacts that ARMA API Hub vendors and pins to that SHA show the
  real producer is a governed **LIVE SERVICE** (`FSTS-COMPLIANCE-CORE-LIVE-SERVICE`
  v1.0.0, 26 state operations via `runGovernedPipeline`), **not** the
  `POST /v1/decisions` decision endpoint the AI Hub client assumes. The AI
  Hub-side contract is therefore based on the AI Hub's own consumer contract and
  the ARMA API Hub documentation, not on the Compliance Hub's implementation.
  See `docs/integrations/COMPLIANCE-CORE-CONTRACT-COMPARISON.md`. Endpoint paths
  (`/v1/decisions`) and the signature algorithm wiring must be reconciled against
  the real producer before a live connection is enabled.

## 11. Dependencies on the Compliance Hub

- A stable decision surface returning signed decisions (the real producer
  exposes a governed LIVE SERVICE of 26 state operations, not `/v1/decisions`;
  the contract must be reconciled before connection).
- Service-to-service authentication (bearer service token).
- Stable policy, control, and evidence identifiers.
- A signature verifier implementation (owned by Chat 1).
