# Batch 011 — Centralized Integration Architecture Handoff (Chat 1 → Chat 2)

**Owner identity:** `thefsts <amorebey@gmail.com>`
**Date:** 2027-01-02
**From:** Chat 1 — FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA, centralized
service contracts, shared provider configuration, authoritative environment/integration registries
**To:** Chat 2 — ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES DEFENCE, TAYA, SERVEXA
**Authority:** Batch 011 C1-P0-10; Batch 010 Addendum 029 H-029-03 (readiness matrix); Addendum 029A
**Status:** Handoff only. No connection is applied, verified or operational. No kill switch released,
no outbound delivery enabled, no paid model execution enabled, no production deployment activated.

This document is the single per-product integration handoff from Chat 1 to Chat 2. It states, for
each portfolio product, exactly what the centralized hubs already provide, what the product must do
to consume them, what is genuinely missing software rather than a configuration gap, and the one
minimal integration-only implementation scope proposed for owner approval. It is deliberately
narrow: it does **not** ask any product to connect to every hub, and it does **not** authorise any
activation. Nothing here overrides the standing restrictions in Batch 011 §5.

---

## 1. What the centralized layer actually provides today (verified)

The centralized layer is real but **not reachable over the network yet**. Chat 1 verified on
2027-01-02 that:

- **FSTS Compliance Core** — dev `dusty-kookabura-339` (projectId 3046274). Bootstrapped
  2026-12-30 16:58:52 UTC (owner principal `fsts-owner-curtis-weems` holds `FSTS_OWNER_ADMIN` on
  tenant `fsts-internal`; synthetic probe tenant `probe-synthetic-f782270c` suspended and
  preserved). Tables: `tenants`, `products`, `productInstances`, `environments`, `principals`,
  `serviceIdentities`, `memberships`, `roleAssignments`, `auditEvents`, `evidenceRecords`. Service
  dispatch is a **Convex-internal** governed contract (`serviceDispatch` → `service.ts` → `api.ts`)
  authenticated by a signed request envelope and a server-side service actor. Production
  `precious-impala-394` exists but has never been deployed.
- **FSTS API Hub** — dev `merry-mockingbird-631` (projectId 3046278), deployed from `d22eda9`
  (2027-01-02 01:22 UTC). All control-plane functions are `internalMutation` / `internalQuery`.
  The Fastify app in `apps/api/src/app.ts` exposes `GET /healthz`, `GET /readyz` and
  `POST /v1/validate`, but **there is no deployable HTTP ingress**: the Convex host returns 404 for
  `/v1/validate` because the repo has no `convex/http.ts` and no `convex/auth.config.ts`
  (ADR-0005 intentionally omits the latter in Phase 0). Both product kill switches are engaged.
- **FSTS AI Hub** — dev `standing-dotterel-776` (projectId 3045957), deployed from `8a2f3d3`.
  `apiHubBaseUrl` is `https://merry-mockingbird-631.convex.cloud`; `API_HUB_OUTBOUND_DELIVERY_ENABLED`
  is `false`; paid model execution is disabled; `approvedProviders` is empty and providers are
  fail-closed; one connected system (FSTS Core) and one `ecdsa-p256` service identity exist. The
  reported "6/6 AI Hub → API Hub tests" were **local** signature/contract validation against a
  synthetic test secret, not a deployed exchange.
- **QUALIVANTA** — dev `optimistic-caiman-593` (projectId 2890657), prod `helpful-woodpecker-132`
  never deployed. Dev Clerk issuer `premium-alien-8453`. Service identity
  `svc-qualivanta-release-assurance` scoped to `fsts-internal` / `DEVELOPMENT`, kill switch engaged.
- **REGIVANTA** — dev `vivid-pony-158` (projectId 2873550), prod `perfect-ferret-465` never
  deployed. Dev Clerk issuer `vast-bluejay-5262`. Service identity
  `svc-regivanta-production-assurance` scoped to `fsts-internal` / `DEVELOPMENT`, kill switch
  engaged. Residual B6: the Vercel `regivanta-system` project still carries a single
  `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` scoped to `["production","preview"]`, so preview is not yet
  isolated from production.

The consequence for Chat 2 is important and must not be overstated: **no product can perform a live
hub exchange today**, because the API Hub has no network ingress and the AI Hub has outbound delivery
disabled. Integration readiness is therefore **low** and production readiness is **0%**. Any product
status of `declared` means exactly that — a contract surface exists and fails closed — and never
means applied, verified or operational.

---

## 2. Approved contract versions and where the contract code lives

Chat 2 must consume the existing versioned contracts; no new contract should be invented and no
duplicate gateway should be created.

| Surface                          | Contract package (Chat 1-owned)                                                                                  | Version marker                         | Documentation                                                                     |
| -------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------------------------- |
| API Hub request/response         | `fsts-ai-hub/packages/contracts/src/api-hub.ts`, `signed-request.ts`, `canonical.ts`, `service-auth.ts`          | `v1` (`ContractVersionSchema`)         | `docs/integrations/API-HUB.md`, `API-HUB-GOVERNED-INGRESS-AND-RECEIPT.md`         |
| Compliance Core service contract | `packages/contracts/src/compliance-hub.ts`, `service-auth.ts`                                                    | `v1`                                   | `docs/integrations/COMPLIANCE-HUB.md`, `COMPLIANCE-CORE-CONTRACT-CONFIRMATION.md` |
| AI Hub product adapter           | `packages/contracts/src/connectors.ts`, `execution.ts`, `execution-authorization.ts`, `approvals.ts`, `audit.ts` | `v1` (`EXECUTION_CONTRACT_VERSION`)    | `docs/integrations/PRODUCT-ADAPTER.md`                                            |
| QUALIVANTA assurance             | `packages/contracts/src/qa-certification.ts`, `qa-operations.ts`, `qa-regulatory-audit.ts`                       | `v1`                                   | `docs/integrations/QUALIVANTA.md`                                                 |
| REGIVANTA regulatory             | `packages/contracts/src/regulatory-handoff.ts`                                                                   | `v1`                                   | `docs/integrations/REGIVANTA.md`                                                  |
| Cost handoff                     | `packages/contracts/src/cost-handoff.ts`                                                                         | `v1` (`COST_HANDOFF_CONTRACT_VERSION`) | `docs/integrations/COMPATIBILITY-MATRIX.md`                                       |

Connector implementations that the AI Hub consumes are in `fsts-ai-hub/connectors/{api-hub,
compliance-hub,qualivanta,regivanta,systems}/src`. Product systems connect **through product-side
adapters** consumed by `connectors/systems`; they never receive unrestricted direct access to
internal Hub services. The adapter request envelope carries contract version and adapter contract
version, tenant, organization, environment, connected system, product-side actor identity, AI
identity, operation and payload, correlation ID, idempotency key and request timestamp. The response
carries contract version, correlation ID, outcome (`success`, `error`, `denied`, `pending_approval`),
payload, error code, a `requiresProductRevalidation` flag (defaults to true) and completion
timestamp. **Product systems must revalidate before applying an action**; the AI Hub never assumes a
product applied an action without revalidation.

---

## 3. Service identity provisioning (Chat 1-owned, no duplicate identity)

Every product that consumes a hub needs a governed service identity in the Compliance Core, created
through the **existing** provisioning mechanism (Addendum 030 `provisionServiceIdentity` /
`provisionServiceMembership`). Chat 1 provisions it; Chat 2 supplies the product's requested
capabilities and tenant scope. Rules:

- One service identity per product per environment. **No duplicate identity** may be created by a
  product or by Chat 2 directly in the Core database.
- Identity is least-privilege: `roles: ["service"]`, `global: false`, explicit `serviceIds`,
  explicit capability list, `tenantIds` and `environments` restricted to the approved scope.
- The development tenant for internal products is `fsts-internal` (owner-approved, Addendum 033A).
  Development environment is `DEVELOPMENT`. Production scope is **not** approved for any product and
  must not be requested implicitly.
- Provisioning and any later scope change must go through the governed mutations
  (`principalAuthorizations:update`, `services:setAuthorizedTenantIds`), which write an audit row
  with `changedFields` and `reason`. Direct database edits are prohibited.
- Credential references, never raw secrets, are stored in deployment environment variables. The
  convention is `FSTS_<SYSTEM>_<SURFACE>_CREDENTIAL_REF` (e.g. `FSTS_ARMA360_API_HUB_CREDENTIAL_REF`)
  pointing at a secret held in the approved secret store; the secret itself is never committed,
  printed or copied into a product repository.

---

## 4. Per-product handoff

Each product below lists its repository, development deployment, development Clerk instance, the
hub surfaces it actually needs, its current status, and what Chat 2 must do. Status vocabulary is
Chat 1's, consistent with H-029-02: `declared` (contract surface exists, fails closed, endpoint not
configured), `missing-software-functionality` (no adapter or contract code exists),
`owner-approval-required`, `configured-pending-endpoint`.

### 4.1 ARMA System 360

- **Repository:** `thefsts/thefsts-arma-system-360-platform`
- **Dev deployment:** `striped-lemur-561` (projectId 1799071) · **Dev Clerk:** `prepared-molly-42`
- **Production Clerk:** issuer `https://clerk.arma360systems.com`, domain `arma360systems.com`
  verified. Note: ARMA production targets still bind a `pk_test_` publishable key — a Chat 2
  dashboard defect that must be corrected before any production work.
- **Authorization repair candidate:** `7a244c4` (`security/p0-01-arma-authz-repair-dec2026`).
- **Hub surfaces needed:** Compliance Core (tenant/principal/audit/evidence for ARMA security
  operations) and API Hub (governed outbound requests). AI Hub is **not** required for ARMA 360 at
  this stage.
- **Current status:** **no Compliance Core / API Hub / AI Hub adapter exists.** The only cross-system
  transport present is Cannabis-to-Sentinel (`convex/alert/cannabisTransport*.ts`,
  `convex/security/cannabisFacilitySecurity.ts`), which is product-internal and out of scope for the
  hubs.
- **Chat 2 action:** none required for activation. ARMA 360 is a candidate for the minimal
  integration-only scope in §6 if the owner approves a Compliance Core adapter; until then it stays
  standalone.

### 4.2 ARMA Cannabis System

- **Repository:** `thefsts/arma-cannabis-security-logistics`
- **Standalone integration commit:** `4030831` (`integrate/cannabis-phase2-standalone`)
- **Dev deployment:** `gregarious-seahorse-139` (projectId 3096074, `dev/standalone`) · **Dev Clerk:**
  `firm-muskox-5407`
- **Hub surfaces needed:** API Hub and Compliance Core (declared); QUALIVANTA and REGIVANTA for
  compliance assurance of the Cannabis integration (owner-approved direction, Addendum 029A item 8).
- **Current status (confirmed by Chat 1, H-029-02):**

  | Connection                                | Status                                |
  | ----------------------------------------- | ------------------------------------- |
  | `arma-cannabis-system-to-api-hub`         | `declared`                            |
  | `arma-cannabis-system-to-compliance-core` | `declared`                            |
  | `arma-cannabis-system-to-ai-hub`          | `missing-software-functionality`      |
  | `arma-cannabis-system-to-qualivanta`      | `missing-software-functionality`      |
  | `arma-cannabis-system-to-regivanta`       | `missing-software-functionality`      |
  | `cannabis-to-lawshield`                   | `owner-approval-required` (preserved) |

  Only `declared` is true in each verification block. Product-side contract surfaces exist
  (`packages/shared/src/contracts/{apiHub,complianceCore,alertArma}.ts`,
  `convex/cannabisTraceability/apiHub.ts` with `API_HUB_CONTRACT_VERSION = "operon.cannabis-api-hub.v1"`),
  and they fail closed with the endpoint not configured.

- **Chat 2 action:** keep the declared surfaces fail-closed. QUALIVANTA / REGIVANTA development
  verification against `gregarious-seahorse-139` and `firm-muskox-5407` (H-029-04) is **pending a
  Chat 1-owned service** — it cannot run until the API Hub ingress (§6.1) and the QUALIVANTA /
  REGIVANTA service provisioning (§6.3) exist and the owner approves a controlled dev exchange.
- **Cannabis is an independent commercial system** with ARMA Sentinel interoperability; it must not
  be merged into ARMA 360 and must not share ARMA 360 credentials.

### 4.3 OPERON CRM

- **Repository:** `thefsts/operon-crm` · **Commit:** `6e29b3f`
  (`security/portal-token-hashing-dec2026`)
- **Dev deployment:** `nautical-buffalo-821` (projectId 1818848) · **Dev Clerk:**
  `possible-tadpole-35`
- **Dev Clerk JWT template:** `convex` (`jtmp_3OJEgcd7Hw0WBe6W7A6fKPVvnjh`, claim `{"aud":"convex"}`,
  60 s lifetime, RS256, allowed clock skew 5) — development only, recorded in the registry (H-029-05).
- **Hub surfaces needed:** Compliance Core and API Hub, once OPERON needs governed outbound actions.
- **Current status:** **no hub adapter or contract code.** PATCHES-style `configured-pending-endpoint`
  does not apply here; OPERON has no manifest entry yet.
- **Chat 2 action:** none for activation. Candidate for §6.2 if the owner approves an adapter.
- **Dev artifacts:** synthetic dev Clerk users `user_3OJEg7V1ojy0sHNVf4h4TqiPEzI` and
  `user_3OJEsZp1DCzgNyCVhSHR2UYBZmk` (inactive), dev organizations `Chat2 Operon Verify Org` and
  `Chat2 Operon Tenant B`, two clients and two `client.created` audit rows. Informational only.

### 4.4 PATCHES DEFENCE

- **Repository:** `thefsts/patches-defence` · **Dev deployment:** `combative-peacock-959`
  (projectId 2888066)
- **Current status:** no hub adapter or contract code found. PATCHES keeps its existing
  `configured-pending-endpoint` API Hub manifest status; nothing was upgraded.
- **Chat 2 action:** none. Not in the minimal scope; revisit only if the owner prioritises it.

### 4.5 FSTS TAYA

- **Repository:** `thefsts/taya` · **Dev deployment:** `clean-marlin-94` (projectId 2527710)
- **Current status:** no hub adapter or contract code found.
- **Chat 2 action:** none. Not in the minimal scope.

### 4.6 FSTS SERVEXA

- **Repository:** `thefsts/servexa` · **Dev deployment:** `wooden-eel-922` (projectId 2866614)
- **Current status:** no hub adapter or contract code found.
- **Chat 2 action:** none. Not in the minimal scope.

### 4.7 Summary matrix (H-029-03 confirmed)

| Product              | Compliance Core adapter | API Hub adapter             | AI Hub surface                 | QUALIVANTA                     | REGIVANTA                      |
| -------------------- | ----------------------- | --------------------------- | ------------------------------ | ------------------------------ | ------------------------------ |
| ARMA System 360      | none                    | none                        | none                           | none                           | none                           |
| ARMA Cannabis System | declared                | declared                    | missing-software-functionality | missing-software-functionality | missing-software-functionality |
| OPERON CRM           | none                    | none                        | none                           | none                           | none                           |
| PATCHES DEFENCE      | none                    | configured-pending-endpoint | none                           | none                           | none                           |
| FSTS TAYA            | none                    | none                        | none                           | none                           | none                           |
| FSTS SERVEXA         | none                    | none                        | none                           | none                           | none                           |

**Five of six Chat 2 products have no hub adapter, and no product has an AI Hub surface.** This is a
software gap, not a configuration gap, and must be planned and estimated as new development.

---

## 5. Tenant, environment and credential-reference boundaries

- **Tenant:** every product operates inside its own tenant boundary. Internal products use
  `fsts-internal` for development only; partner/client systems (e.g. Law Shield, PlayRaise) receive
  independent tenant boundaries and are never folded into `fsts-internal`.
- **Environment:** development only. No product has an approved production scope; production
  deployments (Core `precious-impala-394`, QUALIVANTA `helpful-woodpecker-132`, REGIVANTA
  `perfect-ferret-465`, and all Chat 2 production deployments) remain undeployed or unactivated.
- **Credential references:** `FSTS_<SYSTEM>_<SURFACE>_CREDENTIAL_REF` env vars pointing to the
  approved secret store. Product repositories must never contain raw hub secrets. Chat 1 holds the
  Core/API Hub/AI Hub secrets in root-only files; Chat 2 must not request copies.
- **Clerk:** each product keeps its own Clerk instance. Dev/preview must never reuse production Clerk
  credentials (this is the REGIVANTA B6 class of defect and must not be repeated in Chat 2 products).
- **Backups:** Chat 1 owns authorized portfolio backup management. Chat 2 must not create or delete
  Convex backups; it supplies environment facts to Chat 1.
- **No shared product credential and no direct cross-system database dependency** may be introduced.

---

## 6. ONE minimal integration-only implementation scope (for owner approval)

Chat 1 proposes exactly one bounded scope. It is integration-only — no product features, no new
gateway, no production activation. Estimated at roughly 3–5 engineering days for the hub ingress
plus 1–2 days per product adapter. Nothing below is authorised until the owner approves it.

### 6.1 API Hub deployable ingress (Chat 1-owned, prerequisite for everything)

1. Commit `convex/auth.config.ts` with the approved management-console issuer (currently
   intentionally omitted per ADR-0005; this is the ADR-0005 Phase 0 → Phase 1 transition).
2. Add an authenticated admin HTTP action that verifies the caller JWT and derives the audit actor
   from the verified identity, not from a caller-supplied string (this also closes the API Hub
   audit-attribution gap found in C1-P0-03).
3. Expose `POST /v1/validate` (and `/healthz`, `/readyz`) on a deployable ingress path — either a
   Convex HTTP action or the Fastify app behind an approved host — so the AI Hub and products have a
   real endpoint instead of a 404.
4. Reconcile the stacked PRs (#24 `00c0469`, #25 `d22eda9`) without merging without approval.

### 6.2 Product-side adapters where genuinely missing

- One adapter per product the owner prioritises, starting with ARMA Cannabis System (already
  `declared`, smallest delta) and then ARMA System 360 (Compliance Core adapter).
- OPERON CRM, PATCHES DEFENCE, TAYA and SERVEXA are **not** in this scope; they are deferred until
  the owner prioritises them.
- No AI Hub surface is in scope; the AI Hub outbound path stays disabled.

### 6.3 QUALIVANTA / REGIVANTA governed service provisioning

Provision the Compliance Core service identity and product contract for QUALIVANTA and REGIVANTA
through the existing provisioning mechanism (no duplicate identity), confirm which provisioning
changes remain owner-gated, and keep both kill switches engaged until the owner approves a
controlled dev release.

### 6.4 What remains explicitly out of scope

Production activation, paid model execution, AI Hub outbound delivery, kill-switch release, R2
credential retirement, Stripe changes, partner infrastructure changes, the Universal Communication
Engine, and any product feature work.

---

## 7. Development endpoint requirements (for when §6.1 lands)

When the API Hub ingress exists, each product's development configuration must set:

- the API Hub dev base URL (`https://merry-mockingbird-631.convex.cloud` or the approved ingress
  host),
- its own credential reference env var,
- its tenant (`fsts-internal` for internal products) and environment (`DEVELOPMENT`),
- a fail-closed kill switch that defaults to engaged.

The AI Hub keeps `API_HUB_OUTBOUND_DELIVERY_ENABLED=false`, paid execution disabled and providers
fail-closed until the owner approves a separate bounded dev activation.

---

## 8. Test, verification and rollback procedure (per product, once ingress exists)

1. **Pre-state capture:** record the product's connection status, kill-switch state and credential
   reference before any change.
2. **Contract test (local):** validate the adapter against `packages/contracts` with a synthetic
   secret. This is local only and must never be reported as a deployed exchange.
3. **Controlled dev exchange:** with the owner's approval, run one synthetic exchange against the
   dev deployment, verifying tenant isolation, identity, evidence integrity, authorization,
   idempotency, replay rejection, audit attribution and failure handling.
4. **Audit verification:** confirm the Core audit row carries a verified actor identity, outcome and
   correlation ID.
5. **Rollback:** re-engage the kill switch, revert the credential reference and redeploy the prior
   commit. No database restoration and no destructive action is permitted.
6. **Reporting:** report standalone dev config, integration readiness and production readiness
   separately, with evidence and without overstating `declared` as operational.

---

## 9. What Chat 1 needs back from Chat 2

- Confirmation of the six Cannabis statuses (H-029-02) — Chat 1 has recorded them in the
  authoritative registry (§2.7).
- Confirmation of the readiness matrix (H-029-03) — Chat 1 has recorded it.
- Product-side requested capability lists and tenant scope for any product the owner prioritises for
  §6.2, so Chat 1 can provision the service identity through the governed mechanism.
- Correction of the ARMA production `pk_test_` Clerk binding (Chat 2 dashboard).
- No product-side registry evidence should be overwritten; Chat 2 supplies updates and Chat 1
  records them.

---

## 10. Standing restrictions honored

No duplicate gateway, no duplicate service identity, no shared product credential, no direct
cross-system database dependency, no production activation, no kill-switch release, no paid AI
execution, no unauthorized backup deletion, no unauthorized merge, no new spending, and no start of
the Universal Communication Engine. This handoff proposes one minimal integration-only scope and
stops at the owner-approval boundary.
