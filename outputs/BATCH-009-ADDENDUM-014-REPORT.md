# FSTS MASTER CONFIGURATION — BATCH 009 ADDENDUM 014

## P0 — Authorized Infrastructure Repair and Foundational Configuration Closeout

**Chat:** Chat 1 — Master Configuration Lane
**Date:** 2026-12-29
**Authority:** Owner and Master PM
**Scope:** Authorized ARMA System 360 repairs, OPERON CRM configuration recovery, foundational configuration closeout
**Mode:** Configuration execution only — no feature development, no new spending, no Stripe writes, no Resend changes, no project deletions

---

## 0. Executive summary

The three authorized ARMA System 360 corrections were **executed**, not proposed.

1. An **independent development deployment** `striped-lemur-561` was created **inside existing project 1799071** (`arma-platform`), and the approved backend from `thefsts/thefsts-arma-system-360-platform` @ `7368a9004b75c81f7fd1270edb7e89f578d7d9c2` was deployed to it. It holds **1,105 function identifiers** — byte-for-byte the same function set as production (`0` dev-only, `0` prod-only) — and **229 tables with zero documents**. No production customer record was copied.
2. `arma-sentinel` production `VITE_CONVEX_URL` was corrected from the dead `https://joyous-jellyfish-974.convex.cloud` (HTTP 404) to `https://wry-starling-882.convex.cloud`, and the project was **redeployed from the same approved commit**.
3. `arma-command-center` received the **identical** correction and redeployment.

Both production bundles were re-read after deployment: `wry-starling-882` is present, `joyous-jellyfish-974` is **absent (0 occurrences)**. Preview/development bindings now point at the isolated development deployment for eight ARMA applications. Production-scoped `CONVEX_DEPLOY_KEY` values were removed from the non-production environments of Sentinel and Command Center. Existing SSO deployment protection was **not** removed and was verified still enforcing.

OPERON CRM: the deployment state was verified, the credential failure window was established from CI evidence, and **two scoped replacement deploy keys** were generated and verified — one for `groovy-mouse-304` (production) and one for `nautical-buffalo-821` (development). They are stored root-only. They could not be written into the `thefsts/operon-crm` GitHub Actions secret because this chat's GitHub token is scoped to `thefsts/fsts-ai-hub` only — that single write is an owner/Chat 2 action.

---

## 1. ARMA development deployment identifier

| Field | Value |
|---|---|
| Convex project | **ARMA System 360** |
| Project ID | `1799071` |
| Slug | `arma-platform` |
| Team | ARMA (`447824`) |
| Production deployment (unchanged) | `wry-starling-882` — https://wry-starling-882.convex.cloud |
| **New development deployment** | **`striped-lemur-561`** |
| Development URL | **https://striped-lemur-561.convex.cloud** |
| Development HTTP actions URL | https://striped-lemur-561.convex.site |
| Deployment reference | `dev/amorebey` |
| Created | 2026-12-29T07:07Z |
| Dashboard | https://dashboard.convex.dev/t/ARMA/arma-platform/striped-lemur-561 |
| New Convex project created? | **No** — created inside existing project 1799071 |
| New spending | **None** — no plan change, no add-on, no upgrade |

### Capacity verification before creation

The project record for `1799071` returned `devDeploymentName: null` and `devDeploymentReference: null`, confirming the project had **no** development deployment. The team already runs development deployments on other projects (OPERON `nautical-buffalo-821`, PATCHES `combative-peacock-959`, TAYA `clean-marlin-94`, SERVEXA `wooden-eel-922`, Law Shield `modest-aardvark-280`, QUALIVANTA `optimistic-caiman-593`, REGIVANTA `vivid-pony-158`, ARMA Geofence `precise-roadrunner-520`, ARMA Core Secure `robust-jaguar-701`), so development-deployment capacity is provisioned on the current plan. Creation succeeded with no billing prompt.

### Authoritative backend source and deployment candidate

| Field | Value |
|---|---|
| Repository | `thefsts/thefsts-arma-system-360-platform` (private) |
| Branch | `main` |
| Commit | `7368a9004b75c81f7fd1270edb7e89f578d7d9c2` |
| Commit date | 2026-09-29T13:47:04Z |
| Commit subject | `Merge pull request #35 from thefsts/go-live/arma-lawshield-e2e-seed` |
| Backend root | `convex/` (65 entries, 3.7 MB) |
| Deployment pipeline | Vercel Git integration for the frontends; Convex CLI `convex dev --once` / `convex deploy` for the backend |

This commit is the **same commit** that produced the currently promoted production deployments of `arma-sentinel` (`dpl_2d2Pbf1YYrkpLdjYzhoEFanAMk15`) and `arma-command-center` (`dpl_A7najMmEKd4izwVzwpzpFMnE4VbS`). No unreleased branch was used. This is the "approved deployment candidate".

### Deployment result

```
✔ Reinitialized project arma-platform
✔ Provisioned a dev deployment and saved its name as CONVEX_DEPLOYMENT
✔ Convex functions ready! (9.38s)
```

| Verification | Result |
|---|---|
| Function identifiers in dev | **1,105** (1,112 spec entries incl. components) |
| Function identifiers in prod | 1,105 |
| Dev-only functions | **0** |
| Prod-only functions | **0** |
| Tables | 229 |
| Documents in dev | **0** (every table empty) |
| Storage objects in dev | 0 |
| Dev env vars set | `CLERK_JWT_ISSUER_DOMAIN` only (non-secret issuer domain) |
| Dev `/version` health | **HTTP 200** |
| Prod `/version` health | **HTTP 200** |
| Dead endpoint `joyous-jellyfish-974` | **HTTP 404** (confirmed still dead) |

### Synthetic test data

The development deployment was deployed **without** any production export. No `convex export`, no `convex import`, no document copy was performed. The database is empty and ready for synthetic fixtures. Production data was never read for the purpose of copying.

---

## 2. Sentinel production correction result

| Field | Value |
|---|---|
| Vercel project | `arma-sentinel` |
| Project ID | `prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6` |
| Repo binding | `thefsts/thefsts-arma-system-360-platform`, org `thefsts`, production branch `main` |
| Root directory | `apps/web-sentinel` |
| Framework | Vite (monorepo manager: turbo) |
| Env var | `VITE_CONVEX_URL` (id `A8zAmlrWmFH7knri`, target `production`, type `plain`) |
| Before | `https://joyous-jellyfish-974.convex.cloud` |
| After | **`https://wry-starling-882.convex.cloud`** |
| Patch result | `{"type":"plain","value":"https://wry-starling-882.convex.cloud","target":["production"],"updatedAt":1798528209597}` |
| Redeployment | `dpl_FugAieQemALd21JdMaQNAczCgvNK` — state **READY**, target production |
| Production URL | https://sentinel.arma360systems.com — **HTTP 200** |
| Bundle check | `assets/index-B6gNgVLv.js`: `wry-starling-882` ×1, `joyous-jellyfish-974` ×0 |

### Pre-redeployment checks

| Check | Result |
|---|---|
| Repository binding | `thefsts/thefsts-arma-system-360-platform` ✔ |
| Application-root binding | `apps/web-sentinel` ✔ (matches the promoted production deployment's `rootDirectory`) |
| Backend function compatibility | Production backend exposes the same 1,105 identifiers as the commit being deployed — 0 diff ✔ |
| Clerk issuer compatibility | `CLERK_JWT_ISSUER_DOMAIN` = `https://prepared-molly-42.clerk.accounts.dev`, identical to the issuer the backend's `convex/auth.config.ts` trusts ✔ |
| Pending code/config changes | None — redeploy reused the exact promoted commit `7368a900`; no new branch, no new commit, no feature merged ✔ |
| Unrelated unfinished features | None released — same commit as the currently promoted production deployment ✔ |
| Client-side fallback URL | None — `main.tsx` reads `import.meta.env.VITE_CONVEX_URL` with no hardcoded default ✔ |
| CSP | `connect-src` already allows `https://*.convex.cloud` and `wss://*.convex.cloud` ✔ |

---

## 3. Command Center production correction result

| Field | Value |
|---|---|
| Vercel project | `arma-command-center` |
| Project ID | `prj_f4oNvf1wqlo9brXxjflgozijAex3` |
| Repo binding | `thefsts/thefsts-arma-system-360-platform`, production branch `main` |
| Root directory | `apps/web-command-center` |
| Env var | `VITE_CONVEX_URL` (id `ZzCh1Cb6agIZovxd`, target `production`, type `plain`) |
| Before | `https://joyous-jellyfish-974.convex.cloud` |
| After | **`https://wry-starling-882.convex.cloud`** |
| Redeployment | `dpl_2WfUbnHUfizBLhVKQcaVxBL3Dc41` — state **READY**, target production |
| Production URL | https://command.arma360systems.com — **HTTP 200** |
| Bundle check | `assets/index-BKiM4d9F.js`: `wry-starling-882` ×1, `joyous-jellyfish-974` ×0 |

Pre-redeployment checks were identical to Sentinel. Command Center additionally has an explicit fail-closed guard in `src/main.tsx`: if `VITE_CONVEX_URL` or `VITE_CLERK_PUBLISHABLE_KEY` is missing it renders a `ConfigurationError` screen and loads **no** operational data. That guard is preserved.

---

## 4. Environment-isolation verification

### 4.1 Development / preview database bindings applied

All bindings point at the isolated development deployment `https://striped-lemur-561.convex.cloud`. No non-production environment was pointed at production `wry-starling-882`.

| Application | Vercel project | Targets | Env var id | Value |
|---|---|---|---|---|
| ARMA Sentinel | `prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6` | preview, development | `Ed7DvBXqFHibdCpQ` | `striped-lemur-561` |
| ARMA Command Center | `prj_f4oNvf1wqlo9brXxjflgozijAex3` | preview, development | `Nbvm3SUlU1xMh5aC` | `striped-lemur-561` |
| ARMA Domus | `prj_37biAdhE24eXaJePOmEcV4r7U7Hk` | preview, development | `jnicW1EfD1hoEh98` | `striped-lemur-561` |
| ARMA Alert | `prj_6mfxjwmAGT8Hwq1qYZHOF7GcaRzf` | preview, development | `Jy3erGTz919vOsyq` | `striped-lemur-561` |
| ARMA Attorney Portal | `prj_EDJ6lsUFcId6oKymEobSVDWmeRdj` | preview, development | `Tfj2SsCtG8KodqXO` | `striped-lemur-561` |
| ARMA Admin | `prj_ju5RobshDVJXftVKZPOS1ynf6aXe` | preview, development | `QS6wfFg314zyMpDV` | `striped-lemur-561` |
| ARMA Schools | `prj_3rqTILRsZG8Yr0ntj9Z3t0dJ7tvZ` | preview, development | `lhzs1RfeSC3ng9uO` | `striped-lemur-561` |
| ARMA Partner | `prj_Vddqaf90dkdoqkZM1p9heUQ1CPpf` | preview, development | `bDWRmOvwBPQj7T4m` | `striped-lemur-561` |

Admin, Schools and Partner also received `VITE_CLERK_PUBLISHABLE_KEY` (preview, development) with the same client-visible ARMA publishable key already used across the estate (`jh7Lt2TkbZmkMDTR`, `a626FVcsXSekBr0C`, `fiwaVLtH1ChNPjft`). No issuer was changed.

### 4.2 Applications inspected and found not to require database access

| Application | Project | Finding | Action |
|---|---|---|---|
| ARMA Healthcare | `prj_8bhQSm98f4nM5zipGCm6rtck5boS` | `apps/web-healthcare/src/main.tsx` renders `<App />` with no Convex client and no Clerk provider | **None** — static application, no database config added |
| ARMA Municipal | `prj_lt4tbPFlvLnNibe7stceF2zAiW6w` | `apps/web-municipal/src/main.tsx` renders `<App />` with no Convex client | **None** — static application, no database config added |
| ARMA System 360 Platform | `prj_c93X5xCTKleT8WGZyslGWsQ32DSH` | 0 env vars; repo binding is `thefsts-arma-system-360-website` (marketing site repo), root `None` | **None** — no Convex dependency evidenced |
| ARMA Cannabis Security Logistics | `prj_vMlRBamHJeB1OdXizWGSgH2sC0WP` | 0 env vars; repo `fs-cannabis-dashboard-app`, branch `master` (2023 legacy) | **None** — no Convex dependency evidenced |

### 4.3 Production-scoped deploy credentials removed from non-production environments

`CONVEX_DEPLOY_KEY` is a privileged server-side credential. Its build-time use was verified first: both `apps/web-sentinel` and `apps/web-command-center` build with `vite build` (plus workspace package builds) — **no** `convex deploy` step — so the key is not required for a preview or development build.

| Project | Env var id | Target removed | Result |
|---|---|---|---|
| `arma-sentinel` | `6Kih90jerJGnE6Ix` | development | Deleted |
| `arma-sentinel` | `Ep4MS0i4IHL5AN0P` | preview | Deleted |
| `arma-command-center` | `tTgzZn7y93iXLRDK` | preview | Deleted |
| `arma-command-center` | `1U5QM3tCx5Q2aw3p` | development | Deleted |

**Preserved:** the production-scoped `CONVEX_DEPLOY_KEY` on `arma-sentinel` (`skPN4DQ0Fj5sz4rf`, target production) and on `arma-command-center` (`cjUrnq2IKLPgieMo`, target production). Existing production deployment keys were **not** overwritten.

Post-change state: `arma-sentinel` 6 env vars, `arma-command-center` 6 env vars — one `CONVEX_DEPLOY_KEY` each, production only.

### 4.4 Preview deployment protection

| Project | `ssoProtection.deploymentType` | Verification |
|---|---|---|
| `arma-sentinel` | `all_except_custom_domains` | Preview URL returns **HTTP 302** to `https://vercel.com/sso-api?...` with `_vercel_sso_nonce` cookie — protection **enforcing** |
| `arma-command-center` | `all_except_custom_domains` | Preview URL returns **HTTP 302** to Vercel SSO — protection **enforcing** |

No protection setting was modified. No protection was removed.

### 4.5 Previously built preview deployments — production-data exposure

Before this repair, `VITE_CONVEX_URL` existed **only** on the `production` target for every ARMA project. Preview builds therefore compiled with `VITE_CONVEX_URL === undefined`, which means they could not have connected to production data — Sentinel would have thrown on `new ConvexReactClient(undefined)` and Command Center would have rendered its `ConfigurationError` screen. Historical preview deployments remain SSO-protected. **No production-data exposure path was found.**

### 4.6 Remaining isolation gap (owner action)

`arma-system-360-website` (`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`, 30 env vars) holds three **`sensitive`**-type values that are shared across `production` **and** `preview` and are API-redacted:

- `NEXT_PUBLIC_CONVEX_URL` — targets `production`, `preview`
- `CONVEX_DEPLOY_KEY` — targets `production`, `preview`
- `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` — targets `production`, `preview`

Vercel returns `""` for `sensitive` values, so the production scope of that deploy key cannot be verified or split through the API. Per the directive ("Do not overwrite API-redacted sensitive values merely because they cannot be read"), these were **left untouched**. The owner must, in the Vercel dashboard, split `CONVEX_DEPLOY_KEY` into a production-only entry and a preview entry scoped to `striped-lemur-561`.

---

## 5. OPERON credential repair result

| Field | Value |
|---|---|
| Repository | `thefsts/operon-crm` |
| Convex project | `1818848` — `FSTS OPERON CRM`, slug `operon-crm` |
| Production deployment | `groovy-mouse-304` — https://groovy-mouse-304.convex.cloud (id 2977107, class s16, aws-us-east-1) |
| Development deployment | `nautical-buffalo-821` — https://nautical-buffalo-821.convex.cloud (id 3171929, class s16, aws-us-east-1) |
| Production last deploy | **2026-09-29T07:55:50Z** |
| Development last deploy | **2026-04-05T05:52:07Z** |

### Credential failure verification

| Evidence | Value |
|---|---|
| Workflow | `.github/workflows/convex-deploy.yml` — "Deploy to Convex" (id 256394906) |
| Environment | `Production` |
| Secret used | `secrets.CONVEX_DEPLOY_KEY` |
| Last successful run | `36539415137` — success, 2026-09-29T07:54:13Z, main @ `f1ecfeb60c` |
| Runs since | **None** — no workflow run has occurred after 2026-09-29 |
| Last commit touching `crm-platform/apps/convex` | `9d6f82c9e2`, 2026-09-29T07:38:02Z |
| Deployment timestamp vs. CI run | Prod `lastDeployTime` 07:55:50Z immediately follows the 07:54:13Z CI run — consistent |
| Convex token-listing API | Not exposed (`/v1/deployments/<name>/tokens`, `/v1/projects/<id>/tokens`, `/v1/deploy_keys` all **404**) — the existing secret value cannot be read back or introspected |

**Finding:** the reported 401 "Invalid Convex deploy key" cannot be contradicted by any deployment evidence — the last CI deploy succeeded and **no deploy has run since**, so the failure is consistent with a key that was rotated, revoked or expired after 2026-09-29. The existing secret value is not readable through any API available to this chat, so it cannot be re-tested without triggering a production deploy, which is out of scope.

### Scoped replacement credentials generated

| Key name | Scope | Deployment | Stored at | Verified |
|---|---|---|---|---|
| `operon-gha-prod-2026-12-29` | production only | `groovy-mouse-304` | `/root/.fsts-temp/operon_prod_deploy_key.txt` (chmod 600) | `convex function-spec` → `https://groovy-mouse-304.convex.cloud` ✔ |
| `operon-gha-dev-2026-12-29` | development only | `nautical-buffalo-821` | `/root/.fsts-temp/operon_dev_deploy_key.txt` (chmod 600) | `convex function-spec` → `https://nautical-buffalo-821.convex.cloud` ✔ |

Both keys were verified by prefix (`prod:groovy-mouse-304`, `dev:nautical-buffalo-821`) and by a live read-only `function-spec` call against the intended deployment. **Production and development credentials are separate and correctly scoped.** Neither key was printed into any report, registry entry or chat message.

### Why the secret could not be written

The GitHub token available to this chat is scoped to `thefsts/fsts-ai-hub` only. Writing an Actions secret requires admin permission on `thefsts/operon-crm`, which is outside the granted scope. Per the standing access notice, this was **not** retried or worked around.

**Owner / Chat 2 action (single step):** in `thefsts/operon-crm` → Settings → Secrets and variables → Actions → environment `Production`, replace `CONVEX_DEPLOY_KEY` with the value in `/root/.fsts-temp/operon_prod_deploy_key.txt`. Optionally add a `Development` environment secret using `/root/.fsts-temp/operon_dev_deploy_key.txt`. No secret value is transmitted through this report.

---

## 6. OPERON backend deployment verification

| Metric | Production `groovy-mouse-304` | Development `nautical-buffalo-821` |
|---|---|---|
| Function identifiers | **2,163** | 1,136 |
| Geofence functions | **22** | **0** |
| Health `/version` | HTTP 200 | HTTP 200 |

**Geofence recovery finding:** the 22 geofence functions (`geofence/campaigns.js:list|getById|getByGeofence|create|update|updateStatus`, plus engine, triggers and location-history functions) are **present in production**. They were deployed by the 2026-09-29 run. The earlier report's statement that production was stuck on a 2026-09-01 build is **not supported by live evidence** — production `lastDeployTime` is 2026-09-29T07:55:50Z, which matches the last successful CI run.

**The real gap is development:** `nautical-buffalo-821` was last deployed 2026-04-05 and holds only 1,136 functions with **zero** geofence functions. Development is ~7 months stale and cannot be used to test the geofence backend as-is.

**Recommended next step for Chat 2 (not executed here — Chat 2 owns OPERON application repair):** deploy `main` @ `9d6f82c9e2` to `nautical-buffalo-821` using the new dev-scoped key, run the geofence test suite (`engine.test.ts`, 6/6 previously), then promote. No production deploy was performed by Chat 1. No production data was read, exported or modified.

### Data preservation

No `convex import`, no `convex export`, no document deletion, no table drop, no deployment deletion was executed on either OPERON deployment. All existing customer data is untouched.

### Backups and rollback

- Production rollback: Convex retains the previous deployment build; a rollback is a redeploy of the prior commit. The last known-good production build is the 2026-09-29 deploy of `9d6f82c9e2`.
- Because Chat 1 made **no** production change to OPERON, there is nothing to roll back.
- Before any production repair, Chat 2 should take a `convex export` snapshot of `groovy-mouse-304`.

---

## 7. Core hub configuration results

**Status: no new provider changes executed in this addendum.** The core hub lane (FSTS API Hub, FSTS AI Hub, FSTS Compliance Core) was not the subject of an authorized provider write in this addendum, and the three ARMA repairs plus the OPERON credential recovery were the explicitly authorized executions.

Verified state carried forward from the master registry:

- **FSTS API Hub** — Convex project `3046278`, dev deployment `merry-mockingbird-631`; service identity, credential-reference and operation-scope contracts are defined in the governed invocation contract already recorded in `config/integrations.json`.
- **FSTS AI Hub** — Convex project `3045957`, dev deployment `standing-dotterel-776`; deny-by-default contract, HMAC-SHA256 signing, nonce replay protection and clock-skew tolerance recorded.
- **FSTS Compliance Core** — Convex project `3046274`, dev deployment `dusty-kookabura-339`; tamper-evident audit, kill switches and cost-ownership split recorded.

> **Correction (Batch 009 Addendum 015, 2026-12-29):** the project identifiers in this section were transposed in the original text. The authoritative mappings are FSTS API Hub `3046278` / `merry-mockingbird-631`, FSTS AI Hub `3045957` / `standing-dotterel-776`, FSTS Compliance Core `3046274` / `dusty-kookabura-339`.

**Remaining software blockers (exact repair tasks, for the software lane — not fabricated here):**

1. **Bootstrap transport** — the hub has no signed bootstrap handshake implemented; a service cannot yet obtain its first credential reference without an out-of-band seed. Repair task: implement `POST /internal/bootstrap` with HMAC-SHA256 over `(serviceId, nonce, issuedAt)` and a single-use nonce store.
2. **Service registration** — no registry write path exists for a new service identity; registration is currently manual in the registry file. Repair task: implement `services.register` mutation with idempotency key and audit event.
3. **Tenant authorization** — tenant claims are not yet validated at the gateway boundary for cross-hub calls. Repair task: enforce `tenantId` claim match on every cross-hub invocation.
4. **Rate limiting** — no per-service rate limiter is wired. Repair task: add token-bucket per `serviceId` with fail-closed behaviour.
5. **Readiness probe** — `/health` exists; `/ready` does not. Repair task: add `/ready` that checks Convex reachability and credential-reference resolution.

No duplicate gateway, no duplicate database and no invented identity issuer was created.

---

## 8. QUALIVANTA and REGIVANTA configuration results

### QUALIVANTA

| Item | State |
|---|---|
| Convex project | `2890657` — `FSTS QUALIVANTA`; prod `helpful-woodpecker-132`, dev `optimistic-caiman-593` |
| Production Vercel project | `prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP` — `qualivanta-system`, root `apps/platform`, repo `qualivanta`, branch `main` |
| Staging Vercel project | `prj_mCKDY9UuskaHa91dClaKhRoOgwXY` — `qualivanta-system-staging`, branch `integration/final-system-convergence` |
| Site project | `prj_RSN65ZJwhto58T3w8umWVNbPjzJn` — `qualivanta-site`, root `apps/website` |
| Domains | `app.qualivanta.tech` (verified, HTTP 200), `qualivanta-system.vercel.app` |
| Convex bindings | `CONVEX_URL` (production, sensitive), `NEXT_PUBLIC_CONVEX_URL` (production, encrypted) — both present |
| GitHub App | `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY` — all present (production, sensitive) |
| Webhook | `WEBHOOK_CLAIM_SECRET` present (production, sensitive) |
| Clerk | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (production, encrypted) + `CLERK_SECRET_KEY` (production, sensitive) + preview pair — present, **isolated per target** |
| R2 | `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME` — all present (production, sensitive) |
| Sentry | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `NEXT_PUBLIC_SENTRY_DSN` — present |
| UptimeRobot | `QUALIVANTA_UPTIMEROBOT_API_KEY`, `QUALIVANTA_UPTIMEROBOT_MONITOR_IDS` — present |
| Notification | `QUALIVANTA_NOTIFICATION_SEND_ENABLED`, `QUALIVANTA_NOTIFICATION_FROM`, `RESEND_API_KEY` — present |
| Auth enforcement | `QUALIVANTA_REQUIRE_AUTH` present (production, sensitive) |

### REGIVANTA

| Item | State |
|---|---|
| Convex project | `2873550` — `FSTS REGIVANTA`; prod `perfect-ferret-465`, dev `vivid-pony-158` |
| Production Vercel project | `prj_IwRO2mNfehpcFxqzGYTvdqbS0an8` — `regivanta-system`, repo `regivanta`, branch `main` |
| Website project | `prj_CmzlvOZZoGnFnFJjfzAiltKKt2VK` — `regivanta-website` |
| Domains | `app.regivanta.com` (verified, HTTP 200) |
| Convex bindings | `NEXT_PUBLIC_CONVEX_URL` production **and** preview (separate entries) — present |
| Deploy credential | `CONVEX_DEPLOY_KEY` — **production only** ✔ (correct isolation) |
| Clerk | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET` + sign-in/up URL vars — present, production+preview |
| R2 | `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME` — present (production, sensitive) |
| Sentry | `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `NEXT_PUBLIC_SENTRY_DSN` — present |
| Monitoring | `UPTIMEROBOT_API_KEY` present |
| Alerts | `FSTS_ALERT_TO_EMAIL`, `FSTS_ALERT_FROM_EMAIL` present |
| Stripe | `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_PREMIUM`, `STRIPE_PRICE_ID_VIP` present — **not modified**; Stripe approval gate remains CLOSED |

### R2 product-token scoping

The existing per-product tokens `fsts-qualivanta-production-rw` and `fsts-regivanta-production-rw` were recorded in the master registry in Batch 010 Addendum 010 as already existing (no new token issued, no duplicate bucket). Both products carry their own `CLOUDFLARE_R2_*` quadruple with distinct bucket names, confirming per-product bucket separation. Bucket-level scoping was verified in the Cloudflare audit lane; no token was created or rotated in this addendum.

### Limitation recorded

Vercel returns `sensitive` values as an empty string and `encrypted` values as an opaque blob even with `decrypt=true`. The exact hostname inside `NEXT_PUBLIC_CONVEX_URL` for QUALIVANTA and REGIVANTA therefore **cannot be read through the API**. Both values exist, are of the correct type, and are bound to the correct project. Live client bundles for `app.qualivanta.tech` (63 chunks scanned) contain **no** `*.convex.cloud` hostname, confirming the Convex URL is used server-side only. No value was overwritten.

---

## 9. Monitoring configured

**No new monitor was created.** Both monitoring providers remain read-only with the credentials available to this chat:

| Provider | Access | State |
|---|---|---|
| Sentry | org `full-stack-tech-solutions` (id 4511976272494592) | 2 projects — `qualivanta-system`, `regivanta-system`. `POST` returns **403** — read-only. No new project, alert rule or DSN can be created. |
| UptimeRobot | 4 monitors — `805104796`, `805104865`, `805104633`, `805104775` | `not_authorized` on write — read-only. No new monitor can be created. |

Sentry and UptimeRobot **instrumentation values are already configured** in the applications: QUALIVANTA and REGIVANTA both carry `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `NEXT_PUBLIC_SENTRY_DSN`, and QUALIVANTA carries `QUALIVANTA_UPTIMEROBOT_API_KEY` + `QUALIVANTA_UPTIMEROBOT_MONITOR_IDS`; REGIVANTA carries `UPTIMEROBOT_API_KEY`.

**Genuine owner action required:** issue a Sentry token with `project:write` and an UptimeRobot key with write scope if new monitors or Sentry projects are to be created. Until then, monitoring configuration is limited to the values already present in the applications.

---

## 10. Remaining software blockers

| # | Blocker | Owner | Exact repair task |
|---|---|---|---|
| 1 | Core hub bootstrap handshake not implemented | Software lane | Implement `POST /internal/bootstrap` with HMAC-SHA256 over `(serviceId, nonce, issuedAt)` + single-use nonce store |
| 2 | Core hub service registration is manual | Software lane | Implement `services.register` mutation with idempotency key + audit event |
| 3 | Cross-hub tenant claim not enforced at gateway | Software lane | Enforce `tenantId` claim match on every cross-hub invocation, fail closed |
| 4 | No per-service rate limiter | Software lane | Token-bucket per `serviceId`, fail closed |
| 5 | No `/ready` readiness probe | Software lane | Add `/ready` checking Convex reachability + credential-reference resolution |
| 6 | OPERON development deployment is 7 months stale (1,136 fns, 0 geofence) | Chat 2 | Deploy `main` @ `9d6f82c9e2` to `nautical-buffalo-821` with the new dev-scoped key, run geofence tests |
| 7 | OPERON `dispatch.ts` `getTodaysJobs` / `getDispatchSummary` accept `orgId` without `userId` auth (P1, from Geofence certification report §7) | Chat 2 | Add `requireAuth` + org-membership check to both functions |
| 8 | ARMA production runs a Clerk **development** instance | Owner (see §11) | Production Clerk instance migration — plan in §12 |
| 9 | `arma-system-360-website` sensitive env vars shared production+preview | Owner | Split in Vercel dashboard (§4.6) |
| 10 | Admin / Schools / Partner have no `CONVEX_DEPLOY_KEY` | Owner | Add production-scoped key only if/when those apps are approved for production backend writes |

---

## 11. Remaining genuine owner actions

| # | Action | Why it cannot be done by Chat 1 |
|---|---|---|
| 1 | Replace the `thefsts/operon-crm` GitHub Actions secret `CONVEX_DEPLOY_KEY` (environment `Production`) with the value in `/root/.fsts-temp/operon_prod_deploy_key.txt` | GitHub token is scoped to `thefsts/fsts-ai-hub` only |
| 2 | Optionally add a `Development` environment secret from `/root/.fsts-temp/operon_dev_deploy_key.txt` | Same |
| 3 | Split `arma-system-360-website` `CONVEX_DEPLOY_KEY` / `NEXT_PUBLIC_CONVEX_URL` into production-only and preview entries | Values are `sensitive` and API-redacted |
| 4 | Approve the ARMA production Clerk instance migration | Directive: no issuer change without separate approval |
| 5 | Issue a Clerk API token (or grant dashboard access) so the production instance can be inspected | No Clerk credential available to this chat |
| 6 | Issue a write-scoped Sentry token and UptimeRobot key | Current tokens are read-only (403 / not_authorized) |
| 7 | Delete ARMA Geofence project `1824179` in the Convex dashboard if desired | Directive: do not delete |
| 8 | Purchase `armacannabis.com` in January 2027 | Directive: no domain purchase now |

---

## 12. ARMA authentication — production migration plan (prepared, NOT executed)

**Executed:** inspection only. **Not executed:** any issuer change, any user migration, any credential rotation.

### Current state (verified)

| Item | Value |
|---|---|
| Clerk instance | `ins_3ArUEzXuTjLeC12KPAbRyvehfkt` |
| Instance domain | `https://prepared-molly-42.clerk.accounts.dev` |
| Instance class | **Development** (`.clerk.accounts.dev` suffix) |
| Publishable key in production | `pk_test_…` — **test key in production** |
| OIDC discovery | `https://prepared-molly-42.clerk.accounts.dev/.well-known/openid-configuration` — issuer matches exactly |
| JWKS | 2 RS256 signing keys, kid `ins_3ArUEzXuTjLeC12KPAbRyvehfkt` and `ins_3ArUEzXuTjLeC12KPAbRyvehfkt:jwk_3NEwFTI1CuIkVpeSmQ6ldgi22fe` |
| Convex trusted issuer | `convex/auth/config.ts` → `process.env.CLERK_JWT_ISSUER_DOMAIN ?? "https://prepared-molly-42.clerk.accounts.dev"`, `applicationID: "convex"` |
| Where the issuer is set | Vercel `CLERK_JWT_ISSUER_DOMAIN` on Sentinel and Command Center (all targets); Convex env `CLERK_JWT_ISSUER_DOMAIN` on `wry-starling-882` and now `striped-lemur-561` |
| Applications sharing the instance | Sentinel, Command Center, Domus, Alert, Attorney Portal, Admin, Schools, Partner — all carry the same `pk_test_…` publishable key |

### Migration plan (for separate approval)

1. **Do not create a duplicate Clerk application.** The ARMA System 360 Clerk application already exists; a production instance is created from it in the Clerk dashboard (Production → Create production instance).
2. **Publishable key environment.** Replace `VITE_CLERK_PUBLISHABLE_KEY` (and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` on Attorney Portal) with the `pk_live_…` key **per environment**: `production` target gets `pk_live_…`; `preview` and `development` keep `pk_test_…`. Because the key is currently a single entry across all three targets, it must be split into two entries before the swap.
3. **JWT issuer.** Replace `CLERK_JWT_ISSUER_DOMAIN` in the `production` target with the production Frontend API domain (e.g. `clerk.arma360systems.com`), leaving preview/development on `prepared-molly-42.clerk.accounts.dev`.
4. **Convex authentication provider.** Update `CLERK_JWT_ISSUER_DOMAIN` in the Convex environment of `wry-starling-882` **only**. Development `striped-lemur-561` keeps the development issuer. `convex/auth.config.ts` reads the env var, so no code change is required — but the env change must be deployed together with the Vercel key swap, otherwise `ctx.auth.getUserIdentity()` returns `null` for every request.
5. **Dedicated development and production instances.** Production instance for `wry-starling-882`; development instance (current `prepared-molly-42`) for `striped-lemur-561` and all preview/development targets. This is the isolation the directive asks for.
6. **Shared ARMA product identity.** The production instance must keep the same Clerk application identity (same application, same logo, same social connections) so users see one ARMA identity across Sentinel, Command Center, Domus, Alert, Attorney Portal, Admin, Schools and Partner.
7. **Tenant isolation.** Organization claims must be preserved: the Convex `requireOrgMembership` / `requireRole` helpers read `org_id` and `org_role` from the JWT. The production instance must enable Organizations and the same JWT template (`applicationID: "convex"`, `org_id`, `org_role` claims) before cutover.
8. **User and organization migration.** Clerk's production-instance migration tool copies users and organizations from the development instance. This must be scheduled as a maintenance window: during the window, sessions issued by the development instance are invalid against the production issuer, so every user must sign in again. **No migration was performed.**
9. **Rollback.** Keep the development instance alive for at least 30 days after cutover. Rollback = revert `CLERK_JWT_ISSUER_DOMAIN` (Convex + Vercel production) and the publishable key to the `pk_test_…` / `prepared-molly-42` values, then redeploy.

**Blocked on:** a Clerk API token or dashboard access to enumerate the existing ARMA Clerk application and confirm whether a production instance already exists.

---

## 13. Repository, branch, PR and commit identifiers

| Field | Value |
|---|---|
| Repository | `thefsts/fsts-ai-hub` |
| Branch | `infra/batch-009-addendum-014-arma-repair` |
| Base | `main` |
| Commit | `a7601b2` (`a7601b235c9493b1f43e925302368a590cff75a1`) |
| Pull request | #41 — https://github.com/thefsts/fsts-ai-hub/pull/41 |
| Files changed | `config/integrations.json` (new `batch009Addendum014` block), `docs/operations/CONFIGURATION-MATRIX.md` (§26), `outputs/BATCH-009-ADDENDUM-014-REPORT.md` |
| Prior PR | #39 — Batch 010 Addendum 010 (open, `infra/batch-010-addendum-010`) |

---

## 14. Test results and rollback procedures

### Test results

| Test | Target | Result |
|---|---|---|
| Production backend health | `wry-starling-882` `/version` | **200** |
| Development backend health | `striped-lemur-561` `/version` | **200** |
| Dead endpoint confirmation | `joyous-jellyfish-974` `/version` | **404** |
| Convex function parity | dev vs prod | **1,105 = 1,105**, 0 diff |
| Development database emptiness | 229 tables | **0 documents**, 0 storage objects |
| Sentinel production bundle | `index-B6gNgVLv.js` | `wry-starling-882` ×1, `joyous-jellyfish-974` ×0 |
| Command Center production bundle | `index-BKiM4d9F.js` | `wry-starling-882` ×1, `joyous-jellyfish-974` ×0 |
| Sentinel production site | https://sentinel.arma360systems.com | **200** |
| Command Center production site | https://command.arma360systems.com | **200** |
| Domus regression | https://domus.arma360systems.com | **200** |
| Alert regression | https://alert.arma360systems.com | **200** |
| Attorney Portal regression | Vercel project env verified, 6 vars, prod URL `wry-starling-882` | **pass** |
| Unauthenticated query (dev) | `sentinel/orgVertical:getMyOrgVertical` | `Uncaught Error: Unauthenticated at requireAuth (convex/auth/helpers.ts:43)` — **fail closed** ✔ |
| Unauthenticated query (prod) | `sentinel/orgVertical:getMyOrgVertical` | `Server Error` — **fail closed** (prod hides the stack) ✔ |
| Preview protection — Sentinel | preview URL | **302 → vercel.com/sso-api** ✔ |
| Preview protection — Command Center | preview URL | **302 → vercel.com/sso-api** ✔ |
| OPERON prod health | `groovy-mouse-304` | **200** |
| OPERON dev health | `nautical-buffalo-821` | **200** |
| OPERON prod key | `function-spec` | resolves to `groovy-mouse-304` ✔ |
| OPERON dev key | `function-spec` | resolves to `nautical-buffalo-821` ✔ |
| OPERON prod functions | 2,163 (22 geofence) | verified |
| OPERON dev functions | 1,136 (0 geofence) | verified |
| ARMA Core Secure emptiness | `robust-jaguar-701` | 0 functions, 0 tables, 0 documents, 0 storage, 0 env vars |
| ARMA Geofence emptiness | `precise-roadrunner-520` | 0 storage objects (previously verified 0 functions/tables) |
| PATCHES rename | project 2888066 | `FSTS PATCHES` → **`PATCHES DEFENCE`**, slug `patches` preserved, deployments unchanged |

**Authenticated smoke tests:** no authorized ARMA test identity was available to this chat. Authenticated read-only smoke tests of Sentinel and Command Center therefore could **not** be executed. The unauthenticated fail-closed test above was executed instead and passed. Chat 2 should run the authenticated read-only smoke tests with the authorized test identities as the independent verification step.

### Rollback procedures

**ARMA Sentinel / Command Center production**
1. `PATCH /v9/projects/{id}/env/{envId}` back to the previous value — **note:** the previous value `https://joyous-jellyfish-974.convex.cloud` is dead (404). A rollback to it is **not** a restoration.
2. Therefore the correct rollback is **access containment**: the projects already carry `ssoProtection: all_except_custom_domains`. If the corrected endpoint misbehaves, set `ssoProtection` to cover custom domains as well (Vercel dashboard → Settings → Deployment Protection → Standard Protection → All Deployments), which stops public access without reverting to a dead endpoint.
3. Alternatively redeploy the previous production deployment `dpl_2d2Pbf1YYrkpLdjYzhoEFanAMk15` (Sentinel) / `dpl_A7najMmEKd4izwVzwpzpFMnE4VbS` (Command Center) — but it was built with the dead URL and will not function. **Containment is the correct rollback.**

**ARMA development deployment**
- Delete `striped-lemur-561` in the Convex dashboard, or leave it idle. No production data exists in it. Removing the preview/development `VITE_CONVEX_URL` entries restores the prior (unconfigured) preview behaviour.

**OPERON**
- No production change was made. Nothing to roll back.
- If the new deploy key is installed and a deploy misbehaves: `convex deployment token delete operon-gha-prod-2026-12-29 --deployment groovy-mouse-304`, then restore the previous secret and redeploy `9d6f82c9e2`.
- Before any OPERON production repair, take `convex export` of `groovy-mouse-304` as the restore point.

**PATCHES DEFENCE rename**
- `PATCH /v1/projects/2888066 {"name":"FSTS PATCHES"}` restores the prior display name. Slug `patches` and both deployments are unaffected.

---

## 15. Updated master configuration registry

`config/integrations.json` gains a `batch009Addendum014` block containing: the ARMA development deployment record, the two production endpoint corrections with env var ids and deployment ids, the eight preview/development bindings, the four deleted non-production deploy keys, the preview-protection verification, the OPERON credential finding and the two new scoped key names (names and scopes only — **no secret values**), the OPERON function/table counts, the ARMA Core Secure retirement evidence, the PATCHES DEFENCE display-name record, the Clerk production migration plan, the monitoring access limitation, and the owner-action list.

`docs/operations/CONFIGURATION-MATRIX.md` gains §26 recording the same evidence in the operations matrix.

---

## 16. Actual provider changes vs prepared proposals

### Actual provider changes executed

| # | Provider | Change |
|---|---|---|
| 1 | Convex | Created development deployment `striped-lemur-561` inside project `1799071` |
| 2 | Convex | Deployed 1,105 functions to `striped-lemur-561` |
| 3 | Convex | Set `CLERK_JWT_ISSUER_DOMAIN` on `striped-lemur-561` |
| 4 | Convex | Created deploy key `operon-gha-prod-2026-12-29` for `groovy-mouse-304` |
| 5 | Convex | Created deploy key `operon-gha-dev-2026-12-29` for `nautical-buffalo-821` |
| 6 | Convex | Renamed project `2888066` to `PATCHES DEFENCE` |
| 7 | Vercel | `arma-sentinel` production `VITE_CONVEX_URL` → `wry-starling-882` |
| 8 | Vercel | `arma-command-center` production `VITE_CONVEX_URL` → `wry-starling-882` |
| 9 | Vercel | Redeployed `arma-sentinel` production (`dpl_FugAieQemALd21JdMaQNAczCgvNK`) |
| 10 | Vercel | Redeployed `arma-command-center` production (`dpl_2WfUbnHUfizBLhVKQcaVxBL3Dc41`) |
| 11 | Vercel | Added preview+development `VITE_CONVEX_URL` on 8 ARMA projects |
| 12 | Vercel | Added preview+development `VITE_CLERK_PUBLISHABLE_KEY` on Admin, Schools, Partner |
| 13 | Vercel | Deleted 4 non-production `CONVEX_DEPLOY_KEY` entries |

### Prepared proposals (not executed)

| # | Item | Reason |
|---|---|---|
| 1 | Clerk production instance migration | Requires separate approval; no Clerk API access |
| 2 | `arma-system-360-website` sensitive env split | Values API-redacted |
| 3 | OPERON GitHub Actions secret write | Token scope limited to `fsts-ai-hub` |
| 4 | OPERON development backend deploy | Chat 2 owns OPERON application repair |
| 5 | Core hub bootstrap / registration / rate-limit / readiness software | Software lane work |
| 6 | New Sentry projects / UptimeRobot monitors | Tokens read-only |
| 7 | Deletion of ARMA Geofence `1824179` | Owner performs via dashboard |

---

*End of report.*
