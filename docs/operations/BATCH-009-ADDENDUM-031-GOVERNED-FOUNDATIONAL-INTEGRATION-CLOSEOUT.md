# Batch 009 Addendum 031 — Governed Foundational Integration Closeout

**Owner:** `thefsts <amorebey@gmail.com>`
**Date:** 2026-12-30 (final verification 19:28 UTC)
**Scope:** Development-only repairs, configuration, service provisioning and regression testing for
the three core hubs (Compliance Core `dusty-kookabura-339`, API Hub `merry-mockingbird-631`,
AI Hub `standing-dotterel-776`). No production activation, no kill-switch release, no paid AI
execution, no backup deletion, no new spending, no Stripe changes, no unauthorized merges.

This document closes P0-01 through P0-07 of Addendum 031. It supersedes the "remaining activation
requirements" list in `BATCH-009-030` §6: items 1–4 there are now **done and live-verified**; items
5–6 remain open and are recorded in §6 below as the exact controlled activation sequence and
remaining barriers.

---

## 0. Result in one line

The governed foundational integration is complete and live-verified in development: a valid signed
service request now returns a real business result (not `INTERNAL_FAILURE`), onboarding denials map
to bounded wire codes with correct audit attribution, service membership is provisioned through a
governed owner-authorized mutation, the AI Hub has independent development service identities in
both hubs with real runtime connector wiring, and the full security matrix (auth, scope, product
isolation, cross-tenant, replay, idempotency, revocation, audit persistence) passes **34/34** live
checks across the three integrations. The two API Hub product kill switches remain **ENGAGED** and
AI Hub outbound delivery remains **disabled** — no production activation occurred.

---

## 1. Repairs actually implemented

All repairs are committed with identity `thefsts <amorebey@gmail.com>` and are on the existing
candidate branches (no new branches, no merges).

### 1.1 Compliance Core (`thefsts/FSTS-COMPLIANCE-CORE`, branch `fix/batch009-addendum026-core-identity-activation-candidate`)

| Repair                                                      | File(s)                                                                                                           | Commit    |
| ----------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- | --------- |
| **P0-01** Terminal dispatch service-principal authorization | `convex/lib/runtimeAuthorization.ts` (new), `convex/api.ts`, `convex/service.ts`, `convex/lib/serviceDispatch.ts` | `a637a63` |
| **P0-02** Onboarding failure-code taxonomy                  | `convex/lib/serviceContract.ts`                                                                                   | `a637a63` |
| **P0-03** Governed service membership provisioning          | `convex/identities.ts`                                                                                            | `a637a63` |

- **P0-01 — service-actor authorization.** `authorizeRuntimeOperation` (new module) is the single
  place that decides whether a runtime handler runs as a human or as the governed service boundary.
  Human callers are unchanged and still require a verified Clerk identity through
  `requireAuthenticatedPermission`. The governed service boundary (`convex/service.ts` →
  `convex/api.ts` handlers) already authenticated a service identity through the signed-envelope
  pipeline (signature, freshness, nonce, product binding, tenant resolution, contract resolution,
  scope authorization, environment, onboarding gate, rate limit, idempotency); the terminal handler
  now authorizes against that pipeline-established principal instead of re-resolving a Clerk JWT.
  Security invariants locked in code: the service actor is never read from the request (it is built
  server-side by `buildServiceDispatch`), a service actor can never resolve to a human/owner
  principal, a service actor can never cross tenants, and the backing service identity must still
  be ACTIVE and bound to that principal in that tenant. Authorization runs through the same
  `authorize()` engine and stored role assignments — nothing is widened and no new role is added.
- **P0-02 — failure taxonomy.** `mapApiErrorToServiceCode` now maps `ONBOARDING_NOT_APPROVED` and
  `ONBOARDING_STATE_INVALID` → `INTEGRATION_INACTIVE`, and `ONBOARDING_FORGED` → `INTEGRITY_FAILED`.
  A suspended onboarding denies with a bounded wire code instead of collapsing to `INTERNAL_FAILURE`,
  and the audit event records `outcome: ONBOARDING_NOT_APPROVED` with the correct service actor.
- **P0-03 — governed membership.** Added `provisionServiceMembership` (owner-authorized, tenant
  validated, least-privilege, durable audit) and `getServiceMembership`. The administratively
  imported `ARMA_API_HUB` membership was reconciled non-destructively through the governed mutation
  (`created: false, reconciled: true`); the `FSTS_AI_HUB` membership was created through the same
  mutation (`created: true`). Administrative DB imports are no longer the provisioning path.

### 1.2 API Hub (`thefsts/arma-api-hub`, branch `feat/batch009-addendum019-compliance-core-transport`)

| Repair                                              | File(s)                                            | Commit    |
| --------------------------------------------------- | -------------------------------------------------- | --------- |
| **P0-05** AI Hub → API Hub live validate regression | `tests/aihub-live-validate.test.ts` (new, 6 tests) | `00c0469` |

No API Hub runtime code change was required for Addendum 031; the existing `/v1/validate` contract
and `verifyCanonicalRequestSignature` behaviour were already correct. The new test pins that
contract against envelopes built by the AI Hub's real governed client.

### 1.3 AI Hub (`thefsts/fsts-ai-hub`, branch `integration/batch009-addendum019-ai-hub-reconciliation`)

| Repair                                                          | File(s)                                                 | Commit    |
| --------------------------------------------------------------- | ------------------------------------------------------- | --------- |
| **P0-04** Governed Core client                                  | `convex/lib/governedCoreClient.ts` (new)                | `da07466` |
| **P0-04** Connector runtime (fail-closed credential resolution) | `convex/lib/connectorRuntime.ts` (new)                  | `da07466` |
| **P0-04** Compliance Core connector functions                   | `convex/complianceCore.ts` (new)                        | `da07466` |
| **P0-04** API Hub client + delivery action                      | `convex/lib/apiHubClient.ts`, `convex/apiHub.ts` (new)  | `da07466` |
| **P0-04** Runtime config materialization fix                    | `convex/lib/runtimeConfig.ts`                           | `da07466` |
| **P0-04** Signing cross-check tests                             | `convex/lib/governedCoreClient.test.ts` (new, 14 tests) | `da07466` |
| **P0-04** Generated API surface                                 | `convex/_generated/api.d.ts`                            | `da07466` |

- **Runtime connector wiring (real, not just env vars).** The AI Hub Compliance Hub connector was
  reconciled with the existing governed Convex invocation contract (`service:invokeComplianceService`
  with the HMAC-SHA256 signed envelope) — no duplicate HTTP interface and no bypass of the governed
  pipeline. `complianceCore:invokeGovernedOperation` and `complianceCore:health` are live;
  `apiHub:deliverServiceRequest` signs `/v1/validate` and fails closed `OUTBOUND_DISABLED` while
  outbound delivery is disabled.
- **Real bug fixed — Convex `process.env` lazy proxy.** `process.env` on Convex has no enumerable
  own keys, so `{ ...process.env }` silently produced `{}` and every connector value fell back to
  its default. `materializeConfigEnv` now reads the 30 config keys explicitly, so the configured
  environment is actually honored. This was the difference between "env vars set" and "connector
  actually configured".

---

## 2. Configuration changes applied (verified live)

All values below were read back from the live deployments on 2026-12-30; no secret is disclosed.

### 2.1 Compliance Core `dusty-kookabura-339`

- `FSTS_AI_HUB` service identity provisioned through governed owner-JWT mutations: principal
  `s97a4k16tfknmw5gk6zahgw9cs8n3cr5`, service identity `vn7dazmce8jr76fq8ex3nvw78d8n2hqf`
  (product `FSTS_AI_HUB`, scope `api:invoke`, ACTIVE), `SERVICE_IDENTITY` role assignment scoped
  `TENANT`/`fsts-internal`, ACTIVE membership `r57cvczbc0c4kd5xhn773mz6z58n2k3w` (created via
  `provisionServiceMembership`), onboarding registry record (`allowedEnvironments ["development"]`,
  `allowedProducts ["FSTS_AI_HUB"]`, `allowedTenants ["fsts-internal"]`,
  `allowedScopes ["audit:write","runtime:read","evidence:write"]`, credential ref
  `credref:fsts-ai-hub`), credential reference digest recorded, product registration, 6 tenant
  bindings, 3 ACTIVE onboarding chains (`onb:si:FSTS_AI_HUB`, `onb:prod:FSTS_AI_HUB`,
  `onb:bind:FSTS_AI_HUB`).
- `ARMA_API_HUB` membership reconciled non-destructively (`r57ac2dqdntknbc9b5kjafzq798n3fqe`,
  `created: false, reconciled: true`).
- Secret `FSTS_API_SECRET_FSTS_AI_HUB` set (value never disclosed); `FSTS_API_SECRET_ARMA_API_HUB`
  already set.

### 2.2 API Hub `merry-mockingbird-631`

- Service `svc-fsts-ai-hub` (`m573qwbh5w5jp74w8tbfyzhtcn8n2gwn`) ACTIVE, `killSwitchEngaged: false`
  (a new service, not one of the two gated product services), credential version v1 ACTIVE, key
  `local-dev-key-fsts-ai-hub-0001`, ACTIVE principal authorization
  `pn748hkkcy2bmj9vfe7kymz0w98n2aen` (tenant `fsts-internal`, capabilities
  `compliance.read`, `evidence.metadata.write`, `telemetry.write`).
- QUALIVANTA `svc-qualivanta-release-assurance` and REGIVANTA `svc-regivanta-production-assurance`
  credential versions v1 activated (ACTIVE); their kill switches remain **ENGAGED**; their
  `authorizedTenantIds`/`tenantIds` remain empty (owner-gated, see §6).
- **Kill switches (verified 19:28 UTC): 2 records, both `engaged: true`**, reason
  "Batch 009 Addendum 003 - fail-closed development default; no production activation". Not released.

### 2.3 AI Hub `standing-dotterel-776`

- Connector env set and now actually read (`materializeConfigEnv`): `API_HUB_BASE_URL`,
  `API_HUB_CREDENTIAL_REF=credref:fsts-ai-hub`, `API_HUB_CREDENTIAL_SECRET` (set),
  `API_HUB_OUTBOUND_DELIVERY_ENABLED=false`, `COMPLIANCE_HUB_BASE_URL`,
  `COMPLIANCE_HUB_CREDENTIAL_REF=credref:fsts-ai-hub`, `COMPLIANCE_HUB_CREDENTIAL_SECRET` (set),
  `MODEL_GATEWAY_PAID_EXECUTION_ENABLED=false`, `AUTH_ISSUER_URL`, `SERVICE_NAME=fsts-ai-hub`.
- `apiHub:describeRuntime` (live 19:28 UTC): `apiHubConfigured: true`,
  `apiHubOutboundDeliveryEnabled: false`, `paidModelExecutionEnabled: false`,
  `destination: fsts-api-hub`, `keyId: local-dev-key-fsts-ai-hub-0001`,
  `serviceId: svc-fsts-ai-hub`.
- `complianceCore:health` (live 19:28 UTC): `status: AVAILABLE`, `killSwitchEngaged: false`,
  `contractVersion: 1.0.0`.
- `apiHub:deliverServiceRequest` (live 19:28 UTC, probe `corr-addendum031-final-probe`):
  `{ok: false, status: DENIED, accepted: false, error: {code: OUTBOUND_DISABLED}}` — fail-closed,
  no network request.

---

## 3. Deployment revisions match the reviewed candidates

Verified via the Convex Management API `GET /v1/deployments/{name}` at 19:28 UTC:

| Deployment                        | Project | Type / ref           | Last deploy (UTC)       | Reviewed candidate                                                               |
| --------------------------------- | ------- | -------------------- | ----------------------- | -------------------------------------------------------------------------------- |
| `dusty-kookabura-339` (Core)      | 3046274 | dev / `dev/amorebey` | **2026-12-30 18:23:02** | Core repair `a637a63` (clean revert of temporary instrumentation, then redeploy) |
| `merry-mockingbird-631` (API Hub) | 3046278 | dev / `dev/amorebey` | 2026-12-29 22:09:00     | no runtime change in Addendum 031; test-only commit `00c0469`                    |
| `standing-dotterel-776` (AI Hub)  | 3045957 | dev / `dev/amorebey` | **2026-12-30 18:12:00** | AI Hub connector commit `da07466`                                                |

The Core deployment timestamp (18:23:02) is after the temporary diagnostic instrumentation was
reverted, so the deployed Core code is the clean Addendum 031 candidate. The full live matrix was
re-run against these exact deployments (§4). No production deployment exists for any of the three
core hubs.

---

## 4. Actual successful and denied transaction results (synthetic development data only)

All results below are real authenticated development transactions against the deployments in §3.

### 4.1 API Hub → Compliance Core (`apihub-core-matrix.mjs`) — **8/8 PASS**

| Check                                              | Result                                        |
| -------------------------------------------------- | --------------------------------------------- |
| Valid signed `evidence.record`                     | SUCCESS, real business result, `replay=false` |
| Bounded `observation.get` (absent id)              | DENIED `NOT_FOUND`                            |
| Scope not held (`evidence.get`)                    | DENIED `SCOPE_DENIED`                         |
| Cross-tenant request                               | DENIED `AUTHENTICATION_FAILED`                |
| Product isolation (wrong product)                  | DENIED `PRODUCT_DENIED`                       |
| Replay (actual repeated nonce)                     | DENIED `REPLAY_DENIED`                        |
| Idempotent replay (same idempotency key)           | SUCCESS, `replay=true`                        |
| Idempotency conflict (same key, different payload) | DENIED `IDEMPOTENCY_CONFLICT`                 |

### 4.2 AI Hub → Compliance Core (`aihub-core-matrix.mjs`) — **8/8 PASS**

| Check                          | Result                                                                                   |
| ------------------------------ | ---------------------------------------------------------------------------------------- |
| Valid signed `evidence.record` | SUCCESS, evidence `EVID-AIHUB-LIVE-1798658795236`, id `ms73d29vfkm1khebce5afxkbp98n2h6t` |
| Bounded `observation.get`      | DENIED `NOT_FOUND`                                                                       |
| Scope not held                 | DENIED `SCOPE_DENIED`                                                                    |
| Cross-tenant                   | DENIED `AUTHENTICATION_FAILED`                                                           |
| Product isolation              | DENIED `PRODUCT_DENIED`                                                                  |
| Replay (actual repeated nonce) | DENIED `REPLAY_DENIED`                                                                   |
| Idempotent replay              | SUCCESS, `replay=true`                                                                   |
| Idempotency conflict           | DENIED `IDEMPOTENCY_CONFLICT`                                                            |

### 4.3 AI Hub → API Hub (`tests/aihub-live-validate.test.ts`) — **6/6 PASS**

Signed envelope accepted (200, requestId `req-corr-aihub-apihub-<ts>`); tampered signature → 401
`SIGNATURE_SIGNATURE_MISMATCH`; unknown key → 401 `CREDENTIAL_UNKNOWN`; stale timestamp → 401
`SIGNATURE_CLOCK_SKEW_EXCEEDED`; malformed envelope → 400 `ENVELOPE_INVALID`; no-listener delivery
→ `ERROR` (not accepted).

### 4.4 Revocation + audit persistence, both identities (`revocation-matrix.mjs`) — **12/12 PASS**

Run at 18:23:20 UTC against the clean Core deployment. For each of `ARMA_API_HUB` and `FSTS_AI_HUB`:

| Check                         | Result                                                                           |
| ----------------------------- | -------------------------------------------------------------------------------- |
| Suspend onboarding            | state `SUSPENDED`                                                                |
| Suspended request denied      | DENIED `INTEGRATION_INACTIVE`                                                    |
| Restore onboarding            | state `ACTIVE`                                                                   |
| Restored request succeeds     | SUCCESS, `EVID-REVOKE-...-RESTORED-...`                                          |
| Audit denied event persisted  | `outcome: ONBOARDING_NOT_APPROVED`, actor `svc-arma-api-hub` / `svc-fsts-ai-hub` |
| Audit success event persisted | `outcome: SUCCESS`, correct actor + `serviceIdentityId`                          |

### 4.5 Unit suites

- AI Hub: **231/231** pass (20 files), including `governedCoreClient.test.ts` 14/14.
- AI Hub typecheck: 0 errors.

**Total live security matrix: 34/34** (8 + 8 + 6 + 12). No expected `INTERNAL_FAILURE` is counted as
a successful integration; every success row is a real business result.

### 4.6 Note on the earlier post-restore `INTERNAL_FAILURE`

During P0-05 the post-restore request initially failed with `INTERNAL_FAILURE`. Root cause was the
test harness generating an `evidenceId` containing lowercase letters and underscores, which Core
correctly rejects against `EVIDENCE_ID_PATTERN = /^EVID-[A-Z0-9][A-Z0-9-]*$/` (mapped to
`INTERNAL_FAILURE` on the wire). Core was **not** at fault — it failed closed as designed. The
harness was corrected to uppercase/hyphen-only ids and the matrix now passes 12/12. Temporary
diagnostic instrumentation added to `apiPipeline.ts` and `serviceDispatch.ts` while isolating this
was fully reverted and Core redeployed clean before the final matrix run.

---

## 5. Pull requests and commit SHAs

| System          | Repository                     | PR  | Branch                                                        | Addendum 031 commit(s)             |
| --------------- | ------------------------------ | --- | ------------------------------------------------------------- | ---------------------------------- |
| Compliance Core | `thefsts/FSTS-COMPLIANCE-CORE` | #53 | `fix/batch009-addendum026-core-identity-activation-candidate` | `a637a63`                          |
| API Hub         | `thefsts/arma-api-hub`         | #24 | `feat/batch009-addendum019-compliance-core-transport`         | `00c0469`                          |
| AI Hub          | `thefsts/fsts-ai-hub`          | #50 | `integration/batch009-addendum019-ai-hub-reconciliation`      | `da07466` (+ this delivery commit) |

All three PRs remain **OPEN and unmerged** (do-not-merge candidates pending owner review). No
unauthorized merge was performed. CI is run against the exact final candidate commits and recorded
in the PR checks for each repository.

**CI results on the exact final candidate commits (all green):**

| Repository                     | Workflow run  | Head SHA                                   | Result      |
| ------------------------------ | ------------- | ------------------------------------------ | ----------- |
| `thefsts/fsts-ai-hub`          | `52823775691` | `bc984c6fff8d4f5ae5447b2531eb4c753cc0b691` | **success** |
| `thefsts/FSTS-COMPLIANCE-CORE` | `52823789678` | `a637a6384908ad8d9b06cb7e368a5d2a935a0f38` | **success** |
| `thefsts/arma-api-hub`         | `52824354991` | `00c046954310c39550b4cf3994d774e7d9f549ad` | **success** |

The API Hub test was made self-contained for CI (commit `00c0469`) after the first candidate
(`5eb2364`) failed in CI because it imported a sandbox-absolute path. The final candidate `00c0469`
uses only `@arma/crypto` primitives and a test-local synthetic secret, and its CI run is green.

---

## 6. Remaining barriers to full foundational configuration

Items 1–4 of Addendum 030 §6 are closed by this Addendum. The following remain **genuinely open**
and are all owner-gated:

1. **API Hub service kill switches (2) still ENGAGED** —
   `svc-regivanta-production-assurance` and `svc-qualivanta-release-assurance`. Releasing them is a
   separate authorization and was not performed.
2. **QUALIVANTA / REGIVANTA tenant scoping** — both product service principal authorizations are
   ACTIVE with empty `authorizedTenantIds`/`tenantIds`. `principalAuthorizations:create` fails
   `CONFLICT` on an existing ACTIVE binding and there is no update mutation, so scoping them to a
   tenant requires a governed update path (or a deliberate retire-and-recreate) — owner-gated.
3. **AI Hub outbound delivery** — `API_HUB_OUTBOUND_DELIVERY_ENABLED=false` (and
   `MODEL_GATEWAY_PAID_EXECUTION_ENABLED=false`). Enabling it is the last switch before AI Hub can
   actually deliver to the API Hub.
4. **Production activation** for the three core hubs, the ARMA production Clerk instance, the
   QUALIVANTA/REGIVANTA production bindings, and the previously recorded owner-gated items (D4 R2
   cutover, D5 partner deployments, D6 candidate PR merges, D7 REGIVANTA dev Clerk keys, QLV-01 live
   Assurance Bridge exchange, backup slot deletion approval). All out of scope here.

---

## 7. Exact controlled development activation sequence (for the remaining kill switches + AI Hub outbound delivery)

Each step is gated and independently reversible. **None of these steps has been executed.** They
require explicit owner authorization, one step at a time, with a verification gate after each.

**Pre-conditions (already satisfied):** Core `a637a63` deployed and 34/34 live matrix green; API Hub
service `svc-fsts-ai-hub` ACTIVE with `killSwitchEngaged: false`; AI Hub connector configured and
`complianceCore:health` `AVAILABLE`; secrets in place.

1. **QUALIVANTA / REGIVANTA tenant scoping (owner decision).** Choose the development tenant(s) for
   each product service. Because `principalAuthorizations:create` conflicts on an existing ACTIVE
   binding, either (a) add a governed `principalAuthorizations:update` mutation (code change, PR,
   CI) or (b) retire the existing ACTIVE binding and re-create it scoped to the chosen tenant(s).
   Verify each authorization now carries the intended `tenantIds`. _Gate:_ both product services
   have non-empty, intended tenant scope.
2. **Release the QUALIVANTA kill switch (one service at a time).** `services:setKillSwitchEngaged`
   for `svc-qualivanta-release-assurance` → `engaged: false` with an audit reason. _Gate:_ re-read
   `killSwitches`; only the QUALIVANTA record changed; run a signed QUALIVANTA → Core request and
   confirm a real business result, plus the denial rows still deny.
3. **Release the REGIVANTA kill switch.** Same as step 2 for `svc-regivanta-production-assurance`.
   _Gate:_ re-read `killSwitches`; run a signed REGIVANTA → Core request; confirm success + denials.
4. **Enable AI Hub outbound delivery.** Set `API_HUB_OUTBOUND_DELIVERY_ENABLED=true` on
   `standing-dotterel-776` (env change only; no redeploy needed if read at runtime, otherwise
   redeploy). _Gate:_ `apiHub:describeRuntime` shows `apiHubOutboundDeliveryEnabled: true`; invoke
   `apiHub:deliverServiceRequest` and confirm `accepted: true` (200) from the API Hub `/v1/validate`
   endpoint; confirm `paidModelExecutionEnabled` is still `false`.
5. **Keep paid model execution disabled.** `MODEL_GATEWAY_PAID_EXECUTION_ENABLED` stays `false`
   throughout; enabling it is a separate, later authorization with cost governance.

**Rollback for each step:** re-engage the kill switch (`setKillSwitchEngaged` → `true`) or set
`API_HUB_OUTBOUND_DELIVERY_ENABLED=false`. All steps are fail-closed by default.

---

## 8. Exact owner actions required

1. Review and approve the three open candidate PRs (#53 Core, #24 API Hub, #50 AI Hub) — no merge
   performed here.
2. Decide the QUALIVANTA/REGIVANTA development tenant scope and authorize either the governed
   update path or the retire-and-recreate path (§7 step 1).
3. Authorize the kill-switch release sequence (§7 steps 2–3) when ready.
4. Authorize enabling AI Hub outbound delivery (§7 step 4).
5. Authorize any production activation separately (out of scope for this Addendum).

---

## 9. Evidence appendix

- Live matrices: `/workspace/tmp/provision031/{apihub-core-matrix,aihub-core-matrix,revocation-matrix}.mjs`.
- AI Hub → API Hub test: `thefsts/arma-api-hub` `tests/aihub-live-validate.test.ts` (6/6).
- AI Hub signing tests: `convex/lib/governedCoreClient.test.ts` (14/14).
- Deployment revisions: Convex Management API `GET /v1/deployments/{name}` at 2026-12-30 19:28 UTC.
- Kill-switch state: `convex data killSwitches --deployment merry-mockingbird-631` (2 records, both
  `engaged: true`).
- AI Hub connector state: `apiHub:describeRuntime`, `complianceCore:health`,
  `apiHub:deliverServiceRequest` on `standing-dotterel-776`.
- Secrets: `/root/.fsts-temp/core_arma_api_hub_secret.txt`, `core_ai_hub_secret.txt`,
  `api_hub_ai_hub_secret.txt` (chmod 600, never disclosed or committed).
- Commit identity: `thefsts <amorebey@gmail.com>`.
