# FSTS Convex Project Inventory and Naming Standard

**Batch 008 — refreshed after the owner completed the four duplicate project removals (Addendum 005)**

Authoritative inventory of every Convex project in FSTS team `ARMA` (team id 447824), verified through the Convex Platform API (`GET /v1/teams/447824/projects`), `convex function-spec`, and an HTTP liveness probe against `https://<deployment>.convex.cloud/version` for every deployment.

- Projects: **22** (down from 26 — the owner deleted four duplicate projects directly in the Convex dashboard)
- Deployments: **33**
- Display names corrected across Batch 007 and Batch 008: **21**
- Deleted by owner: **4**

> **Addendum 022A correction (2026-12-29, authoritative).** The Master PM independently verified the live Convex dashboard. Two development assignments in this document were stale and are corrected: **ARMA System 360** (project 1799071) development is `striped-lemur-561` (not "no dev deployment"), and **ARMA Cannabis System** (project 3096074) development is `gregarious-seahorse-139` (an existing `dev/standalone` deployment within the Cannabis project, not "unassigned"). Environment type is taken only from Convex Management API `devDeploymentName` / `prodDeploymentName` metadata, never inferred from a deployment name. The authoritative 022A table is recorded in `config/integrations.json` (`addendum022A`).

## Naming rules applied

- Display name carries the official FSTS product name.
- Project slug is immutable and is preserved: it is the identifier repositories and deploy keys bind to.
- Project ID, deployment names, deployment URLs, credentials and application bindings are never changed by a rename.
- Deployment identifiers are never renamed for display purposes.
- Partner systems are labelled as partner systems and are not presented as FSTS-owned commercial products.

A rename changes the display name only. Project id, project slug, deployment names, deployment URLs, environment variables, credentials and every application binding are untouched. The slug is what repositories and deploy keys bind to, so it is deliberately left as-is even where it contains a historical typo.

## Owner-managed deletions (verified, not performed by the AI)

The database cleanup phase is complete. Four duplicate projects were deleted by the owner through the Convex dashboard and verified in Batch 008 Addendum 005: each is absent from `GET /v1/teams/447824/projects`, and each deleted deployment returns HTTP 404 on `/version`.

| Project id | Display name at deletion                              | Slug                      | Deployment(s)                                  | Data at deletion      | Authoritative replacement             |
| ---------- | ----------------------------------------------------- | ------------------------- | ---------------------------------------------- | --------------------- | ------------------------------------- |
| 1824186    | `FSTS Corporate Website`                              | `FSTS_Corporate_Website`  | `shiny-pony-764`                               | —                     | 1818837 / `vivid-toad-57` (134 leads) |
| 2533419    | `ARMA Law Shield (Partner System - legacy duplicate)` | `ARMA_Law_Shield`         | `abundant-hummingbird-953`, `greedy-heron-832` | 4 tables, 0 documents | 3095920 / `perfect-capybara-241`      |
| 3046371    | `FSTS Compliance Hub`                                 | `fsts-complaince-hub`     | `tough-seahorse-444`                           | 0 tables              | 3046274 / `dusty-kookabura-339`       |
| 3734235    | `arma 360 command-center`                             | `arma-360-command-center` | `fearless-porcupine-132`                       | 0 tables              | 1799071 / `wry-starling-882`          |

No authoritative project was touched and no data was lost. The corporate website lead data (134 records) remains in `vivid-toad-57` and has a verified backup.

## Law Shield ownership correction

`Law Shield` is a **partner system**, not an FSTS-owned commercial product. Two display names were corrected in Batch 008 so the inventory no longer presents it as an FSTS product line:

| Project id | Before            | After                                                                        |
| ---------- | ----------------- | ---------------------------------------------------------------------------- |
| 3095920    | `FSTS Law Shield` | `Law Shield (Partner System)`                                                |
| 2533419    | `ARMA Law Shield` | `ARMA Law Shield (Partner System - legacy duplicate)` (now deleted by owner) |

`3095920` remains the authoritative Law Shield backend (54 prod functions, prod `perfect-capybara-241`, dev `modest-aardvark-280`).

## Before-and-after naming inventory

| Project id | Previous display name    | Current display name             | Slug (unchanged)       | Dev deployment           | Prod deployment             | Functions (dev / prod) | Disposition |
| ---------- | ------------------------ | -------------------------------- | ---------------------- | ------------------------ | --------------------------- | ---------------------- | ----------- |
| 1799071    | `arma-platform`          | **ARMA System 360**              | `arma-platform`        | `striped-lemur-561`      | `wry-starling-882`          | — / 1112               | keep        |
| 1809949    | `—`                      | **APEX TRIBUTUM AI**             | `apex-tributum-ai`     | `cheery-jaguar-311`      | `ceaseless-hummingbird-357` | 0 / 0                  | keep        |
| 1818837    | `FSTS-WITH-CRM`          | **FSTS Corporate Website Leads** | `fsts-with-crm`        | `tidy-dachshund-729`     | `vivid-toad-57`             | 0 / 4                  | keep        |
| 1818848    | `operon crm `            | **FSTS OPERON CRM**              | `operon-crm`           | `nautical-buffalo-821`   | `groovy-mouse-304`          | 1136 / 2163            | keep        |
| 1818887    | `—`                      | **Euphoric LS**                  | `euphoric-ls`          | `elated-chameleon-623`   | `—`                         | 0 / —                  | keep        |
| 1824171    | `arma-core-secure`       | **ARMA Core Secure**             | `arma-core-secure`     | `robust-jaguar-701`      | `—`                         | 0 / —                  | keep        |
| 1824179    | `arma-geofence`          | **ARMA Geofence**                | `arma-geofence`        | `precise-roadrunner-520` | `—`                         | 0 / —                  | keep        |
| 1825700    | `loanexis-website`       | **LoanExis Website**             | `loanexis-website`     | `gregarious-stoat-477`   | `chatty-octopus-520`        | 0 / 33                 | keep        |
| 1897771    | `Safeplay-network`       | **SafePlay Network**             | `safeplay-network`     | `handsome-ox-126`        | `lovable-mastiff-231`       | 18 / 0                 | keep        |
| 1924841    | `Civiv Stone Tax Site`   | **Civic Stone Tax**              | `civiv-stone-tax-site` | `—`                      | `cautious-peacock-467`      | — / 0                  | keep        |
| 2069538    | `Goodie box`             | **Goodie Box**                   | `goodie-box`           | `—`                      | `laudable-parakeet-367`     | — / 0                  | keep        |
| 2484756    | `be secure services`     | **Be Secure Services**           | `be-secure-services`   | `doting-puffin-606`      | `—`                         | 13 / —                 | keep        |
| 2527710    | `taya-dashboard `        | **FSTS TAYA**                    | `Taya`                 | `clean-marlin-94`        | `uncommon-cobra-336`        | 408 / 664              | keep        |
| 2866614    | `SERVEXA`                | **FSTS SERVEXA**                 | `SERVEXA`              | `wooden-eel-922`         | `whimsical-ibex-864`        | 0 / 0                  | keep        |
| 2873550    | `FSTS-REGIVANTA`         | **FSTS REGIVANTA**               | `fsts-REGIVANTA`       | `vivid-pony-158`         | `perfect-ferret-465`        | 0 / 0                  | keep        |
| 2888066    | `Patches`                | **FSTS PATCHES**                 | `patches`              | `combative-peacock-959`  | `handsome-gopher-116`       | 0 / 78                 | keep        |
| 2890657    | `qualivanta`             | **FSTS QUALIVANTA**              | `qualivanta`           | `optimistic-caiman-593`  | `helpful-woodpecker-132`    | 107 / 0                | keep        |
| 3045957    | `fsts-ai-hub`            | **FSTS AI Hub**                  | `fsts-ai-hub`          | `standing-dotterel-776`  | `—`                         | 2 / —                  | keep        |
| 3046274    | `fsts-compliance-core`   | **FSTS Compliance Core**         | `fsts-compliance-core` | `dusty-kookabura-339`    | `—`                         | 0 / —                  | keep        |
| 3046278    | `—`                      | **FSTS API Hub**                 | `FSTS_API_Hub`         | `merry-mockingbird-631`  | `—`                         | 121 / —                | keep        |
| 3095920    | `FSTS Law Shield`        | **Law Shield (Partner System)**  | `law-shield`           | `modest-aardvark-280`    | `perfect-capybara-241`      | 0 / 54                 | keep        |
| 3096074    | `ARMA — Cannabis System` | **ARMA Cannabis System**         | `ARMA_Cannabis_System` | `gregarious-seahorse-139` | `proficient-marmot-12`      | — / 0                  | keep        |

## Dispositions

### Keep — 22 projects

All 22 remaining projects are retained with their current ids, slugs, deployments and bindings. No retirement candidates remain: the three flagged in Batch 008 were deleted by the owner and verified.

## Convex naming and the shared manifest

The manifest key `arma-api-hub` is retained as a stable identifier because the connection records reference it, and `displayName: "FSTS API Hub"` is recorded alongside it. The Convex project itself is named `FSTS API Hub` with slug `FSTS_API_Hub`.

## Related Batch 008 configuration gaps

- `ARMA_TRUSTED_ISSUER` is unset on `merry-mockingbird-631` (FSTS API Hub). The authorization layer fails closed, so no caller can authenticate. ADR-0005 forbids inventing an issuer; this is an owner decision.
- `VITE_CONVEX_URL` on the `arma-sentinel` and `arma-command-center` Vercel projects still points at the dead `joyous-jellyfish-974`. The controlled correction to `wry-starling-882` is prepared and awaits owner approval.
- The three core hubs have development deployments only; no production deployment exists.

## ARMA Cannabis System — Clerk application (Batch 010 Addendum 009)

The ARMA Cannabis System uses an **independent** Clerk application, separate from ARMA System 360. ARMA System 360 credentials must not be shared with it.

| Field | Value |
|---|---|
| Clerk application id | `app_3O8U4ENmrcB9JfEa5tc5du37MmY` |
| Clerk instance id | `ins_3O8U4I83wWq8xbQbSZDKW5JynA7` |
| Convex project | `3096074` (`ARMA_Cannabis_System`) |
| Convex production deployment | `proficient-marmot-12` |
| Vercel project | `arma-cannabis-system` (`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`) — renamed 2026-12-30 from `arma-cannabis-security-logistics`; project ID preserved |
| Vercel custom domains | `armacannabis.com` (apex 308 → `www.armacannabis.com`), `www.armacannabis.com` — both verified 2026-12-30; `fs-cannabis-dashboard-app.vercel.app` retained |
| Vercel env vars | **5** — `VITE_CONVEX_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN` (all `preview,development`; production not activated) |
| Vercel linked repo | `thefsts/arma-cannabis-security-logistics` (branch `main`) — link updated 2026-12-29; the earlier `fstechsolutions/fs-cannabis-dashboard-app` binding is superseded |
| Accessible repo | `thefsts/arma-cannabis-security-logistics` — scaffold branch `scaffold/standalone-cannabis-foundation` @ `f08d121` |

**Verification status:** the Clerk application exists, but its auth implementation, environment variables, tenant isolation, instance type and JWT issuer cannot be verified until the authoritative application repository and the Clerk secret/publishable keys are available. Classification: **Blocked by repository access**. The Convex production deployment `proficient-marmot-12` responds 200 on `/version`; `.convex.site` returns 404 (no HTTP actions enabled).

## Batch 010 Addendum 010 — Convex findings

### ARMA System 360 environment isolation (project 1799071, `arma-platform`)

`wry-starling-882` is the shared production deployment for the ARMA System 360 Vercel projects. Addendum 009 had bound `arma-sentinel` and `arma-command-center` preview and development environments to it. Those bindings were deleted in Addendum 010 (CFG-010-01, CFG-010-02), and the same defect was found and narrowed to production-only on `arma-alert`, `arma-domus` and `arma-attorney-portal` (CFG-010-03 to CFG-010-05). Every ARMA Vercel project now has exactly one `VITE_CONVEX_URL` entry targeting `[production]` only.

**Development deployment exists: `striped-lemur-561`** (confirmed by Convex Management API `devDeploymentName` metadata under Addendum 022A; earlier Addendum 010 text incorrectly stated no development deployment existed). Production is `wry-starling-882`. Legacy endpoints `joyous-jellyfish-974` and `acoustic-snake-288` both return 404. See `docs/operations/ARMA-ENVIRONMENT-ISOLATION-PROPOSAL.md`.

`arma-sentinel` and `arma-command-center` production `VITE_CONVEX_URL` still points at the dead `joyous-jellyfish-974`. The correction to `wry-starling-882` (PROP-010-01) is prepared with smoke tests and rollback, and awaits owner approval (D-010-01).

### Project 1824179 (`arma-geofence`) — retirement candidate

Development deployment `precise-roadrunner-520`: `/version` 200 (version `20261221T010119Z-bbaa04ba5dc8`), **no public functions** (all probes return "Could not find public function"), `.convex.site` 404, **zero references** in the eight cloned repositories and in the environment variables of all 57 Vercel projects, **no deployment key** in circulation. The live geofence engine is in `thefsts-arma-system-360-platform/convex/geofence/geofenceEngine.ts` on `wry-starling-882`, consumed by Command Center only. Deletion is an owner action (D-010-04). See `docs/operations/ARMA-GEOFENCE-PROJECT-1824179-RETIREMENT-EVIDENCE.md`.

### Project 3096074 (`ARMA_Cannabis_System`)

Production deployment `proficient-marmot-12`: `/version` 200, `.convex.site` 404, function probe on `POST /api/query` returns a bare "Server Error" (functions appear to exist but error on unauthenticated input). Management access is not available, so the function set cannot be enumerated. Convex management access for project 3096074 is requested under D-010-06.

**Development deployment `gregarious-seahorse-139`** (confirmed by Convex Management API `devDeploymentName` metadata under Addendum 022A): an existing `dev/standalone` deployment within project 3096074. It is not a separate or duplicate project. Its schema, deployment history and configuration are to be inspected without overwriting; it is the approved development backend for the Cannabis project. Earlier reports that called it "unassigned" or "undiscovered" are superseded.

### Convex management access — not available

The supplied deploy key is rejected by the Convex CLI ("Please set CONVEX_DEPLOY_KEY to a new key…") and the Vercel-stored keys are `{"v","c","k"}` envelopes the CLI does not accept. Project-level management — creating a development deployment, listing tables, documents and storage — is therefore not possible. All Convex state in this inventory was established from public `/version` endpoints and repository configuration only.

### Other live deployments confirmed in Addendum 010

| System | Convex deployment | Evidence |
| --- | --- | --- |
| OPERON CRM | `groovy-mouse-304` | `/version` 200; confirmed in the production bundle at `app.operoncrm.com` |
| TAYA | `uncommon-cobra-336` | `/version` 200; confirmed in the production bundle at `app.fstsclientsystem.com`; pinned in `.github/workflows/manual-convex-prod-deploy.yml` |
| Law Shield | `perfect-capybara-241` | `/version` 200; confirmed in the production bundle at `app.armalawshield.com` |

OPERON CRM has its own independent geofence module (`apps/convex/convex/geofence/`, 7 files, 1,351 lines, tables `geofences`/`geofenceCampaigns`/`geofenceTriggers`/`locationHistory`, org-scoped, zero ARMA references, PR #77 commit `08abe14`). No ARMA geofence code was transferred into OPERON and none is required. The OPERON database and the ARMA database remain separate.

## Batch 010 Addendum 013 — Convex findings (independent verification)

### ARMA System 360 — production `wry-starling-882` vs development `striped-lemur-561`

Both deployments respond 200 on `/http/health` (`{"status":"ok","service":"arma-convex"}`). Their function layers behave very differently:

- **Development `striped-lemur-561` is functionally healthy.** `orgs:list` returns `Uncaught Error: Unauthenticated at requireAuth (../../convex/auth/helpers.ts:43:17) at async handler (../convex/orgs.ts:63:23)`; `geofence/geofenceEngine:listZones` with `{"orgId":"synthetic-org"}` returns `ArgumentValidationError: Value does not match validator. Path: .orgId Validator: v.id("orgs")`; `getZone` reports the missing `zoneId` with validator `v.object({zoneId: v.id("geofence_zones")})`; a nonexistent path returns `Could not find public function`. These are correct per-function structured responses.
- **Production `wry-starling-882` is not functionally ready.** Every probed function path — eleven paths including the nonexistent `nonexistent:foo` and `_system/frontend:list` — returns a bare deployment-level `{"status":"error","errorMessage":"[Request ID: ...] Server Error"}`. Reproduced three times over 35 seconds. It is not rate limiting (HTTP 200, no `Retry-After`), not CORS (identical with an `Origin` header), and not routing (an empty path returns `BadConvexFunctionIdentifier`). Production function presence is therefore not proof of functional readiness.

Environment isolation is now correct: the Vercel environment-variable read-back shows all five ARMA projects with `VITE_CONVEX_URL` preview+development = `https://striped-lemur-561.convex.cloud` and production = `https://wry-starling-882.convex.cloud`. Preview protections are in place on all five (`ssoProtection: all_except_custom_domains`, `gitForkProtection: true`; a live preview URL returns 302 "Protected by Vercel Authentication"). `arma-alert` and `arma-domus` still lack `CLERK_JWT_ISSUER_DOMAIN` and `CLERK_SECRET_KEY`, and `arma-attorney-portal` lacks `CLERK_JWT_ISSUER_DOMAIN`. The ARMA production Clerk instance `prepared-molly-42` is `test_mode: true` with `instance_environment_type: development` — recorded as a separate outstanding action.

### OPERON CRM — production `groovy-mouse-304` vs development `nautical-buffalo-821`

- **Correction to the earlier finding:** production Geofence functionality **was** deployed. Production carries 22 geofence functions (consistent with the 22 exports in `convex/geofence/` plus the `geofenceTables` schema constant), inside 2,163 total functions. The earlier statement that production Geofence had never been deployed is withdrawn.
- **Production is not functionally ready.** `/http/health` returns 200 with `{"ok":false,"missingRequired":["CONVEX_DEPLOYMENT"],"warnings":[]}`; `CLERK_JWT_ISSUER_DOMAIN` is present, all `STRIPE_*` variables are absent. Every probed function path returns the same bare deployment-level Server Error seen on ARMA production.
- **Development `nautical-buffalo-821` is outdated.** `/http/health` returns "No matching routes found". All seven geofence paths return `Could not find public function` — zero geofence functions, confirming the 1,136-function count. `campaigns:listCampaigns`, `workforce:listWorkers` and `socialMedia:listPosts` are also absent. Dispatch exists but with **pre-hardening validators that omit `actingUserId`**: `dispatch:listJobs` accepts `{assignedUserId?, limit?, orgId, status?}`, `getTodaysJobs` and `getDispatchSummary` accept only `{orgId}`, and `getJob` accepts only `{jobId}`. The PR #99 repair (all 11 dispatch exports take `actingUserId` and call `requireOrgMember`) exists in source but is not deployed. The reported `dispatch.ts` authorization defects are therefore confirmed live in the deployed development backend.
- **OPERON preview isolation is a gap.** `VITE_CONVEX_URL` targets production, preview and development; `ssoProtection` is null and `gitForkProtection` is false.

### Convex management access — still not available

The supplied `CONVEX_DEPLOY_KEY` is rejected by the Convex CLI ("Please set CONVEX_DEPLOY_KEY to a new key…"), and the Convex management API returns 404 `RouteNotFound` for `/v1/deployments` and `/v1/teams`. Without a valid key the outdated OPERON development backend cannot be updated from verified source, and the production function spec cannot be enumerated. This is recorded as a blocker for Chat 1 / the owner.

### Other production deployments (comparison probe)

`uncommon-cobra-336` (TAYA), `perfect-capybara-241` (Law Shield) and `proficient-marmot-12` (ARMA Cannabis) all return the same bare Server Error on `nonexistent:foo`, matching the production pattern; `precise-roadrunner-520` returns a structured `Could not find public function`, matching the development pattern. All report version `20261221T010119Z-bbaa04ba5dc8`.

## Batch 010 Addendum 014 — Law Shield partner integration Convex findings

### Law Shield — production `perfect-capybara-241` vs development `modest-aardvark-280`

Convex project `3095920`, slug `law-shield`, team `ARMA` (447824). Both deployments return `/version` 200 with `20261221T010119Z-bbaa04ba5dc8`. The deleted duplicate project `2533419` owned `abundant-hummingbird-953` (production) and `greedy-heron-832` (development); both return 404 and must not be recreated.

- **Production `perfect-capybara-241` is live and the receiver is armed.** `/api/query` on `frontend/readModels:getCallerContext` with `{}` returns `{"status":"success","value":null}`. The HTTP routes `/v1/matters`, `/v1/evidence` and `/v1/evidence/status` return `400 MISSING_SECURITY_HEADERS` without headers and `401 INVALID_SIGNATURE` with a zeroed signature; `GET /v1/matters` returns 404 (POST-only). Because the receiver's fail-closed order is method → kill switch → secret → headers → … → HMAC, a `401 INVALID_SIGNATURE` proves `LAW_SHIELD_ARMA_INTEGRATION_DISABLED` is not `'true'` and `ARMA_TO_LAW_SHIELD_HMAC_SECRET` is present. The production receiver is armed; the policy activation gate remains CLOSED. The durable processor `/arma/processor` is live and returns `401 INVALID_PROCESSOR_TOKEN` without auth.
- **Development `modest-aardvark-280` is stale and empty.** Every probed function path returns `Could not find public function`, and HTTP actions are not enabled. Development integration testing (ARMA dev + Law Shield dev, synthetic data only) is blocked until this deployment is refreshed.
- **Production error redaction correction.** The bare `{"status":"error","errorMessage":"[Request ID: ...] Server Error"}` seen on production deployments is Convex production error redaction, not a broken function layer. On ARMA production `wry-starling-882`, `monitoring/health:pingDatabase` returns `{"ok":true,"timestamp":1798561266885}` and `monitoring/health:getSystemHealth` returns a full healthy component report, which corrects the Addendum 013 conclusion that production was not functionally ready. Development deployments return the structured message for the same conditions.

### Law Shield configuration bindings

- No `convex/auth.config.ts` exists in `thefsts/lawshield`; there is no Clerk issuer binding for the Convex deployment (BLK-014-02).
- The Law Shield Clerk application is independent and live: `clerk.app.armalawshield.com`, instance `ins_3IgDQQAggIvxHnSS4c2508O2Bav`, application name "LawShield (Partner System)", home URL `https://app.armalawshield.com`. It is distinct from ARMA's test-mode Clerk instance `prepared-molly-42.clerk.accounts.dev`.
- The `lawshield-system` Vercel project has nine environment variables, all targeting production only, with no preview or development environment. `LAW_SHIELD_PROCESSOR_CONVEX_HTTP_ENDPOINT` and `CONVEX_HTTP_ENDPOINT` are absent.
- Convex environment values remain unreadable: the supplied `CONVEX_DEPLOY_KEY` is rejected by the CLI and the management API returns 404 `RouteNotFound` (BLK-014-01).

### Stale deployment references

Twelve references to the deleted `abundant-hummingbird-953` remain — six in `thefsts/lawshield` and six in the ARMA repository. `greedy-heron-832` appears nowhere. Correction patches are prepared in `docs/operations/BATCH-010-ADDENDUM-014-STALE-REFERENCE-CORRECTION-PATCHES.md` but are not applied because the GitHub token has write access only to `thefsts/fsts-ai-hub`.
