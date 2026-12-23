# Compliance Core (Compliance Hub) — Producer Contract Comparison

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 / Chat 4 — producer contract audit
Classification: Blocked-by-repository-access (see §2)
Integration label: **mocked** — pinned producer contract mismatch; current producer not independently verified (issue #11). Live compliance-dependent execution stays blocked.

This document compares the **actual producer contract** of the canonical
Compliance Hub repository against the contract the AI Hub Compliance Hub client
was built against. It exists so that no one mistakes "the client passes its own
mocked tests" for "the client matches the real producer".

> **P0 status (current):** Compliance Core is **mocked**; the pinned producer
> contract is a **mismatch**; the current producer is **not independently
> verified**. Live compliance-dependent execution is **disabled** and tracked as
> a blocker by Chat 1. The contract confirmation package requested by the P0
> update (supported operations, decision semantics, identity and scope, version
> negotiation, failure mapping, producer-owned fixtures, and a PM-approval
> proposal) is in `docs/integrations/COMPLIANCE-CORE-CONTRACT-CONFIRMATION.md`.

## 1. Canonical repository (confirmed)

The canonical Compliance Hub repository is:

| Field               | Value                                                                    |
| ------------------- | ------------------------------------------------------------------------ |
| Repository          | `thefsts/FSTS-COMPLIANCE-CORE`                                           |
| Canonical branch    | `main`                                                                   |
| Converged revision  | `c7ac04b2d40624bef1742f819a9f7eee43e3d12c` (Phase 7 convergence, PR #30) |
| Handoff manifest    | `FSTS-PHASE7-CORE-CONVERGENCE-HANDOFF` v1.0.0                            |
| Service contract id | `FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0                               |

This identity is not a guess. It is recorded verbatim by the ARMA API Hub's
transport client (`packages/compliance-core-client/src/index.ts`), which is
pinned to that exact SHA and consumes the vendored Core registry tree at
`arma-api-hub/contracts/compliance-core/core-handoff/`.

## 2. Access status (blocked)

Direct access to the canonical repository from this AI Hub workspace is
**blocked**. The exact error, re-confirmed at the time of writing:

```
$ gh api repos/thefsts/FSTS-COMPLIANCE-CORE
{"message":"Not Found","documentation_url":"https://docs.github.com/rest/repos/repos#get-a-repository","status":"404"}
gh: Not Found (HTTP 404)
```

The GitHub token available to this workspace is scoped to `thefsts/fsts-ai-hub`
only. It cannot read `thefsts/FSTS-COMPLIANCE-CORE` (404 — the repository is not
visible to the token), nor list organization repositories (404), nor list the
token's own repositories (403 "Resource not accessible by integration").

**Consequence:** the AI Hub cannot fetch the producer repository directly. The
comparison below is grounded in the producer artifacts that the ARMA API Hub
**vendors and pins** to `c7ac04b2d40624bef1742f819a9f7eee43e3d12c`
(`arma-api-hub/contracts/compliance-core/core-handoff/registry/service/*.json`),
which are the authoritative producer contracts. When repository access is
granted, re-run this comparison against the live tree before any connection.

## 3. What the real producer exposes (LIVE SERVICE contract)

The producer is **not** a decision endpoint. It is a governed **LIVE SERVICE**
that owns compliance authority and state, reached through a single governed
pipeline. From `registry/service/contract.json`:

- `handoffId`: `FSTS-COMPLIANCE-CORE-LIVE-SERVICE`, `contractVersion` `1.0.0`
- `supportedApiVersions`: `["v1"]`, `defaultApiVersion`: `v1`
- `wireToCoreVersion`: `{ "1.0.0": "v1", "1.1.0": "v1" }`
- Entrypoints: `service.invokeComplianceService` (invoke),
  `service.describeComplianceService`, `service.getComplianceServiceContract`,
  `service.complianceServiceHealth`, `service.complianceServiceReadiness`,
  `service.registerComplianceServiceContracts`
- Counts: **26 operations, 22 scopes, 11 governed actions, 18 failure codes**
  (17 mandated)
- Every call traverses the single governed pipeline `runGovernedPipeline`
  (`convex/lib/apiPipeline.ts`, wired in `convex/apiService.ts`). There is no
  bypass route and no client-supplied tenant authority or compliance verdict.

The 26 operations are compliance **state** operations, not a verdict endpoint:

```
applicability.record / applicability.get
activation.record / activation.get
controlRuntimeState.record
verification.plan.create / verification.execution.submit /
  verification.execution.get / verification.result.record
evidence.record / evidence.get / evidence.candidate.propose
observation.record / observation.get
exception.request / exception.decide / exception.get
remediation.create / remediation.action.record / remediation.close /
  remediation.reopen / remediation.get
readiness.snapshot.record / readiness.snapshot.get
drift.record / drift.get
```

The 11 governed actions are: `compliance.applicability.read`,
`compliance.controls.read`, `compliance.verification.submit`,
`compliance.evidence.metadata.write`, `compliance.assessment.read`,
`compliance.drift.read`, `compliance.policy.distribute`,
`compliance.adoption.receipt.submit`, `compliance.rollback.request`,
`compliance.legal.change.read`, `compliance.health.read`.

**Version negotiation** (`version-negotiation.json`): an unsupported wire
version fails closed with `UNSUPPORTED_VERSION` (HTTP 400). No silent downgrade,
no implicit upgrade.

**Idempotency** (`idempotency-semantics.json`): rides the Chat 1 idempotency
foundation. 13 signed fields (`apiVersion, tenantId, serviceIdentityId,
productId, environment, action, resourceType, resourceId, timestamp, nonce,
requestId, correlationId, idempotencyKey, payloadHash`); freshness window
300000 ms, future skew 30000 ms. Replay returns `replayed=true`; same key +
different request → `IDEMPOTENCY_CONFLICT` (HTTP 409); reused nonce →
`REPLAY_DENIED`; stale → `STALE_REQUEST`; hash mismatch → `INTEGRITY_FAILED`.

**Failure taxonomy** (`failure-taxonomy.json`): 18 codes including
`AUTHENTICATION_FAILED` (401), `AUTHORIZATION_DENIED` / `TENANT_DENIED` /
`PRODUCT_DENIED` / `ENVIRONMENT_DENIED` / `SCOPE_DENIED` / `INTEGRATION_INACTIVE`
(403), `REPLAY_DENIED` / `IDEMPOTENCY_CONFLICT` (409), `STALE_REQUEST` /
`INTEGRITY_FAILED` (401), `RATE_LIMITED` (429, retryable),
`UNSUPPORTED_VERSION` (400), `UNKNOWN_OPERATION` (404),
`VALIDATION_FAILED` (400), `DEPENDENCY_UNAVAILABLE` (503, retryable),
`INTERNAL_FAILURE` (500, retryable), `NOT_FOUND` (404).

## 4. What the AI Hub client was built against

The AI Hub Compliance Hub connector
(`connectors/compliance-hub/src/index.ts`) assumes a **decision endpoint**
contract:

- `POST /v1/decisions` — request a compliance decision
- `GET /v1/policies/applicable` — policy supply (Phase 1)
- Request/decision/receipt shapes in `packages/contracts/src/compliance-hub.ts`
  (`ComplianceDecisionRequest`, `ComplianceDecision`, `ComplianceDecisionReceipt`),
  with a **required** decision signature and a policy-version compatibility gate.

## 5. Material differences (producer vs AI Hub client)

| Concern             | Real producer (`FSTS-COMPLIANCE-CORE`)                                                                                   | AI Hub client assumes                                                                             | Verdict                                                                                           |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Surface             | Governed LIVE SERVICE, 26 state operations via `runGovernedPipeline`                                                     | `POST /v1/decisions` + `GET /v1/policies/applicable`                                              | **Mismatch** — `/v1/decisions` is not in the producer's operation registry                        |
| Contract id         | `FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0                                                                               | AI Hub `COMPLIANCE_HUB_CONTRACT_VERSION = "v1"` decision contract                                 | **Mismatch** — different contract identity                                                        |
| Version negotiation | `UNSUPPORTED_VERSION` (HTTP 400), no silent downgrade                                                                    | AI Hub sends `contractVersion: "v1"`                                                              | **Partial** — AI Hub must send a supported wire version and map `UNSUPPORTED_VERSION` fail-closed |
| Request integrity   | 13 signed fields incl. `nonce`, `timestamp`, `payloadHash`                                                               | AI Hub decision request has `decisionRequestId`, `correlationId`, `idempotencyKey`, `requestedAt` | **Gap** — no `nonce`/`payloadHash`/signed-field envelope on the AI Hub decision request           |
| Idempotency         | Replay/conflict/nonce/staleness/integrity, 300 s freshness, 30 s skew                                                    | AI Hub passes `idempotencyKey`                                                                    | **Partial** — AI Hub does not yet enforce freshness window / nonce single-use on the wire         |
| Failure codes       | 18 producer codes (`AUTHENTICATION_FAILED`, `SCOPE_DENIED`, `IDEMPOTENCY_CONFLICT`, …)                                   | AI Hub denial codes (`denied`, `timeout`, `invalid_signature`, `policy_version_mismatch`, …)      | **Gap** — no producer-code → AI Hub denial-code mapping table yet                                 |
| Decision semantics  | Producer owns authority + state; a transport outcome is never a verdict                                                  | AI Hub expects a signed `allow`/`deny` decision object                                            | **Mismatch** — the producer does not emit a `/v1/decisions` verdict object                        |
| Signing             | Producer signing primitives owned by Chat 1 / Core crypto (`MAX_CLOCK_SKEW_MS` 5 min, `NONCE_VALIDITY_WINDOW_MS` 10 min) | AI Hub requires a decision signature verified by an injected verifier                             | **Aligned in principle** — AI Hub delegates verification, never signs                             |

### Bottom line

The AI Hub client's **fail-closed decision gate, signature delegation, policy
version compatibility, non-forgeable authorization, and resilience** are sound
and tested. But the **wire contract is not yet the producer's contract**: the
producer exposes a governed LIVE SERVICE of 26 state operations, not a
`/v1/decisions` verdict endpoint. The client therefore **cannot be connected to
the real producer as-is**. This is a hard blocker, recorded here and in the
compatibility matrix.

## 6. Required reconciliation before any live connection

1. Grant this workspace read access to `thefsts/FSTS-COMPLIANCE-CORE` and
   re-verify against `main` (do not assume `c7ac04b2` is still HEAD).
2. Decide the integration surface: either (a) the AI Hub calls the governed
   LIVE SERVICE operations that produce the applicability/decision inputs it
   needs, or (b) the Compliance Core publishes an explicit decision operation
   that the AI Hub consumes. Do not invent a `/v1/decisions` route that the
   producer does not own.
3. Add the producer failure-code → AI Hub denial-code mapping table.
4. Add the signed-field envelope (`nonce`, `timestamp`, `payloadHash`) and
   freshness/skew enforcement to the AI Hub decision request if the chosen
   surface requires it.
5. Keep outbound delivery disabled (`API_HUB_OUTBOUND_DELIVERY_ENABLED=false`)
   and keep the compliance gate fail-closed until 1–4 are complete.

## 7. Delivery classification

| Item                                                                        | Status                                           |
| --------------------------------------------------------------------------- | ------------------------------------------------ |
| AI Hub decision gate, signature delegation, policy-version gate, resilience | **Implemented + tested (mocked)**                |
| API Hub envelope delivery, receipt verification, accepted-vs-completed      | **Implemented + tested (mocked)**                |
| Single governed provider path (Chat 2 + Chat 4)                             | **Implemented + tested (mocked)**                |
| Connection to real `FSTS-COMPLIANCE-CORE` producer                          | **Blocked by repository access** (HTTP 404)      |
| Connection to live ARMA API Hub                                             | **Not connected** (outbound disabled by default) |
| Producer contract parity (`/v1/decisions` vs LIVE SERVICE)                  | **Blocked** — reconciliation required (§6)       |

## See also

- `docs/integrations/COMPLIANCE-CORE-PRODUCER-CONTRACT-STATUS.md` — issue #11
  status: access still 404, current contract evidence from the ARMA projection,
  requested producer-owned fixtures, and blockers.
- `docs/integrations/COMPLIANCE-CORE-VERDICT-PROPOSAL.md` — the Core-owned
  proposal for `allow` / `deny` / `require_approval`.
- `docs/integrations/APPROVAL-GUARD-REVIEW-cc86fae.md` — separate review of the
  `require_approval` guard.
