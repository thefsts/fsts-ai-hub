# Batch 011 — Consolidated Owner Approval Package (Chat 2)

**Directive:** FSTS Master Configuration PM — Batch 011 (Final Configuration Completion and Development Restart)
**Date:** 2027-01-01
**Identity:** thefsts <amorebey@gmail.com>
**Owner lane:** Chat 2 — ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES DEFENCE, TAYA, SERVEXA, authorized FSTS-side Law Shield integrations
**Status:** Prepared for owner decision. Nothing in this package has been executed. Each item is separately gated and must be approved individually before any action.

---

## 0. How to read this package

Batch 011 §4 requires Chat 2 to prepare **one owner approval package** covering nine specific items and to *not* execute any separately gated item before approval. This document is that package. Each item states: what is being asked, the exact scope, the evidence supporting it, the risk if approved, the risk of deferral, and the decision requested. Approving one item does not approve any other.

Nothing here releases a kill switch, activates an outbound service, deletes a backup, retires a credential, merges a pull request, or activates production. Those remain blocked until the owner approves the specific item.

| # | Item | Owner of execution | Chat 2 status | Decision needed |
| --- | --- | --- | --- | --- |
| 1 | Remaining specific backup rotations | Chat 1 (authorized Convex backup management) | Supplied, awaiting approval | Approve rotation schedule / confirm conditional retirement |
| 2 | Missing integration-only software scope (`C2-B011-HUB-ADAPTER-01`) | Chat 2 (build), Chat 1 (hub endpoints) | Scope submitted, not started | Approve the bounded work package |
| 3 | QUALIVANTA / REGIVANTA service provisioning | Chat 1 | Handoff submitted | Approve provisioning |
| 4 | Controlled development kill-switch releases | Chat 2 (product side) | Held | Approve specific dev-only releases |
| 5 | AI Hub outbound activation | Chat 1 (hub) + Chat 2 (product) | Held | Approve controlled activation |
| 6 | Assurance Bridge live testing | Chat 1 | Blocked (`BRIDGE_V1_RECONCILIATION_BLOCKER`) | Approve reconciliation + live test |
| 7 | R2 credential retirement | Owner / Chat 1 | Documented (`TA-009-CLOUDFLARE-R2-01`) | Approve retirement + replacement plan |
| 8 | Candidate PR disposition | Owner | Three PRs open, CI green | Approve merge / hold / close per PR |
| 9 | Production preparation requirements | Owner (Clerk) + Chat 2 (CSP candidate) | Prepared, not activated | Approve production correction sequence |

---

## 1. Remaining specific backup rotations

**What is being asked.** Owner approval of the specific remaining Convex backup rotation actions across the Chat 2 product deployments, and confirmation of the one conditional retirement already authorized under Addendum 033B.

**Scope and ownership.** Authorized Convex backup management is **Chat 1's exclusive responsibility** (Batch 011 ownership boundaries). Chat 2 supplies the deployment inventory, the retention requirements and the per-product backup-readiness status; Chat 1 executes. The authoritative portfolio inventory is the 13 deployments across 7 projects previously supplied (ARMA 1799071 prod/dev; OPERON 1818848 prod/dev; PATCHES 2888066 prod/dev; ARMA Cannabis 3096074 prod only — `gregarious-seahorse-139` unassigned, do not attach; TAYA 2527710 prod/dev; SERVEXA 2866614 prod/dev; Law Shield 3095920 prod/dev, subject to partner authorization).

**Retention requirements already documented (Addendum 017 §8 / Addendum 019):** per-deployment baseline backup; daily production + weekly development backups where the plan supports; file storage included; backup before major schema/deployment changes; encrypted archival retention; verified access isolation (no shared unrestricted bucket); documented restore procedures and isolated restoration tests; recorded cost estimates. No paid backup upgrade is authorized.

**Conditional retirement (Addendum 033B).** The owner specifically authorized conditional retirement of **one superseded Compliance Core backup**. That retirement is conditional and is not executed by Chat 2. Chat 1 executes it only after confirming the retention condition holds (a newer verified backup exists and the superseded artifact is not the sole recovery point).

**Backup-readiness classification.** Per Addendum 019, *a system is not classified backup-ready until Chat 1 confirms receipt of backup evidence for that system*. As of this package no Chat 2 system is classified backup-ready; the status is "supplied, awaiting Chat 1 receipt confirmation."

**Risk if approved:** routine storage cost within existing plan limits (no upgrade). **Risk of deferral:** no baseline/rotating backup for the Chat 2 development deployments; a schema change could not be preceded by a verified backup. **Decision requested:** (a) approve the rotation schedule above; (b) confirm the single conditional Compliance Core retirement remains authorized; (c) instruct Chat 1 to execute and confirm receipt.

---

## 2. Missing integration-only software scope — `C2-B011-HUB-ADAPTER-01`

**What is being asked.** Authorization to build **one bounded, integration-only work package** that adds the missing product-side hub adapter to the Chat 2 products that currently have no centralized hub adapter.

**Why this is new software, not configuration.** C2-P0-05 evidence (see `BATCH-011-C2-P0-05-HUB-ADAPTER-IMPLEMENTATION-SCOPE.md`) establishes that **no product implements the AI Hub product-adapter envelope**: a repository-wide search of all six product repositories for `ProductAdapterRequest`, `adapterContractVersion` and `requiresProductRevalidation` returns **zero hits**. Five of the six portfolio products therefore lack actual centralized hub adapters. This is missing software functionality and must not be reported as completed configuration.

**Two adapter directions.**

- **Direction A — inbound product adapter (AI Hub → product).** Implements the AI Hub `ProductAdapterRequestSchema` (`packages/contracts/src/connectors.ts:95-111`) and returns `ProductAdapterResponseSchema` (`:115-124`, outcome enum `success | error | denied | pending_approval`, `requiresProductRevalidation` default `true`).
- **Direction B — outbound product client (product → API Hub).** Canonical request signing already exists in `arma-api-hub/packages/sdk/src/index.ts` (`buildSignedServiceRequest()` — HMAC-SHA256 over method + path + timestamp + nonce + bodyHash). Products reuse this rather than building a new gateway.

**Per-product minimum adapter (all reuse existing code; no new gateway):**

| Product | Reusable existing implementation | Minimum adapter | Operations | Dev endpoint | New secret |
| --- | --- | --- | --- | --- | --- |
| ARMA System 360 | `convex/alert/cannabisTransport.ts` (HMAC machine-identity), `cannabisTransportProvisioningHttp.ts` (fail-closed HTTPS endpoint), `convex/http.ts` | `convex/hubAdapter.ts` + `POST /api/hub/adapter` | `evidence.record`, `incident.summary.read`, `triage.assist` | `https://striped-lemur-561.convex.site/api/hub/adapter` | `ARMA_HUB_ADAPTER_SECRET` |
| ARMA Cannabis | `convex/cannabisTraceability/apiHub.ts` (signed envelope, quota/cost/audit), `packages/shared/src/contracts/*` | outbound transport action (env-gated, disabled by default) + inbound `POST /api/hub/adapter` | `evidence.record` and traceability read | `https://gregarious-seahorse-139.convex.site/api/hub/adapter` | reuse existing signing secret |
| OPERON CRM | `convex/apiTokens.ts`, `convex/lib/portalTokens.ts`, `requireOrgMembership`, `convex/http.ts` | `convex/hubAdapter.ts` + `POST /api/hub/adapter` | `crm.contact.summary.read`, `evidence.record`, `assist.request` | `https://nautical-buffalo-821.convex.site/api/hub/adapter` | `OPERON_HUB_ADAPTER_SECRET` |
| PATCHES DEFENCE | `convex/partner/*` (3,329-line fail-closed pipeline), `packages/arma-sdk` (contract constants) | inbound `POST /api/hub/adapter` (outbound API Hub client deferred) | `evidence.metadata.write`, `telemetry.write` | `https://combative-peacock-959.convex.site/api/hub/adapter` | existing partner credentials |
| TAYA | `convex/http.ts` (51 httpActions), `convex/bridge.ts`, `convex/automation.ts` | inbound `POST /api/hub/adapter` | `site.publish.status.read`, `evidence.record` | `https://clean-marlin-94.convex.site/api/hub/adapter` | `TAYA_HUB_ADAPTER_SECRET` |
| SERVEXA | `convex/` tenant/membership/audit modules (no `convex/http.ts` today) | new `convex/http.ts` + `convex/hubAdapter.ts` | `admin.audit.read`, `evidence.record` | `https://wooden-eel-922.convex.site/api/hub/adapter` | `SERVEXA_HUB_ADAPTER_SECRET` |

**Bounded work package `C2-B011-HUB-ADAPTER-01` — effort:** A adapter kernel 1.0 d; B ARMA 360 1.0 d; C Cannabis 1.0 d; D OPERON 1.0 d; E PATCHES 1.0 d (outbound deferred); F TAYA + SERVEXA 1.5 d → **≈6.5 engineering days**.

**Explicitly out of scope:** no unrelated product functionality, no new gateway, no shared product credential, no cross-system database dependency, no production activation, no outbound activation (env-gated and disabled by default), no Law Shield partner access.

**Chat 1 dependency (blocking).** The AI Hub/API Hub side must expose the endpoints the adapters call. As of this package, `arma-api-hub/apps/api/src/app.ts` registers only `GET /healthz`, `GET /readyz`, `POST /v1/validate` — **no `/v1/operations` endpoint exists**, and `COMPLIANCE-HUB.md` §8 requires a `/v1/policies/applicable` endpoint that also does not exist. The QUALIVANTA connector is not implemented (`docs/integrations/QUALIVANTA.md`). Building product adapters before the hub endpoints exist would produce untestable code; the work package assumes Chat 1 delivers or confirms those endpoints.

**Registry corrections submitted to Chat 1 (see `BATCH-011-CHAT1-HANDOFF.md`):** add missing TAYA and SERVEXA connection entries; correct the `patches-to-arma-api-hub` entry, which is labelled `direction: outbound` but the implemented surface is inbound and PATCHES has no outbound API Hub client; confirm handoff item H-029-03.

**Risk if approved:** ≈6.5 engineering days of integration-only work; no production or outbound activation. **Risk of deferral:** the five products remain without centralized hub adapters and integration readiness stays at "prepared." **Decision requested:** approve `C2-B011-HUB-ADAPTER-01` (all or a named subset), conditioned on Chat 1 confirming the hub endpoints.

---

## 3. QUALIVANTA / REGIVANTA service provisioning

**What is being asked.** Approval for Chat 1 to provision the QUALIVANTA and REGIVANTA development services needed for the Chat 2 products to be integration-testable against them.

**Owner confirmations already in force (Batch 011 §3):** the `fsts-internal` dev tenant assignment for QUALIVANTA/REGIVANTA is approved and reported applied; REGIVANTA dev Clerk credentials were previously supplied and are to be reused from authorized secret storage (request only genuinely missing values); QUALIVANTA/REGIVANTA retain independent scoped R2 credentials; the Cloudflare temp token `FSTS-Ninja-Cloudflare-Temp` was extended 30 days (verify the existing token, do not regenerate).

**Current state (evidence):** `docs/integrations/QUALIVANTA.md` — the QUALIVANTA connector is **not implemented**, the live connection is **not connected**, and certification enforcement at AI Hub promotion is **not implemented**. `config/integrations.json` records `qualivanta-to-api-hub`, `qualivanta-to-compliance-core`, `regivanta-to-api-hub`, `regivanta-to-compliance-core` as `missing-software-functionality`, and `qualivanta-to-regivanta` as `blocked-pending-counterpart-contract`. The four Chat 2 products that target QUALIVANTA/REGIVANTA (`arma-system-360`, `operon-crm`, `arma-cannabis-system` × qualivanta/regivanta) are all `missing-software-functionality`.

**Ownership.** QUALIVANTA and REGIVANTA are **Chat 1's exclusive responsibility**. Chat 2 does not provision, configure or modify them. Chat 2's obligation is to submit the requirement and confirm its own dev tenant assignment.

**Risk if approved:** Chat 1 provisioning work within existing plans. **Risk of deferral:** the QUALIVANTA/REGIVANTA integration paths stay un-testable. **Decision requested:** approve Chat 1 provisioning of QUALIVANTA/REGIVANTA dev services for the `fsts-internal` tenant and confirm which genuinely missing credential values (if any) the owner must supply.

---

## 4. Controlled development kill-switch releases

**What is being asked.** Approval to release **specific, development-only** integration kill switches in the Chat 2 products, one at a time, so the newly built adapters (item 2) and the declared Cannabis connections can be exercised against development hub endpoints.

**Current state (evidence).** Batch 011 §4 and the Batch 010 Addendum 029 records confirm **no kill switch has been released and no outbound service activated** in any Chat 2 product. The Cannabis outbound path is fail-closed: `getApiHubStatus` returns `signingConfigured=false`, and `ARMA_API_HUB_CANNABIS_DECISION_URL` / `VITE_COMPLIANCE_CORE_BASE_URL` are not set. The ARMA 360 transport gate returns `CANNABIS_TRANSPORT_DISABLED` (fail-closed) unless an active ARMA Cannabis entitlement exists. Cannabis external regulatory services remain fail-closed.

**What a controlled release would mean.** Setting the development-only endpoint variables and enabling the development kill-switch flag for one product/connection at a time, against the development Convex deployments only, with a documented rollback (unset the variable / re-enable the flag) and a fail-closed default preserved.

**Risk if approved:** development deployments begin making outbound calls to development hub endpoints; contained to dev. **Risk of deferral:** the integration adapters cannot be tested end-to-end. **Decision requested:** approve named development-only kill-switch releases (list the specific product + connection + dev endpoint for each), or approve none. Production kill switches are **not** in scope.

---

## 5. AI Hub outbound activation

**What is being asked.** Approval to activate the AI Hub outbound path (product → AI Hub) once the adapters exist and the hub endpoints are live, initially against development only.

**Current state (evidence).** The AI Hub connector contracts exist and are tested with an injected mock transport (`docs/integrations/API-HUB.md` §7), but no product is connected and no outbound call is activated. The AI Hub is a governed client of the API Hub; the credential is a **reference**, never a value. `docs/integrations/PRODUCT-ADAPTER.md` §8: "adapter interface and request/response validation are implemented and tested. No product system is connected yet."

**Ownership.** AI Hub is Chat 1's. Chat 2 activates only the product side, and only after Chat 1 confirms the hub side is ready. No paid AI execution is authorized (Batch 011 standing restriction).

**Risk if approved:** development outbound AI Hub calls; no paid AI execution unless separately approved. **Risk of deferral:** AI Hub integration readiness stays "prepared." **Decision requested:** approve development-only AI Hub outbound activation contingent on Chat 1 readiness, or defer. This item is **not** approved by approving item 2 (building adapters does not activate outbound).

---

## 6. Assurance Bridge live testing

**What is being asked.** Approval to reconcile the frozen v1 bridge contract and run live testing of the Assurance Bridge between QUALIVANTA and REGIVANTA.

**Current state (evidence).** `config/integrations.json` records `qualivanta-to-regivanta` as `blocked-pending-counterpart-contract` with blocker `BRIDGE_V1_RECONCILIATION_BLOCKER` (`phase2/chat5-qa-regulatory`); the handoff is frozen at v1. This is a **Chat 1** boundary (QUALIVANTA/REGIVANTA are Chat 1's). Chat 2's only role is to record the blocker and confirm no Chat 2 product depends on the bridge in a way that would be affected.

**Risk if approved:** Chat 1 reconciliation and live test work. **Risk of deferral:** the Assurance Bridge remains untested; the `qualivanta-to-regivanta` connection stays blocked. **Decision requested:** approve Chat 1 to reconcile the v1 contract and run live Assurance Bridge testing.

---

## 7. R2 credential retirement

**What is being asked.** Approval to retire the existing shared Cloudflare R2 key pair and replace it with per-product scoped credentials.

**Current state (evidence).** Finding `TA-009-CLOUDFLARE-R2-01` (Batch 009 Addendum 003): the R2 S3 access key pair has **no expiry** and is shared across products. **No source reads any `CLOUDFLARE_R2_*` variable today**, so rotation is safe now. Batch 009 Addendum 004 §554 design rule: **individual product-scoped R2 credentials, one per product**. The current Cloudflare OAuth scope cannot create or list R2 credentials (`CONFIGURATION-MATRIX.md:283`). The Cloudflare temp token `FSTS-Ninja-Cloudflare-Temp` was extended 30 days — verify the existing token works; do not regenerate.

**What retirement means.** Rotate the shared pair, then create one scoped credential per product, update `CLOUDFLARE_R2_ACCESS_KEY_ID` / `CLOUDFLARE_R2_SECRET_ACCESS_KEY` on the affected projects in one coordinated step, and retire the shared pair. Because no runtime reads these variables today, the change is safe and reversible.

**Risk if approved:** brief coordinated credential change; no runtime impact today. **Risk of deferral:** a non-expiring shared credential remains in the credential store. **Decision requested:** approve the retirement and the per-product replacement plan (owner/Cloudflare dashboard + Chat 1 coordination), or defer.

---

## 8. Candidate PR disposition

**What is being asked.** Owner decision on the disposition of the three open Chat 2 candidate pull requests. None has been merged.

| Repo | Branch | Head commit | PR | State | CI |
| --- | --- | --- | --- | --- | --- |
| `thefsts/thefsts-arma-system-360-platform` | `security/p0-01-arma-authz-repair-dec2026` | `7586d2c` | #39 | open, mergeable `clean` | ARMA Security Gates **success**; ARMA E2E Test Suite **success**; all 10 Vercel checks success |
| `thefsts/operon-crm` | `security/portal-token-hashing-dec2026` | `76abff4` | #140 | open, mergeable `clean` | CI **success** (all 8 jobs green, run 53238058562) |
| `thefsts/arma-cannabis-security-logistics` | `integrate/cannabis-phase2-standalone` | `983513b` | #2 | open, **draft** (`DO NOT MERGE`) | CI **success** |

**What each PR contains.**

- **ARMA PR #39 (`7586d2c`)** — the P0-01 security candidate: authorization-defect repairs (`by_user_org` → `by_org_user` index; `audit_logs` schema), SCA remediation (ws/js-yaml overrides), the 30-cancelled-test harness fix (`050cc43`), and the self-elevation + assignment-hierarchy guards in `assignRole` (`7586d2c`). Live dev verification: 6/6 authz tests + 5/5 assignRole tests pass.
- **OPERON PR #140 (`76abff4`)** — portal-credential hashing + single-use magic links, the new convex typecheck error clearance, and the documented `GHSA-2464-fhr4-wx9xw` audit exception. CI green.
- **Cannabis PR #2 (`983513b`)** — the standalone Phase 2 integration candidate plus the dependency audit remediation (1 critical, 10 high) that returned the security gate to green. Deliberately a **draft**; the directive says do not merge without authorization.

**Risk if approved (merge):** the changes enter `main`; all are security/quality improvements with green CI. **Risk of deferral:** the security repairs remain on branches. **Decision requested:** for each PR — approve merge, hold, or close. Chat 2 will not merge without explicit approval (Batch 011 standing restriction: no unauthorized merges).

---

## 9. Production preparation requirements

**What is being asked.** Approval to execute the ARMA production Clerk correction (C2-P0-06) and its newly discovered CSP prerequisite, in the safe order, once the owner supplies the one missing credential.

**Current state (evidence).** See `BATCH-011-C2-P0-06-ARMA-PRODUCTION-CLERK-PREPARATION.md`. Summary:

- **Confirmed defect:** all 8 ARMA production Vercel targets (`arma-sentinel`, `arma-command-center`, `arma-domus`, `arma-alert`, `arma-attorney-portal`, `arma360-partner`, `arma360-schools`, `arma360-admin`) bind the **test** publishable key `pk_test_…` and the test issuer `https://prepared-molly-42.clerk.accounts.dev`; the production Convex deployment `wry-starling-882` consumes the test issuer. Owner-confirmed production issuer is `https://clerk.arma360systems.com` with verified domain `arma360systems.com`.
- **One missing credential:** the production publishable key `pk_live_…`. No `CLERK_*` value exists in this lane's provider files; no `sk_live_` exists on any Vercel project; the only production-scoped Clerk var (attorney-portal `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`) is encrypted ciphertext and unused. No `CLERK_SECRET_KEY` is required on any of the 8 Vercel projects (read only by deploy/monitor shell scripts, never by runtime code; all 8 are Vite SPAs).
- **JWT config:** production Clerk needs a JWT template named exactly `convex`; no custom claims (the codebase reads only `identity.subject`). Set `CLERK_JWT_ISSUER_DOMAIN` = `https://clerk.arma360systems.com` on `wry-starling-882`; the dev deployment keeps the dev issuer.
- **Webhook:** endpoint `https://wry-starling-882.convex.site/api/clerk-webhook`; exactly 6 events (`user.created`, `user.updated`, `user.deleted`, `organizationMembership.created`, `organizationMembership.updated`, `organizationMembership.deleted`); Svix HMAC-SHA256 verification; `CLERK_WEBHOOK_SECRET` stored as a Convex env var on `wry-starling-882` only (fail-closed when missing).
- **Google OAuth:** currently enabled but incomplete; all 8 apps render Clerk's default `<SignIn />`, which shows every enabled social provider. **Recommendation: disable Google sign-in until fully configured.** Enabling requires a Google Cloud OAuth 2.0 Web client with redirect URI `https://clerk.arma360systems.com/v1/oauth_callback`, consent screen published, and a post-change sign-in test. Owner-only; no Chat 2 code change.
- **NEW blocking prerequisite — production CSP allowlist:** every ARMA frontend ships a CSP naming only `https://accounts.clerk.com https://*.clerk.accounts.dev https://*.clerk.com https://clerk-telemetry.com`. `https://clerk.arma360systems.com` matches **none** of those patterns, so the browser would block Clerk script/frame/XHR and sign-in would fail even with correct keys. Files to update: `apps/web-sentinel/vite.config.ts`; `apps/web-command-center/vite.config.ts` **and** `apps/web-command-center/vercel.json` (CSP duplicated); `apps/web-domus/vite.config.ts`; `arma-v2-platform/apps/web-alert-arma/vite.config.ts`; `arma-v2-platform/apps/web-attorney/vite.config.ts`; `apps/web-security-company/vite.config.ts`; `apps/web-school/vite.config.ts`; `apps/web-admin` (verify — no Clerk CSP today). **Not applied** — needs its own candidate branch + approval.

**Safe order of operations (prepared, not activated):** (1) CSP change merged + deployed; (2) Clerk dashboard: `convex` JWT template, webhook, Google disabled; (3) Convex `wry-starling-882`: `CLERK_JWT_ISSUER_DOMAIN` + `CLERK_WEBHOOK_SECRET`; (4) Vercel production `pk_live_…` on the 8 projects (on 6 of 8 the shared `['production','preview','development']` record must be split into two records; on `arma360-partner`, `arma360-schools`, `arma360-admin` only the `['production']` record changes); (5) redeploy the 8 production targets; (6) verify.

**Explicit non-actions (unchanged):** do not create another Clerk application; do not switch signing keys or regenerate existing credentials; do not update the Clerk API version; do not change verified DNS records; do not modify production credentials, deploy production code, or create real production users until separately authorized.

**Risk if approved:** production authentication is corrected and sign-in works with the production issuer. **Risk of deferral:** production ARMA apps remain bound to the test Clerk instance. **Decision requested:** (a) supply the production `pk_live_…` publishable key; (b) approve the CSP candidate branch; (c) approve the safe order of operations; (d) decide Google sign-in (recommend disable until configured); (e) authorize production activation as a separate step.

---

## 10. Standing restrictions honoured

No duplicate audit or implementation; no unauthorized merge; no production activation; no new spending or paid upgrade; no unauthorized backup deletion; no destructive database action; no live database restoration; no Stripe change; no unauthorized partner-infrastructure modification; no unauthorized kill-switch release; no paid AI execution; no unrelated product development; the proposed Universal Communication Engine was not started. No partner records were read, no partner authentication or database was modified, no partner backups were taken, and no evidence was transferred.

---

## 11. Decision record template

For each item the owner may answer: **APPROVE**, **APPROVE WITH CONDITIONS**, **DEFER**, or **DECLINE**.

| # | Item | Decision | Conditions / notes |
| --- | --- | --- | --- |
| 1 | Backup rotations | | |
| 2 | `C2-B011-HUB-ADAPTER-01` | | |
| 3 | QUALIVANTA/REGIVANTA provisioning | | |
| 4 | Dev kill-switch releases | | |
| 5 | AI Hub outbound activation | | |
| 6 | Assurance Bridge live testing | | |
| 7 | R2 credential retirement | | |
| 8 | Candidate PR disposition (PR #39 / #140 / #2) | | |
| 9 | Production preparation (Clerk + CSP) | | |
