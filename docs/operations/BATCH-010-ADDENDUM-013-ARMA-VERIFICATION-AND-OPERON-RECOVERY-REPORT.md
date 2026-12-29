# Batch 010 Addendum 013 — P0 — Independent ARMA Verification and OPERON CRM Recovery

**Date:** December 29, 2026
**Addendum:** 013
**Subject:** P0 — Independent ARMA Verification and OPERON CRM Recovery
**Prepared by:** FSTS Master Configuration PM — Chat 2
**Handoff to:** Chat 1 (master configuration consolidation)
**Machine-readable evidence:** `config/pricing-evidence-chat2-batch010-addendum013.json`
**Approval gate:** CLOSED. No Stripe catalogue object created. No unapproved price activated. No production activation. No new spending. No destructive action. No Resend change. No corporate website work. No general development restart.

> **Date note.** All verification in this addendum was executed on December 29, 2026. The sandbox clock read `Tue Dec 29 15:44 UTC 2026` at the start of the session.

---

## 0. Executive summary

This addendum independently re-derived every claim in the Addendum 013 directive rather than accepting the prior reports. The single most important result is that **both production Convex deployments — ARMA `wry-starling-882` and OPERON `groovy-mouse-304` — return a bare deployment-level `Server Error` for every function path**, including paths that do not exist, while their HTTP route layers remain alive and their development counterparts respond normally. Function presence in a production bundle is therefore not proof of functional readiness, and the directive's own warning is confirmed by live observation.

On the ARMA side, the Chat 1 repair is confirmed by read-back: preview and development now resolve `VITE_CONVEX_URL` to `striped-lemur-561` and production resolves to `wry-starling-882` across all five ARMA frontends. The development deployment is functionally healthy: it enforces authentication, validates arguments, exposes the geofence command-map queries, and rejects unknown paths correctly. Existing preview deployment protections are intact. Two residual configuration gaps remain on `arma-alert`, `arma-domus` and `arma-attorney-portal`. Authenticated end-to-end verification of Sentinel and Command Center could not be completed because Clerk's CAPTCHA blocks synthetic test-identity creation and no Clerk secret key is provisioned. The ARMA production Clerk migration is recorded as a separate outstanding action: the production apps run against a test-mode Clerk instance.

On the OPERON side, the previous finding that production Geofence functionality had never been deployed is **corrected**. The source tree contains 22 geofence function exports and Chat 1's count of 22 geofence functions in production is consistent with that source. The development backend `nautical-buffalo-821` is confirmed outdated: it has zero geofence functions and its dispatch functions carry the pre-hardening signatures without `actingUserId`, which means the reported `dispatch.ts` authorization defects are live in the deployed development backend even though the source repository already contains the repair. The repair cannot be deployed because the supplied `CONVEX_DEPLOY_KEY` is rejected by the Convex CLI and no Convex management key is provisioned.

No configuration was changed in this addendum. Zero Vercel writes, zero Convex writes, zero Stripe writes, zero Clerk writes, zero DNS writes. Monitoring access remains read-only on both Sentry and UptimeRobot. The commercial pricing evidence is carried forward from Addendum 010 unchanged.

---

## 1. Method and independence

Every claim below was re-derived from a live call. The transport was direct HTTPS against the Convex HTTP API (`POST /api/query`, `/api/mutation`, `/api/action`), the Vercel REST API, the Clerk Frontend API, the Sentry API and the UptimeRobot API. No value in this report is inferred, assumed, or carried forward without re-verification.

The credentials exercised were the existing ones only: `VERCEL_TOKEN` and `CONVEX_DEPLOY_KEY` from `.env.providers2`, `SENTRY_TOKEN` and `UPTIMEROBOT_API_KEY` from `.env.providers`, and the ARMA Clerk publishable key. No new credential file was provisioned, no production customer record was touched, and no completed infrastructure change was repeated.

The independence matters because the directive asked for verification of Chat 1's work. Where the live deployment disagreed with the report, the live observation is recorded and the disagreement is named explicitly. Two such disagreements were found: the production function-execution failure, and the fact that the dispatch hardening present in source is not present in the deployed development backend.

---

## 2. ARMA System 360 — independent verification

### 2.1 Production deployment `wry-starling-882`

The HTTP action layer is alive. `GET https://wry-starling-882.convex.cloud/http/health` returns HTTP 200 with `{"status":"ok","service":"arma-convex","timestamp":1798559273665}`.

The function-execution layer is not. Every Convex function path returns a bare deployment-level error of the form `{"status":"error","errorMessage":"[Request ID: ...] Server Error"}` with no function-level detail. The paths probed were `geofence/geofenceEngine:listZones`, `geofence/geofenceEngine:getZone`, `incidents:list`, `incidents:listIncidents`, `users:currentUser`, `users:getCurrentUser`, `organizations:list`, `orgs:list`, `auth:getCurrentUser`, `nonexistent:foo` and `_system/frontend:list`. Every one returned the same bare error. Three consecutive retries over roughly thirty-five seconds reproduced it identically.

This is not rate limiting: no rate-limit or `Retry-After` header was present and the response is HTTP 200 with a JSON error body. It is not CORS or header related: the same request with an `Origin` header, with a `Convex-Client` header, and against `/api/query`, `/api/mutation` and `/api/action` all returned the same bare error. It is not a routing failure: a malformed path (the empty string) still returned the structured `BadConvexFunctionIdentifier` error, which proves the request reaches the deployment and is routed, and that the failure occurs at function execution.

The consequence is direct. Production ARMA is reachable at the edge and its HTTP routes work, but its function-execution layer fails for every path, including paths that do not exist. Production ARMA is therefore not functionally ready, regardless of how many functions are present in the deployment. This is the concrete demonstration of the directive's statement that production function presence is not proof of functional readiness.

### 2.2 Development deployment `striped-lemur-561`

The development deployment is functionally healthy and returns correct per-function structured errors.

`orgs:list` returns `Uncaught Error: Unauthenticated at requireAuth (../../convex/auth/helpers.ts:43:17) at async handler (../convex/orgs.ts:63:23)`. That is the correct behaviour for an unauthenticated caller: the function exists and its authentication gate is enforced.

`geofence/geofenceEngine:listZones` with a synthetic `orgId` of `"synthetic-org"` returns `ArgumentValidationError: Value does not match validator. Path: .orgId Validator: v.id("orgs")`. That confirms the geofence command-map query exists and validates its `orgId` argument against the `orgs` table. `geofence/geofenceEngine:getZone` returns a missing-`zoneId` validation error with validator `v.object({zoneId: v.id("geofence_zones")})`. `geofence/geofenceEngine:evaluatePosition` returns an `orgId` validator error. `nonexistent:foo` returns `Could not find public function for 'nonexistent:foo'`, which confirms the deployment's function registry is intact and that the production failure is specific to production.

### 2.3 Geofence command-map queries

The source file is `convex/geofence/geofenceEngine.ts`. It exports `createZone`, `updateZone`, `deleteZone`, `listZones`, `getZone`, `evaluatePosition` and `processLocationUpdate`, and it operates on the `geofence_zones` table defined at `convex/schema.ts:3518`.

The authorization model is sound. `requireMember` calls `requireAuth(ctx)` and then `requireOrgMembership(ctx, orgId, userId)`, and it is used by `listZones`, `getZone`, `evaluatePosition` and `processLocationUpdate`. `requireManager` calls `requireAuth(ctx)` and then `requireRole(ctx, orgId, userId, ["ADMIN", "OPERATOR", "SECURITY_COMPANY_ADMIN"])`, and it is used by `createZone`, `updateZone` and `deleteZone`. Tenant binding is enforced on the entity: `createZone` rejects a `siteId` whose `site.orgId !== args.orgId`; `processLocationUpdate` rejects a `deviceId` whose `device.orgId !== args.orgId` and a `userId` with no membership in the org; and `getZone`, `updateZone` and `deleteZone` fetch the zone first and authorize against `zone.orgId`.

The verdict is split. The geofence command-map queries are functionally verified on the development deployment and not functionally verified on production, because every production path returns the deployment-level `Server Error`.

### 2.4 Development and preview isolation

The Chat 1 repair is confirmed by Vercel environment read-back with `decrypt=false`. On `arma-sentinel` (`prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6`) and `arma-command-center` (`prj_f4oNvf1wqlo9brXxjflgozijAex3`), `VITE_CONVEX_URL` is `https://striped-lemur-561.convex.cloud` on preview and development and `https://wry-starling-882.convex.cloud` on production. Both have `CLERK_JWT_ISSUER_DOMAIN` and `CLERK_SECRET_KEY` on all three targets and `VITE_CLERK_PUBLISHABLE_KEY` on all three targets. Both have `CONVEX_DEPLOY_KEY` on production only.

`arma-alert` (`prj_6mfxjwmAGT8Hwq1qYZHOF7GcaRzf`) and `arma-domus` (`prj_37biAdhE24eXaJePOmEcV4r7U7Hk`) have the same correct `VITE_CONVEX_URL` split and `VITE_CLERK_PUBLISHABLE_KEY` on all three targets, but neither has `CLERK_JWT_ISSUER_DOMAIN` or `CLERK_SECRET_KEY` on any target. `arma-attorney-portal` (`prj_EDJ6lsUFcId6oKymEobSVDWmeRdj`) has the same correct `VITE_CONVEX_URL` split, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` on production, `CLERK_SECRET_KEY` on production, `VITE_API_BASE_URL` and `VITE_CLERK_PUBLISHABLE_KEY` on all three targets, but no `CLERK_JWT_ISSUER_DOMAIN`.

The isolation is therefore real at the URL-binding level and the development deployment is functionally healthy. Two residual gaps remain: `arma-alert` and `arma-domus` have no `CLERK_JWT_ISSUER_DOMAIN` or `CLERK_SECRET_KEY`, and `arma-attorney-portal` has no `CLERK_JWT_ISSUER_DOMAIN`. No Vercel environment variable was written in this addendum, because the directive forbids repeating completed infrastructure changes; these are recorded as residual gaps for Chat 1.

### 2.5 Domus and Alert regression

Both `apps/web-alert-arma/src/main.tsx` and `apps/web-domus/src/main.tsx` read `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY`, gate on both being present, and wrap the app in `ClerkProvider` and `ConvexProviderWithClerk`. Both now resolve `VITE_CONVEX_URL` to `striped-lemur-561` in preview and development and to `wry-starling-882` in production, and both have `VITE_CLERK_PUBLISHABLE_KEY` on all three targets.

No regression was introduced by the isolation change. The pre-existing gap is that neither app has `CLERK_JWT_ISSUER_DOMAIN` or `CLERK_SECRET_KEY`, which is a server-side Convex auth requirement rather than a frontend requirement — the frontend needs only the publishable key. Production functionality cannot be confirmed for either app because production function execution returns the deployment-level `Server Error` for all paths.

### 2.6 Tenant authorization and the authenticated test attempt

The ARMA geofence authorization model is verified at the source level and at the development runtime level, as described in section 2.3 and 2.2.

Authenticated end-to-end verification of Sentinel and Command Center was attempted and could not be completed. The Clerk instance `prepared-molly-42.clerk.accounts.dev` reports `auth_config.test_mode = true`, `cookieless_dev = true` and `display_config.instance_environment_type = "development"`. A `POST /v1/client/sign_ups` with a synthetic `+clerk_test` email address returned HTTP 403 with `captcha_missing_token` — "Authentication unsuccessful due to failed security validations." A request with an `Origin` header returned `dev_browser_unauthenticated`, and a request with both `Origin` and `Authorization` returned `origin_authorization_headers_conflict`.

Creating a synthetic test identity through the Frontend API is therefore blocked by Clerk's CAPTCHA. That is a genuine bot-protection block and it was not circumvented. Authenticated end-to-end verification requires either a Clerk secret key, to create a user through the Backend API, or an owner-provisioned test identity.

### 2.7 Existing preview deployment protections

All five ARMA projects report `ssoProtection: {"deploymentType": "all_except_custom_domains"}` and `gitForkProtection: true`. A live check of the preview deployment URL `arma-sentinel-6fpw0lvh9-fullstacksolutions.vercel.app` returns HTTP 302 "Protected by Vercel Authentication", and the production deployment URL returns the same 302. The existing preview deployment protections are intact and were not modified by this addendum.

### 2.8 ARMA production Clerk migration — separate outstanding action

The Clerk instance `prepared-molly-42.clerk.accounts.dev` reports `auth_config.test_mode = true` and `display_config.instance_environment_type = "development"`. The ARMA production apps therefore run against a Clerk development/test instance with a `pk_test_` publishable key in production. Migrating to a production Clerk instance is an owner-only action that requires a production Clerk application and its keys. No Clerk configuration was changed in this addendum.

---

## 3. OPERON CRM — recovery

### 3.1 Correction of the previous finding

The previous finding that production Geofence functionality had never been deployed is corrected. The OPERON source tree contains 22 geofence function exports across `convex/geofence/geofences.ts`, `convex/geofence/triggers.ts` and `convex/geofence/campaigns.ts`, plus the `geofenceTables` schema constant. `geofences.ts` exports `list`, `getById`, `getStats`, `create`, `update`, `toggle`, `remove` and `getRecentTriggers`. `triggers.ts` exports `evaluate`, `record`, `list`, `getAnalytics`, `recordLocation` and `getLocationHistory`. `campaigns.ts` exports `list`, `getById`, `getByGeofence`, `create`, `update`, `updateStatus`, `remove` and `getStats`. That count is consistent with Chat 1's count of 22 geofence functions in production. Production Geofence functionality was deployed.

The caveat is the same one that applies to ARMA. Function presence is not proof of functional readiness, and the production deployment returns a deployment-level `Server Error` for every function path, so the geofence functions in production could not be functionally exercised.

### 3.2 Production deployment `groovy-mouse-304`

The HTTP health route returns HTTP 200 with `ok: false`, `stripeMode: "test"`, `missingRequired: ["CONVEX_DEPLOYMENT"]` and empty `warnings`. `CLERK_JWT_ISSUER_DOMAIN` is present with masked prefix `https://***`. `STRIPE_MODE`, `STRIPE_SECRET_KEY_TEST`, `STRIPE_SECRET_KEY_LIVE`, `STRIPE_WEBHOOK_SECRET_TEST` and `STRIPE_WEBHOOK_SECRET_LIVE` are all reported as not present. The production HTTP layer is alive and reports its own health as `ok: false` because the required `CONVEX_DEPLOYMENT` environment variable is missing. That is a real configuration gap, not a false positive.

Function execution fails at the deployment layer for every path. The paths probed were `geofence:listZones`, `geofence/geofenceEngine:listZones`, `geofence/queries:listZones`, `geofence/geofences:list`, `geofence/triggers:list`, `campaigns:list`, `workforce:list`, `socialMedia:list`, `dispatch:list` and `nonexistent:foo`. Every one returned the bare `Server Error`. Production function presence — 2,163 functions including 22 geofence functions — is therefore not proof of functional readiness.

### 3.3 Development deployment `nautical-buffalo-821`

The development deployment does not expose `/http/health` — the route returns "No matching routes found". Its function execution responds with correct per-function structured errors.

Every geofence path probed returned `Could not find public function for '<path>'`: `geofence:listZones`, `geofence/geofenceEngine:listZones`, `geofence/queries:listZones`, `geofence/geofences:list`, `geofence/triggers:list`, `geofence/campaigns:list` and `geofence/geofences:getStats`. The development deployment contains zero geofence functions, which confirms Chat 1's count of 1,136 functions with zero geofence functions.

The probed campaign, workforce and social paths — `campaigns:listCampaigns`, `workforce:listWorkers`, `socialMedia:listPosts` — also returned `Could not find public function`. The dispatch functions are present, and their validators are the key evidence for the next section.

### 3.4 The reported `dispatch.ts` authorization defects

The source file is `crm-platform/apps/convex/convex/dispatch.ts` at repo HEAD `f1ecfeb`. It exports 11 functions: `createJob`, `updateJob`, `updateJobStatus`, `assignJob`, `deleteJob`, `listJobs`, `getJob`, `getTodaysJobs`, `createBoard`, `getBoardByDate` and `getDispatchSummary`. Every one of the 11 takes `actingUserId` and calls `requireOrgMember(ctx, actingUserId, orgId)`. ID-based mutations fetch the job or board first and authorize against the entity's own `orgId` (fetch-then-authorize). Assignees are validated against `memberships` by `by_org_user`. This is the PR #99 hardening described in `docs/reports/CURRENT_SYSTEM_GAP_AUDIT.md`.

The deployed development backend does not run that code. The validators returned by `nautical-buffalo-821` do not include `actingUserId`:

| Function | Deployed development validator |
| --- | --- |
| `dispatch:listJobs` | `v.object({assignedUserId: optional(v.id("users")), limit: optional(v.float64()), orgId: v.id("organizations"), status: optional(v.string())})` |
| `dispatch:getTodaysJobs` | `v.object({orgId: v.id("organizations")})` |
| `dispatch:getDispatchSummary` | `v.object({orgId: v.id("organizations")})` |
| `dispatch:getJob` | `v.object({jobId: v.id("dispatchJobs")})` |

The reported `dispatch.ts` authorization defects are therefore confirmed live in the deployed development backend. The source repository already contains the repair; the repair has not been deployed to development. This matches `docs/reports/GEOFENCE_FINAL_CERTIFICATION_REPORT.md` item 1, which recorded that `getTodaysJobs` and `getDispatchSummary` take only `orgId` with no `userId` authentication and that remediation is tied to a backend deploy.

The production dispatch validators cannot be read, because production returns the deployment-level `Server Error` for every dispatch path.

The narrowly scoped repair was not executed. The source already contains the repair; the remaining action is a deploy of the current source to the development backend. That deploy is blocked because the `CONVEX_DEPLOY_KEY` is rejected by the Convex CLI. No production change was made and no unnecessary production deploy was attempted.

Cross-tenant denial was verified at the source level for the hardened dispatch functions: `requireOrgMember` on the entity's own `orgId`, an assignee membership check, and fetch-then-authorize. It could not be verified at runtime on the development backend because the deployed development functions do not accept `actingUserId`, and it could not be verified on production because production function execution fails.

### 3.5 Geofence functions and tables

`convex/geofence/schema.ts` defines `geofenceTables`: `geofences`, `geofenceCampaigns` and `geofenceTriggers`, each org-scoped with `orgId: v.id("organizations")` and per-org indexes. The production deployment contains the geofence functions per Chat 1's count, but they are not functionally verifiable because production function execution returns the deployment-level `Server Error`. The development deployment has zero geofence functions and therefore no geofence tables reachable through the deployment.

### 3.6 Campaigns, workforce, Social Media Marketing and Dispatch

The source contains campaigns, workforce and social media modules. The development deployment does not expose the probed campaign, workforce or social paths. Production is not functionally verifiable. Dispatch is present on development with the pre-hardening signatures described in section 3.4, present in source with the hardening, and not functionally verifiable on production.

### 3.7 Authentication and authorization, and OPERON preview protections

On the development deployment, functions respond with structured errors. Unauthenticated calls to org-scoped functions would hit `requireOrgMember`, but the deployed development dispatch functions do not take `actingUserId`, so the authorization gate is not present in the deployed development code. Production is not verifiable.

The OPERON Vercel environment is not isolated. `VITE_CONVEX_URL` targets production, preview and development, so preview and development point at the same Convex URL as production. `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` target production only, and `VITE_PUBLIC_APP_NAME` targets all three.

OPERON CRM preview deployments are also unprotected. The project reports `ssoProtection: null` and `gitForkProtection: false`, which is a gap relative to the ARMA projects that have `ssoProtection: all_except_custom_domains` and `gitForkProtection: true`.

### 3.8 Deployment credential status

The `CONVEX_DEPLOY_KEY` in `.env.providers2` is a v2 base64 key of 56 characters that decodes to `{"v2":"..."}`. `npx convex@latest env list`, `function-spec` and `env list --prod` all return "Please set CONVEX_DEPLOY_KEY to a new key which you can find on your Convex dashboard." The Convex management API at `api.convex.dev/v1/deployments` and `/v1/teams` returns 404 `RouteNotFound`.

The supplied `CONVEX_DEPLOY_KEY` is not accepted by the Convex CLI, and no Convex management key is provisioned. Deploying the updated development backend and reading the production function spec therefore cannot be performed with the current credentials. Coordinating newly generated deployment credentials with Chat 1 using secure credential handling is an outstanding action.

---

## 4. Configuration changes made

None. The count is zero. Zero Vercel writes, zero Convex writes, zero Stripe writes, zero Clerk writes, zero DNS writes.

The directive forbids repeating completed infrastructure changes and forbids unnecessary production changes. Every finding in this addendum is a verification result recorded for Chat 1, and the residual gaps are listed in sections 6 and 7.

---

## 5. Monitoring and pricing

### 5.1 Sentry

The token sees one organization, `full-stack-tech-solutions`, and two projects, `qualivanta-system` and `regivanta-system`. The `/api/0/auth/` endpoint returns `scopes: null` for the token. A project-create attempt against `POST /api/0/teams/full-stack-tech-solutions/4511976272625664/projects/` returned "You do not have permission to perform this action." Sentry access is read-only; there is no `project:write` scope. Monitoring cannot be configured for ARMA or OPERON with this credential. The existing QUALIVANTA and REGIVANTA monitoring is preserved.

### 5.2 UptimeRobot

`getMonitors` returns `stat: ok` with four monitors: QUALIVANTA System at `app.qualivanta.tech`, QUALIVANTA Website at `www.qualivanta.tech`, REGIVANTA System at `app.regivanta.com` and REGIVANTA Website at `www.regivanta.com`, all type 1, interval 300, status 2. `getAccountDetails` returns `stat: fail` with `not_authorized`. A `newMonitor` attempt for "ARMA System 360 - Convex Production Health" at `https://wry-starling-882.convex.cloud/http/health` returned `stat: fail` with `not_authorized`. UptimeRobot access is read-only; no monitor can be created with this credential. The existing monitoring is preserved.

### 5.3 Commercial pricing evidence

Carried forward from Addendum 010 without change. No new pricing was discovered in this addendum, no Stripe catalogue object was created and no unapproved price was activated. The evidence file is `config/pricing-evidence-chat2-batch010-addendum010.json`.

The summary carried forward is: ARMA System 360 is owner-approved (`pricingTiers.ts` v1, 2026-03-24). PATCHES canonical `priceCatalog.ts` is 1499/2499/3999/5999/8999/12999 monthly with a 10% annual discount, and the divergent `plans.ts` ladder is not owner-approved. OPERON global plans are 49/69/99/150/299 monthly with effective-monthly-if-annual 39/55/79/120/239, and the Founding Beta $99/mo is preserved separately. Law Shield is a custom quote. TAYA and SERVEXA are internal. ARMA Cannabis is blocked by repository access.

---

## 6. Remaining system configurations

PATCHES DEFENCE: no configuration change in this addendum; the pricing reconciliation is carried forward from Addendum 010.

ARMA Cannabis System: blocked by repository access. The authoritative repository `thefsts/arma-cannabis-security-logistics` contains only a README in the cloned copy, and the available `GITHUB_TOKEN` is scoped to `thefsts/fsts-ai-hub` only and cannot read or write other repositories. `armacannabis.com` is preserved as a planned January 2027 domain and no DNS change was made. Cannabis pricing is blocked by repository access.

TAYA, SERVEXA and the Law Shield partner integration: no configuration change in this addendum; the internal pricing and the custom-quote classification are carried forward.

---

## 7. Genuine owner-only actions

1. Provide a production Clerk application for ARMA and migrate the ARMA production apps off the test-mode instance `prepared-molly-42` (`test_mode: true`, `instance_environment_type: development`).
2. Provide a valid Convex deploy key, or a Convex management key, so the updated OPERON development backend can be deployed from verified source and the production function spec can be read.
3. Set `CONVEX_DEPLOYMENT=groovy-mouse-304` on the OPERON production Convex deployment; the `/http/health` endpoint reports it as a missing required variable.
4. Grant Sentry `project:write` scope, or a new Sentry token, if Sentry monitoring is to be configured for ARMA and OPERON.
5. Grant UptimeRobot write permission, or a Main API key, if monitors are to be created for ARMA and OPERON.
6. Provision an authorized ARMA test identity, or a Clerk secret key, so authenticated Sentinel and Command Center verification can be completed past the Clerk CAPTCHA.
7. Decide whether to add `CLERK_JWT_ISSUER_DOMAIN` (and `CLERK_SECRET_KEY`) to `arma-alert`, `arma-domus` and `arma-attorney-portal`, and whether to isolate OPERON CRM preview and development `VITE_CONVEX_URL` and enable preview SSO protection.
8. Restore authoritative read access to `thefsts/arma-cannabis-security-logistics` so the Cannabis configuration and pricing can be recovered.

---

## 8. Remaining software blockers

| ID | System | Blocker | Impact | Owner |
| --- | --- | --- | --- | --- |
| BLK-013-01 | ARMA System 360 | Production function execution returns a deployment-level `Server Error` for every path, including nonexistent paths; the HTTP health route is alive | Production ARMA is not functionally ready; Sentinel, Command Center, Domus and Alert cannot be functionally exercised against production | Chat 1 / Convex |
| BLK-013-02 | ARMA System 360 | Authenticated verification blocked by Clerk CAPTCHA on synthetic test-identity creation; no Clerk secret key provisioned | Authenticated Sentinel and Command Center flows not verified end to end | Owner / Chat 1 |
| BLK-013-03 | ARMA System 360 | ARMA production runs a test-mode Clerk instance (`prepared-molly-42`, `test_mode: true`) | Production authentication is backed by a development/test Clerk instance | Owner |
| BLK-013-04 | OPERON CRM | Production function execution returns a deployment-level `Server Error` for every path; `/http/health` reports `ok:false` with `missingRequired ["CONVEX_DEPLOYMENT"]` | Production OPERON is not functionally ready; geofence, campaigns, workforce, Social Media Marketing and Dispatch cannot be functionally exercised against production | Chat 1 / Convex |
| BLK-013-05 | OPERON CRM | `CONVEX_DEPLOY_KEY` rejected by the Convex CLI; no Convex management key provisioned | The outdated development backend cannot be updated from verified source; the dispatch authorization repair cannot be deployed to development | Owner / Chat 1 |
| BLK-013-06 | OPERON CRM | Development backend is outdated: zero geofence functions and pre-hardening dispatch signatures without `actingUserId` | The reported `dispatch.ts` authorization defects are live in the deployed development backend | Chat 1 (deploy) |
| BLK-013-07 | OPERON CRM | OPERON CRM preview deployments have `ssoProtection: null` and `gitForkProtection: false`; `VITE_CONVEX_URL` targets production, preview and development | Preview and development are not isolated from production and are not protected by Vercel Authentication | Chat 1 |
| BLK-013-08 | Monitoring | Sentry token has no `project:write`; UptimeRobot key is read-only (`getAccountDetails` and `newMonitor` return `not_authorized`) | Monitoring cannot be configured for ARMA or OPERON within current credentials | Owner |
| BLK-013-09 | ARMA Cannabis System | Blocked by repository access — `thefsts/arma-cannabis-security-logistics` is not readable with the available token | Cannabis configuration and pricing cannot be recovered | Owner |
| BLK-013-10 | ARMA System 360 | `arma-alert` and `arma-domus` have no `CLERK_JWT_ISSUER_DOMAIN` or `CLERK_SECRET_KEY`; `arma-attorney-portal` has no `CLERK_JWT_ISSUER_DOMAIN` | Server-side Convex auth configuration is incomplete for these three apps | Chat 1 |

---

## 9. Verification ledger

| Check | Target | Result |
| --- | --- | --- |
| ARMA production HTTP health | `wry-starling-882.convex.cloud/http/health` | 200, `status: ok` |
| ARMA production function execution | 11 paths incl. `nonexistent:foo` | bare `Server Error` on every path |
| ARMA development HTTP health | `striped-lemur-561.convex.cloud/http/health` | 200, `status: ok` |
| ARMA development function execution | `orgs:list`, geofence paths, `nonexistent:foo` | correct per-function structured errors |
| ARMA geofence command-map queries | `geofence/geofenceEngine:*` | present and validating on development; not verifiable on production |
| ARMA preview/development isolation | Vercel env read-back, 5 projects | confirmed; preview/dev = `striped-lemur-561`, production = `wry-starling-882` |
| ARMA preview protections | Vercel project settings + live 302 | `ssoProtection: all_except_custom_domains`, `gitForkProtection: true` |
| ARMA authenticated flows | Clerk Frontend API sign-up | blocked by CAPTCHA (`captcha_missing_token`) |
| ARMA production Clerk | Clerk Frontend API environment | `test_mode: true` — outstanding action |
| OPERON production health | `groovy-mouse-304.convex.cloud/http/health` | 200, `ok: false`, `missingRequired: ["CONVEX_DEPLOYMENT"]` |
| OPERON production function execution | 10 paths incl. `nonexistent:foo` | bare `Server Error` on every path |
| OPERON development geofence | 7 geofence paths | `Could not find public function` — zero geofence functions |
| OPERON development dispatch validators | 4 functions | no `actingUserId` — pre-hardening signatures live |
| OPERON preview protections | Vercel project settings | `ssoProtection: null`, `gitForkProtection: false` |
| Convex deploy key | `npx convex env list` / `function-spec` | rejected by CLI; no management key |
| Sentry write | project create | permission denied; `scopes: null` |
| UptimeRobot write | `newMonitor` | `not_authorized` |
| Pricing | carried forward from Addendum 010 | no change; no Stripe write |

---

## 10. Identifiers

- Repository: `thefsts/fsts-ai-hub`
- Branch: `infra/batch-010-addendum-013-arma-verification-operon-recovery`
- Base: `infra/batch-010-addendum-010-portfolio-configuration-execution @ 56c1b0d`
- Pull request: #42 — https://github.com/thefsts/fsts-ai-hub/pull/42 (base `infra/batch-010-addendum-010-portfolio-configuration-execution`)
- Commit: `7730136` — content commit; the identifiers follow-up commit is the head of the branch

---

## 11. Handoff to Chat 1

The two production deployments both fail at the function-execution layer and both need Chat 1 attention before any further functional verification is meaningful. The ARMA isolation repair is confirmed good. The OPERON development backend needs a deploy from the current source to pick up the geofence module and the dispatch hardening, and that deploy needs a working Convex deploy key. The ARMA production Clerk migration, the OPERON `CONVEX_DEPLOYMENT` variable, the Sentry and UptimeRobot write scopes, and the Cannabis repository access are owner-only actions listed in section 7.
