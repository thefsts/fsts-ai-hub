# Compliance Core — Core-Owned Verdict Operation Proposal (for PM approval)

Owner: Full Stack Tech & Solutions LLC
Author: Chat 4 (Hub connectors)
Status: **PROPOSAL — not approved, not implemented, no contract changed**
Classification: Requires Compliance Core PM approval before any contract change

This document is the Chat 4 response to the P0 follow-up: obtain the current
versioned contract and conformance fixtures from the Compliance Core PM, and — if
there is no supported verdict operation — bring back a **Core-owned proposal**
covering `allow`, `deny`, and `require_approval`, plus request binding and
failure semantics.

## 0. Attempt to obtain the current contract and fixtures

**Result: still blocked.** Re-confirmed at the time of writing:

```
$ gh api repos/thefsts/FSTS-COMPLIANCE-CORE
{"message":"Not Found","status":"404"}
```

The workspace token is scoped to `thefsts/fsts-ai-hub` only. No producer export
has been delivered into this workspace: the only producer artifacts present are
the ones the ARMA API Hub vendors at
`arma-api-hub/contracts/compliance-core/core-handoff/registry/service/` (pinned
to `c7ac04b2d40624bef1742f819a9f7eee43e3d12c` per
`contracts/compliance-core/intake-manifest.json`), and they carry no `.git`
metadata, so the pin cannot be re-verified locally.

**Still outstanding from the Compliance Core PM:**

1. Scoped read-only access to `thefsts/FSTS-COMPLIANCE-CORE` at `c7ac04b2…` or
   `main`, **or** a versioned producer export of the `registry/service/*.json`
   artifacts.
2. The producer-owned conformance fixtures (the Core's own equivalents of
   `arma-api-hub/tests/fixtures/core-handoff/`).
3. A decision on this proposal (Section 2 onward).

## 1. Why a proposal is needed: no verdict operation exists

Verified against the vendored producer registry (`operation-registry.json`,
26 operations, 11 governed actions): there is **no** operation that returns a
compliance verdict for an AI action, no `/v1/decisions` route, and no `decide`
operation. A grep for `verdict`, `require_approval`, `decisionId`, and
`evaluateDecision` across `arma-api-hub/contracts/compliance-core/` returns only
prohibition text in the manifests — never an operation.

The producer's own semantics confirm this is intentional: Core owns compliance
authority, every call traverses `runGovernedPipeline`, and _"a transport outcome
is never a compliance or certification verdict"_ (`intake-manifest.json`
prohibitions). So the AI Hub cannot obtain a pre-execution verdict from the
current producer contract, and Chat 4 will not invent `/v1/decisions`.

This proposal is therefore written **as a Core-owned change**: Core defines the
verdict operation, its binding, and its failure semantics. The AI Hub consumes
it verbatim. **No producer contract is changed without PM approval.**

## 2. Proposed operation: `compliance.decision.evaluate`

| Field            | Proposed value                                                                                       |
| ---------------- | ---------------------------------------------------------------------------------------------------- |
| Operation id     | `compliance.decision.evaluate`                                                                       |
| Governed action  | `compliance.decision.evaluate`                                                                       |
| Core scope       | new core scope `decision:evaluate` (mapped from hub scope `compliance.read`? — PM to decide; see §7) |
| Contract version | `1.1.0` (wire version already mapped in `wireToCoreVersion` → `v1`)                                  |
| Entrypoint       | `service.invokeComplianceService` (the single governed pipeline)                                     |
| Idempotent       | yes — same `idempotencyKey` returns the same verdict, never a new one                                |

The operation is the **only** producer surface the AI Hub would use for a
pre-execution compliance verdict. It does not replace the 26 state operations;
it reads the same state and returns a verdict bound to one action.

### 2.1 Request (bound to one exact action)

The request carries the producer's 13 signed fields verbatim plus the action
material the verdict is bound to:

```
// producer signed fields (idempotency-semantics.json, unchanged)
apiVersion, tenantId, serviceIdentityId, productId, environment, action,
resourceType, resourceId, timestamp, nonce, requestId, correlationId,
idempotencyKey, payloadHash

// action material the verdict binds to
organizationId, environmentId, connectedSystemId, aiIdentityId, agentVersionId,
actionId, actionFingerprint, operationId, dataClassification,
policyVersionId, policyVersion
```

`actionFingerprint` is the SHA-256 over the canonical action material
(operation, credential reference, validated parameters, scope) — the same
fingerprint the AI Hub already computes. A verdict issued for one fingerprint
can never authorize a materially different action.

### 2.2 Response (a signed verdict)

```
decisionId, decisionRequestId,
verdict: "allow" | "deny" | "require_approval",
reasonCode,                       // upper-case machine-readable
policyId, policyVersionId, policyVersion,
scope: { tenantId, organizationId, environmentId, connectedSystemId,
         actionId, actionFingerprint, dataClassification },
correlationId, decidedAt, expiresAt,
obligations[],                    // e.g. redact_pii
evidenceRequirements[],
approvalRequirement?,             // present iff verdict === "require_approval"
signature: { algorithm, keyId, keyVersion, value }   // REQUIRED
```

`approvalRequirement` (only for `require_approval`):

```
approvalType, approverRoles[], requiredApprovals, approvalDeadline,
parametersIntegrityHash            // binds the approval to the same action
```

## 3. Verdict semantics

### 3.1 `allow`

- The verdict is signed, fresh (`decidedAt`/`expiresAt`), and echoes the exact
  requested scope and `actionFingerprint`.
- Only then may the AI Hub mint its execution authorization and dispatch.
- `allow` with `obligations` (e.g. `redact_pii`) is honored before dispatch; an
  unmet obligation is a denial, not a warning.
- **Transport success is never `allow`.** Only a signed verdict whose
  `verdict === "allow"` authorizes execution.

### 3.2 `deny`

- No execution. The AI Hub records the verdict, the `reasonCode`, and the
  policy version as audit evidence.
- A `deny` is terminal for that action fingerprint and that idempotency key.

### 3.3 `require_approval`

- **No provider dispatch until an approval is verified.** A `require_approval`
  verdict is a denial for execution purposes; it never authorizes a call.
- The verdict carries `approvalRequirement` bound to the same
  `actionFingerprint` via `parametersIntegrityHash`.
- The AI Hub must obtain a human approval that satisfies **all** of:
  - `state === "approved"` (not `pending`, `rejected`, `expired`, `cancelled`),
  - the approver is independent of the requesting AI (no self-approval),
  - the approval has not expired (`expiresAt`),
  - `parametersIntegrityHash` equals the verdict's `actionFingerprint`,
  - the approval's tenant/organization/environment/connectedSystem/agentVersion
    match the verdict's scope,
  - the approval's `requiredByPolicyVersionId` matches the verdict's
    `policyVersionId`.
- After the approval is verified, the AI Hub re-evaluates: it submits
  `compliance.decision.evaluate` again with the approval reference. Only a
  subsequent signed `allow` bound to the same `actionFingerprint` authorizes
  dispatch. **A verified approval alone is not permission** — it only permits
  re-evaluation.
- Re-evaluation is bounded (one attempt per verified approval). A second
  `require_approval`, a `deny`, a timeout, or a malformed verdict fails closed
  with zero provider calls.

## 4. Request binding

A verdict is usable only if **all** of the following hold; any mismatch is a
denial:

1. `verdict.decisionRequestId === request.requestId`
2. `verdict.scope.tenantId / organizationId / environmentId / connectedSystemId /
actionId / actionFingerprint / dataClassification` equal the request's
3. `verdict.policyVersionId` equals the request's `policyVersionId` (or is
   explicitly compatible per `PolicyVersionCompatibility`)
4. `verdict.correlationId === request.correlationId`
5. `verdict.decidedAt <= now <= verdict.expiresAt` (with bounded clock skew)
6. `verdict.signature` verifies against a trusted producer key (`keyId`,
   `keyVersion`), and the canonical verdict minus signature hashes to the signed
   value
7. the verdict has not been used for a different `actionFingerprint` or a
   different `idempotencyKey`

Binding is enforced by the AI Hub (defense in depth) **and** by Core (the
producer only issues a verdict for the exact request it received). Neither side
may relax it.

## 5. Failure semantics

All producer failure codes keep their current meaning (`failure-taxonomy.json`,
18 codes). The verdict operation adds the following, all fail-closed:

| Proposed code             | HTTP | Retryable | Meaning                                                  | AI Hub behavior                          |
| ------------------------- | ---- | --------- | -------------------------------------------------------- | ---------------------------------------- |
| `VERDICT_REQUIRED`        | 403  | no        | no verdict presented for a governed action               | deny — `missing_verdict`                 |
| `VERDICT_INVALID`         | 401  | no        | signature or canonical hash does not verify              | deny — `invalid_signature`               |
| `VERDICT_EXPIRED`         | 401  | no        | `now > expiresAt` or stale beyond the freshness window   | deny — `stale_decision`                  |
| `VERDICT_SCOPE_MISMATCH`  | 403  | no        | verdict scope ≠ request scope                            | deny — `scope_mismatch`                  |
| `VERDICT_POLICY_MISMATCH` | 409  | no        | verdict policy version ≠ requested policy version        | deny — `policy_version_mismatch`         |
| `VERDICT_REPLAYED`        | 409  | no        | verdict reused for another action or idempotency key     | deny — `stale_decision`                  |
| `APPROVAL_REQUIRED`       | 403  | no        | `require_approval` and no verified approval              | deny — `require_approval`                |
| `APPROVAL_INVALID`        | 403  | no        | approval not `approved`, self-approved, or wrong scope   | deny — `approval_not_verified`           |
| `APPROVAL_EXPIRED`        | 401  | no        | approval window elapsed                                  | deny — `approval_not_verified`           |
| `APPROVAL_SCOPE_MISMATCH` | 403  | no        | approval `parametersIntegrityHash` ≠ `actionFingerprint` | deny — `approval_not_verified`           |
| `DECISION_UNAVAILABLE`    | 503  | **yes**   | Core cannot evaluate now                                 | bounded retry, then deny — `unavailable` |

Invariants:

- Every failure maps to a denial. No failure and no transport success produces
  `allow`.
- A `require_approval` verdict, a missing approval, or an unverified approval
  produces **zero provider calls and zero API Hub deliveries**.
- Retryable codes (`RATE_LIMITED`, `DEPENDENCY_UNAVAILABLE`, `INTERNAL_FAILURE`,
  `DECISION_UNAVAILABLE`) retry within the existing bounded retry policy and
  then deny.

## 6. Producer-owned fixtures requested

The Core should own the conformance fixtures for this operation, so the AI Hub
can diff against them rather than authoring its own:

- `verdict-request.allow.json`, `verdict-request.deny.json`,
  `verdict-request.require-approval.json`
- `verdict-response.allow.json`, `verdict-response.deny.json`,
  `verdict-response.require-approval.json` (with `approvalRequirement`)
- negative fixtures: expired verdict, scope mismatch, policy mismatch, bad
  signature, replayed verdict, unverified approval, self-approval
- an updated `operation-registry.json`, `scope-registry.json`,
  `failure-taxonomy.json`, `version-negotiation.json` entry for the new
  operation

## 7. Open questions for the Compliance Core PM

1. **Scope:** should `compliance.decision.evaluate` require a new core scope
   `decision:evaluate`, or map to the existing `compliance.read` set
   (`runtime:read, verification:read, evidence:read, exception:read,
remediation:read, readiness:read`)? Chat 4 does not decide this.
2. **Version:** is a `1.1.0` wire version acceptable (already mapped to `v1` in
   `wireToCoreVersion`), or does Core prefer a new major version?
3. **Approval re-evaluation:** is a second `compliance.decision.evaluate` with
   an approval reference the right shape, or does Core prefer a dedicated
   `compliance.decision.confirm` operation?
4. **Signature:** which algorithm and key rotation policy (`keyId` /
   `keyVersion`) does Core use for verdicts? The AI Hub's verifier is injected
   by Chat 1 and must match.
5. **Fixtures:** can Core publish the fixtures listed in §6 as a versioned
   export?

## 8. What Chat 4 has done and will not do

**Done (AI Hub side only, no producer contract touched):**

- Confirmed access is still blocked and no producer export has arrived.
- Confirmed no verdict operation exists in the producer registry.
- Wrote this Core-owned proposal for `allow` / `deny` / `require_approval`,
  request binding, and failure semantics.
- Implemented AI Hub-side enforcement that `require_approval` never dispatches a
  provider call until an approval is verified, and that a verified approval only
  permits re-evaluation — never direct dispatch. See
  `connectors/compliance-hub/src/approval.ts` and
  `services/integration-gateway/src/provider-execution.ts`.

**Will not do:**

- Will not invent `/v1/decisions` or any operation absent from the producer
  registry.
- Will not change the Compliance Core contract or the ARMA API Hub contract.
- Will not treat a transport success as permission or as a compliance verdict.
- Will not enable API Hub outbound delivery, live compliance-dependent
  execution, live credentials, or new spending.
- Will not merge, deploy, or claim enterprise certification.
- Will not mark Compliance Core as anything other than **mocked** until the
  producer contract is independently verified and the PM approves a decision
  surface.
