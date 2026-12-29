# FSTS Master Configuration PM — Chat 2
# BATCH 010 ADDENDUM 001 — COMPLETE PRODUCT CONFIGURATION AND COMMERCIAL PRICING RECOVERY

**Prepared by:** Configuration Chat 2 (ARMA ecosystem)
**Date:** 2026-12-29
**Branch:** `infra/batch-010-configuration-and-pricing-recovery`
**Parent branch:** `infra/batch-009-authentication-addendum` (head `bfa0482`)
**Status:** READ-ONLY configuration and pricing recovery. No Stripe catalog change, no production activation, no new spending, no feature development, no destructive change.

---

## CORRECTION NOTICE (added under Batch 010 Addendum 003 / 004)

> **This report's §3 ARMA System 360 conclusion is superseded and corrected here.**
>
> The original §3 finding — "NO AUTHORITATIVE REPOSITORY PRICING FOUND" and the `NOT PUBLISHED — NO SOURCE` labels — was declared **incomplete** by the owner. The owner confirmed that ARMA Domus, ARMA Sentinel and ARMA Alert have **different commercial pricing tiers and add-ons** beyond the general ARMA System 360 beta subscription plans, and directed that standard commercial pricing must not be concluded absent merely because it was not found on the beta pricing page or in an accessible repository.
>
> The ARMA System 360 marketing website was subsequently identified as a **JavaScript-rendered React SPA**. Its full pricing and add-on catalog was recovered from the production JS bundle (`/assets/index-DJqynN-Q.js`) and the rendered routes. The recovered evidence is recorded in:
>
> - `docs/operations/BATCH-010-ADDENDUM-004-PRICING-RECOVERY-REPORT.md`
> - `config/pricing-evidence-chat2-batch010-addendum004.json`
> - `config/pricing-source-coverage-matrix-batch010.json`
>
> Two classification corrections apply throughout this report:
>
> 1. **`NOT PUBLISHED — NO SOURCE` is withdrawn** for repositories that were never accessible. The correct classification is **`Blocked by repository access`** (or `Not investigated` where no attempt was made). A repository that returns 404 to this chat's single-repo-scoped token is not evidence that the pricing does not exist.
> 2. **`NO AUTHORITATIVE SOURCE` is withdrawn** for the ARMA marketing-surface figures. Those figures are now classified **`Published but unverified`** — published on the live marketing site and recoverable from the production bundle, but not yet reconciled to an owner-approved repository baseline.
>
> The ARMA System 360 pricing now recovered is: beta core plans Individual/Family $15.99/mo, Professional/Family+ $29.99/mo, Enterprise $79.99/mo; priced PATCHES-licensed add-ons ARMA Alert + PATCHES $29.99/mo, ARMA Domus + Home Ghost $39.99/mo, ARMA Total Ghost Protection $59.99/mo; and a documented per-product add-on catalog (Alert, Domus, Sentinel, Law Shield, shared platform capabilities). See the Addendum 004 report for the complete inventory and the resolution of the owner-identified offerings (Elderly Safety System, Teen Driver, Child Watch, Weapons Detection, Home Ghost, Ghost Perimeter, Traffic Stop Mode).
>
> The sections below are preserved as the original Addendum 001 record. Where they conflict with this notice, **this notice and the Addendum 004 report govern.**

---

## 0. Scope and method

This addendum continues Batch 010. Configuration remains the primary mission; commercial pricing recovery is added on top of it. Seven systems are in scope: ARMA System 360 (Sentinel and Command Center), OPERON CRM, PATCHES, ARMA Cannabis System, TAYA, SERVEXA, and Law Shield (partner integration). The FSTS Corporate Website and Resend remain deferred and are not touched here.

Every price in this report was extracted from an actual repository file at a stated branch and commit, or from a previously recorded owner-approved baseline. Where no authoritative source exists the row records **NO AUTHORITATIVE SOURCE** rather than a guessed price. No plan, tier, add-on, bundle or fee has been invented. **(Correction: per the Correction Notice, the classification vocabulary was later corrected — `NOT PUBLISHED — NO SOURCE` / `NO AUTHORITATIVE SOURCE` are withdrawn for repositories that were never accessible; the correct labels are `Blocked by repository access`, `Not investigated`, `Published but unverified`, `Historical pricing`, `Owner-approved pricing`, `Custom quote`, or `Not published after verified investigation`.)**

The machine-readable handoff to Chat 1 and the master PM is `config/pricing-evidence-chat2-batch010.json`. The read-only approval gate `config/pricing-approval-gate.json` has been updated only to record Chat 2's findings in the ARMA evidence slots and to point at this report; its 184-row matrix, its `READ-ONLY / AWAITING OWNER + MASTER PM APPROVAL` status and its Stripe gate are unchanged.

---

## 1. Seven-system configuration matrix

The following matrix consolidates the configuration state verified across Batches 008 and 009 and carried forward unchanged in Batch 010. Source documents: `docs/operations/CONVEX-PROJECT-INVENTORY.md`, `docs/operations/CONFIGURATION-MATRIX.md`, `docs/operations/BATCH-009-AUTHENTICATION-ADDENDUM-REPORT.md`, `docs/operations/BATCH-009-ADDENDUM-003-REPORT.md`, `docs/operations/BATCH-009-ADDENDUM-004-REPORT.md`.

| System | Classification | Convex project (id / slug / prod deployment / prod functions) | Vercel | Sentry | UptimeRobot | Cloudflare R2 | Clerk | Commercial status |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| **ARMA System 360** (Sentinel, Command Center, Domus, Alert, Armor Public Safety) | FSTS commercial platform | 1799071 / `arma-platform` / `wry-starling-882` / 1112 | `arma-system-360-website` (prj_O7QeUlvDuhDvWFINSrMBPYBoImWl); `arma-sentinel`, `arma-command-center` projects carry stale `VITE_CONVEX_URL` | none bound | none bound | none bound | none bound | Marketing beta only — no authoritative repo pricing (§3) |
| **OPERON CRM** | FSTS commercial product | 1818848 / `operon-crm` / `groovy-mouse-304` / 2163 (dev `nautical-buffalo-821` / 1136) | (marketing site `operon-marketing` public repo) | none bound | none bound | none bound | none bound | Authoritative pricing recovered from `operon-marketing` (§4) |
| **PATCHES** | FSTS commercial product | 2888066 / `patches` / `handsome-gopher-116` / 78 (dev `combative-peacock-959` / 0) | `patches-website` (prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD) | none bound | none bound | none bound | none bound | Partial — owner-approved Ghost paid beta; retail ladder marketing-only (§5) |
| **ARMA Cannabis System** | FSTS commercial product (early) | 3096074 / `ARMA_Cannabis_System` / `proficient-marmot-12` / 0 | none | none bound | none bound | none bound | none bound | Pricing **Blocked by repository access** (corrected — see Correction Notice and §6) |
| **TAYA** | **Internal FSTS system — not a commercial product** | 2527710 / `Taya` / `uncommon-cobra-336` / 664 (dev `clean-marlin-94` / 408) | none | none bound | none bound | none bound | none bound | Excluded from commercial catalog (§7) |
| **SERVEXA** | **Internal FSTS system — not a commercial product** | 2866614 / `SERVEXA` / `whimsical-ibex-864` / 0 (dev `wooden-eel-922` / 0) | none | none bound | none bound | none bound | none bound | Excluded from commercial catalog (§7) |
| **Law Shield** (partner integration) | **Partner-owned — independent commercial/financial boundary** | 3095920 / `law-shield` / `perfect-capybara-241` / 54 (dev `modest-aardvark-280` / 0) | none | none bound | none bound | none bound | none bound | Partner-owned; not an FSTS-priced product (§7) |

Cross-cutting configuration (shared, unchanged from Batch 009): Sentry organisation `full-stack-tech-solutions` (id 4511976272494592) with projects `qualivanta-system` and `regivanta-system` only, both zero-events-ever; UptimeRobot 4 monitors all up; Cloudflare R2 buckets `fsts-qualivanta-production` and `fsts-regivanta-production` (both empty); Stripe test account `acct_1TGTcD9BDJqAz1O3` with an empty catalog (0 products / 0 prices / 0 coupons / 0 payment links / 0 webhook endpoints); Resend deferred.

---

## 2. ARMA System 360 infrastructure (preservation)

The approved shared ARMA System 360 backend is **preserved**: Convex project **1799071** (`arma-platform`), production deployment **`wry-starling-882`**, 1112 functions. ARMA Sentinel and ARMA Command Center remain on this approved shared architecture. No new database was created and no production-affecting change was applied.

Configuration consistency for ARMA Domus and ARMA Alert, where they are part of the shared ARMA System 360 architecture, is preserved under the same project; no separate deployment was introduced. The previously deleted duplicate `arma 360 command-center` (project 3734235, `fearless-porcupine-132`, 0 tables) remains deleted and its replacement is `wry-starling-882`.

One obsolete-endpoint correction is **prepared and awaiting owner approval**: `VITE_CONVEX_URL` on the `arma-sentinel` and `arma-command-center` Vercel projects still points at the dead deployment `joyous-jellyfish-974`. The controlled correction is to repoint it to `wry-starling-882`. This has not been applied because it is a production-affecting environment change and requires owner approval. It is listed in the owner checklist (§12).

---

## 3. ARMA System 360 commercial pricing inventory

**Finding: SUPERSEDED — see the CORRECTION NOTICE at the top of this report.**

The original finding below ("NO AUTHORITATIVE REPOSITORY PRICING FOUND") was declared incomplete by the owner and is withdrawn. The ARMA System 360 marketing website is a JavaScript-rendered React SPA; its full pricing and add-on catalog was subsequently recovered from the production JS bundle and rendered routes and is recorded in `docs/operations/BATCH-010-ADDENDUM-004-PRICING-RECOVERY-REPORT.md`. The correct classification for the marketing-surface figures is **`Published but unverified`**, not "no source". The correct classification for pricing held only in inaccessible private repositories is **`Blocked by repository access`**, not "not published".

The original text follows for the record: "No accessible repository contains a machine-readable ARMA System 360 commercial pricing baseline. The only published figures are marketing-surface beta prices, which the approval gate already records as `BETA PUBLISHED — UNVERIFIED (no repo baseline)`. Per the Batch 010 instruction, these are reported as marketing-only and are **not** promoted to authoritative pricing. No plan or price has been invented."

### 3.1 Marketing-only figures (unverified, not authoritative)

| Plan | Marketing price | Approval status | Sold as |
| --- | --- | --- | --- |
| Individual / Family | $15.99/mo | MARKETING ONLY — UNVERIFIED — NO REPO BASELINE | platform subscription bundling ARMA Domus + ARMA Alert |
| Professional / Family+ | $29.99/mo | MARKETING ONLY — UNVERIFIED — NO REPO BASELINE | platform subscription adding ARMA Sentinel Single Site |
| Enterprise | $79.99/mo | MARKETING ONLY — UNVERIFIED — NO REPO BASELINE | platform subscription adding Command Center + Sentinel Multi-Site |
| ARMA Alert + PATCHES (add-on) | $29.99/mo | MARKETING ONLY — UNVERIFIED — NO REPO BASELINE | add-on attached to a base subscription |
| ARMA Domus + Home Ghost (add-on) | $39.99/mo | MARKETING ONLY — UNVERIFIED — NO REPO BASELINE | add-on attached to a base subscription |
| ARMA Total Ghost Protection (bundle) | $59.99/mo | MARKETING ONLY — UNVERIFIED — NO REPO BASELINE | bundle |

### 3.2 Per-offering inventory

| Offering | Standalone price | Bundle / add-on price | Sold separately, bundled or custom | Approval status |
| --- | --- | --- | --- | --- |
| ARMA Domus | Blocked by repository access | bundled in Individual/Family $15.99 marketing; add-on ARMA Domus + Home Ghost $39.99 marketing | bundled / add-on (marketing only) | Published but unverified (marketing surface) |
| ARMA Sentinel | Blocked by repository access | Single Site in Professional/Family+ $29.99 marketing; Multi-Site in Enterprise $79.99 marketing | bundled (marketing only) | Published but unverified (marketing surface) |
| ARMA Alert | Blocked by repository access | Personal access in Individual/Family $15.99 marketing; add-on ARMA Alert + PATCHES $29.99 marketing | bundled / add-on (marketing only) | Published but unverified (marketing surface) |
| ARMA Command Center | Blocked by repository access | Enterprise ($79.99 marketing) feature | bundled feature of Enterprise (marketing only) | Published but unverified (marketing surface) |
| Armor Public Safety | Custom quote | Custom quote | UNKNOWN — no price published on any accessible surface; municipal/agency pricing is custom-contract | Custom quote |
| School / Education | Custom quote | Custom quote | UNKNOWN — no price published on any accessible surface | Custom quote |
| Government / municipal | Custom quote | Custom quote | UNKNOWN — no price published on any accessible surface | Custom quote |

### 3.3 Missing categories (reported, not invented)

The following categories required by Batch 010 are **Blocked by repository access** where the pricing lives only in an inaccessible private repository, or **Not investigated** where no attempt was made: subscription tiers; monthly and annual prices; household/residential plans; vehicle/device plans; school/institutional plans; organization/business plans; government/municipal plans; enterprise plans (authoritative); per-user / per-device / per-location charges; monitoring services; hardware / installation fees; approved add-ons (authoritative); bundles (authoritative); managed services; setup fees; beta / founding-member pricing (authoritative); custom-contract pricing.

**Owner action required:** provide the authoritative ARMA System 360 commercial pricing document, or grant access to the private repository that holds it, so Chat 1 can merge verified rows into the master registry.

---

## 4. OPERON CRM pricing evidence (recovered)

**Source:** public repository `thefsts/operon-marketing`, branch `main`, head commit `34a2b96`. Pricing-file commits: `src/lib/pricing.ts` @ `6a12e3f`, `src/lib/approvedIndustryPricing.ts` @ `5d4cdbd`, `src/lib/businessEditionPricing.ts` @ `cdf50a5`, `src/lib/addOnPricing.ts` @ `8f49220`.

### 4.1 Rules

Annual discount 10% in `pricing.ts` (`annualPrice = Math.round(monthlyPrice * 12 * 0.9)`); combo discount 15%; non-stacking best-discount lockout; 15-day free trial; Founding Beta $99/mo with no annual discount, applied to the core CRM subscription only (add-ons at normal pricing).

**Conflict (PRICE-OPERON-ANNUAL):** `src/lib/pricing.ts` sets `ANNUAL_DISCOUNT_PERCENT = 10`, but `src/components/PricingFamilySection.tsx` computes `annualTotal = Math.round(monthlyPrice * 12 * 0.85)` and `src/pages/PricingPage.tsx` displays "Save 15% Annually". Two different annual discounts (10% vs 15%) exist in the same codebase. Owner + master PM decision required before activation.

### 4.2 Edition ladders (monthly, USD)

- **Small Business:** Starter 29, Growth 49, Pro 79, Elite 99, White-Label 199.
- **Professional:** Self-Employed 49, Small Business 69, Growth 99, Business 149, White-Label 299, Enterprise custom.
- **Social Publisher:** Starter 49, Growth 99, Pro 149, White-Label 249.
- **Sports & Fitness:** Starter 29, Growth 49, Pro 79, Elite 99, White-Label 199.

### 4.3 Approved industry families (monthly, USD)

- **Restaurant / Retail / Clubs:** Starter 69, Growth 99, Pro 150, White Label 199.
- **Real Estate:** 49 / 69 / 99 / 149 / 299.
- **Mortgage:** 49 / 69 / 99 / 149 / 299.
- **Healthcare & Legal:** equals Professional pricing.
- **E-Commerce:** 49 / 79 / 119 / 169 / 299.
- **Gun / FFL:** 49 / 79 / 119 / 169 / 299.
- **Cannabis (OPERON CRM tab):** every tier null — "Contact Sales". (This is OPERON CRM pricing, not ARMA Cannabis System pricing.)

### 4.4 Geofence Business Edition and managed services

Geofence Business Edition: Solo Marketer 149, Business Pro 249, Agency 399, Agency Pro 599, White Label 799, Enterprise 1499. Geofence managed services: Local $1,000+, Advanced/Multi-Location $1,500–$2,500+, Enterprise/Event $3,000+ custom, Ongoing $500+/mo.

### 4.5 Add-on catalog

Storage 19/29/59/99/179; Contacts 19/49/129; Email 19/49/89/169; AI Boost 25 / AI Plus 59 / AI Pro 129 / AI Power 249; Additional Standard User $10/user/mo, Additional Manager/Admin $15/user/mo, Additional Business 50% of tier/mo (White Label $75/business/mo); Operational Location $49–$99/location/mo; Lead Generation from $59/mo; Reputation Management 49/99/179/299; Operon Geofence 99/199/399/749; Social Publisher Pro 49/99/149/249; POS from $99/location/mo (setup from $299); E-Commerce from $49/mo; Gym Management from $99/mo; Gun Range Management from $149/mo; Custom Domain $29/mo + $149 setup; Branding Plus $99/mo + $499 setup; White-Label Platform from $199/mo + from $999 setup; Phone System TBD/Coming Soon; JONNIE AI Plus 19 / Pro 39 / Power Pack from $79 (usage-based); Promotion Network Starter 99 / Growth 249 / Pro from $499; Developer Pro 29, API packs 50K $10 / 250K $35 / 1M $99, AI Gateway 79, AI Gateway Business from $149; Intelligence Pro 49, Custom Executive Dashboard 49, Advanced Reporting Pack 29, Cross-Business Reporting 29; Advanced Automations Pro 39, Automation Run Packs 15/49, Email Marketing Pro 29, Marketing Email Packs 15/49, Extra Storage 25GB $10 / 100GB $29; Document & Proposal Pro 29, Advanced E-Signature from $29, Advanced Client Portal 29, Branded Client Portal 49, Premium Integrations Pack 39, Advanced Forms & Lead Capture 19; CRM Setup from $499, Data Migration $299–$1,500+, Custom Workflow Build from $199/workflow, Custom Integration from $500/project, Training $149/hr, Priority Support 49, Dedicated Success from $199/mo.

**Approval status:** recovered evidence — awaiting owner + master PM approval. Not activated.

---

## 5. PATCHES pricing evidence (partial)

**Finding: PARTIAL — one owner-approved paid-beta price; the retail ladder is marketing-only.**

Owner-approved paid beta (module reference `regivanta lib/system/paid-beta-pricing-v1.ts @ 536abaf`): **Ghost $49.99/mo** paid beta, granting **Black**, with **Black $99.99/mo** as the retail reference. Status: owner-approved paid beta — not activated.

Marketing-only retail ladder (unverified, no repo baseline): Essential $14.99, Protect $29.99, Ghost $49.99, Ghost Guard $69.99, Black $99.99.

**Distinction preserved:** the $49.99 Ghost paid beta (granting Black) is an owner-approved paid-beta construct and must not be conflated with the marketing-only retail ladder. Missing authoritative categories: standard retail ladder, beta discount schedule, security add-ons, managed services, annual pricing, setup fees. Owner action: provide the authoritative PATCHES retail pricing source.

---

## 6. ARMA Cannabis System pricing evidence

**Finding: Blocked by repository access (corrected — see Correction Notice).**

No accessible repository contains ARMA Cannabis System commercial pricing. Convex project 3096074 (`ARMA_Cannabis_System`, prod `proficient-marmot-12`, 0 functions). The OPERON Cannabis tab (all tiers null / "Contact Sales") is OPERON CRM pricing, not ARMA Cannabis System pricing. Missing authoritative categories: commercial tiers, subscriptions, enterprise plans, security/logistics services, add-ons. Reported as missing rather than invented. Owner action: provide the authoritative ARMA Cannabis System commercial pricing source.

---

## 7. TAYA, SERVEXA and Law Shield boundaries

- **TAYA** (Convex 2527710, prod `uncommon-cobra-336`, 664 functions) is an **internal FSTS system**, not a standalone commercial product. It is not added to the commercial catalog.
- **SERVEXA** (Convex 2866614, prod `whimsical-ibex-864`, 0 functions) is an **internal FSTS system**, not a standalone commercial product. It is not added to the commercial catalog.
- **Law Shield** (Convex 3095920, prod `perfect-capybara-241`, 54 functions; partner code in public repo `thefsts/arma-partner-api-sandbox @ 75d9813`) is **partner-owned**. Its independent commercial and financial boundaries are preserved. FSTS does not set, publish or bill Law Shield pricing, and it is excluded from the FSTS commercial catalog.

---

## 8. Configuration continuation (unblocked work completed in this batch)

- **Authoritative repository identification:** `thefsts/fsts-ai-hub` is the configuration source of truth (GitHub App token writable scope only on this repo); `operon-marketing`, `arma-api-hub`, `arma-partner-api-sandbox` are the accessible public repositories used for pricing evidence. Private product repositories remain inaccessible from this chat (404), so their pricing is reported missing rather than guessed.
- **Convex bindings:** 22 projects in team `ARMA` (447824) confirmed; the seven in-scope systems bound as in §1; `wry-starling-882` preserved as the shared ARMA System 360 backend.
- **Vercel reconciliation:** project ids recorded for `qualivanta-system`, `qualivanta-site`, `qualivanta-system-staging`, `regivanta-system`, `regivanta-website`, `arma-system-360-website`, `patches-website`, `safeplay-platform`. The `arma-sentinel` / `arma-command-center` `VITE_CONVEX_URL` correction to `wry-starling-882` is prepared and awaits owner approval.
- **Clerk / Sentry / UptimeRobot / Cloudflare:** state carried forward unchanged from Batch 009 (Sentry org verified, two projects, zero events; UptimeRobot 4 monitors up; R2 two empty buckets; Clerk not yet bound to the seven systems).
- **Stripe preparation:** approval gate remains READ-ONLY; test account `acct_1TGTcD9BDJqAz1O3` empty; no product/price/coupon/payment-link/webhook change. Proposed Stripe mapping keys exist in the matrix as `PENDING_APPROVAL — NOT CREATED`.
- **Environment-variable isolation:** the 30-variable duplicate env set on `safeplay-platform` remains classified (Batch 009 Addendum 003); no destructive change applied.
- **Obsolete Replit removal:** Replit removal evidence recorded in `docs/operations/BATCH-008-RETIREMENT-EVIDENCE.md`; no Replit binding remains in the in-scope configuration.
- **Duplicate configuration reconciliation:** four duplicate Convex projects were deleted by the owner and verified absent (Batch 008 Addendum 005); no authoritative project was touched.
- **Central hub connection preparation:** the API Hub dev control plane is seeded (5 systems, 2 services, 2 service identities PENDING, 2 credential versions, 2 kill switches engaged, principalAuthorizations empty — bootstrap deadlock). No independent API/AI/compliance hub was created for any individual product; Chat 1's existing standards and service contracts are reused.

---

## 9. Cross-system connection requirements

- ARMA System 360 (Sentinel, Command Center, Domus, Alert, Armor Public Safety) share `wry-starling-882`; cross-system identity relies on `ARMA_TRUSTED_ISSUER`, which is unset on the API Hub dev deployment `merry-mockingbird-631` (fails closed; ADR-0005 forbids inventing an issuer — owner decision).
- The three core hubs (AI Hub, API Hub, Compliance Core) have development deployments only; no production deployment exists. Compliance Core is deployed to `dusty-kookabura-339` (216 functions, health OK).
- Central-hub connection is blocked by the API Hub bootstrap deadlock: `principalAuthorizations` is empty, so no caller can be authorized until the owner seeds the first principal authorization or grants the authorization scope. This is recorded as a development dependency, not an unapproved change.
- Product credentials, databases, billing identities and tenant boundaries remain independent per product; the shared backend is limited to the ARMA System 360 architecture.

---

## 10. Phase 1 / Phase 1B / Phase 2 configuration dependencies

- **Phase 1:** shared configuration standard and validation in place (`docs/operations/SHARED-CONFIG-STANDARD.md`, `CONFIG-VALIDATION.md`); foundational systems configured; ARMA System 360 shared backend preserved.
- **Phase 1B:** shared infrastructure plan (`docs/operations/PHASE-1B-SHARED-INFRASTRUCTURE-PLAN.md`); cost-enforcement and dispatch-gate branches exist; blocked on the API Hub bootstrap deadlock and the unset `ARMA_TRUSTED_ISSUER`.
- **Phase 2:** backward-compatibility work exists (`docs/operations/PHASE-2-BACKWARD-COMPATIBILITY.md`); Phase 2 configuration depends on production hub deployments, which do not yet exist.

---

## 11. Thursday development handoff

Development can proceed on everything that does not require owner credentials or approval: ARMA System 360 feature work against the preserved `wry-starling-882` backend; OPERON CRM work against the recovered pricing evidence (pending the annual-discount conflict resolution); PATCHES work against the owner-approved Ghost paid beta; central-hub integration against Chat 1's service contracts. Blocked items handed to development as dependencies: API Hub bootstrap deadlock (first principal authorization), unset `ARMA_TRUSTED_ISSUER`, production hub deployments, and the missing authoritative pricing for ARMA System 360, PATCHES retail, and ARMA Cannabis System.

---

## 12. Genuine owner-only actions (concise checklist)

1. **Approve the ARMA System 360 `VITE_CONVEX_URL` correction** — repoint `arma-sentinel` and `arma-command-center` from dead `joyous-jellyfish-974` to `wry-starling-882`. Vercel: https://vercel.com/dashboard (project → Settings → Environment Variables).
2. **Provide the authoritative ARMA System 360 commercial pricing source** (document or private-repo access) so Chat 1 can merge verified rows. Convex team: https://dashboard.convex.dev/t/arma (team 447824).
3. **Provide the authoritative PATCHES retail pricing source** (verify the marketing ladder vs the owner-approved Ghost paid beta).
4. **Provide the authoritative ARMA Cannabis System commercial pricing source.**
5. **Resolve the OPERON annual-discount conflict** — 10% (`pricing.ts`) vs 15% (`PricingFamilySection.tsx` / pricing page) — before activation.
6. **Set `ARMA_TRUSTED_ISSUER`** on the API Hub dev deployment `merry-mockingbird-631` (owner decision; ADR-0005 forbids inventing an issuer). Convex: https://dashboard.convex.dev/t/arma/fsts-api-hub/merry-mockingbird-631/settings/environment-variables
7. **Seed the first API Hub principal authorization** (or grant authorization scope) to clear the bootstrap deadlock. Convex: https://dashboard.convex.dev/t/arma/fsts-api-hub
8. **Approve the complete pricing catalog** (owner + master PM) before any Stripe activation. Stripe: https://dashboard.stripe.com/test/products (account `acct_1TGTcD9BDJqAz1O3`).
9. **Grant live-scope Stripe read access** if the live catalog is to be reconciled (the empty test catalog does not prove the live catalog is empty).
10. **Deferred / not requested again:** FSTS Corporate Website and Resend remain deferred; no duplicate credentials requested; no completed setup repeated.

---

## 13. Pricing evidence handoff to Chat 1 and the master PM

Chat 1 owns the final master pricing registry. This addendum supplies ARMA-ecosystem evidence only and does not overwrite Chat 1 rows. Handoff artifact: `config/pricing-evidence-chat2-batch010.json` (standard `fsts.pricing-evidence.chat2.v1`). Summary of evidence status:

| Product | Authoritative evidence | Source | Status |
| --- | --- | --- | --- |
| ARMA System 360 (all offerings) | marketing site + JS bundle | — | Published but unverified (marketing surface) — superseded by Addendum 004 |
| OPERON CRM | full ladders, add-ons, geofence, managed services, rules | `thefsts/operon-marketing @ main 34a2b96` | RECOVERED — awaiting approval; annual-discount conflict |
| PATCHES | Ghost $49.99 paid beta (grants Black $99.99 reference) | paid-beta module `536abaf` | PARTIAL — retail ladder marketing-only |
| ARMA Cannabis System | none | — | Blocked by repository access |
| TAYA / SERVEXA | n/a | — | INTERNAL — excluded |
| Law Shield | n/a | partner-owned | PARTNER — excluded |

**Gate:** no Stripe catalog create/modify/archive/delete until the owner and master PM approve the complete catalog. No Stripe change was made in this batch.

---

## 14. Prohibitions observed

No feature development; no new spending; no unauthorized production activation; no destructive change; no duplicate infrastructure; no Stripe catalog change; no Resend change; no new database; no independent API/AI/compliance hub created for any product. TAYA and SERVEXA are not added as commercial products; Law Shield's independent commercial/financial boundary is preserved.
