# Batch 009 — Addendum 021 — P0-02: Authenticated Core Integration Preparation

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Preparation — development integration test sequence assembled from existing suites.
**No deployment-admin bypass, no live model execution, no paid execution.**

---

## 1. Scope

This document defines the development integration test sequence for the four governed paths:

1. **API Hub → Compliance Core**
2. **AI Hub → API Hub**
3. **Approved AI Hub → Compliance Core operations**
4. **QUALIVANTA and REGIVANTA governed hub connections**

Each path must demonstrate, in development, the following security properties:
authentication, tenant isolation, scope enforcement, nonce replay protection, idempotency,
revocation, audit attribution, and fail-closed failure handling.

## 2. Existing test assets (verified present)

### API Hub (`thefsts/arma-api-hub`, PR #24 head `b94fcc1`)

- `tests/integration/compliance-core-e2e.test.ts` — **Core ↔ API Hub E2E** against the real
  `runGovernedPipeline`. Covers the full property matrix (see §3).
- `tests/integration/compliance-core-transport.test.mjs` — transport adapter unit tests
  (33 tests, passing; envelope signing, no re-sign/rewrite/widen, bounded error mapping).
- `tests/integration/compliance-core-transport.live.mjs` — live transport (opt-in; requires
  explicit production opt-in and is **not** run in this sequence).
- `tests/integration/compliance-core-readiness.test.ts`,
  `product-registration-isolation.test.ts`, `arma-product-onboarding.test.ts`.

### AI Hub (`thefsts/fsts-ai-hub`, PR #50 head `fff4f00`)

- `connectors/api-hub/src/api-hub.test.ts` — `ApiHubConnector` (credential **reference** only,
  never value; correlation id propagation; fail-closed request/response).
- `connectors/compliance-hub/src/compliance-hub.test.ts` — `ComplianceHubConnector`
  (tenant/system scope as query params; fail-closed on missing token / error / malformed).
- `connectors/compliance-hub/src/approval.test.ts` — `verifyApprovalForRequireApproval`
  (independent approver, freshness, binding to action fingerprint/tenant/environment/policy
  version/AI identity/agent version; trusted approver identity).
- `connectors/compliance-hub/src/decision.test.ts` — `authorizeComplianceDecision`
  (non-forgeable authorization, receipt without action payload, fail-closed on deny /
  require_approval / timeout / unavailable / unsigned / wrong tenant).
- `convex/integration-e2e.test.ts`, `services/integration-gateway/src/*`.

## 3. Property → test mapping (API Hub → Compliance Core)

| Required property | Covering tests (compliance-core-e2e.test.ts)                                                                                                                                                                                       |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Authentication    | `#16 forged / unresolvable identity is denied`; `P1: authorized ACTIVE traffic succeeds`                                                                                                                                           |
| Tenant isolation  | `#12 cross-tenant access is denied`; `#13 cross-product access is denied`; `#14 cross-environment access is denied`                                                                                                                |
| Scope enforcement | `#15 scope escalation is denied (role lacks the contract scope)`                                                                                                                                                                   |
| Nonce replay      | `#10 replay (nonce reuse) is denied`                                                                                                                                                                                               |
| Idempotency       | `P2: same idempotency key + same body replays the stored outcome`; `#11 idempotency conflict (same key, different body) is denied`                                                                                                 |
| Revocation        | `#17 inactive integration is denied`                                                                                                                                                                                               |
| Audit attribution | `P1: ... dispatches, and audits`; `every denial uses a bounded code from the Core pipeline taxonomy`                                                                                                                               |
| Failure handling  | `#7 stale`, `#8 future-skewed`, `#9 tampered`, `#20 malformed envelope`, `#18 unsupported version`, `#19 unknown operation`; transport: bounded error mapping, no stack leakage, 429 retryable, 3xx refused, non-JSON fails closed |

## 4. Development integration test sequence (ordered)

Run in this order; each stage must pass before the next. All execution is **synthetic/mocked** —
no live model call, no paid provider, no production deployment.

### Stage 0 — Prerequisites (fail-closed baseline)

- Confirm every hub `convex/auth.config.ts` is `providers: []` (fail-closed) and
  `ARMA_TRUSTED_ISSUER` is unset on API Hub dev.
- Confirm no deployment-admin credential is used anywhere in the sequence. Service identities
  are per-hub, least-privilege, and resolved from a secret resolver (never inline).

### Stage 1 — API Hub → Compliance Core (transport + E2E)

- `node --test tests/integration/compliance-core-transport.test.mjs` → expect 33/33.
- `compliance-core-e2e.test.ts` (vitest) → expect all P1/P2/P3/P4/P5/P6 and #7–#26 pass.
- Assert: real `runGovernedPipeline` used; no direct Core Convex DB access (#22).

### Stage 2 — AI Hub → API Hub (connector)

- `connectors/api-hub/src/api-hub.test.ts` → expect all pass.
- Assert: only credential **reference** sent; correlation id propagated; invalid request/response
  fail closed.

### Stage 3 — Approved AI Hub → Compliance Core operations

- `connectors/compliance-hub/src/compliance-hub.test.ts` (scope as query params; fail-closed).
- `connectors/compliance-hub/src/approval.test.ts` (approval binding + trusted approver identity).
- `connectors/compliance-hub/src/decision.test.ts` (authorization + receipt + fail-closed).
- Assert: `require_approval` never auto-applies; self-approval rejected; expired/foreign
  approvals rejected; unsigned decision rejected.

### Stage 4 — QUALIVANTA and REGIVANTA governed hub connections

- QUALIVANTA: provider-lifecycle suite (see P0-03) and the governed-connection specs under
  `apps/platform/tests/providers/` — run with **synthetic/mocked** provider probes only; no live
  Sentry/UptimeRobot/R2/Resend calls and no paid execution.
- REGIVANTA: `node --test tests/*.test.ts` (R2 isolation 32/32) and the governed hub-connection
  specs — synthetic data only.
- Assert: tenant isolation, scope, nonce/idempotency, revocation, audit attribution per §3.

### Stage 5 — Cross-cutting failure handling

- For each path, force: timeout, 429, 5xx, malformed response, unsigned decision, missing
  credential reference. Assert bounded, non-retryable-or-retryable-as-classified failure, no
  stack/secret leakage, fail-closed.

## 5. Execution constraints

- **No deployment-admin bypass:** tests authenticate as scoped service identities; any path that
  would need an admin credential is a failure, not a workaround.
- **Model execution synthetic/mocked; paid execution disabled:** all AI Hub model calls use
  mocks; no paid provider is invoked.
- **No production deployment** is triggered by this sequence.
- **QUALIVANTA/REGIVANTA** connections run against development targets with synthetic data.

## 6. Current execution status

| Stage | Suite                    | Runnable in sandbox?                          | Result                           |
| ----- | ------------------------ | --------------------------------------------- | -------------------------------- |
| 1     | API Hub transport `.mjs` | Yes (`node --test`)                           | 33/33 pass                       |
| 1     | API Hub E2E `.ts`        | Needs vitest/tsx (no node_modules in API Hub) | Prepared; unexecuted here        |
| 2–3   | AI Hub connectors        | Yes (vitest in monorepo)                      | Prepared; see CI note            |
| 4     | QUALIVANTA providers     | No node_modules                               | Blocked by P0-03 time-bomb tests |
| 4     | REGIVANTA R2             | Yes (`node --test`)                           | 32/32 pass                       |

The `.ts` E2E suites in API Hub and the AI Hub connector suites are the authoritative
development verification; they require the respective dependency installs (API Hub has no
`node_modules` in this sandbox). No test was weakened or skipped to obtain a pass.

## 7. Remaining dependencies

- P0-03 (QUALIVANTA time-bomb tests) must be fixed before Stage 4 QUALIVANTA can pass.
- P0-01 (Clerk Core Identity) is not required for these mocked development tests; the sequence
  uses scoped service identities and does not depend on the human IdP.
