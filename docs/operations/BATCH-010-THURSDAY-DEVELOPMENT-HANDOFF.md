# Batch 010 — Thursday Development Handoff

**Workstream:** FSTS Master Configuration PM — Chat 2
**Date:** 2026-12-29
**Status:** Configuration-only. No new spending, no production activation, no duplicate infrastructure, no Resend changes, no unrelated feature development.
**Purpose:** Per-system configuration package for the development chats (Phase 1, Phase 1B, Phase 2 dependencies), prepared under Batch 010 Addendum 005.

---

## 0. How to read this document

All regular development chats remain paused until Thursday unless a specific configuration-blocking software repair is approved. This document is the configuration package each development chat receives on resume. It records, per system:

- the authoritative identifiers (GitHub repository, Vercel projects, Convex project/deployment, domains) as established by prior-batch evidence;
- what configuration is verified, what is corrected, what is still missing, and what is blocked by provider access;
- the Phase 1 / Phase 1B / Phase 2 dependencies that the development chat owns;
- the central-hub integration requirements (service identity, environment binding, credential reference, authorization scopes, endpoint configuration) that must be coordinated with Chat 1;
- the QUALIVANTA / REGIVANTA QA, release-verification, security/compliance evidence, post-release monitoring, operational-readiness and configuration-drift checklists;
- the genuine owner-only actions.

**Honesty boundary.** This session could reach only the public internet and the single repository `thefsts/fsts-ai-hub`. Every provider control plane (Vercel, Convex, Sentry, Clerk, UptimeRobot, Cloudflare) was blocked by missing credentials, and the GitHub token is scoped to `fsts-ai-hub` only. Accordingly, nothing in this document claims a provider-side change was applied this session. Identifiers and configuration gaps below are carried from prior-batch evidence and are labelled as such; the only fresh verifications are the live HTTP checks recorded in the Addendum 005 report.

**Do not invent.** Where a value is unknown (for example a missing credential reference name or an endpoint path), the entry reads `TO BE CONFIRMED` and the owner action is listed. No endpoint, scope, or price has been fabricated.

---

## 1. Common configuration package (applies to every system)

These rules are the FSTS Shared Configuration Standard (`docs/operations/SHARED-CONFIG-STANDARD.md`) and apply to every system below.

### 1.1 Service identity

Each system has a stable service identity used when it registers with the central hubs. The identity is the Convex project slug (immutable) plus the official display name. A product frontend is a separate identity from its backend.

| System | Service identity (slug) | Display name |
|---|---|---|
| ARMA System 360 | `arma-platform` | ARMA System 360 |
| OPERON CRM | `operon-crm` | FSTS OPERON CRM |
| PATCHES | `patches` | FSTS PATCHES |
| ARMA Cannabis System | `ARMA_Cannabis_System` | ARMA Cannabis System |
| TAYA | `Taya` | FSTS TAYA |
| SERVEXA | `SERVEXA` | FSTS SERVEXA |
| Law Shield (partner) | `law-shield` | Law Shield (Partner System) |

### 1.2 Environment binding pattern

- Secret variables are **references, never values**. A service that calls another service holds a credential reference name (resolved by the API Hub), never the credential itself.
- Variable names are `UPPER_SNAKE_CASE` and prefixed by the owning subsystem: `API_HUB_*`, `COMPLIANCE_HUB_*`, `MODEL_GATEWAY_*`, `CONVEX_*`, `AUTH_*`.
- `.env.example` documents names only; `.env` and variants are never tracked.
- Headless services (`fsts-ai-hub`, `arma-api-hub`, `FSTS-COMPLIANCE-CORE`) must not carry a `vercel.json`, Clerk config, or frontend entry point.
- Every Vercel project sets an `ignoreCommand` so unrelated commits do not trigger rebuilds (duplicate-deployment prevention).

### 1.3 Hub endpoint configuration (per system)

Each system that integrates with a hub declares, in its own environment and in `config/integrations.json`:

| Field | Meaning |
|---|---|
| `baseUrlEnvVar` | Name of the env var holding the hub base URL (e.g. `API_HUB_BASE_URL`) |
| `credentialRefEnvVar` | Name of the env var holding the credential reference (e.g. `API_HUB_CREDENTIAL_REF`) |
| `endpointPath` | The path the system calls on the hub |
| `contractVersion` | The contract version the system speaks |
| `auth` | The auth scheme (HMAC, signed service token, Clerk JWT) |
| `tenantIsolation` | How the system's tenant boundary is enforced on the call |

Where these are not yet declared, the connection status in `config/integrations.json` is `missing-software-functionality` or `configured-pending-endpoint`, and the development chat owns the adapter. Configuration alone cannot create a connection that has no client code.

### 1.4 Authorization scopes (proposed, pending Chat 1 registration)

The central hubs are owned by Chat 1. Chat 2 prepares the request; it does not register or modify hub resources. Proposed scopes to be confirmed with Chat 1:

| Scope | Grants |
|---|---|
| `compliance.evidence.write` | Emit compliance evidence records to FSTS Compliance Core |
| `compliance.policy.read` | Read policy/control definitions from Compliance Core |
| `apihub.invoke` | Call external providers through the API Hub |
| `aihub.route` | Request model routing and cost attribution from the AI Hub |
| `qualivanta.assurance.submit` | Submit release-assurance evidence to QUALIVANTA |
| `regivanta.cost.export` | Export cost/margin records to REGIVANTA |

No system is granted cross-system database access. Each keeps its own database, auth, tenant isolation, environments, domains, credential references, billing, retention and monitoring identity.

---

## 2. ARMA System 360

### 2.1 Authoritative identifiers (prior-batch evidence)

- **Shared backend:** Convex project `1799071`, slug `arma-platform`, production deployment `wry-starling-882` (1,112 functions). This is the preserved shared ARMA System 360 backend.
- **Vercel projects (team `fullstacksolutions`, `team_00AzAewtangFumhXtrI6kseh`):**
  - `arma-system-360-platform` (`prj_c93X5xCTKleT8WGZyslGWsQ32DSH`)
  - `arma-system-360-website` (`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`)
  - `arma-sentinel` (`prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6`)
  - `arma-command-center` (`prj_f4oNvf1wqlo9brXxjflgozijAex3`)
  - `arma-domus` (`prj_37biAdhE24eXaJePOmEcV4r7U7Hk`)
  - `arma-attorney-portal` (`prj_EDJ6lsUFcId6oKymEobSVDWmeRdj`)
  - `arma-alert` (`prj_6mfxjwmAGT8Hwq1qYZHOF7GcaRzf`)
- **Domains:** `www.arma360systems.com` (marketing site, live 200 on Vercel).

### 2.2 Configuration status

- **Verified (this session, live HTTP):** marketing site live on Vercel; pricing, add-ons, Domus, Alert, Sentinel, Law Shield, ecosystem, industries, MILAN, partners and responsible-use routes render.
- **Verified defects (this session, live HTTP):**
  - `portal.arma360systems.com` → **404 DEPLOYMENT_NOT_FOUND** (Vercel). Obsolete/broken deployment reference.
  - `app.arma360systems.com` → **404 DEPLOYMENT_NOT_FOUND** (Vercel). Obsolete/broken deployment reference.
- **Carried gaps (prior-batch evidence, not re-verified this session because Convex/Vercel access is blocked):**
  - `VITE_CONVEX_URL` on `arma-sentinel` and `arma-command-center` points at the dead `joyous-jellyfish-974`; the controlled correction to `wry-starling-882` is prepared and awaits owner approval.
  - `ARMA_TRUSTED_ISSUER` is unset on `merry-mockingbird-631` (FSTS API Hub); the authorization layer fails closed. ADR-0005 forbids inventing an issuer — owner decision.

### 2.3 Phase dependencies

- **Phase 1 (cleanup):** correct the two `DEPLOYMENT_NOT_FOUND` hostnames (restore or remove the obsolete DNS/route reference); correct `VITE_CONVEX_URL` on Sentinel and Command Center to `wry-starling-882`; confirm no duplicate Convex project remains (the duplicate `arma-360-command-center` project 3734235 was deleted by the owner in Batch 008).
- **Phase 1B (shared infrastructure):** roll the Shared Configuration Standard validator into the ARMA repositories; declare `convex.json`; confirm the shared `wry-starling-882` backend is preserved and no second ARMA backend is created.
- **Phase 2 (capability, additive):** build the product-side hub adapters (see 2.4). No contract may be broken; changes are additive only.

### 2.4 Central hub integration requirements (prepare; coordinate with Chat 1)

Connection status in `config/integrations.json` is `missing-software-functionality` for all five ARMA→hub edges: verified absence of any hub client in the ARMA repositories. Configuration cannot create these; the development chat owns the adapter.

| Hub | Service identity | Env binding (to declare) | Credential ref (to declare) | Scopes | Endpoint |
|---|---|---|---|---|---|
| FSTS Compliance Core | `arma-platform` | `COMPLIANCE_HUB_BASE_URL` | `COMPLIANCE_HUB_CREDENTIAL_REF` | `compliance.evidence.write`, `compliance.policy.read` | `TO BE CONFIRMED` |
| FSTS API Hub | `arma-platform` | `API_HUB_BASE_URL` | `API_HUB_CREDENTIAL_REF` | `apihub.invoke` | `TO BE CONFIRMED` |
| FSTS AI Hub | `arma-platform` | `AI_HUB_BASE_URL` | `AI_HUB_CREDENTIAL_REF` | `aihub.route` | `TO BE CONFIRMED` |
| QUALIVANTA | `arma-platform` | `QUALIVANTA_BASE_URL` | `QUALIVANTA_CREDENTIAL_REF` | `qualivanta.assurance.submit` | `TO BE CONFIRMED` |
| REGIVANTA | `arma-platform` | `REGIVANTA_BASE_URL` | `REGIVANTA_CREDENTIAL_REF` | `regivanta.cost.export` | `TO BE CONFIRMED` |

### 2.5 QA / release / drift checklists

- **QA testing:** confirm `wry-starling-882` responds on `/version`; confirm each of the seven Vercel projects builds with the corrected `VITE_CONVEX_URL`; confirm the two broken hostnames resolve or are removed.
- **Release verification:** confirm no second ARMA backend is created; confirm the shared backend is the single production target.
- **Configuration validation:** `scripts/validate-config.mjs` passes in each ARMA repository; `convex.json` present.
- **Security/compliance evidence:** confirm `ARMA_TRUSTED_ISSUER` decision is applied before any hub call is enabled (fail-closed).
- **Post-release monitoring:** confirm Sentry project mapping and UptimeRobot monitor for the corrected hostnames.
- **Drift detection:** alert when `VITE_CONVEX_URL` no longer equals `wry-starling-882`'s URL; alert when any hub env var is added without a matching `config/integrations.json` entry.

### 2.6 Owner-only actions

1. Supply Vercel access to correct the `portal.` / `app.` `DEPLOYMENT_NOT_FOUND` references and approve the `VITE_CONVEX_URL` correction.
2. Supply Convex access to re-verify `wry-starling-882`.
3. Decide `ARMA_TRUSTED_ISSUER`.
4. Confirm the ARMA pricing decisions in the Addendum 004 report (annual billing model; ~34 unpriced add-ons; Child Watch and Weapons Detection).

---

## 3. OPERON CRM

### 3.1 Authoritative identifiers (prior-batch evidence)

- **Convex project:** `1818848`, slug `operon-crm`, dev `nautical-buffalo-821` (1,136 functions), prod `groovy-mouse-304` (2,163 functions). Authoritative CRM databases preserved.
- **Vercel project:** `operon-crm` (`prj_bAOFwWFG4eNNCSBlt3VAvae7AHeS`), rootDirectory `crm-platform`, framework vite, node 24.x, production branch `main`, repo `operon-crm`, domains `app.operoncrm.com` and `operon-crm.vercel.app`, 5 env vars.
- **GitHub:** `thefsts/operon-crm` (private, default branch `main`).
- **GitHub Actions:** 1 secret (`CONVEX_DEPLOY_KEY`), 0 variables, 7 environments.

### 3.2 Configuration status

- **Verified (prior-batch):** authoritative CRM databases preserved; independent CRM configuration maintained; pricing source files accessible (`pricing.ts`, `approvedIndustryPricing.ts`, `businessEditionPricing.ts`, `addOnPricing.ts`).
- **Still missing:** the 10% vs 15% annual discount conflict (`pricing.ts` `ANNUAL_DISCOUNT_PERCENT=10` vs `PricingFamilySection.tsx` 0.85 and "Save 15% Annually") is unresolved pending owner confirmation. Do not select either percentage without owner confirmation.
- **Provider access:** restricted (Vercel/Convex blocked this session).

### 3.3 Phase dependencies

- **Phase 1:** confirm no obsolete Replit configuration; confirm the `crm-platform` rootDirectory and build settings; confirm `ignoreCommand` is set (currently `null` in the manifest).
- **Phase 1B:** declare hub env bindings and credential references; confirm the independent CRM database is not shared with any hub.
- **Phase 2:** build governed sales/operational integration adapters (see 3.4). Additive only.

### 3.4 Central hub integration requirements (prepare; coordinate with Chat 1)

All five OPERON→hub edges are `missing-software-functionality` (verified absence of hub clients; the only compliance matches are FFL compliance UI pages, not hub clients).

| Hub | Service identity | Env binding (to declare) | Credential ref (to declare) | Scopes | Endpoint |
|---|---|---|---|---|---|
| FSTS Compliance Core | `operon-crm` | `COMPLIANCE_HUB_BASE_URL` | `COMPLIANCE_HUB_CREDENTIAL_REF` | `compliance.evidence.write`, `compliance.policy.read` | `TO BE CONFIRMED` |
| FSTS API Hub | `operon-crm` | `API_HUB_BASE_URL` | `API_HUB_CREDENTIAL_REF` | `apihub.invoke` | `TO BE CONFIRMED` |
| FSTS AI Hub | `operon-crm` | `AI_HUB_BASE_URL` | `AI_HUB_CREDENTIAL_REF` | `aihub.route` | `TO BE CONFIRMED` |
| QUALIVANTA | `operon-crm` | `QUALIVANTA_BASE_URL` | `QUALIVANTA_CREDENTIAL_REF` | `qualivanta.assurance.submit` | `TO BE CONFIRMED` |
| REGIVANTA | `operon-crm` | `REGIVANTA_BASE_URL` | `REGIVANTA_CREDENTIAL_REF` | `regivanta.cost.export` | `TO BE CONFIRMED` |

### 3.5 QA / release / drift checklists

- **QA testing:** confirm `app.operoncrm.com` builds from `crm-platform`; confirm the 15-day free trial and discount logic match the owner-confirmed percentage once decided.
- **Release verification:** confirm no cross-system database access; confirm the CRM database is untouched by hub integration.
- **Configuration validation:** validator passes; hub env vars declared with credential references only.
- **Security/compliance evidence:** confirm tenant isolation on any hub call; confirm Clerk identity boundary unchanged.
- **Post-release monitoring:** confirm Sentry project mapping; confirm UptimeRobot monitor for `app.operoncrm.com`.
- **Drift detection:** alert on any change to `ANNUAL_DISCOUNT_PERCENT` or `COMBO_DISCOUNT_PERCENT`; alert when a hub env var is added without a manifest entry.

### 3.6 Owner-only actions

1. Confirm the annual discount percentage (10% vs 15%).
2. Supply Vercel/Convex access for provider-side verification.
3. Confirm which OPERON data may be shared with the hubs (governed sales/operational integration scope).

---

## 4. PATCHES

### 4.1 Authoritative identifiers (prior-batch evidence)

- **Convex project:** `2888066`, slug `patches`, dev `combative-peacock-959`, prod `handsome-gopher-116` (78 functions).
- **Vercel projects:** `patches-system` (`prj_KYgDSVjVQTnLfAECpS6tdrrfkPgu`, framework nextjs, node 24.x, repo `PATCHES`, domains `app.patchesdefense.com`), `patches-website` (`prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD`).
- **Domains:** `www.patchesdefense.com` (live 200), `app.patchesdefense.com` (live 200), `portal.patchesdefense.com` (404, no deployment).
- **Env vars (manifest):** includes `ARMA_PARTNER_CLIENT_ID`, `ARMA_PARTNER_CLIENT_SECRET`, Clerk keys, Convex keys, Stripe keys, Sentry keys, Supabase keys, Resend keys (Resend deferred — no changes).

### 4.2 Configuration status

- **Verified (this session, live HTTP):** retail site live; application host live; complete retail catalog recovered (see Addendum 004 report).
- **Verified (prior-batch):** `patches-system` implements `convex/partnerApi.ts` and holds `ARMA_PARTNER_CLIENT_ID`/`ARMA_PARTNER_CLIENT_SECRET`; `NEXT_PUBLIC_SITE_URL` is empty (defect to correct).
- **Still missing:** entitlement boundary between ARMA-billed PATCHES add-ons and PATCHES retail tiers (Addendum 004 §7). Duplicate-billing risk must be resolved before any Stripe catalog work.
- **Provider access:** restricted.

### 4.3 Phase dependencies

- **Phase 1:** correct empty `NEXT_PUBLIC_SITE_URL`; confirm `ignoreCommand` is set; confirm independent security and privacy configuration is preserved.
- **Phase 1B:** confirm the PATCHES→API Hub partner connection (`configured-pending-endpoint`) is completed; confirm product-specific entitlements and billing boundaries.
- **Phase 2:** governed integration with ARMA products; additive only.

### 4.4 Central hub integration requirements (prepare; coordinate with Chat 1)

| Hub | Service identity | Env binding | Credential ref | Scopes | Endpoint | Status |
|---|---|---|---|---|---|---|
| FSTS API Hub | `patches` | `ARMA_PARTNER_CLIENT_ID` / `ARMA_PARTNER_CLIENT_SECRET` (present) | partner client credentials | `apihub.invoke` | `TO BE CONFIRMED` | `configured-pending-endpoint` |

Additional hub edges (Compliance Core, AI Hub, QUALIVANTA, REGIVANTA) are not declared in the manifest for PATCHES; the development chat owns any adapter. Do not create duplicate commercial offerings for the same entitlement.

### 4.5 QA / release / drift checklists

- **QA testing:** confirm `app.patchesdefense.com` sign-in and entitlement checks; confirm the 7-day trial logic matches the recovered retail catalog.
- **Release verification:** confirm no duplicate charge path between ARMA-billed add-ons and PATCHES retail tiers.
- **Configuration validation:** validator passes; `NEXT_PUBLIC_SITE_URL` set.
- **Security/compliance evidence:** confirm Clerk identity with PATCHES credentials kept separate; confirm partner isolation via scoped entitlements.
- **Post-release monitoring:** confirm Sentry project mapping; confirm UptimeRobot monitor for `app.patchesdefense.com`.
- **Drift detection:** alert on any change to `ARMA_PARTNER_CLIENT_*`; alert on any Stripe price creation while the approval gate is closed.

### 4.6 Owner-only actions

1. Approve the entitlement boundary (ARMA-billed vs PATCHES-retail).
2. Confirm the $49.99 paid-beta current status.
3. Supply Vercel/Convex/GitHub access to the PATCHES repositories.

---

## 5. ARMA Cannabis System

### 5.1 Authoritative identifiers (prior-batch evidence)

- **Convex project:** `3096074`, slug `ARMA_Cannabis_System`, prod `proficient-marmot-12` (0 functions deployed), dev `gregarious-seahorse-139` (dev/standalone, confirmed Addendum 022A).
- **Vercel project:** `arma-cannabis-security-logistics` (`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`), 0 env vars, domain `fs-cannabis-dashboard-app.vercel.app`. Bound to repository `fstechsolutions/fs-cannabis-dashboard-app` (a different GitHub org), not to `thefsts/arma-cannabis-security-logistics`.
- **GitHub:** `thefsts/arma-cannabis-security-logistics` (private) contains only `.gitignore` and `README.md`.

### 5.2 Configuration status

- **Verified (prior-batch):** the authoritative repository is effectively empty; the Convex project has no functions; the Vercel project is bound to a different-org repository.
- **Still missing:** authoritative infrastructure, backend dependencies, pricing, and configuration are all unknown from this chat. Pricing classification: **Blocked by repository access** (not "not published").
- **Provider access:** restricted.

### 5.3 Phase dependencies

- **Phase 1:** confirm which repository is authoritative (the empty `thefsts` repo vs the `fstechsolutions` repo the Vercel project is bound to); confirm whether the Convex project is intended to hold functions.
- **Phase 1B:** confirm compliance/security/logistics integration configuration once the backend exists.
- **Phase 2:** build the compliance/security/logistics integration adapters; additive only.

### 5.4 Central hub integration requirements (prepare; coordinate with Chat 1)

All five edges are `blocked-by-access` in the manifest. No adapter can be prepared until the backend exists.

| Hub | Service identity | Env binding | Credential ref | Scopes | Endpoint |
|---|---|---|---|---|---|
| FSTS Compliance Core | `ARMA_Cannabis_System` | `COMPLIANCE_HUB_BASE_URL` | `COMPLIANCE_HUB_CREDENTIAL_REF` | `compliance.evidence.write` | `TO BE CONFIRMED` |
| FSTS API Hub | `ARMA_Cannabis_System` | `API_HUB_BASE_URL` | `API_HUB_CREDENTIAL_REF` | `apihub.invoke` | `TO BE CONFIRMED` |
| FSTS AI Hub | `ARMA_Cannabis_System` | `AI_HUB_BASE_URL` | `AI_HUB_CREDENTIAL_REF` | `aihub.route` | `TO BE CONFIRMED` |
| QUALIVANTA | `ARMA_Cannabis_System` | `QUALIVANTA_BASE_URL` | `QUALIVANTA_CREDENTIAL_REF` | `qualivanta.assurance.submit` | `TO BE CONFIRMED` |
| REGIVANTA | `ARMA_Cannabis_System` | `REGIVANTA_BASE_URL` | `REGIVANTA_CREDENTIAL_REF` | `regivanta.cost.export` | `TO BE CONFIRMED` |

### 5.5 QA / release / drift checklists

- **QA testing:** blocked until the backend exists.
- **Release verification:** confirm no pricing is invented; confirm ARMA Cannabis pricing is not confused with OPERON Cannabis CRM pricing.
- **Configuration validation:** blocked.
- **Security/compliance evidence:** confirm compliance/security/logistics evidence path once built.
- **Post-release monitoring:** confirm Sentry/UptimeRobot once a real deployment exists.
- **Drift detection:** alert on any Vercel binding to a non-authoritative repository.

### 5.6 Owner-only actions

1. Grant repository access to `thefsts/arma-cannabis-security-logistics` and confirm the authoritative repository.
2. Supply Vercel/Convex access.
3. Confirm the ARMA Cannabis pricing (Blocked by repository access).

---

## 6. TAYA

### 6.1 Authoritative identifiers (prior-batch evidence)

- **Convex project:** `2527710`, slug `Taya`, dev `clean-marlin-94` (408 functions), prod `uncommon-cobra-336` (664 functions).
- **Vercel project:** `taya-website` → `fstsclientsystem.com`.
- **GitHub:** `thefsts/TAYA` and `thefsts/TAYA-Website` (accessible in prior batches).
- **Live check (this session):** `app.fstsclientsystem.com/sign-in` → 200.

### 6.2 Configuration status

- **Verified (this session, live HTTP):** the TAYA client sign-in host is live.
- **Boundary:** internal FSTS operating purpose. Do not create unnecessary commercial billing products.
- **Provider access:** restricted.

### 6.3 Phase dependencies

- **Phase 1:** confirm the Convex binding; confirm no obsolete Replit configuration; confirm `ignoreCommand`.
- **Phase 1B:** configure applicable central provider access (internal operating purpose, no commercial billing).
- **Phase 2:** build any internal integration adapters; additive only.

### 6.4 Central hub integration requirements (prepare; coordinate with Chat 1)

TAYA is an internal operating system. Applicable central provider access is limited to the internal hubs it genuinely consumes; no commercial billing product is created. The exact hub edges are `TO BE CONFIRMED` with Chat 1 and the owner.

| Hub | Service identity | Env binding | Credential ref | Scopes | Endpoint |
|---|---|---|---|---|---|
| FSTS API Hub | `Taya` | `API_HUB_BASE_URL` | `API_HUB_CREDENTIAL_REF` | `apihub.invoke` | `TO BE CONFIRMED` |
| FSTS AI Hub | `Taya` | `AI_HUB_BASE_URL` | `AI_HUB_CREDENTIAL_REF` | `aihub.route` | `TO BE CONFIRMED` |

### 6.5 QA / release / drift checklists

- **QA testing:** confirm `fstsclientsystem.com` sign-in and dashboard load.
- **Release verification:** confirm no commercial billing product was created.
- **Configuration validation:** validator passes.
- **Security/compliance evidence:** confirm internal-only access boundary.
- **Post-release monitoring:** confirm Sentry/UptimeRobot.
- **Drift detection:** alert on any Stripe product creation for TAYA.

### 6.6 Owner-only actions

1. Confirm which central providers TAYA should reach.
2. Supply Vercel/Convex access.

---

## 7. SERVEXA

### 7.1 Authoritative identifiers (prior-batch evidence)

- **Convex project:** `2866614`, slug `SERVEXA`, dev `wooden-eel-922` (0 functions), prod `whimsical-ibex-864` (0 functions).
- **Vercel project:** `portalservexa-website` → `portalservexa.com`.
- **GitHub:** not in the current allow-list (prior-batch).

### 7.2 Configuration status

- **Verified (prior-batch):** Convex project exists with 0 functions deployed; Vercel project bound to `portalservexa.com`.
- **Boundary:** internal FSTS operating purpose. Do not create unnecessary commercial billing products.
- **Provider access:** restricted.

### 7.3 Phase dependencies

- **Phase 1:** confirm the Convex binding and whether functions are intended; confirm no obsolete Replit configuration.
- **Phase 1B:** configure applicable central provider access (internal operating purpose, no commercial billing).
- **Phase 2:** build any internal integration adapters; additive only.

### 7.4 Central hub integration requirements (prepare; coordinate with Chat 1)

SERVEXA is an internal operating system. Applicable hub edges are `TO BE CONFIRMED` with Chat 1 and the owner; no commercial billing product is created.

| Hub | Service identity | Env binding | Credential ref | Scopes | Endpoint |
|---|---|---|---|---|---|
| FSTS API Hub | `SERVEXA` | `API_HUB_BASE_URL` | `API_HUB_CREDENTIAL_REF` | `apihub.invoke` | `TO BE CONFIRMED` |
| FSTS AI Hub | `SERVEXA` | `AI_HUB_BASE_URL` | `AI_HUB_CREDENTIAL_REF` | `aihub.route` | `TO BE CONFIRMED` |

### 7.5 QA / release / drift checklists

- **QA testing:** confirm `portalservexa.com` load.
- **Release verification:** confirm no commercial billing product was created.
- **Configuration validation:** validator passes.
- **Security/compliance evidence:** confirm internal-only access boundary.
- **Post-release monitoring:** confirm Sentry/UptimeRobot.
- **Drift detection:** alert on any Stripe product creation for SERVEXA.

### 7.6 Owner-only actions

1. Grant repository access to the SERVEXA repository.
2. Supply Vercel/Convex access.

---

## 8. Law Shield (partner integration)

### 8.1 Authoritative identifiers (prior-batch evidence)

- **Convex project:** `3095920`, slug `law-shield`, dev `modest-aardvark-280`, prod `perfect-capybara-241` (54 functions). Display name corrected to "Law Shield (Partner System)".
- **Vercel projects:** `lawshield-system` (`prj_KxtUIBywtzeSOMtJt10FbLQnhA67`, domains `lawshield-system.vercel.app`, `app.armalawshield.com`), `law-shield-website` (`prj_EV9SdRaifUx8kHABZRxApemGnWcI`, domains `armalawshield.com`, `www.armalawshield.com`).
- **GitHub:** `lawshield` (prior-batch; not in current allow-list).
- **Env vars (manifest):** `ARMA_TO_LAW_SHIELD_HMAC_SECRET`, `LAW_SHIELD_TO_ARMA_HMAC_SECRET`, `LAW_SHIELD_ARMA_INTEGRATION_DISABLED`, `LAW_SHIELD_INTEGRATION_PROCESSOR_TOKEN`, `LAW_SHIELD_INTEGRATION_PROCESSOR_URL`, Clerk keys, `VITE_*` URLs.

### 8.2 Configuration status

- **Verified (this session, live HTTP):** the corporate `/arma/law-shield/` route returns **404 DEPLOYMENT_NOT_FOUND** — a broken sub-route on the corporate site.
- **Verified (prior-batch):** `lawshield-to-arma-system-360` is `configured-pending-endpoint` (HMAC secrets set, integration flag present); `lawshield-to-arma-api-hub` is `verified-in-source-system` (implements `apiHub.connector.lawshield v1.0.0`); `lawshield-to-compliance-core` is `configured-pending-endpoint`.
- **Boundary:** partner-owned. Preserve partner ownership, independent security boundaries and legal data isolation. Only authorized partner integrations are prepared.
- **Provider access:** restricted.

### 8.3 Phase dependencies

- **Phase 1:** correct the corporate `/arma/law-shield/` `DEPLOYMENT_NOT_FOUND`; confirm `ignoreCommand`.
- **Phase 1B:** complete the pending endpoints (`lawshield-to-arma-system-360`, `lawshield-to-compliance-core`).
- **Phase 2:** only authorized partner integrations; additive only; preserve legal data isolation.

### 8.4 Central hub integration requirements (prepare; coordinate with Chat 1)

| Hub | Service identity | Env binding | Credential ref | Scopes | Endpoint | Status |
|---|---|---|---|---|---|---|
| ARMA System 360 | `law-shield` | `ARMA_TO_LAW_SHIELD_HMAC_SECRET` / `LAW_SHIELD_TO_ARMA_HMAC_SECRET` (present) | HMAC secrets | partner integration | `TO BE CONFIRMED` | `configured-pending-endpoint` |
| FSTS API Hub | `law-shield` | API Hub connector | `LAW_SHIELD_INTEGRATION_PROCESSOR_TOKEN` | `apihub.invoke` | `TO BE CONFIRMED` | `verified-in-source-system` |
| FSTS Compliance Core | `law-shield` | `LAW_SHIELD_INTEGRATION_PROCESSOR_URL` | processor token | `compliance.evidence.write` | `TO BE CONFIRMED` | `configured-pending-endpoint` |

### 8.5 QA / release / drift checklists

- **QA testing:** confirm `app.armalawshield.com` and `armalawshield.com` load; confirm the corporate `/arma/law-shield/` route resolves.
- **Release verification:** confirm legal data isolation is preserved; confirm no FSTS commercial ownership claim over the partner system.
- **Configuration validation:** validator passes; HMAC secrets present as references.
- **Security/compliance evidence:** confirm chain-of-custody and legal-hold controls.
- **Post-release monitoring:** confirm Sentry/UptimeRobot.
- **Drift detection:** alert on any change to the HMAC secrets or the integration-disabled flag.

### 8.6 Owner-only actions

1. Grant repository access to the Law Shield repository.
2. Supply Vercel/Convex access.
3. Confirm which partner integrations are authorized.

---

## 9. Cross-system integration status (from `config/integrations.json`)

| Connection | Status |
|---|---|
| `lawshield-to-arma-system-360` | configured-pending-endpoint |
| `lawshield-to-arma-api-hub` | verified-in-source-system |
| `lawshield-to-compliance-core` | configured-pending-endpoint |
| `patches-to-arma-api-hub` | configured-pending-endpoint |
| `arma-system-360-to-*` (5 edges) | missing-software-functionality |
| `operon-crm-to-*` (5 edges) | missing-software-functionality |
| `arma-cannabis-system-to-*` (5 edges) | blocked-by-access |
| `ai-hub-to-api-hub`, `ai-hub-to-compliance-core`, `api-hub-to-compliance-core` | verified-in-source-system |
| `qualivanta-to-*`, `regivanta-to-*` | verified-in-source-system / missing-software-functionality / blocked-pending-counterpart-contract (see manifest) |

No centralized hub resource was modified by Chat 2. All hub registrations are to be coordinated with Chat 1.

---

## 10. Pricing dependencies carried into the development chats

The development chats must not create Stripe products or change prices while the approval gate is closed. The following pricing decisions are owner-gated and block any billing-related development:

| System | Open pricing decision | Classification |
|---|---|---|
| ARMA System 360 | Annual billing model (none published) | Not published after verified investigation |
| ARMA System 360 | ~34 documented add-ons unpriced | Published but unverified |
| ARMA System 360 | Child Watch, Weapons Detection | Blocked by repository access |
| OPERON CRM | 10% vs 15% annual discount | Conflicting evidence — owner confirmation required |
| PATCHES | $49.99 paid-beta current status | Historical pricing |
| PATCHES | Entitlement boundary vs ARMA-billed add-ons | Duplicate-billing risk — owner decision |
| ARMA Cannabis System | All pricing | Blocked by repository access |

Full evidence: `config/pricing-evidence-chat2-batch010-addendum004.json`, `config/pricing-source-coverage-matrix-batch010.json`, `docs/operations/BATCH-010-ADDENDUM-004-PRICING-RECOVERY-REPORT.md`.

---

## 11. Blockers summary (what stops configuration execution)

| Blocker | Affected systems | Owner action |
|---|---|---|
| No Vercel credentials | all 7 | Supply Vercel access |
| No Convex credentials | all 7 | Supply Convex access |
| GitHub token scoped to `fsts-ai-hub` | all 7 | Grant repository access |
| No Sentry/Clerk/UptimeRobot/Cloudflare credentials | all 7 | Supply access |
| Empty ARMA Cannabis repository | ARMA Cannabis | Confirm authoritative repo |
| Unresolved pricing decisions | all commercial systems | Owner confirmation |

---

## 12. What Chat 2 did and did not do

- **Did:** verified public-surface configuration (live HTTP), recovered marketing-site and retail pricing evidence, prepared the per-system configuration package above, recorded the exact provider-access restrictions and owner-only actions.
- **Did not:** apply any provider-side configuration change (no credentials), modify any centralized hub resource, create or change any Stripe product or price, delete any sensitive variable, delete any provider project or persistent data, make any Resend change, or implement any unrelated feature.
