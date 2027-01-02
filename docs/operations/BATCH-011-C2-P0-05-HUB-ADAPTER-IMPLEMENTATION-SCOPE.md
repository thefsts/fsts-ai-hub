# BATCH 011 — C2-P0-05 — Portfolio Hub Adapter Scope (Bounded Implementation Request)

- Batch: 011 — Final Configuration Completion and Development Restart
- Assignment: C2-P0-05 Portfolio hub adapter scope
- Chat: Chat 2 (product side)
- Date: 2027-01-01
- Status: **SCOPE SUBMITTED — awaiting Master PM authorization. No adapter code written, no endpoint activated, no credential created.**

## 1. Purpose

This document answers C2-P0-05 for the six Chat 2 product systems (ARMA System 360,
ARMA Cannabis System, OPERON CRM, PATCHES, TAYA, SERVEXA). It:

1. uses Chat 1's authoritative handoff (`BATCH-010-ADDENDUM-029-CHAT1-HANDOFF.md`,
   `BATCH-010-ADDENDUM-029-HUB-INTEGRATION-PREPARATION.md`) and the authoritative
   connection registry in `config/integrations.json`;
2. records what already exists in each product repository that can be **reused**
   instead of building new gateways;
3. identifies the **minimum required adapter** per product and the exact product
   operations that require centralized services;
4. defines the development endpoint, credential ownership and failure behavior;
5. defines regression and integration acceptance tests;
6. submits **one bounded implementation scope** for the genuinely missing
   integration software.

**Classification honesty:** none of the six products implements the AI Hub
product-adapter envelope today. A repository-wide search for
`ProductAdapterRequest`, `adapterContractVersion` and `requiresProductRevalidation`
across all six product repositories returned **zero hits**. Missing software
functionality is reported as missing software functionality, never as completed
configuration.

## 2. Authoritative inputs used

| Input | What it establishes |
| --- | --- |
| `config/integrations.json` → `connections` (30 entries) | per-connection `status`, `from`, `to`, `direction`, `contractSource`, `auth`, `tenantIsolation`, `verification` |
| `docs/integrations/PRODUCT-ADAPTER.md` | AI Hub → product adapter boundary, request/response envelope, `requiresProductRevalidation` default true; §8: interface implemented and tested, **no product connected yet** |
| `docs/integrations/API-HUB.md` | AI Hub is a governed **client** of the API Hub; connector `connectors/api-hub`; credential **reference** never a value; §7: connector implemented and tested with injected mock transport; live integration needs a stable `/v1/operations` endpoint + service credentials |
| `docs/integrations/COMPLIANCE-HUB.md` | Compliance Hub supplies policy references; AI Hub enforces; §8 dependency: stable `/v1/policies/applicable` endpoint |
| `docs/integrations/QUALIVANTA.md` | QUALIVANTA connector **not implemented**; certification enforcement at AI Hub promotion **not implemented** (Chat 1 scope) |
| `docs/operations/BATCH-010-ADDENDUM-029-HUB-INTEGRATION-PREPARATION.md` §8 | five open items before any activation |
| `docs/operations/BATCH-010-ADDENDUM-029-CHAT1-HANDOFF.md` H-029-03 | hub readiness matrix for all six products — **still OPEN pending Chat 1** |

## 3. The two adapter directions (do not conflate them)

**Direction A — inbound product adapter (AI Hub → product).**
The product exposes one authenticated server-to-server HTTPS surface that accepts
`ProductAdapterRequest` (`packages/contracts/src/connectors.ts:95-111`:
`contractVersion`, `adapterContractVersion`, `tenantId`, `organizationId`,
`environmentId`, `connectedSystemId`, `actorIdentityId`, `aiIdentityId`,
`operation`, `payload`, `correlationId`, `idempotencyKey`, `requestedAt`) and
returns `ProductAdapterResponse` (`:115-124`: `contractVersion`, `correlationId`,
`outcome` ∈ success|error|denied|pending_approval, `payload`, `errorCode`,
`requiresProductRevalidation` (default true), `completedAt`).

**Direction B — outbound product client (product → API Hub / Compliance Core).**
The product builds a **signed service request envelope** and sends it to the
centralized hub. The canonical signing implementation already exists in the API
Hub repository: `arma-api-hub/packages/sdk/src/index.ts` →
`buildSignedServiceRequest()` (HMAC-SHA256 over method+path+timestamp+nonce+bodyHash,
`ServiceRequestEnvelope` with `schemaVersion`, `requestId`, `serviceId`, `keyId`,
`signature`, `correlation`, `routing`, `classification`, `operation`, `idempotency`,
`tenant`).

**Critical Chat 1 dependency (not Chat 2 work):** `arma-api-hub/apps/api/src/app.ts`
currently registers only `GET /healthz`, `GET /readyz` and `POST /v1/validate`.
There is **no `/v1/operations` endpoint**. No Direction-B client can go live until
Chat 1 ships it. `COMPLIANCE-HUB.md` §8 likewise requires a stable
`/v1/policies/applicable` endpoint that does not yet exist.

## 4. Per-product findings

### 4.1 ARMA System 360

- Repo `thefsts/thefsts-arma-system-360-platform`; candidate branch
  `security/p0-01-arma-authz-repair-dec2026` @ `7586d2c`; PR #39 (unmerged).
- Dev Convex `striped-lemur-561`; prod `wry-starling-882`.
- Registry: **5 connections, all `missing-software-functionality`** —
  to compliance-core, ai-hub, api-hub, qualivanta, regivanta.
- Reusable existing code:
  - `convex/alert/cannabisTransport.ts` (2,532 lines): canonical signed-request
    builder, `hmacSha256Hex`, `sha256Hex`, `timingSafeEqualHex`, nonce/replay
    window (`SIGNATURE_MAX_SKEW_MS`), idempotency-by-request-hash.
  - `convex/alert/cannabisTransportProvisioningHttp.ts` (210 lines): a proven
    fail-closed **machine-identity** HTTPS endpoint — HMAC-SHA256 over every
    security-sensitive field, single-use nonce, non-secret responses, no public
    mutation. This is the exact pattern an adapter should reuse.
  - `convex/http.ts` (235 lines, 5 `httpAction`s; routes `/api/clerk-webhook`,
    `/api/stripe-webhook`, `/api/resend-webhook`, `/api/legal-access`,
    `/api/file-scan/register`, `/health`, `/api/alert/cannabis/transport/provision`).
  - Tenant/role primitives repaired in C2-P0-01: corrected `by_org_user` lookup,
    `assignRole` audit attribution, `selfElevation` + `canAssignRole` guards.
- Minimum adapter: one `convex/hubAdapter.ts` + one new `http.route`
  `POST /api/hub/adapter` in `convex/http.ts`, reusing the cannabisTransport
  canonical/HMAC helpers. No new gateway, no new dependency.
- Operations requiring centralized services (allowlist, max 3):
  `evidence.record` (compliance-core), `incident.summary.read` (api-hub),
  `triage.assist` (ai-hub).
- Credentials / tenant ownership: one new dev-only machine secret
  `ARMA_HUB_ADAPTER_SECRET`; tenant scope resolved from the signed envelope and
  re-verified against ARMA `orgId` + `by_org_user` membership/role.
- Dev endpoint: `https://striped-lemur-561.convex.site/api/hub/adapter`.
- Failure behavior: fail closed — 401 bad signature, 400 envelope violation,
  403 tenant/role denial, 404 unknown operation, 409 replay, 503 kill switch off.
  Never falls back to an unauthenticated path.

### 4.2 ARMA Cannabis System

- Repo `thefsts/arma-cannabis-security-logistics`; branch
  `integrate/cannabis-phase2-standalone` @ `4030831`; draft PR #2 (DO NOT MERGE).
- Dev Convex `gregarious-seahorse-139`; prod `proficient-marmot-12`;
  domain `armacannabis.com`; Vercel `arma-cannabis-system`; Clerk dev
  `firm-muskox-5407`.
- Registry: to compliance-core **`declared`**, to api-hub **`declared`**,
  to ai-hub / qualivanta / regivanta `missing-software-functionality`,
  to lawshield `owner-approval-required`.
- Reusable existing code (the most mature of the six):
  - `convex/cannabisTraceability/apiHub.ts` (414 lines):
    `API_HUB_CONTRACT_VERSION = "operon.cannabis-api-hub.v1"`,
    `API_HUB_ENVELOPE_VERSION = "operon.traceability-api-hub-envelope.v1"`,
    `apiHubSigningSecret()`, `buildApiHubEnvelope()`, `signApiHubEnvelope()`,
    `buildSignedApiHubEnvelope()`, `recordQuotaState`, `getQuotaState`,
    `recordCostEvent`, `attachApiHubRequest`, `listCostEvents`, `getApiHubStatus`,
    `getApiHubContract`, `auditOutboundEnvelope`.
  - `packages/shared/src/contracts/{apiHub,complianceCore,alertArma}.ts`
    (111 / 54 / 195 lines).
  - `apps/web-cannabis/src/integrations/{apiHubClient,complianceCoreClient,alertArmaClient}.ts`
    — browser stubs that throw `IntegrationNotImplementedError`; correct by design
    (the browser must never hold machine credentials).
  - `convex/http.ts` (25 lines) — only `GET /healthz`.
  - Cannabis↔Sentinel transport already verified live in C2-P0-02 (20/20 Cannabis,
    9/9 Sentinel). **Do not touch it.**
- Minimum adapter:
  1. **outbound transport only** — a Convex action that POSTs the already-built
     signed envelope to a configured API Hub base URL, gated on env presence plus
     a kill switch. Everything else (envelope, signing, quota, cost, audit)
     already exists. This is the single missing piece for the `declared`
     API Hub connection.
  2. inbound `POST /api/hub/adapter` on the same `convex/http.ts`, reusing the
     same HMAC pattern, for AI Hub → Cannabis.
- Operations requiring centralized services: `traceability.evidence.export`
  (compliance-core), `batch.custody.read` (api-hub). Incident exchange with
  Sentinel is already implemented and is out of scope.
- Credentials / tenant ownership: `ARMA_API_HUB_CANNABIS_DECISION_URL` and
  `VITE_COMPLIANCE_CORE_BASE_URL` are **not set** — setting them would activate
  outbound, which requires owner approval. Per-product credentials and tenant
  ownership preserved (Cannabis orgId).
- Dev endpoint: `https://gregarious-seahorse-139.convex.site/api/hub/adapter`.
- Failure behavior: outbound disabled while env unset (current state). When set,
  fail closed and never block local operations — Cannabis must remain
  independently operational when Sentinel or shared services are unavailable
  (demonstrated in C2-P0-02).

### 4.3 OPERON CRM

- Repo `thefsts/operon-crm`; branch `security/portal-token-hashing-dec2026`
  @ `76abff4`; PR #140 (unmerged, all 8 CI jobs green).
- Dev Convex `nautical-buffalo-821`; prod `groovy-mouse-304`.
- Registry: **5 connections, all `missing-software-functionality`**.
- Reusable existing code:
  - `crm-platform/apps/convex/convex/http.ts` (1,297 lines, 26 `httpAction`s) —
    inbound webhooks and portal only; **no service-to-service API surface**.
  - `convex/apiTokens.ts` — token issuance, revocation, audit (`entityType: "apiToken"`).
  - `convex/lib/portalTokens.ts` — hashed-token lookup pattern (typed in C2-P0-03).
  - `requireOrgMembership` — org membership revalidation primitive.
  - Dev Clerk `convex` JWT template already exists and is reused — do not recreate.
- Minimum adapter: `convex/hubAdapter.ts` + `POST /api/hub/adapter` in the existing
  `http.ts`; HMAC machine identity; envelope validation; org revalidation via
  existing `requireOrgMembership`.
- Operations: `crm.contact.summary.read` (api-hub), `evidence.record`
  (compliance-core), `assist.request` (ai-hub). Max 3.
- Credentials / tenant ownership: new dev-only `OPERON_HUB_ADAPTER_SECRET`;
  tenant = `orgId`.
- Dev endpoint: `https://nautical-buffalo-821.convex.site/api/hub/adapter`.
- Failure behavior: fail closed; 503 when kill switch off.
- Regression requirement: the 19 authenticated portal verification tests and the
  portal-token hashing repairs must remain untouched and green.

### 4.4 PATCHES

- Repo `thefsts/PATCHES`; `main` @ `f56b298` (clean); dev Convex
  `combative-peacock-959`; Vercel `patches-system`.
- Registry: **one** entry — `patches-to-arma-api-hub`:
  `status: configured-pending-endpoint`, `direction: outbound`,
  `auth: arma-partner-client-credentials`,
  `tenantIsolation: partnerClientId + tenantId`,
  `contractSource: arma-api-hub/contracts/products/patches.compliance-signals.register.json`.
  **TAYA and SERVEXA have no connection entries at all.**
- Reusable existing code (the strongest auth stack of the six):
  - `convex/partner/{boundary,gateway,operations,router,store}.ts` — 3,329 lines
    total. A complete fail-closed pipeline: kill switch → route resolution →
    version negotiation → body limit + sha256 → credential → HMAC signature
    (±5 min skew) → client identity → nonce burn → dispatch → **signed receipt**
    with a distinct receipt secret. Plus scopes, entitlements, token-bucket rate
    limiting and audit.
  - `packages/arma-sdk/src/index.ts` (135 lines) — pure contract constants
    (`PARTNER_API_VERSION`, `PARTNER_API_ROUTES`, `HEADERS`, `ARMA_SCOPES`) with a
    drift test (`tests/partner/sdk_drift.test.mjs`).
  - `convex/http.ts` (291 lines, 14 `httpAction`s) exposing `/api/partner/v1/*`.
  - `arma-api-hub/contracts/products/patches.compliance-signals.register.json` —
    serviceId `svc-patches-compliance-signals`, capabilities
    `evidence.metadata.write` (CONFIDENTIAL, requiresApproval) and
    `telemetry.write` (INTERNAL).
- **Registry correction to submit to Chat 1:** the entry is labelled `direction:
  outbound`, but the implemented surface is **inbound** (ARMA is the client
  calling PATCHES' `/api/partner/v1/*`). PATCHES has **no outbound API Hub
  client** — a repository-wide search for `api-hub|API_HUB|compliance-signals`
  in PATCHES returns zero hits. The `compliance-signals.register.json` file is a
  **service-registration descriptor only**, with no transport behind it. The
  registry entry's direction/semantics should be corrected to reflect this.
- Minimum adapter:
  1. **inbound**: add `/api/hub/adapter` mapped onto the **existing**
     `handlePartnerRequest` pipeline (new route + scope) rather than building a
     second authentication stack. The envelope adapter is a thin translation
     layer over an auth pipeline that already satisfies every property the
     product-adapter contract requires.
  2. **outbound**: a small client that submits compliance signals using the
     descriptor's serviceId/capabilities and `arma-partner-client-credentials`.
     **Blocked on Chat 1's `/v1/operations` endpoint.**
- Operations: `compliance.signal.register` (`evidence.metadata.write`,
  `telemetry.write`) — already declared. Inbound entitlement/activation reads
  already exist; do not duplicate them.
- Credentials / tenant ownership: `ARMA_PARTNER_CLIENT_ID` and
  `ARMA_PARTNER_CLIENT_SECRET` are **already set** in `patches-system`.
  `NEXT_PUBLIC_SITE_URL` and `EXPO_PUBLIC_CONVEX_URL` are empty (registry
  evidence). Tenant = `partnerClientId + tenantId`.
- Dev endpoint: `https://combative-peacock-959.convex.site/api/hub/adapter`.
- Failure behavior: fail closed; the existing partner-API kill switch is reused.
- Do not modify: product tiers, pricing, family functionality, add-ons, paid beta.

### 4.5 TAYA

- Repo `thefsts/TAYA`; `main` @ `9f86e01` (clean); dev Convex `clean-marlin-94`;
  Vercel `taya-system`.
- Registry: **no connection entries at all** — a registry gap to report to Chat 1
  (the product is not even listed as `missing-software-functionality`).
- Reusable existing code:
  - `convex/http.ts` (1,321 lines, 51 `httpAction`s) — public content API,
    `/api/payment/webhook`, `/api/square/webhook`, `/api/admin/config-status`,
    and the one-way `/api/bridge/{content,draft,verify,click}` content bridge
    (slug-scoped tenant isolation; never accepts a client-supplied siteId).
  - `convex/automation.ts` — generic outbound HTTPS `post_webhook` action
    (requires `https://`), user-configured, **not** hub-signed; not reusable as
    a hub client without a signing layer.
  - `convex/health.ts`, `convex/healthScans.ts`.
- Minimum adapter: inbound `POST /api/hub/adapter` (new) with HMAC machine
  identity. No outbound hub client exists.
- Operations: `site.publish.status.read` (api-hub), `evidence.record`
  (compliance-core). Max 2.
- Credentials / tenant ownership: new dev-only `TAYA_HUB_ADAPTER_SECRET`;
  tenant = site/agency id resolved server-side by slug, never client-supplied.
- Dev endpoint: `https://clean-marlin-94.convex.site/api/hub/adapter`.
- Failure behavior: fail closed. Do not modify website content or pricing.

### 4.6 SERVEXA

- Repo `thefsts/PortalServexa`; `main` @ `fbe21ca` (clean); dev Convex
  `wooden-eel-922`; Vercel `portal-servexa-system`.
- Registry: **no connection entries at all** — registry gap.
- Existing code: `convex/` has 15 modules (appointments, audit, cases, clients,
  dashboard, documents, forms, memberships, messages, moduleFlags, notifications,
  tasks, tenants, lib, auth.config) — **there is no `convex/http.ts` at all**.
  Good tenant primitives exist: `convex/tenants.ts`, `convex/memberships.ts`,
  `convex/audit.ts`.
- Minimum adapter: this product needs a **first HTTP surface** —
  `convex/http.ts` (new) plus `convex/hubAdapter.ts`. Slightly larger than the
  others because no HTTP layer exists today.
- Operations: `admin.audit.read` (api-hub), `evidence.record` (compliance-core).
  Max 2.
- Credentials / tenant ownership: new dev-only `SERVEXA_HUB_ADAPTER_SECRET`;
  tenant = `tenantId` from `convex/tenants.ts`.
- Dev endpoint: `https://wooden-eel-922.convex.site/api/hub/adapter`.
- Failure behavior: fail closed. Internal administration functions must be
  unaffected.

## 5. Reusable-implementation inventory (do not rebuild)

| Reusable asset | Location | Reused by |
| --- | --- | --- |
| HMAC machine-identity HTTP endpoint pattern (canonical request, nonce, replay, timing-safe compare, non-secret responses) | `thefsts-arma-system-360-platform/convex/alert/cannabisTransport.ts` + `cannabisTransportProvisioningHttp.ts` | ARMA 360 adapter kernel; template for the other five |
| Signed service-request envelope builder (`buildSignedServiceRequest`) | `arma-api-hub/packages/sdk/src/index.ts` | reference contract for Direction B |
| Signed envelope + quota + cost + audit for the API Hub | `arma-cannabis-security-logistics/convex/cannabisTraceability/apiHub.ts` | Cannabis outbound (transport only is missing) |
| Fail-closed signed partner pipeline (kill switch, version, HMAC, nonce, idempotency, signed receipts, scopes, rate limit) | `PATCHES/convex/partner/*.ts` | PATCHES adapter (map onto it, do not duplicate) |
| Contract constants + drift test | `PATCHES/packages/arma-sdk/src/index.ts` | PATCHES adapter |
| Org membership / role revalidation | ARMA 360 `by_org_user` + `canAssignRole`; OPERON `requireOrgMembership` | ARMA 360, OPERON adapters |
| Hashed-token lookup | OPERON `convex/lib/portalTokens.ts` | OPERON adapter (read-only reuse) |
| Tenant primitives | SERVEXA `convex/tenants.ts`, `convex/memberships.ts`, `convex/audit.ts` | SERVEXA adapter |
| AI Hub adapter contract + validators | `fsts-ai-hub/packages/contracts/src/connectors.ts`, `connectors/systems/src/index.ts` | all six (consumer side, Chat 1 owned) |

## 6. Bounded implementation scope submitted for authorization

**Work package `C2-B011-HUB-ADAPTER-01`** — six items, one template, no new
infrastructure, no new third-party dependencies, no production activation, no
new repositories, no cross-repo shared package (the six products are separate
repos; the kernel is a reviewed file copied per repo, not a new gateway).

| # | Item | Repo / branch | Estimate |
| --- | --- | --- | --- |
| A | Adapter kernel: envelope validation (`ProductAdapterRequest`/`Response`), HMAC machine-identity verification, replay/nonce, kill switch, audit row, response builder — derived from the ARMA 360 cannabisTransport pattern | template, copied into each product repo | 1.0 day |
| B | ARMA 360: `convex/hubAdapter.ts` + `POST /api/hub/adapter` reusing cannabisTransport helpers | `thefsts-arma-system-360-platform` | 1.0 day |
| C | Cannabis: outbound transport action for the **existing** signed envelope (env-gated, disabled by default) + inbound `POST /api/hub/adapter` | `thefsts/arma-cannabis-security-logistics` | 1.0 day |
| D | OPERON: `convex/hubAdapter.ts` + `POST /api/hub/adapter` in existing `http.ts` | `thefsts/operon-crm` | 1.0 day |
| E | PATCHES: `/api/hub/adapter` mapped onto the existing `handlePartnerRequest` pipeline (new route + scope); outbound signal client **deferred until Chat 1 ships `/v1/operations`** | `thefsts/PATCHES` | 1.0 day |
| F | TAYA: `POST /api/hub/adapter`; SERVEXA: new `convex/http.ts` + `convex/hubAdapter.ts` | `thefsts/TAYA`, `thefsts/PortalServexa` | 1.5 days |
| | **Total** | | **≈ 6.5 engineering days** |

Per item, the deliverable is: the adapter module, one `http.route`, a unit test
file, a contract test that validates the response against
`ProductAdapterResponseSchema`, a kill-switch test, a cross-tenant denial test,
and a documented dev endpoint. Nothing is deployed to production. Nothing is
merged without owner approval.

## 7. Explicitly out of scope

- Building `/v1/operations` on the API Hub or `/v1/policies/applicable` on
  Compliance Core (Chat 1).
- The QUALIVANTA connector and certification enforcement at AI Hub promotion
  (Chat 1; `QUALIVANTA.md` states neither is implemented).
- Any AI Hub connector change (Chat 1 owns the hub side).
- Enabling outbound hub endpoints, setting `ARMA_API_HUB_CANNABIS_DECISION_URL`
  or `VITE_COMPLIANCE_CORE_BASE_URL`, or any production activation.
- Live regulatory services (remain disabled).
- The Law Shield boundary — `cannabis-to-lawshield` stays
  `owner-approval-required`; no partner records read, no partner auth or
  database modified.
- Any change to product functionality, pricing, tiers, add-ons, paid beta, or
  website content.
- The proposed Universal Communication Engine.
- Rebuilding anything already verified in C2-P0-01 through C2-P0-04.

## 8. Dependencies on Chat 1 (blocking, not Chat 2 work)

1. **`/v1/operations` on the API Hub does not exist.** `arma-api-hub/apps/api/src/app.ts`
   registers only `GET /healthz`, `GET /readyz`, `POST /v1/validate`. Every
   Direction-B client (Cannabis outbound, PATCHES signal registration) is
   blocked on it.
2. **`/v1/policies/applicable` on Compliance Core** (`COMPLIANCE-HUB.md` §8).
3. **QUALIVANTA connector + promotion-time certification enforcement**
   (`QUALIVANTA.md` §"Current status").
4. **Registry corrections requested from Chat 1:**
   - add connection entries for **TAYA** and **SERVEXA** (currently absent);
   - correct `patches-to-arma-api-hub`: the implemented surface is inbound
     partner API v1; the outbound compliance-signal capability is a descriptor
     with no transport;
   - confirm handoff item **H-029-03** (hub readiness matrix for all six
     products), still OPEN.
5. Registry entries for any dev machine secrets created under this scope
   (supplied by Chat 2 after authorization).

## 9. Acceptance tests (per product adapter)

**Contract / envelope**
- valid `ProductAdapterRequest` → `ProductAdapterResponse` that parses under
  `ProductAdapterResponseSchema`;
- `requiresProductRevalidation` present and true by default;
- malformed envelope → 400, no dispatch, no partial write;
- unknown `operation` → 404, allowlist enforced server-side.

**Authentication**
- valid HMAC machine signature → accepted;
- missing / malformed / wrong-key signature → 401;
- signature outside `SIGNATURE_MAX_SKEW_MS` → 401;
- replayed nonce → 409;
- same `idempotencyKey` + same request hash → idempotent replay, not a second write;
- browser session / Clerk user token / anonymous Convex client → rejected
  (machine identity only).

**Tenant and role isolation**
- `tenantId`/`organizationId` in the envelope not matching the resolved product
  org → 403;
- actor not a member of that org → 403;
- actor lacking the required role → 403;
- cross-tenant read attempt → 403 and an audit row.

**Failure behavior**
- kill switch off → 503, no dispatch;
- hub unreachable → product local operations unaffected (Cannabis: independently
  operational);
- adapter error never leaks secrets, tokens or payload content in the response.

**Regression**
- ARMA 360: 181 devsecops tests + 58 chat2 regression tests still pass;
- Cannabis: 20/20 live + 9/9 Sentinel interop still pass; Sentinel transport
  untouched;
- OPERON: 19 authenticated portal tests + CI parity gate still green;
- PATCHES: existing partner tests + `sdk_drift.test.mjs` still pass;
- TAYA: `/api/bridge/*` slug isolation unchanged;
- SERVEXA: internal administration functions unchanged.

## 10. Owner decisions requested

1. **Authorize work package `C2-B011-HUB-ADAPTER-01`** (≈6.5 engineering days,
   six product repos, dev only, no production activation).
2. **Authorize creation of one dev-only machine secret per product**
   (`ARMA_HUB_ADAPTER_SECRET`, `OPERON_HUB_ADAPTER_SECRET`,
   `TAYA_HUB_ADAPTER_SECRET`, `SERVEXA_HUB_ADAPTER_SECRET`; Cannabis and PATCHES
   reuse existing credential material where possible). No credential has been
   created.
3. **Decide Cannabis outbound activation** — setting
   `ARMA_API_HUB_CANNABIS_DECISION_URL` / `VITE_COMPLIANCE_CORE_BASE_URL` would
   activate outbound traffic. Not set; requires separate approval.
4. **Approve the registry corrections** listed in §8.4 for submission to Chat 1.
5. **Confirm H-029-03** with Chat 1 before any adapter is pointed at a live hub.

## 11. Classification

| Dimension | Status |
| --- | --- |
| Standalone development configuration | complete for all six (C2-P0-01…04) |
| Centralized hub adapter — software | **missing for all six**; scope submitted, not authorized |
| Integration readiness | blocked on Chat 1 `/v1/operations` + `/v1/policies/applicable` + registry corrections |
| Production readiness | not claimed |

No configuration is reported as complete where the software does not exist.
