# BATCH 010 ADDENDUM 009 — Provider Access Recovery, Configuration Execution and Complete Commercial Inventory

**Workstream:** FSTS Master Configuration PM — Chat 2
**Date:** December 29, 2026

> **Correction notice (applied in Addendum 010, December 29, 2026).** Two defects in the original text of this report were corrected: (1) the report date was wrong and is now stated as December 29, 2026, the date on which this configuration work was actually performed; (2) the GitHub scope statements in section 1.1 and in section 6 item 5 were internally contradictory and have been rewritten to state the verified facts. The corrections are recorded in `config/pricing-evidence-chat2-batch010-addendum010.json` under `addendum009Corrections`.
**Author:** FSTS Master Configuration PM (Chat 2)
**Machine-readable evidence:** `config/pricing-evidence-chat2-batch010-addendum009.json`
**Approval gate:** CLOSED (Stripe catalogue writes not attempted)
**Handoff to:** Configuration Chat 1 (master registry owner)

---

## Executive summary

This addendum continues the Batch 010 configuration workstream. It does four things that were not possible in earlier addenda: it verifies live provider authorization across seven provider accounts, it applies and verifies a real provider-side configuration correction on two Vercel projects, it recovers the complete authoritative commercial pricing for ARMA System 360, PATCHES and OPERON CRM directly from the repositories that declare themselves authoritative, and it records five pricing discrepancies that require an owner decision before any Stripe mapping can proceed.

Nothing in this report is inferred. Every price, binding and provider state quoted below was read from a repository file, a provider API response or a live HTTP check performed during this session. Where a value could not be verified it is classified using the owner-mandated seven-term vocabulary rather than described as missing.

The single most important outcome is that the approval gate remains closed and no Stripe catalogue object was created. The pricing matrix is now evidence-complete for three of the four systems that publish prices; the fourth (Law Shield) is partner-owned and publishes no consumer price, which is correctly classified as **Custom quote**, not as missing data.

---

## 1. Provider access obtained

Seven provider accounts were exercised live during this session. Each was authenticated and probed read-only; no write was performed except the two Vercel environment-variable corrections described in section 2.

### 1.1 GitHub

Two GitHub credentials are available in this session and they have different scopes. This distinction was stated inconsistently in the first issue of this report and is corrected here.

- **`GITHUB_TOKEN`** — the chat-scoped credential. It authenticates as `thefsts` and exposes only the 11 repositories visible to that installation, including the repository selected for this chat, `thefsts/fsts-ai-hub`. All commits, branches and pull requests produced by this workstream are pushed to `thefsts/fsts-ai-hub` only, using this token. It cannot create, delete, rename or fork repositories, and it cannot change repository settings.
- **`GITHUB_TOKEN2`** — a broader read credential supplied for provider verification. It authenticates as `thefsts` and exposes 36 repositories, including all eight workstream repositories, each with `admin`, `maintain`, `push`, `triage` and `pull` permission on the repository metadata. It was used for **read-only inspection and cloning** only. No write of any kind was performed with it, and none is planned: write work stays inside `thefsts/fsts-ai-hub`.

The eight repositories required for this workstream are all visible under `GITHUB_TOKEN2` and were cloned at depth 1 for inspection:

| Repository | Purpose | State |
|---|---|---|
| `thefsts-arma-system-360-platform` | ARMA System 360 shared backend | cloned, authoritative pricing read |
| `PATCHES` | PATCHES platform | cloned, authoritative pricing read |
| `operon-crm` | OPERON CRM | cloned, authoritative pricing read |
| `arma-cannabis-security-logistics` | ARMA Cannabis System | cloned — README only, no application code |
| `lawshield` | Law Shield partner integration | cloned — marketing site only, no consumer price |
| `TAYA` | TAYA | cloned |
| `PortalServexa` | SERVEXA | cloned |
| `thefsts-arma-system-360-website` | ARMA System 360 marketing site | cloned |

**Standing constraint restated (corrected):** write work is confined to `thefsts/fsts-ai-hub`, the repository selected for this chat. Neither credential can create, delete, rename or fork repositories or change repository settings. The Cannabis Vercel project is linked to `fstechsolutions/fs-cannabis-dashboard-app`; that repository returns 404 under **both** `GITHUB_TOKEN` and `GITHUB_TOKEN2`, and the organisation listing for the account is empty, so the repository is not reachable with either credential. Per the standing instruction, a 404 is treated as "not permitted" and is not retried or worked around. It is recorded as an owner action in section 6. The authoritative Cannabis repository therefore remains **Blocked by repository access** — the absence of application code in `thefsts/arma-cannabis-security-logistics` (README only) must not be read as evidence that the implementation is missing.

### 1.2 Vercel

Authenticated as user `thefsts` on team `fullstacksolutions` (`team_00AzAewtangFumhXtrI6kseh`). 57 projects are visible. Environment variables were read with `GET /v9/projects/{id}/env?decrypt=false`; plain-text values are readable, encrypted values are not. The two corrections in section 2 were applied with `PATCH /v9/projects/{id}/env/{envId}` and `POST /v10/projects/{id}/env`.

### 1.3 Convex

The supplied deploy key is present and decodes to a v2 key. The Platform API routes probed returned `RouteNotFound`, and the key was deliberately not exercised for a deploy because no deployment is authorized in this addendum. Convex project state was established from repository configuration and public deployment endpoints rather than the Platform API.

Live endpoint checks performed:

| Endpoint | Result |
|---|---|
| `https://wry-starling-882.convex.cloud` | HTTP 200 — shared ARMA System 360 production backend |
| `https://joyous-jellyfish-974.convex.cloud` | HTTP 404 — dead deployment |
| `https://proficient-marmot-12.convex.cloud/version` | HTTP 200 — ARMA Cannabis production deployment |
| `https://proficient-marmot-12.convex.site` | HTTP 404 — no HTTP actions enabled |

### 1.4 Sentry

Authenticated against organisation `full-stack-tech-solutions`; 2 projects visible. Read-only inspection only.

### 1.5 Cloudflare

Authenticated on account `e795d72e1d78e7db7be43141e19a5c47`. The account exposes **0 zones**. This is the reason the `arma360systems.com` and `patchesdefense.com` DNS records cannot be corrected from this session — the zones are not in the supplied account. Note that the account-owned token returns 401 on `user/tokens/verify` by design; authorization was confirmed via `GET /accounts` returning 200.

### 1.6 Cloudflare R2

Two buckets exist and both are empty: `fsts-qualivanta-production` and `fsts-regivanta-production`. R2 was reached with a SigV4-signed boto3 client (raw curl failed with `Missing x-amz-content-sha256`, which is a signing requirement rather than an authorization failure).

### 1.7 UptimeRobot

Read-only key. `getAccountDetails` returns `not_authorized` — expected for a read-only key — while `getMonitors` succeeds and returns 4 monitors. Monitoring coverage is therefore present but minimal relative to the seven-system portfolio; this is recorded as a monitoring/observability gap for the preparation workstream, not as a configuration blocker.

### 1.8 Stripe

Restricted **test** key on account `acct_1TGTcD9BDJqAz1O3`. The key can read products, prices, coupons, payment links and webhook endpoints, all of which are empty (0 of each). `balance`, `account`, `customers` and `subscriptions` return 403 `more_permissions_required`, which is expected for a restricted key. No write was attempted and the approval gate remains closed.

### 1.9 Not supplied

The Clerk secret key and publishable key for the new ARMA Cannabis application (`app_3O8U4ENmrcB9JfEa5tc5du37MmY`, instance `ins_3O8U4I83wWq8xbQbSZDKW5JynA7`) were not supplied in this session. The application exists in Clerk, but its keys are not available to bind into the Cannabis Vercel project.

---

## 2. Configurations actually corrected

This addendum applied **two** provider-side configuration corrections and verified the after-state of each. Both are reversible.

### 2.1 CFG-009-01 — `arma-sentinel` (`prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6`)

The project had a single `VITE_CONVEX_URL` entry targeting `["production","preview","development"]` with the value `https://joyous-jellyfish-974.convex.cloud`, a deployment that returns 404. The entry was split:

- The existing entry was PATCHed to `target: ["production"]` with its value unchanged. Production was deliberately left pointing at the current value so that no production behaviour changed without approval.
- A new entry was created for `["preview","development"]` with the value `https://wry-starling-882.convex.cloud` — the live shared backend (HTTP 200). New entry id `paHkR0KbbMJ8BC1g`.

### 2.2 CFG-009-02 — `arma-command-center` (`prj_f4oNvf1wqlo9brXxjflgozijAex3`)

The identical split was applied. The production entry (id `ZzCh1Cb6agIZovxd`) keeps `joyous-jellyfish-974`; the new preview+development entry (id `YAoBgKrVQ6bgAyIA`) points at `wry-starling-882`.

### 2.3 Why only preview and development

Changing the production value is production-affecting and is therefore held as **P-009-01** pending explicit owner approval. The preview and development correction is safe because those environments were already pointing at a dead deployment (404), so the change can only improve them. After-state was read back from the Vercel API to confirm both projects now carry two entries with the intended targets and values.

### 2.4 What was deliberately not changed

No Stripe catalogue object was created (approval gate closed). No Resend, FSTS Corporate Website or Be Secure Services configuration was touched. No production binding was changed. No repository outside `thefsts/fsts-ai-hub` was written to.

---

## 3. Before-and-after deployment bindings

| Correction | Project | Variable | Before | After |
|---|---|---|---|---|
| CFG-009-01 | arma-sentinel `prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6` | `VITE_CONVEX_URL` (production) | one entry, all three targets, `joyous-jellyfish-974` | entry `A8zAmlrWmFH7knri`, target `["production"]`, `joyous-jellyfish-974` (unchanged) |
| CFG-009-01 | arma-sentinel | `VITE_CONVEX_URL` (preview+development) | shared with above | entry `paHkR0KbbMJ8BC1g`, target `["preview","development"]`, `wry-starling-882` |
| CFG-009-02 | arma-command-center `prj_f4oNvf1wqlo9brXxjflgozijAex3` | `VITE_CONVEX_URL` (production) | one entry, all three targets, `joyous-jellyfish-974` | entry `ZzCh1Cb6agIZovxd`, target `["production"]`, `joyous-jellyfish-974` (unchanged) |
| CFG-009-02 | arma-command-center | `VITE_CONVEX_URL` (preview+development) | shared with above | entry `YAoBgKrVQ6bgAyIA`, target `["preview","development"]`, `wry-starling-882` |

### 3.1 Pending production binding change (P-009-01)

Pointing the **production** `VITE_CONVEX_URL` on both projects at `https://wry-starling-882.convex.cloud` and redeploying. This is the correction that actually resolves GAP-008-02 (production builds calling a dead backend). It is ready to execute and is held only for approval because it changes production behaviour.

### 3.2 Pending DNS correction (P-009-03)

`portal.arma360systems.com` and `app.arma360systems.com` both resolve to Vercel IPs (216.150.x) but return 404 `DEPLOYMENT_NOT_FOUND` — no Vercel project claims them. The DNS zones are not in the supplied Cloudflare account (0 zones), so the records cannot be corrected from this session. This is an owner-only action.

---

## 4. Full commercial pricing recovered

All figures below were read directly from repository files that declare themselves authoritative. They are recorded as **Owner-approved pricing** where the file is the declared authoritative module, and the discrepancies in section 4.5 are flagged for owner decision before any Stripe mapping.

### 4.1 ARMA System 360 — `convex/entitlements/pricingTiers.ts`

Header: *"Official Pricing Tiers & Entitlements", Version 1, dated March 24 2026, owner Full Stack Tech & Solutions LLC.* This file declares both a beta price set and a production price set.

**Alert ARMA**

| Tier | Beta | Production |
|---|---|---|
| Basic | $15.99 | $19.00 |
| Pro | $29.99 | $49.00 |
| Premium | $79.99 | $89.00 |

Labels: beta Pro is "Alert ARMA Standard"; production Pro is "Alert ARMA Pro".

**Sentinel (per building)**

| Tier | Beta | Production monthly | Production yearly | Discount |
|---|---|---|---|---|
| Starter | $125 | $199 | $2,150 | 10% |
| Professional | $250 | $399 | $4,300 | 10% |
| Enterprise | $500 | $799 | contract-based | 15% |

**Domus**

| Tier | Beta | Production |
|---|---|---|
| Basic | $15.99 | $19.99 |
| Pro | $29.99 | $49.99 |
| Full System | $79.99 | $99.99 |

**Add-ons**

| Add-on | Price | Eligibility / compatibility | Feature key |
|---|---|---|---|
| Elder Guardian | $100 / year | Age 66+ OR documented medical need; compatible with Domus Any and Sentinel Any | `addon.elder_guardian` |
| Parent Guard | $12.99 / month | Domus Pro and Domus Full System | `addon.parent_guard` |
| Legal Protection (single system) | beta $15, production $25 | — | `addon.legal_single` |
| Legal Protection (two systems) | beta $25, production $35 | — | `addon.legal_two_system` |

`billingEngine.ts` `attachAddon` accepts only ELDER_GUARDIAN, PARENT_GUARD, LEGAL_SINGLE and LEGAL_TWO_SYSTEM — these are the only four add-ons the billing engine can currently attach.

**Attorney Portal**

14-day trial; 17% yearly discount. Civil Rights $149 / $1,490; Criminal Defense $129 / $1,290; Car Crash / PI $119 / $1,190.

**CRM / POS module**

Beta $39.99; production CRM-only $69.99; CRM with marketing $89.99.

**Future add-ons (price TBD, not sellable)**

ADVANCED_THREAT_DETECTION, FLEET_MONITORING, SECURITY_COMPANY_DISPATCH, SMART_CITY_INTEGRATION, MUNICIPAL_SAFETY_GRID, BUSINESS_SECURITY_MODULE.

**Billing configuration**

Monthly and yearly cycles; yearly discount range 10–15%; beta lock 2 years; bundle discount for Alert ARMA + Domus 5%.

### 4.2 PATCHES — `convex/stripe/priceCatalog.ts`

This file declares itself the *"single source of truth for the interval-aware Price-ID mapping and the canonical Phase-1 price matrix"*. `ANNUAL_DISCOUNT_RATE = 0.1`.

| Plan | Monthly | Annual |
|---|---|---|
| Essential | $14.99 | $161.89 |
| Protect | $24.99 | $269.89 |
| Ghost | $39.99 | $431.89 |
| Ghost Guard | $59.99 | $647.89 |
| Black | $89.99 | $971.89 |
| Family Guard | $129.99 | $1,403.89 |

PATCHES ARMA add-ons (from `packages/privacy-core/src/plans.ts`): `alert_patches` $29.99/mo (requires `arma_alert`), `domus_home_ghost` $39.99/mo (requires `arma_domus`), `total_ghost` $59.99/mo (requires both `arma_alert` and `arma_domus`).

**Device limits — recorded but NOT owner-approved.** The repository contains a device-entitlement ladder (`devices.1/2/3/5/7/8` mapping to 1/2/3/5/7/8 devices) in `convex/entitlementContract.ts` and `convex/protectionPolicy.ts`, and a divergent device ladder in `packages/privacy-core/src/plans.ts`. Per the owner directive these device limits are **not owner-approved** and must not be activated or hardcoded. They are recorded here as repository evidence only. The owner's proposed optional family-protection add-on (up to six total eligible devices, available from Protect upward) is a separate future decision and is not implemented in this addendum.

### 4.3 OPERON CRM — `pricingConfig.ts` and `pricing.ts`

**Global plans** (annual = effective monthly price)

| Plan | Monthly | Annual effective monthly |
|---|---|---|
| Starter | $49 | $39 |
| Professional | $69 | $55 |
| Growth | $99 | $79 |
| Business | $150 | $120 |
| Enterprise | $299 | $239 |

**Reputation plans:** Basic $99 / $79; Professional $150 / $120; Enterprise $199 / $159.

**Module add-ons** (monthly / annual): Commerce $25 / $250; Lead Generation $15 / $150; Reputation Management $20 / $200; POS System $49 / $490; Advanced Inventory $35 / $350; Full Accounting $45 / $450; Supplier Ordering Portal $25 / $250; Marketing Automation $39 / $390; Social Media Marketing Pro $149 / $1,490; Social Media Marketing White Label $249 / $2,490; Advanced Automation $29 / $290; Advanced Integrations $19 / $190.

White-label licence cap: 20. Pricing categories: small_business, restaurant_retail, professional, social_media.

### 4.4 Law Shield — partner-owned

No consumer price exists in the `lawshield` repository. The marketing site states that Law Shield is an independent legal-technology and attorney-network platform licensed for integration with ARMA System 360, with application URL `https://app.armalawshield.com`. Classification: **Custom quote**. Partner pricing was not invented.

### 4.5 Discrepancies requiring owner decision

| ID | System | Finding | Required decision |
|---|---|---|---|
| D-009-01 | PATCHES | Two price tables disagree. `priceCatalog.ts` (self-declared single source of truth) gives Protect $24.99 / Ghost $39.99 / Ghost Guard $59.99 / Black $89.99 with a 10% annual discount. `packages/privacy-core/src/plans.ts` gives Protect $29.99 / Ghost $49.99 / Ghost Guard $69.99 / Black $99.99 with annual = 10× monthly. | Confirm which table is authoritative before any Stripe mapping. |
| D-009-02 | OPERON CRM | `pricing.ts` annual figures are effective monthly prices (~20% discount), while module add-on annual prices are exactly 10× monthly (~17%). Prior gap recorded 10% vs 15%. | Confirm the canonical annual discount rate. |
| D-009-03 | ARMA System 360 | Weapons Detection appears only as a Sentinel tier feature ("weapon detection advisories" on Sentinel Professional and Enterprise), not as a separately priced add-on. | Confirm whether Weapons Detection is a Sentinel tier feature or a separately sold add-on. |
| D-009-04 | ARMA System 360 | Teen Driver is a scoring engine (`convex/family/teenDriverScoring.ts`) with no standalone price; Child Watch has no implementation under that name. | Confirm whether these are separately priced add-ons or Domus tier features. |
| D-009-05 | PATCHES | `family.admin` entitlement is declared in `PLAN_ENTITLEMENTS` (family_guard only) but has no consumer anywhere in the repository — family administration is declared but not implemented. | Software dependency, not a configuration gap. |

### 4.6 Ownership confirmations carried forward

ARMA add-on ownership from Addendum 006 is preserved: Weapons Detection → ARMA Sentinel; Teen Driver → ARMA Domus; Child Watch → ARMA Domus with geofence; Elderly Family Protection → ARMA Domus (Elder Guardian add-on, $100/year, eligibility age 66+ or documented medical need).

Technology-versus-billing ownership is kept distinct:

| Capability | Technology owner | Billing owner | Entitlement |
|---|---|---|---|
| Home Ghost | PATCHES | ARMA Domus | `domus_home_ghost` $39.99/mo (requires `arma_domus`) |
| Ghost Perimeter | PATCHES | ARMA Domus | via `domus_home_ghost` / `total_ghost` |
| Traffic Stop Mode | PATCHES | ARMA Alert | via `alert_patches` $29.99/mo (requires `arma_alert`) |
| Law Shield | Law Shield (partner) | ARMA System 360 (optional add-on) | partner integration — pricing not published |

Duplicate-billing guard: each capability has exactly one billing owner. `total_ghost` ($59.99) requires both `arma_alert` and `arma_domus`, so it must not be sold alongside `alert_patches` and `domus_home_ghost` without an explicit reconciliation rule.

### 4.7 Geofence disposition

The authoritative geofence engine already exists in the shared ARMA System 360 backend at `convex/geofence/geofenceEngine.ts`, and geofence is referenced by guardianMode, parentGuard, familyNetwork, teenDriverScoring, presenceEngine, rere and schema. The empty ARMA Geofence Convex project 1824179 (`precise-roadrunner-520`, 0 functions, no production deployment) is therefore **not** the authoritative geofence service. It is a duplicate-infrastructure risk and is recommended for retirement after owner approval (P-009-02). No duplicate geofence database or engine should be created.

---

## 5. Remaining software blockers

These are code-level gaps that configuration cannot fix; they are recorded for the development handoff.

1. **PATCHES `family.admin` declared but unimplemented** — the entitlement exists in `PLAN_ENTITLEMENTS` for `family_guard` only, but no code consumes it. Family administration (the household/family administration capability the owner's family-protection add-on proposal would need) is therefore not built.
2. **PATCHES dual price tables** — `priceCatalog.ts` and `packages/privacy-core/src/plans.ts` disagree on four tiers and on the annual-discount semantics. Until one is retired, any Stripe mapping risks encoding the wrong table.
3. **ARMA Cannabis application code absent from accessible repositories** — `arma-cannabis-security-logistics` is README-only. The Cannabis Vercel project is linked to `fstechsolutions/fs-cannabis-dashboard-app`, which is outside the token's scope. The Cannabis Clerk application exists but its auth implementation, env vars and tenant isolation cannot be verified without the authoritative repository and the Clerk keys.
4. **ARMA Geofence duplicate project** — empty project 1824179 duplicates a capability that already lives in the shared backend.
5. **Monitoring coverage** — 4 UptimeRobot monitors across a seven-system portfolio is thin; observability preparation is a separate workstream item.
6. **Dead production bindings** — production `VITE_CONVEX_URL` on arma-sentinel and arma-command-center still points at `joyous-jellyfish-974` (404) pending approval of P-009-01.

---

## 6. Genuine owner-only actions

These cannot be completed by the agent and require the owner.

1. **Approve the production `VITE_CONVEX_URL` correction** (P-009-01) and redeploy arma-sentinel and arma-command-center.
2. **Confirm which PATCHES price table is authoritative** (`priceCatalog.ts` vs `privacy-core/plans.ts`) — D-009-01.
3. **Confirm whether Weapons Detection, Teen Driver and Child Watch are separately priced add-ons or tier features** — D-009-03 and D-009-04.
4. **Confirm the OPERON canonical annual discount rate** — D-009-02.
5. **Grant read access to `fstechsolutions/fs-cannabis-dashboard-app`** (the repository the Cannabis Vercel project is linked to) or confirm the authoritative Cannabis repository. The standing constraint applies to *write* work: the agent can only commit to the repository selected for this chat. To use another repository for write work, create it on GitHub and select it for a new chat. Read access for inspection is a separate grant and is what is being requested here.
6. **Supply the Clerk secret key and publishable key** for the new ARMA Cannabis application (`app_3O8U4ENmrcB9JfEa5tc5du37MmY`).
7. **DNS ownership — corrected in Addendum 010.** The earlier request for a Cloudflare token was based on the Cloudflare account holding 0 zones. Authoritative nameserver checks now show that `arma360systems.com`, `patchesdefense.com`, `operoncrm.com`, `portalservexa.com`, `matayarma.com`, `armalawshield.com`, `qualivanta.tech` and `regivanta.com` are all delegated to `ns1.vercel-dns.com` / `ns2.vercel-dns.com` and are managed inside the Vercel account (registrar `zeit.world`, `team_00AzAewtangFumhXtrI6kseh`). No Cloudflare token is required. The remaining DNS item is the unregistered `arma360system.com` entry described in Addendum 010 section 5.
8. **Approve Stripe catalogue creation** once the pricing matrix is approved, and confirm retirement of the empty ARMA Geofence project 1824179 (P-009-02).

---

## 7. Configuration readiness by system

| System | Provider access | Pricing evidence | Configuration state | Readiness |
|---|---|---|---|---|
| ARMA System 360 | GitHub, Vercel, Convex, Sentry | Complete and authoritative (`pricingTiers.ts`) | Preview+dev binding corrected and verified; production binding pending approval; two DNS hosts 404 | **Ready except production approval** |
| PATCHES | GitHub, Vercel, Sentry | Recovered but **two divergent tables** | No correction applied; device limits recorded but not approved | **Blocked on D-009-01** |
| OPERON CRM | GitHub, Vercel | Complete (`pricingConfig.ts`, `pricing.ts`) | No correction applied | **Blocked on D-009-02** |
| ARMA Cannabis System | GitHub (README only), Vercel (0 env vars), Clerk (app exists, no keys) | Not published | Vercel project has zero env vars; authoritative repo inaccessible | **Blocked by repository access + Clerk keys** |
| TAYA | GitHub, Vercel | Not recovered this addendum | No correction applied | **Not investigated for pricing** |
| SERVEXA | GitHub, Vercel | Not recovered this addendum | No correction applied | **Not investigated for pricing** |
| Law Shield | GitHub, Vercel | No consumer price (partner-owned) | No correction applied | **Custom quote — partner-owned** |

---

## 8. Evidence and rollback procedures

### 8.1 Evidence

- Machine-readable pricing and provider evidence: `config/pricing-evidence-chat2-batch010-addendum009.json` (validated JSON, schema `fsts.pricing-evidence.chat2.v1`).
- Repository sources are cited by path and, where relevant, line count in the `evidenceSources` array of that file.
- Provider state (GitHub repo count, Vercel project count, Convex endpoint HTTP codes, Cloudflare zone count, R2 bucket list, UptimeRobot monitor count, Stripe catalogue counts) is recorded in the `providerAccess` block.
- The applied corrections and their before/after bindings are recorded in `configurationCorrectionsApplied`.

### 8.2 Rollback

Both applied corrections are reversible at the Vercel API:

- **CFG-009-01 rollback** — PATCH entry `A8zAmlrWmFH7knri` back to `target: ["production","preview","development"]`, then DELETE entry `paHkR0KbbMJ8BC1g`.
- **CFG-009-02 rollback** — PATCH entry `ZzCh1Cb6agIZovxd` back to `target: ["production","preview","development"]`, then DELETE entry `YAoBgKrVQ6bgAyIA`.

Because the production value was left unchanged, rollback restores the exact prior state (a single entry per project with all three targets and the `joyous-jellyfish-974` value). No data migration is involved and no Stripe or database object was created, so there is nothing else to roll back.

---

## 9. Repository, branch, PR and commit identifiers

- **Repository:** `thefsts/fsts-ai-hub`
- **Branch:** `infra/batch-010-addendum-009-provider-access-and-pricing` (created from `infra/batch-010-addendum-007-provider-access-verification`)
- **Files added/changed on this branch:**
  - `config/pricing-evidence-chat2-batch010-addendum009.json` (new)
  - `docs/operations/BATCH-010-ADDENDUM-009-PROVIDER-ACCESS-AND-COMMERCIAL-INVENTORY-REPORT.md` (new — this file)
  - `config/integrations.json` (addendum 009 block)
  - `docs/operations/CONVEX-PROJECT-INVENTORY.md` (Cannabis Clerk application)
- **Pull request:** PR #38 (https://github.com/thefsts/fsts-ai-hub/pull/38), opened against `infra/batch-010-addendum-007-provider-access-verification`.
- **Commit:** `8a25fa3` — config(batch-010): addendum 009.

### 9.1 Prior addenda identifiers (for continuity)

- Addendum 006 — branch `infra/batch-010-addendum-006-arma-addon-ownership`, PR #36, commit `9b34ee2`.
- Addendum 007 — branch `infra/batch-010-addendum-007-provider-access-verification`, PR #37, commit `ed0c2ff`.
- Addendum 003/004/005 — commit `e27d9ea` (base of the stack).

---

## Classification vocabulary compliance

Every pricing classification in this report uses the owner-mandated seven-term vocabulary: Not investigated; Blocked by repository access; Published but unverified; Historical pricing; Owner-approved pricing; Custom quote; Not published after verified investigation. The terms "NOT PUBLISHED" and "NO SOURCE" are not used for inaccessible repositories; the Cannabis repository is classified **Blocked by repository access** and Law Shield is classified **Custom quote**.

**Approval gate status: CLOSED.** No Stripe catalogue object was created. No production configuration was changed. No new spending was incurred. No duplicate infrastructure was created.
