# Compliance Core — Contract Confirmation Package (Chat 4 → Chat 1 / PM)

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 / Chat 4 — P0 architecture update
Classification: **Blocked — producer contract not independently verified**

This package answers the P0 request to Chat 4: confirm the Compliance Core
contract with the Compliance Core PM using scoped read-only access or a
versioned producer export, and return the supported operation, decision
semantics, identity and scope requirements, version negotiation, failure
mapping, and producer-owned fixtures.

**Current status of the integration (P0 wording):**

| Statement                           | Value                                                                                     |
| ----------------------------------- | ----------------------------------------------------------------------------------------- |
| Compliance Core in PR #9            | **mocked**                                                                                |
| Pinned producer contract            | **mismatch** (AI Hub client assumes `POST /v1/decisions`; producer has no such operation) |
| Current producer                    | **not independently verified** (repository access blocked, HTTP 404)                      |
| Live compliance-dependent execution | **disabled** — blocker tracked by Chat 1                                                  |
| API Hub outbound delivery           | **disabled** (`API_HUB_OUTBOUND_DELIVERY_DISABLED` default `true`)                        |

Nothing in this package is invented. Every field below is quoted from the
producer-owned artifacts that the ARMA API Hub vendors and pins.

## 1. Provenance and access status

| Field                  | Value                                                                                                        |
| ---------------------- | ------------------------------------------------------------------------------------------------------------ |
| Producer repository    | `thefsts/FSTS-COMPLIANCE-CORE`                                                                               |
| Producer revision      | `c7ac04b2d40624bef1742f819a9f7eee43e3d12c` (`main`, Phase 7 convergence, PR #30)                             |
| Service contract id    | `FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0                                                                   |
| Handoff manifest       | `FSTS-PHASE7-CORE-CONVERGENCE-HANDOFF` v1.0.0, referenceDate `2026-09-16`                                    |
| Vendored artifact root | `arma-api-hub/contracts/compliance-core/core-handoff/registry/service/`                                      |
| Intake manifest        | `arma-api-hub/contracts/compliance-core/intake-manifest.json` (`status: AVAILABLE`)                          |
| ARMA apiHub baseline   | `176c870660be72516f80691b4be72d5d5d271c41` (`main`, integration PR #2, `phase7/compliance-core-integration`) |
| ARMA contracts package | `@arma/contracts` 0.0.0 (private), `zod` 4.6.5, envelope `schemaVersion` `1.0.0`                             |

**Access blocker (unchanged):**

```
$ gh api repos/thefsts/FSTS-COMPLIANCE-CORE
{"message":"Not Found","status":"404"}
```

The workspace token is scoped to `thefsts/fsts-ai-hub` only. It cannot read
`thefsts/FSTS-COMPLIANCE-CORE` (404), list org repositories (404), or list the
token's own repositories (403). The ARMA checkout present in this workspace is a
vendored tree **without `.git` metadata**, so the pinned commit SHAs above are
taken from the producer-owned `intake-manifest.json` and cannot be re-verified
against git history locally.

**Requested from the Compliance Core PM:** scoped read-only access to
`thefsts/FSTS-COMPLIANCE-CORE` at `c7ac04b2…` (or `main`), **or** a versioned
producer export of the `registry/service/*.json` artifacts plus the conformance
fixtures, so this package can be re-verified against the live tree.

## 2. Supported operation(s)

The producer exposes **one governed entrypoint** and **26 state operations**.
From `registry/service/contract.json`:

| Entrypoint                                   | Role                                |
| -------------------------------------------- | ----------------------------------- |
| `service.invokeComplianceService`            | the single governed invocation path |
| `service.describeComplianceService`          | service description                 |
| `service.getComplianceServiceContract`       | contract retrieval                  |
| `service.complianceServiceHealth`            | health                              |
| `service.complianceServiceReadiness`         | readiness                           |
| `service.registerComplianceServiceContracts` | contract registration               |

Counts (`contract.json`): **26 operations, 22 scopes, 11 governed actions,
18 failure codes (17 mandated)**.

The 26 operations (from `operation-registry.json`, with the governed action
where one is bound):

```
applicability.record                  applicability.get        → compliance.applicability.read
activation.record                     activation.get           → compliance.controls.read
controlRuntimeState.record
verification.plan.create              verification.execution.submit → compliance.verification.submit
verification.execution.get            verification.result.record    → compliance.verification.submit
evidence.record                       → compliance.evidence.metadata.write
evidence.get                          evidence.candidate.propose    → compliance.evidence.metadata.write
observation.record                    observation.get
exception.request                     exception.decide              exception.get
remediation.create                    remediation.action.record     remediation.close
remediation.reopen                    remediation.get
readiness.snapshot.record             readiness.snapshot.get   → compliance.assessment.read
drift.record                          drift.get                → compliance.drift.read
```

The 11 governed actions: `compliance.applicability.read`,
`compliance.controls.read`, `compliance.verification.submit`,
`compliance.evidence.metadata.write`, `compliance.assessment.read`,
`compliance.drift.read`, `compliance.policy.distribute`,
`compliance.adoption.receipt.submit`, `compliance.rollback.request`,
`compliance.legal.change.read`, `compliance.health.read`.

**There is no verdict / decision operation in the registry.** There is no
`/v1/decisions` route, no `decide` operation, and no operation that returns a
compliance verdict for an AI action. The AI Hub client's assumed
`POST /v1/decisions` surface does not exist in the producer contract. Chat 4
does **not** invent `/v1/decisions`.

## 3. Decision semantics

The producer's own contract states the semantics, and they are the opposite of
"a verdict endpoint":

- **Authority stays in Core.** Every call traverses the single governed pipeline
  `runGovernedPipeline` (`convex/lib/apiPipeline.ts`, wired in
  `convex/apiService.ts`). There is no bypass route and no client-supplied
  tenant authority or compliance verdict.
- **Transport outcome is never a verdict.** From `intake-manifest.json`
  prohibitions: _"Do not treat a transport outcome as a compliance or
  certification verdict."_
- **Honesty invariants** (`contract.json` and `intake-manifest.json`):
  `PASS != COMPLIANT`, `IMPLEMENTED != CERTIFIED`, `READY != CERTIFIED`,
  `APPROVED != RELEASED`, `RELEASED != ADOPTED`, `RECEIVED != APPLIED`,
  `APPROVED != ACTIVE`, `PROVISIONED != VERIFIED`, `VERIFIED != CERTIFIED`.
- **Health and readiness carry no claim.** `health-readiness-contract.json`:
  health `HEALTHY | DEGRADED | UNHEALTHY`, readiness `READY | NOT_READY`, and
  both carry `complianceClaim: NONE` and `certificationClaim: NONE`.
- **Record status is illustrative.** `contract.json` marks `recordStatus`
  `EXAMPLE`; these artifacts are not a certification.

Consequence for the AI Hub: the AI Hub's current pre-execution gate
(`ComplianceDecisionSchema` → `outcome: allow | deny | require_approval`) has no
producer counterpart. A 2xx from `service.invokeComplianceService` means the
operation was accepted into the governed pipeline — it is **not** permission to
execute. The AI Hub must not map transport success to `allow`.

## 4. Identity and scope requirements

**Signed request fields** (`idempotency-semantics.json`, 13 signed fields):

```
apiVersion, tenantId, serviceIdentityId, productId, environment, action,
resourceType, resourceId, timestamp, nonce, requestId, correlationId,
idempotencyKey, payloadHash
```

**Freshness and replay** (`idempotency-semantics.json`):
`freshnessWindowMs: 300000` (5 min), `futureSkewMs: 30000` (30 s). Replay,
conflict, nonce, staleness, and integrity semantics are all fail-closed
(`REPLAY_DENIED`, `IDEMPOTENCY_CONFLICT`, `STALE_REQUEST`, `INTEGRITY_FAILED`).

**Scopes** (`scope-registry.json`): 22 core scopes —
`audit:write`, `evidence:read`, `evidence:write`, `exception:approve`,
`exception:read`, `exception:write`, `lifecycle:adopt`, `lifecycle:approve`,
`lifecycle:distribute`, `lifecycle:hold`, `lifecycle:read`, `lifecycle:release`,
`lifecycle:rollback`, `lifecycle:write`, `readiness:read`, `readiness:write`,
`remediation:read`, `remediation:write`, `runtime:read`, `runtime:write`,
`verification:read`, `verification:write`.

**Hub → core scope mapping** (8 hub scopes, verbatim):

| Hub scope                 | Core scope(s)                                                                                                |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `compliance.read`         | `runtime:read`, `verification:read`, `evidence:read`, `exception:read`, `remediation:read`, `readiness:read` |
| `compliance.write`        | `runtime:write`                                                                                              |
| `verification.submit`     | `verification:write`                                                                                         |
| `evidence.metadata.write` | `evidence:write`                                                                                             |
| `policy.distribute`       | `lifecycle:distribute`                                                                                       |
| `adoption.receipt.submit` | `lifecycle:adopt`                                                                                            |
| `rollback.request`        | `lifecycle:rollback`                                                                                         |
| `telemetry.write`         | `audit:write`                                                                                                |

Identity is `serviceIdentityId` inside a tenant/product/environment tuple; the
AI Hub must present its own service identity and may not assert another
product's or tenant's identity. `scope-registry.json` is the source of truth for
the mapping; the table above is quoted from it.

## 5. Version negotiation

From `version-negotiation.json`:

- `supportedApiVersions: ["v1"]`, `defaultApiVersion: "v1"`
- `wireToCoreVersion: { "1.0.0": "v1", "1.1.0": "v1" }`
- Unsupported version → `UNSUPPORTED_VERSION`, HTTP 400
- Rules: exact supported version accepted as-is; a wire version in the map is
  translated to its governed version; **any** other version (missing, malformed,
  unknown) fails closed to `UNSUPPORTED_VERSION`. **No silent downgrade, no
  implicit upgrade.**

AI Hub consequence: the client must send a wire version the producer maps
(`1.0.0` or `1.1.0`), and must treat `UNSUPPORTED_VERSION` as a hard denial,
never as a reason to retry with a different version.

## 6. Failure mapping

Producer failure taxonomy (18 codes, from `failure-taxonomy.json`) mapped to AI
Hub behavior. The AI Hub gate codes below are the existing codes in
`connectors/compliance-hub/src/gate.ts`; the mapping is a **proposal for PM
approval**, not a live implementation.

| Producer code            | Class         | HTTP | Retryable | AI Hub behavior / gate code                                 |
| ------------------------ | ------------- | ---- | --------- | ----------------------------------------------------------- |
| `AUTHENTICATION_FAILED`  | AUTH          | 401  | no        | deny — `invalid_signature` / auth failure; no provider call |
| `AUTHORIZATION_DENIED`   | AUTHORIZATION | 403  | no        | deny — `scope_mismatch`; no provider call                   |
| `TENANT_DENIED`          | AUTHORIZATION | 403  | no        | deny — `scope_mismatch` (tenant binding)                    |
| `PRODUCT_DENIED`         | AUTHORIZATION | 403  | no        | deny — `scope_mismatch` (product binding)                   |
| `ENVIRONMENT_DENIED`     | AUTHORIZATION | 403  | no        | deny — `scope_mismatch` (environment binding)               |
| `SCOPE_DENIED`           | AUTHORIZATION | 403  | no        | deny — `scope_mismatch`                                     |
| `INTEGRATION_INACTIVE`   | INTEGRATION   | 403  | no        | deny — `unavailable` (connection disabled; fail closed)     |
| `REPLAY_DENIED`          | REPLAY        | 409  | no        | deny — `stale_decision` / replay; no provider call          |
| `STALE_REQUEST`          | REPLAY        | 401  | no        | deny — `stale_decision`                                     |
| `INTEGRITY_FAILED`       | INTEGRITY     | 401  | no        | deny — `invalid_signature` (payload hash / signature)       |
| `IDEMPOTENCY_CONFLICT`   | IDEMPOTENCY   | 409  | no        | deny — `invalid_request` (conflicting idempotency key)      |
| `RATE_LIMITED`           | RATE_LIMIT    | 429  | **yes**   | bounded retry within budget; then deny — `unavailable`      |
| `UNSUPPORTED_VERSION`    | VERSION       | 400  | no        | deny — `invalid_request`; never retry with another version  |
| `UNKNOWN_OPERATION`      | VALIDATION    | 404  | no        | deny — `invalid_request` (operation not in registry)        |
| `VALIDATION_FAILED`      | VALIDATION    | 400  | no        | deny — `invalid_request`                                    |
| `DEPENDENCY_UNAVAILABLE` | DEPENDENCY    | 503  | **yes**   | bounded retry; then deny — `unavailable` (circuit open)     |
| `INTERNAL_FAILURE`       | INTERNAL      | 500  | **yes**   | bounded retry; then deny — `unavailable`                    |
| `NOT_FOUND`              | NOT_FOUND     | 404  | no        | deny — `invalid_request`                                    |

Invariant: **every** producer failure maps to a denial. No producer failure may
produce `allow`, and no transport success may produce `allow` either.

## 7. Producer-owned fixtures

Fixtures owned by the producer (not authored by Chat 4):

- `arma-api-hub/contracts/compliance-core/core-handoff/registry/service/contract.json`
- `…/operation-registry.json`
- `…/scope-registry.json`
- `…/failure-taxonomy.json`
- `…/version-negotiation.json`
- `…/idempotency-semantics.json`
- `…/health-readiness-contract.json`
- `arma-api-hub/contracts/compliance-core/core-handoff/handoff-manifest.json`
- `arma-api-hub/contracts/compliance-core/intake-manifest.json`
- ARMA conformance fixtures: `arma-api-hub/tests/fixtures/core-handoff/` (referenced
  by `intake-manifest.json` as `coreHandoff.conformanceFixture`)

Requested from the Compliance Core PM: the producer-side equivalents of these
fixtures (the Core's own `registry/service/*.json` and its conformance fixture
set) so Chat 4 can diff them against the vendored copies.

## 8. Proposal for PM approval (no authoritative verdict operation exists)

Because the producer registry contains **no** compliance-verdict operation,
Chat 4 does not invent `/v1/decisions` and does not treat a transport success as
permission. Three options, for PM decision:

**Option A — Core adds an explicit verdict operation (preferred if AI execution
must be compliance-gated).** Core defines a governed operation (e.g. a
`compliance.decision.evaluate` entry in `operation-registry.json`, with its own
governed action, scope, failure codes, and signed response) that returns an
explicit `allow | deny | require_approval` verdict bound to
`(tenantId, productId, environment, action, resourceType, resourceId,
policyVersionId, correlationId, requestId)`. AI Hub consumes that operation
verbatim. Requires Core change + version bump + PM approval.

**Option B — AI Hub derives enforcement from Core state operations (no new Core
operation).** AI Hub reads `applicability.get`, `activation.get`,
`readiness.snapshot.get`, `drift.get`, and `exception.get` via the existing
governed actions, and evaluates its own AI-specific execution policy from that
state. Core remains the authority for the state; AI Hub owns the AI-specific
enforcement decision and records the evidence. Requires PM approval of the
derivation rules and a policy-version binding, and explicit acknowledgement that
the AI Hub is making the execution decision (not Core).

**Option C — Keep the gate mocked and leave compliance-dependent execution
disabled.** No contract change, no live connection. Chat 1 tracks this as a
blocker. This is the current state.

**Chat 4 recommendation:** Option A if the PM requires a Core-issued verdict
before AI execution; otherwise Option B with PM-approved derivation rules. Until
the PM decides, Option C holds and no contract is changed on either side.

## 9. What Chat 4 will not do

- Will not invent `/v1/decisions` or any operation absent from the producer
  registry.
- Will not treat a transport success as permission or as a compliance verdict.
- Will not edit the producer contract or the ARMA API Hub contract.
- Will not enable API Hub outbound delivery, live credentials, or new spending.
- Will not merge, deploy, or claim enterprise certification.
- Will not mark Compliance Core as anything other than **mocked** in PR #9 until
  the producer contract is independently verified and the PM approves a decision
  surface.

## 10. Follow-up: verdict proposal and `require_approval` enforcement

Access to `thefsts/FSTS-COMPLIANCE-CORE` is still **HTTP 404**, and no producer
export has been delivered. Since no supported verdict operation exists in the
producer registry, Chat 4 delivered a Core-owned proposal in
[`COMPLIANCE-CORE-VERDICT-PROPOSAL.md`](./COMPLIANCE-CORE-VERDICT-PROPOSAL.md)
covering `allow`, `deny`, and `require_approval`, request binding, and failure
semantics. No producer contract was changed.

Independently of the proposal, the AI Hub now enforces `require_approval` as a
denial for execution: `verifyApprovalForRequireApproval()` must verify an
independent, unexpired, action-bound approval, and a verified approval permits
exactly one re-evaluation of the decision gate. Until that re-evaluation returns
a signed `allow`, zero provider calls are dispatched. Option C remains the
current state; Compliance Core remains **mocked**.
