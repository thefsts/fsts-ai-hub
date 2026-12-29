# Hub Transport Contract Reconciliation — Compliance Core / API Hub / AI Hub

- **Batch:** 009 Addendum 016 (P0 Configuration Execution)
- **Date:** 2026-12-29
- **Lane:** Chat 1 — FSTS Master Configuration PM
- **Status:** Reconciled against live deployments and implemented source. No new HTTP gateway, no new identity issuer, no new bootstrap authentication interface was created. ADR-0005 (`docs/decisions/0005-cost-optimization-priority-order.md`) is intact and unmodified.

## 0. Authoritative hub identity (verified 2026-12-29)

| Hub | Convex project | Development deployment | Production deployment |
|-----|----------------|------------------------|-----------------------|
| FSTS Compliance Core | 3046274 | `dusty-kookabura-339` (216 functions) | not created |
| FSTS API Hub | 3046278 | `merry-mockingbird-631` (121 functions) | not created |
| FSTS AI Hub | 3045957 | `standing-dotterel-776` (2 functions) | not created |

Live verification used the Convex management API (`GET /v1/deployments/<name>`) and the deployment function-spec endpoint. The three development deployments are distinct Convex projects; no database or credential is shared between them.

## 1. Reconciled transport contract — the Core already exposes the governed service boundary

**Finding:** A separate HTTP router or gateway is **not** required. The Compliance Core already exposes the governed service boundary as Convex mutations/queries, and those are reachable over the standard Convex HTTP API (`POST https://<deployment>.convex.cloud/api/mutation` with `{path, args}`) or any Convex client. The absence of an `httpRouter` (`0 HTTP actions`) on Compliance Core does not establish that a new HTTP gateway is needed.

**The authoritative entrypoint** is `convex/service.ts` → `invokeComplianceService` (a `mutation`, live on `dusty-kookabura-339`):

```
args: { envelope: any, payload?: any }
```

`invokeComplianceService` calls `normalizeServiceEnvelope(envelope)` then `runServiceGovernedOperation(...)`, which runs the **single** governed pipeline (`convex/lib/apiPipeline.ts → runGovernedPipeline`, wired by `buildGovernedPorts` in `convex/apiService.ts`). There is no bypass route and no second auth/authz pipeline.

**Wire envelope fields** (`convex/lib/serviceContract.ts → validateServiceRequest` / `normalizeServiceEnvelope`):

`operation` (a.k.a. `action`), `apiVersion` (`v1`), `tenantId`, `serviceIdentityId`, `productId`, `environment`, `resourceType`, `resourceId`, `timestamp`, `nonce`, `requestId`, `correlationId`, `idempotencyKey`, `payloadHash`, `signature`.

**Supporting read-only queries** (also live): `service.js:describeComplianceService`, `service.js:getComplianceServiceContract`, `service.js:complianceServiceHealth`, `service.js:complianceServiceReadiness`, and the legacy governed entrypoint `apiService.js:invoke` (216 functions total on the dev deployment).

**Contract constants:** `SERVICE_CONTRACT_VERSION = "1.0.0"`, `SERVICE_ENGINE_NAME = "fsts-compliance-core-service"`, `SERVICE_SUPPORTED_API_VERSIONS = ["v1"]`.

**Conclusion:** the transport contract is reconciled. The API Hub signs the exact bytes it forwards and calls `service:invokeComplianceService` on the Compliance Core deployment. No new infrastructure is proposed.

## 2. Initial authorized principal bootstrap

**Verified state:** `convex/identities.ts → createPrincipal` requires `requirePermission(ctx, { action: "identity:write" })`, which loads an existing principal + role assignments via `convex/lib/guards.ts → authorize(...)`. There is **no** in-source bootstrap path (no `/internal/bootstrap`, no first-principal shortcut, no env-seeded system principal). `grep` over `convex/` and `docs/` finds no bootstrap procedure.

**Honest characterization:** this is a genuine chicken-and-egg gap. The first principal cannot be created through the governed mutation surface without an already-authorized principal.

**What was NOT done (deliberately):** no bootstrap authentication interface, no default/admin principal, no identity issuer was invented. The directive forbids creating an unauthorized bootstrap authentication interface, and the architecture forbids a second auth engine.

**Documented bootstrap options for owner approval (not executed):**
1. A one-time privileged data seed into the `principals` + `roleAssignments` tables via the Convex dashboard/admin CLI (out-of-band, audited by the operator), OR
2. A narrowly-scoped internal mutation guarded by a deployment-only secret, introduced only under an explicit PM-authorized change.

**Note on `tenants.createTenant`:** it is a public mutation that does **not** call `requirePermission`. It is therefore the only unauthenticated write on the tenant surface and is the de-facto tenant bootstrap. This is documented as an observation; no change was made in this lane.

## 3. Service identity provisioning

**Verified state:** two provisioning surfaces exist in source and are live on `dusty-kookabura-339`:
- `convex/identities.ts → createServiceIdentity` (requires `identity:write`; inserts `serviceIdentities` with `tenantId`, `serviceIdentityId`, `productId`, `principalId`, `scope`, `status: "ACTIVE"`).
- `convex/onboarding.ts → registerServiceIdentity` (requires `onboarding:write`), plus `registerProduct`, `registerTenantBinding`, `registerCredentialReference`, `registerArmaApiHub`, and the onboarding state machine (`proposeOnboarding → review → approve → provision → activate → verify`).

All onboarding mutations enforce `requirePermission`; none is a bootstrap path.

**API Hub side:** `convex/serviceIdentities.ts` (`create`, `getByKeyId`, `listByService`, `setState`, `revoke`) and `convex/services.ts` (`register`, `updateLifecycle`, `setKillSwitchEngaged`) exist and are live on `merry-mockingbird-631`. Live state (per Addendum 015): 2 services, 2 service identities (state `PENDING`, algorithm `HMAC-SHA256`), both with `killSwitchEngaged=true` and `authorizedTenantIds=[]` — i.e. registered but deliberately inert.

## 4. Tenant and environment scope enforcement

**Verified state:** tenant authority is resolved **server-side** from the authenticated principal's active memberships inside the governed pipeline (`convex/apiService.ts → buildGovernedPorts` loads `serviceIdentities`, `principals`, `memberships`, `roleAssignments`). The wire envelope carries `tenantId` and `environment` but they are never trusted on their own; the pipeline re-resolves and authorizes against the registered contract.

`environment` is a required envelope field and is validated by `validateServiceRequest`. The API Hub stores `API_HUB_ENV` (present on `merry-mockingbird-631`) and scopes its registry rows by environment (all current rows are `DEVELOPMENT`).

**Gap (carried from Addendum 015, unchanged):** explicit `tenantId` claim enforcement at an HTTP gateway boundary is not wired — because there is no HTTP gateway (and none is needed for the Convex mutation transport). Enforcement lives in the governed pipeline, which is the correct single authority.

## 5. Credential reference resolution

**Verified state:** raw signing secrets are never stored in Convex. `convex/apiService.ts → resolveServiceSecret(serviceIdentityId)` resolves at request time from the deployment environment:
1. `FSTS_API_SECRET_<SERVICE_ID>` (id upper-cased, non-alphanumerics → `_`), then
2. `FSTS_API_REFERENCE_SECRET` (shared reference-consumer key).

If neither is configured the pipeline fails closed with `CREDENTIAL_INVALID`.

**Live gap:** `dusty-kookabura-339` currently has **0 environment variables** — neither `FSTS_API_REFERENCE_SECRET` nor any `FSTS_API_SECRET_<ID>` is set. Therefore every `invokeComplianceService` call fails closed with `CREDENTIAL_INVALID` until a reference secret is provisioned. This is a configuration action (owner/PM approval to provision the secret value), not a code defect.

**Reference-only metadata:** `convex/onboarding.ts → registerCredentialReference` stores a `credentialRef` + `credentialDigest` + rotation state (`credentialReferences` table) — metadata only, never the secret value.

## 6. Concrete API Hub → Compliance Core transport

**Verified state:** the API Hub already contains the transport client at `packages/compliance-core-client/src/index.ts` (795 lines, FINALIZED against Core `main @ c7ac04b2…`). It provides:
- `canonicalize`, `sha256Hex`, `hmacSha256Hex`, `hashPayload`, `computeRequestHash`, `computeIdempotencyHash`, `computeRequestSignature` (HMAC-SHA256 over the canonical signed fields),
- `buildGovernedEnvelope`, `validateGovernedEnvelope`,
- `mapHubScopesToCoreScopes`, `classifyCoreFailure`, `negotiateApiVersion`,
- `loadCoreHandoffManifest`, `loadScopeRegistry`, `loadFailureTaxonomy`, `loadOperationRegistry` (loads the vendored Core registry verbatim from `contracts/compliance-core/core-handoff`),
- `assertNoDirectCoreDatabaseAccess` (fails closed if a Convex client is introduced into the transport).

**The concrete wire call** is therefore: build + sign the envelope with `computeRequestSignature(secret)` → `POST https://<compliance-core-deployment>.convex.cloud/api/mutation` with `{path: "service:invokeComplianceService", args: {envelope, payload}}` → parse the bounded `ServiceResponseEnvelope`.

**Documented gap:** the client is a pure signing/envelope library — it does **not** contain the `fetch`/HTTP call itself, and no deployed API Hub HTTP surface performs the outbound call (API Hub has `0 HTTP actions`; the Fastify `apps/api` app with `/healthz`, `/readyz`, `/v1/validate` is not deployed). So the transport is **contract-complete but not yet wired to a live outbound call**. Wiring it is a software change, not a configuration action.

## 7. AI Hub runtime configuration

**Verified state:** the AI Hub (`standing-dotterel-776`) is a headless-Convex skeleton with exactly **2 functions**: `health.js:status` (internalQuery) and the HTTP action `GET /v1/health` (`convex/http.ts`). Its only env var is `SERVICE_NAME`. It reads no other env vars (`grep process.env` in `convex/` → none).

**Honest characterization:** there is no AI runtime code (no model gateway, no provider routing, no agent execution) to configure. The pre-deploy env requirements previously listed (`MODEL_GATEWAY_APPROVED_PROVIDERS`, `MODEL_GATEWAY_DEFAULT_CREDENTIAL_REF`, `API_HUB_BASE_URL`, `COMPLIANCE_HUB_BASE_URL`, `OTEL_EXPORTER_OTLP_ENDPOINT`, `OTEL_SERVICE_NAME`) are aspirational until the AI Hub runtime is built and the API Hub / Compliance Core production endpoints exist. Setting them now would be inventing configuration for code that does not exist. **This is a software blocker, not a configuration gap.**

## 8. Rate-limiting integration

**Verified state:**
- **Compliance Core:** a real deterministic fixed-window limiter is wired into the governed pipeline (`convex/lib/apiRateLimit.ts`; `apiPipeline.ts` lines ~345–455). Bucket key = `tenantId::serviceIdentityId::action` (tenant-scoped, so one tenant cannot exhaust another's budget). Default `600 req / 60 s`; a contract may override via `contract.rateLimit`. Backed by the `apiRateLimitCounters` table. Fails closed with `RATE_LIMITED`.
- **API Hub:** `convex/costControls.ts → consumeRateLimit` + `getRateLimitWindow` + the `rateLimitWindows` table exist and are live, but are **not wired into any HTTP transport** (there is no deployed HTTP transport).

**Reconciliation:** rate limiting for the governed path is already enforced by Compliance Core. The API Hub limiter is transport-side (external/vendor rate limits) and remains unwired until an API Hub HTTP transport exists. No new integration was invented.

## 9. Authenticated development-only end-to-end testing

**Verified state:** the API Hub repo carries `tests/integration/compliance-core-e2e.test.ts`, `compliance-core-readiness.test.ts`, and `arma-product-onboarding.test.ts`. These run the **real** Core governed pipeline in-process against the vendored Core conformance fixture (`tests/fixtures/core-handoff`, pinned to Core `main @ c7ac04b2…`) and exercise the 20 mandated negative cases plus positive controls. They do **not** hit a live deployment.

**Live E2E status:** a live authenticated end-to-end call (API Hub → `service:invokeComplianceService` on `dusty-kookabura-339`) is **blocked** by three prerequisites that are all currently absent:
1. an authorized principal + service identity in the Compliance Core dev database (bootstrap gap, §2),
2. a provisioned `FSTS_API_SECRET_<ID>` / `FSTS_API_REFERENCE_SECRET` on `dusty-kookabura-339` (§5),
3. a deployed API Hub outbound transport (§6).

None of these was fabricated in this lane. The in-process E2E suite remains the authoritative functional proof of the contract.

## 10. Production deployment plan for the three hubs

**Status: prepared, not activated.** Nothing was deployed to production. Each hub gets its own production Convex deployment, its own deploy key, and its own environment; no database or credential is shared.

### Compliance Core (project 3046274)
1. Create production deployment (`npx convex deploy --prod` or `POST /v1/projects/3046274/create_deployment`).
2. Push the 216-function tree (dev already carries it).
3. Provision `FSTS_API_REFERENCE_SECRET` and per-consumer `FSTS_API_SECRET_<ID>` (reference-only; never in Convex rows).
4. Resolve the initial-principal bootstrap (§2) — **owner decision required**.
5. Register service contracts (`registerComplianceServiceContracts`) and the API Hub service identity + tenant binding.
6. Wire Sentry/UptimeRobot monitoring on the production deployment.
7. **Blocked by:** owner approval to create the production backend; bootstrap decision; secret provisioning.

### API Hub (project 3046278)
1. Create production deployment; push the 121-function tree.
2. Set `API_HUB_ENV=production`, `API_HUB_SIGNING_KEY_ID`, `API_HUB_SIGNING_ALGORITHM`, `API_HUB_SIGNING_SECRET` (secrets manager).
3. Carry provider keys (`DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY`) to production (API Hub owns them).
4. Keep kill switches `API_HUB_OUTBOUND_DELIVERY_DISABLED` / `API_HUB_CONNECTOR_DELIVERY_DISABLED` default `true` until activation is approved.
5. `ARMA_TRUSTED_ISSUER` remains unset (fails closed) until the owner approves the identity provider — **do not invent an issuer**.
6. **Blocked by:** owner approval; identity-provider decision; a deployed outbound transport (§6).

### AI Hub (project 3045957)
1. Create production deployment; push the 2-function tree (health only).
2. Set `SERVICE_NAME`, `CONVEX_DEPLOYMENT`, and monitoring identifiers.
3. Defer all runtime env (`MODEL_GATEWAY_*`, `API_HUB_BASE_URL`, `COMPLIANCE_HUB_BASE_URL`, `OTEL_*`) until the runtime code and the other two production endpoints exist.
4. **Blocked by:** software (no AI runtime beyond health); production endpoints of the other two hubs.

## 11. ADR-0005

`docs/decisions/0005-cost-optimization-priority-order.md` was read and left unmodified. The cost-ownership split in the transport client (`COST_OWNERSHIP`: external-vendor transport cost → ARMA_API_HUB; model-token/agent cost → AI_HUB; profitability/margins/budgets → REGIVANTA) is consistent with ADR-0005 and was not altered.
