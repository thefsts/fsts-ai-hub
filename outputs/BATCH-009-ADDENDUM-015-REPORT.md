# BATCH 009 ADDENDUM 015 — P0 Infrastructure Repair Closeout and Core Hub Configuration

**Lane:** FSTS Master Configuration PM / Chat 1 (Ninja AI)
**Date:** 2026-12-29
**Standard:** `fsts.batch009.addendum015.v1`
**Registry block:** `batch009Addendum015` in `config/integrations.json`
**Matrix section:** `docs/operations/CONFIGURATION-MATRIX.md` §27

**Scope discipline observed:** verification and correction only. No provider deployment was created, no Stripe write was made, no spending was authorised, no Resend change was made and no production activation was performed. The three ARMA infrastructure repairs reported in Addendum 014 are accepted as applied and were not repeated. **Foundational configuration is NOT complete** — see §5.

---

## 1. ARMA infrastructure preservation

### 1.1 Bindings verified (no changes made)

All eight ARMA projects were re-read from the Vercel API. Each still carries the correct bindings:

| Project | preview + development `VITE_CONVEX_URL` | production `VITE_CONVEX_URL` |
|---|---|---|
| arma-sentinel | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| arma-command-center | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| arma-domus | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| arma-alert | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| arma-attorney-portal | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| arma360-admin | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| arma360-schools | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| arma360-partner | `https://striped-lemur-561.convex.cloud` | `https://wry-starling-882.convex.cloud` |

Project 1799071: production `wry-starling-882`, development `striped-lemur-561`. All eight development/preview application bindings are preserved. **Chat 1 made no ARMA change this addendum.**

### 1.2 Historical preview artifacts — CORRECTS ADDENDUM 014

The directive required that historical preview artifacts be verified separately from current environment settings. That verification found a material error in Addendum 014.

256 preview deployments across the eight projects were enumerated and each deployment's full environment-variable name list was fetched individually:

- **158 preview deployments carried `VITE_CONVEX_URL` in their build environment.**
- **64 preview deployments carried `CONVEX_DEPLOY_KEY` — a privileged credential — in their build environment.**

| Project | previews | with `VITE_CONVEX_URL` | with `CONVEX_DEPLOY_KEY` |
|---|---|---|---|
| arma-sentinel | 32 | 32 | 32 |
| arma-command-center | 32 | 32 | 32 |
| arma-domus | 32 | 32 | 0 |
| arma-alert | 30 | 30 | 0 |
| arma-attorney-portal | 32 | 32 | 0 |
| arma360-admin | 32 | 0 | 0 |
| arma360-schools | 32 | 0 | 0 |
| arma360-partner | 32 | 0 | 0 |

The oldest preview, `dpl_EFm8jHTDpepCJXq6gDsjrZSfWR3p` (created 2026-08-13, branch `audit/arma-live-demo-readiness`), carried **both** `VITE_CONVEX_URL` and `CONVEX_DEPLOY_KEY`.

Addendum 014 stated that preview deployments "compiled the value as undefined". That statement is **wrong**: older preview builds did receive these variables, and for sentinel and command-center they received a deploy key as well.

**Retrievability limit:** Vercel does not retain the artifacts. `GET /v6/deployments/<uid>/files` returns `404 "File tree not found"`, `GET /v2/deployments/<uid>/events` returns `[]`, and every preview URL returns `302` to `https://vercel.com/sso-api`. Byte-level verification of historical bundles is therefore impossible from this lane. Whether any old bundle embedded a production endpoint is **unresolved** and is recorded as an owner action.

### 1.3 Chat 2 handoff

Chat 2 is to run authenticated functional testing of the ARMA preview/development bindings against `striped-lemur-561`. Chat 1 made no ARMA changes and did not touch any ARMA environment variable.

---

## 2. OPERON credential recovery

### 2.1 Historical finding corrected

Production backend `groovy-mouse-304` already carries **2,163 functions including 22 `geofence/*` functions** (lastDeployTime 2026-09-29T07:55:50Z). The earlier finding that geofence functions were never deployed and that live geofence operations fail at runtime is **retracted**. The registry has been corrected.

The genuine gap is the **development** deployment `nautical-buffalo-821`, which is roughly seven months stale: 1,136 functions, 0 geofence functions.

### 2.2 Credential handling

Two scoped replacement credentials were already generated in the prior session:

- production: `/root/.fsts-temp/operon_prod_deploy_key.txt` (prefix `prod:groovy-mouse-304`)
- development: `/root/.fsts-temp/operon_dev_deploy_key.txt` (prefix `dev:nautical-buffalo-821`)

Their values were **not** published or transferred through chat, and are not recorded anywhere in the repository. **No production deployment was triggered** — an unnecessary deployment was not run solely to test the historical failure.

### 2.3 Owner action (GitHub secret write)

The GitHub token available to this chat is scoped to `thefsts/fsts-ai-hub` only, so a secret write to `thefsts/operon-crm` is not permitted. The exact dashboard action is:

1. Open `https://github.com/thefsts/operon-crm` → **Settings** → **Environments** → **Production**.
2. **Add environment secret**, name `CONVEX_DEPLOY_KEY`.
3. Paste the value from `/root/.fsts-temp/operon_prod_deploy_key.txt` (the `prod:groovy-mouse-304` token).
4. If a development deploy workflow exists, repeat for the **Development** environment with `/root/.fsts-temp/operon_dev_deploy_key.txt`.

Do not paste the value into ordinary chat.

---

## 3. Core hub identity correction

### 3.1 Authoritative mappings (verified live 2026-12-29)

| Hub | Project ID | Slug | Development | Production |
|---|---|---|---|---|
| FSTS API Hub | **3046278** | `FSTS_API_Hub` | `merry-mockingbird-631` | none |
| FSTS AI Hub | **3045957** | `fsts-ai-hub` | `standing-dotterel-776` | none |
| FSTS Compliance Core | **3046274** | `fsts-compliance-core` | `dusty-kookabura-339` | none |

### 3.2 Corrections applied

- **`outputs/BATCH-009-ADDENDUM-014-REPORT.md` §7** (both the workspace copy and the repo copy): the three project IDs were swapped. Replaced with the authoritative mappings plus a dated correction note.
- **`config/integrations.json`**: 14 targeted text corrections removing stale "0 functions deployed", "33 modules never pushed" and "geofence never deployed" statements and replacing them with verified live counts. JSON re-validated; `node scripts/validate-config.mjs` → 0 errors.

### 3.3 Verified live state

| Hub | functions | modules | HTTP actions | env var names (names only) |
|---|---|---|---|---|
| FSTS API Hub | 121 | 20 | 0 | `API_HUB_ENV`, `API_HUB_SIGNING_ALGORITHM`, `DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY` |
| FSTS AI Hub | 2 | — | 1 (`GET /v1/health`) | `SERVICE_NAME` |
| FSTS Compliance Core | 216 | 28 | 0 | (none) |

- FSTS AI Hub health: `https://standing-dotterel-776.convex.site/v1/health` → `200 {"architecture":"headless-convex","service":"fsts-ai-hub","status":"ok","version":"0.1.0"}`.
- FSTS Compliance Core data tables are all empty (tenants, products, serviceIdentities, integrationRegistrations, environments, principals).
- All three `/version` endpoints return 200.

**No duplicate HTTP bootstrap interface or gateway was created.** Existing governed invocation contracts are reused.

---

## 4. Hub repair reconciliation

The five proposed hub repairs were reconciled against implemented source (`arma-api-hub`, `fsts-ai-hub`, `FSTS-COMPLIANCE-CORE`) and live Convex function specs.

### 4.1 Claims that are stale

| Proposed repair | Status | Evidence |
|---|---|---|
| No service registry write path | **STALE** | `arma-api-hub/convex/services.ts:64` — `export const register = internalMutation` exists |
| No nonce replay protection | **STALE** | `nonces.ts` — `isReplay` / `record` / `purgeExpired` exist |
| No idempotency | **STALE** | `idempotency.ts` — `begin` / `complete` / `get` / `purgeExpired` exist |
| No per-service rate limiter | **PARTIALLY STALE** | `costControls.ts:consumeRateLimit` + `rateLimitWindows` table exist at the Convex layer, but are not wired into any HTTP transport |
| `/readyz` does not exist | **STALE IN SOURCE** | `arma-api-hub/apps/api/src/app.ts` implements `GET /healthz`, `GET /readyz` and `POST /v1/validate`. The Fastify app is not deployed (no `vercel.json`/Dockerfile/fly.toml/wrangler.toml; not among the 57 Vercel projects) |

### 4.2 Genuine remaining blockers

1. No HTTP transport deployed for FSTS API Hub (0 HTTP actions) or FSTS Compliance Core (0 HTTP actions).
2. No `/internal/bootstrap` HMAC handshake exists anywhere in source (grep found none).
3. `tenantId` claim enforcement is not wired at the gateway boundary (only schema-level `tenantScopeSchema`).
4. The rate limiter is not wired to `/v1/validate`.
5. Hub-to-hub base URLs (`API_HUB_BASE_URL`, `COMPLIANCE_HUB_BASE_URL`) are unset because no production hub deployment exists.

### 4.3 Registered service state on `merry-mockingbird-631`

- `systems`: 5 rows (`regivanta`, `qualivanta`, `fsts-ai-hub`, `fsts-api-hub`, `fsts-compliance-core`), all `environment=DEVELOPMENT`, `lifecycle=DEVELOPMENT`, `owner=fsts-platform`.
- `services`: 2 rows (`svc-regivanta-production-assurance`, `svc-qualivanta-release-assurance`), both `environment=DEVELOPMENT`, `killSwitchEngaged=true`, `authorizedTenantIds=[]`.
- `serviceIdentities`: 2 rows (`local-dev-key-regivanta-0001`, `local-dev-key-qualivanta-0001`), both `state=PENDING`, `algorithm=HMAC-SHA256`.
- `killSwitches`: 2 rows, both `engaged=true`.
- `credentials`, `capabilities`, `policies`, `contracts`: all empty.

### 4.4 Registration descriptors

On branch `config/qualivanta-regivanta-registration` of `arma-api-hub` (commit `2351dc7`, 2026-12-28): `contracts/products/qualivanta.release-assurance.register.json` and `contracts/products/regivanta.production-assurance.register.json`. Additive configuration only; not applied.

---

## 5. Foundational configuration — NOT COMPLETE

Foundational configuration is **not** complete. ARMA infrastructure repairs succeeded, but the following remain open.

### 5.1 Core hub service identity and integration configuration

Recorded but **not operational**. Identity rows exist on `merry-mockingbird-631` as DEVELOPMENT/PENDING with kill switches engaged and no HTTP transport. No production hub deployment exists for any of the three hubs.

### 5.2 QUALIVANTA backend and provider configuration

- Convex: development `optimistic-caiman-593` has 107 functions; **production `helpful-woodpecker-132` has 0 functions**.
- Vercel `qualivanta-system` (`prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP`): `ssoProtection: {"deploymentType": "all"}`, `passwordProtection: null`.
- **New finding:** `https://app.qualivanta.tech` now returns `302` → `https://vercel.com/sso-api`. Because protection is `all`, the custom production domain is behind Vercel SSO. `www.qualivanta.tech` returns 200 from a separate `qualivanta-site` project (`prj_RSN65ZJwhto58T3w8umWVNbPjzJn`). **Chat 1 did not change protection.**
- Staging `qualivanta-system-staging` (`prj_mCKDY9UuskaHa91dClaKhRoOgwXY`): `all_except_custom_domains`, no R2 variables.
- Provider status: **not verified operational** — environment-variable names exist, but production Convex has 0 functions and the app domain is SSO-protected.

### 5.3 REGIVANTA backend and provider configuration

- Convex: development `vivid-pony-158` has 0 functions; production `perfect-ferret-465` has 0 functions.
- Vercel `regivanta-system` (`prj_IwRO2mNfehpcFxqzGYTvdqbS0an8`): `all_except_custom_domains`; `https://app.regivanta.com` returns 200.
- Provider status: **not verified operational** — environment-variable names exist, but both Convex deployments have 0 functions.

### 5.4 Independent R2 credential placement and cross-bucket denial testing

- Tokens: `fsts-qualivanta-production-rw` (id `215fa24b2793473568f67d6b20d856b9`) and `fsts-regivanta-production-rw` (id `673c6308d1534975864f07c42be5853d`), both `active`, permission `Workers R2 Storage Bucket Item Write`, each scoped to exactly one bucket.
- Buckets exist: `fsts-qualivanta-production` (created 2026-12-21T00:58:28Z) and `fsts-regivanta-production` (created 2026-12-21T00:57:56Z).
- Vercel placement: `qualivanta-system` and `regivanta-system` each carry `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY` as **sensitive, production-only** variables. Values are API-redacted and cannot be read by this lane.
- **Cross-bucket denial test: NOT EXECUTED LIVE.** Only policy-level scope verification was possible, and it confirms correct single-bucket isolation. The live denial test is an owner action.

### 5.5 Sentry and UptimeRobot authorization verification

- Sentry: org `full-stack-tech-solutions`, projects `qualivanta-system` and `regivanta-system`. Read 200; write 403. **Read-only.**
- UptimeRobot: 4 monitors; read `ok`, write `not_authorized`. **Read-only.**

### 5.6 Master pricing reconciliation

- Gate: `config/pricing-approval-gate.json`, standard `fsts.pricing-approval-gate.v4`, lastVerified 2026-12-29, **258 rows, 21 open discrepancies** (PRICE-01..PRICE-21), status `READ-ONLY / AWAITING OWNER + MASTER PM APPROVAL`.
- Stripe re-verified read-only: test catalog **0 products, 0 prices**. No Stripe write was made. Stripe remains closed.
- The live catalog is **unknown** — no live-scope key is authorised. An empty test catalog does not prove the live catalog is empty.

---

## 6. Database retirement evidence

Neither project was deleted. Deletion is left to the owner.

### 6.1 ARMA Geofence

- Project 1824179, slug `arma-geofence`, development `precise-roadrunner-520`, production none, created 1773765485097.
- Verified: 0 functions, 0 environment variables, 0 storage, no tables.
- Dependency check: grep across `/workspace/repos` found references only in documentation (`CONVEX-PROJECT-INVENTORY.md`, `CONFIGURATION-MATRIX.md`, `config/integrations.json`). No code or configuration references. A scan of all 57 Vercel projects' environment variables returned 0 hits. No `convex.json` binds the deployment.

### 6.2 ARMA Core Secure

- Project 1824171, slug `arma-core-secure`, development `robust-jaguar-701`, production none, created 1773765432801.
- Verified: 0 functions, 0 environment variables, 0 storage, no tables.
- Dependency check: grep across `/workspace/repos` found references only in documentation (`CONVEX-PROJECT-INVENTORY.md` lines 55–56, `CONFIGURATION-MATRIX.md`, `config/integrations.json`). No code or configuration references. A scan of all 57 Vercel projects' environment variables (`decrypt=true`) returned 0 hits. No `convex.json` binding and no repository binding.

**Retirement evidence:** both projects are empty and dependency-free and are safe to delete.

---

## 7. Actual configuration changes made this addendum

No provider-side change was made. All changes are repository documentation/registry changes:

1. `config/integrations.json` — 14 targeted text corrections (stale hub and OPERON statements) and a new `batch009Addendum015` block.
2. `docs/operations/CONFIGURATION-MATRIX.md` — §27 appended.
3. `outputs/BATCH-009-ADDENDUM-014-REPORT.md` — §7 project-ID swap corrected (both workspace and repo copies).
4. `outputs/BATCH-009-ADDENDUM-015-REPORT.md` — this report.

Validation: `node scripts/validate-config.mjs` → 0 errors, 0 warnings. `node scripts/scan-secrets.mjs` → 184 files scanned, 0 findings.

---

## 8. Remaining owner actions

1. **OPERON:** add GitHub secret `CONVEX_DEPLOY_KEY` to `thefsts/operon-crm` (Production environment) from `/root/.fsts-temp/operon_prod_deploy_key.txt`.
2. **QUALIVANTA app domain:** confirm intent for `app.qualivanta.tech`. `qualivanta-system` has `ssoProtection: all`, so the custom production domain returns 302 to Vercel SSO. If public access is intended, change Deployment Protection to exclude custom domains.
3. **R2:** run the cross-bucket denial test (PUT to the other bucket with each key should return 403 `AccessDenied`) or grant a read-only test credential.
4. **Monitoring:** grant Sentry and UptimeRobot write-capable tokens if configuration writes are required.
5. **Pricing:** approve the master pricing matrix and resolve the 21 open discrepancies before any Stripe catalog change.
6. **Retirement:** delete `arma-geofence` (1824179) and `arma-core-secure` (1824171) when ready.
7. **ARMA historical exposure:** confirm no historical preview bundle embedded a production endpoint; rotate the `CONVEX_DEPLOY_KEY` that was present in 64 preview build environments.

---

## 9. Software blockers

1. FSTS API Hub has no HTTP transport (0 HTTP actions); the Fastify app in `arma-api-hub` is not deployed.
2. FSTS Compliance Core has no HTTP transport (0 HTTP actions).
3. No production hub deployment exists for any of the three hubs; hub-to-hub base URLs are unset.
4. No `/internal/bootstrap` HMAC handshake exists in source.
5. `tenantId` claim enforcement is not wired at the gateway boundary.
6. The rate limiter is not wired to `/v1/validate`.
7. QUALIVANTA production Convex (`helpful-woodpecker-132`) has 0 functions; REGIVANTA development and production Convex have 0 functions.

---

## 10. Status

| Item | Status |
|---|---|
| ARMA infrastructure preserved | Verified, no changes |
| Historical preview artifacts | Verified — Addendum 014 corrected; unresolved exposure question |
| OPERON production geofence functions | Verified present (22); finding corrected |
| OPERON replacement credentials | Generated; owner must install |
| Core hub identities | Corrected in registry and reports |
| Hub repair reconciliation | Complete — 4 stale claims, 5 genuine blockers |
| Foundational configuration | **NOT COMPLETE** |
| Database retirement evidence | Recorded; deletion left to owner |
| Stripe | Closed — no writes |
| New spending / feature development / Resend changes / production activation | None |

---

## 11. Delivery record

- Branch: `infra/batch-009-addendum-015-core-hub-closeout`
- Commit: `2b69fed`
- Pull request: #43 (https://github.com/thefsts/fsts-ai-hub/pull/43), stacked on PR #41 (`infra/batch-009-addendum-014-arma-repair`)
- Validation at commit: `validate-config.mjs` 0 errors / 0 warnings; `scan-secrets.mjs` 185 files, 0 findings
