# Batch 009 Addendum 020 — P3 AI Hub Candidate Reconciliation

**Owner:** Full Stack Tech & Solutions LLC
**Lane:** Chat 1 — Master Configuration
**Date:** 2026-12-29
**Branch:** `integration/batch009-addendum019-ai-hub-reconciliation` (PR #50, draft — NOT merged, NOT closed)
**Commit:** `6167ca2` (this session)
**Dev deployment:** `standing-dotterel-776` (project 3045957, `fsts-ai-hub`)

---

## 1. Purpose

This report answers the P3 questions from Addendum 020: reconcile the AI Hub
integration test counts against the 666 tests reported in Addendum 019, confirm
no previously completed functionality or test suites were lost, verify the
control surfaces, wire the shared configuration package into the actual runtime,
and prepare and verify the development runtime candidate while keeping paid
model execution disabled.

---

## 2. Test-count reconciliation

### 2.1 The prior "full integration" count was 466 tests / 34 files

The earlier full integration count of **466 tests across 34 files** is recorded
in `docs/integrations/PHASE-2-CHAT-4-DELIVERY.md` (line 241), and the
`APPROVAL-GUARD-REVIEW-cc86fae.md` review notes the same figure (466, up from
462). That figure was the **Phase 2 integration lane** — the set of suites that
compose the five Phase 2 lanes into a governed execution. It was never the
whole repository.

### 2.2 The 666 tests in Addendum 019 were 13 core suites

The 666 tests reported in Addendum 019 reproduce exactly as the sum of thirteen
core service and Convex suites:

| Suite                          |   Tests |
| ------------------------------ | ------: |
| `packages/contracts`           |     120 |
| `services/model-gateway`       |      94 |
| `services/integration-gateway` |      57 |
| `services/regulatory-handoff`  |      53 |
| `services/qa-certification`    |      52 |
| `services/cost-optimization`   |      44 |
| `convex`                       |     206 |
| `services/approval-engine`     |      10 |
| `services/agent-runtime`       |       8 |
| `services/memory-service`      |       8 |
| `services/orchestration`       |       5 |
| `services/policy-engine`       |       5 |
| `services/audit-service`       |       4 |
| **Total**                      | **666** |

The difference between 466 and 666 is therefore **not a loss**: the 666 figure
is a broader set of suites (it adds contracts, cost-optimization, approval,
audit, memory, orchestration, policy, QA and regulatory-handoff to the Phase 2
integration lane). Nothing was removed to arrive at 666.

### 2.3 A further 275 tests live in packages and connectors

Beyond the 666, fifteen additional package and connector suites were present
and passing (275 tests):

| Suite                       |       Tests |
| --------------------------- | ----------: |
| `connectors/compliance-hub` |          61 |
| `packages/security`         |          45 |
| `connectors/api-hub`        |          41 |
| `packages/resilience`       |          23 |
| `packages/evidence`         |          17 |
| `connectors/qualivanta`     |          14 |
| `connectors/regivanta`      |          13 |
| `packages/config`           | 13 (now 16) |
| `packages/redaction`        |          10 |
| `packages/auth`             |           9 |
| `packages/testing`          |           8 |
| `packages/policy`           |           7 |
| `packages/telemetry`        |           5 |
| `connectors/systems`        |           5 |
| `packages/sdk`              |           4 |
| **Total**                   |     **275** |

So the repository baseline before this session was **941 tests across 63 test
files** (666 + 275). No suite was lost; the counts simply reflect different
scopes.

### 2.4 Totals after this session's wiring work

This session added the shared-configuration wiring (Section 4). It added **11
tests to `convex`** (206 → 217) and **3 tests to `packages/config`** (13 → 16),
plus two new test files.

| Scope                 |  Before |   After |
| --------------------- | ------: | ------: |
| 13 core suites        |     666 |     677 |
| Packages + connectors |     275 |     278 |
| **Grand total**       | **941** | **955** |
| Test files            |      63 |      65 |

All 217 Convex tests pass, and all 16 `packages/config` tests pass.

---

## 3. Control-surface verification

Each control surface required by P3 was verified by running its suite. The
suites and their current counts:

- **Secure ingress** — `convex/ingress.test.ts` (51), `convex/signed-request.test.ts`
  (21), `convex/http.test.ts` (3), `convex/lib/handler.test.ts` (7). Signed
  request verification, nonce/replay, clock skew, rate limits, and the governed
  `/v1/executions/authorize` path are exercised.
- **Model gateway** — `services/model-gateway` (94).
- **Cost governance** — `services/cost-optimization` (44) plus the Convex cost
  pipeline suites (`cost-pipeline` 17, `cost-attempt-integration` 4,
  `cost-dispatch-hold` 5, `cost-gateway-handoff` 6, `cost-pending-settlement` 3).
- **Provider dispatch** — `convex/dispatch-gate-coverage.test.ts` (8) and
  `convex/lib/dispatchGate.test.ts` (3).
- **Approval engine** — `services/approval-engine` (10).
- **Audit** — `services/audit-service` (4) plus the shared audit chain in
  `convex/lib/audit.ts`.
- **Governed hub integrations** — `connectors/api-hub` (41),
  `connectors/compliance-hub` (61), `services/integration-gateway` (57), and the
  end-to-end proof `convex/integration-e2e.test.ts` (17).

No previously completed functionality or test suite was lost.

---

## 4. Shared configuration package wired into the runtime

Before this session `@fsts/config` (`packages/config/src/index.ts`) was **not
imported anywhere** outside itself. It defined `ServiceConfigSchema`,
`loadConfig`, `approvedProviders`, `acceptedPolicyVersions`, and
`policyVersionCompatibility`, but the Convex runtime used hard-coded constants
only.

This session bound it into the actual runtime:

- **`packages/config/src/index.ts`** — added
  `MODEL_GATEWAY_PAID_EXECUTION_ENABLED` (boolean flag, fail-closed default
  `false`), plus three tests in `config.test.ts`.
- **`convex/lib/runtimeConfig.ts`** (new) — wraps `loadConfig`,
  `approvedProviders`, and `policyVersionCompatibility`. `SERVICE_NAME`
  defaults to `fsts-ai-hub`; any invalid value still throws `ConfigError`
  (fail closed).
- **`convex/lib/providerRuntime.ts`** — `productionProviderRuntime()` now reads
  the validated allow-list and paid-execution kill switch from `@fsts/config`
  instead of hard-coding them. The provider/model/adapter registries remain
  empty by design.
- **`convex/providerExecution.ts`** — `executeProviderAttempt()` now fails
  closed **before** the `ModelGateway` is constructed when paid execution is
  disabled or the allow-list is empty (reason `live_providers_disabled`), and
  returns `invalid_runtime_config` if configuration validation throws. No
  budget reservation, dispatch marker, or provider call can occur.
- **`convex/runtimeConfig.ts`** (new) — internal query `runtimeConfig.summary`
  exposing a safe, non-secret summary of the validated configuration.
- **`tsconfig.json`**, **`vitest.config.convex.mts`**, **`package.json`** —
  registered `@fsts/config` in paths, the Convex vitest alias, and root
  dependencies. `convex/_generated/api.d.ts` updated for the two new modules.
- **New tests** — `convex/lib/runtimeConfig.test.ts` (9) and
  `convex/runtimeConfig.test.ts` (2).

---

## 5. Development runtime candidate verified

The candidate was deployed to the AI Hub development deployment
`standing-dotterel-776` with the deployment key:

```
✔ Deployed Convex functions to https://standing-dotterel-776.convex.cloud
```

Verification on the live dev deployment:

- `GET https://standing-dotterel-776.convex.site/v1/health` →
  `{"architecture":"headless-convex","service":"fsts-ai-hub","status":"ok","version":"0.1.0"}`
- `runtimeConfig:summary` (internal query, run with the team token) →
  ```json
  {
    "approvedProviders": [],
    "logLevel": "info",
    "nodeEnv": "development",
    "paidModelExecutionEnabled": false,
    "policyVersionCompatibility": null,
    "serviceName": "fsts-ai-hub"
  }
  ```

This confirms the shared configuration package is active in the deployed
runtime and that the fail-closed defaults hold in development.

---

## 6. Paid model execution remains disabled

Paid model execution is disabled at three independent layers: the shared config
flag defaults to `false`, the provider allow-list defaults to empty, and no
provider adapter is registered. The execution guard blocks before the gateway
is constructed, so a governed attempt leaves zero budget reservations, zero
dispatch markers, and zero usage records. The existing integration test
(`the production application caller fails closed with live providers off`)
continues to pass.

---

## 7. PR disposition

PR #50 (`integration/batch009-addendum019-ai-hub-reconciliation`) remains a
**draft**. It has not been merged and no superseded PR has been closed, pending
the Master PM's final candidate disposition.

---

## 8. Remaining items

- Final candidate disposition (merge / supersede) is a Master PM decision.
- Live provider execution stays disabled until an explicit, reviewed change to
  the provider registry and a paid-execution opt-in are approved.
- The Convex project has a development deployment only; no production
  deployment exists.
