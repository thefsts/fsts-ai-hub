# FSTS Configuration Matrix — All Five Systems

**Batch:** 003 Addendum 001 — Owner-Authorized Browser Login Assistance
**Owner:** Full Stack Tech & Solutions LLC
**Machine-readable source:** `config/integrations.json`
**Standard:** `docs/operations/SHARED-CONFIG-STANDARD.md`

This is the single configuration matrix for the five primary systems. It records,
for every configuration item, whether it was completed by the owner, verified by
Ninja AI, completed by Ninja AI, not applicable, unavailable on the current
platform plan, missing software functionality, or a genuine owner-only action.

Batch 003 resolved the two access blockers that made Batch 002's recovery half
impossible. The owner authorized a GitHub session (OAuth device flow, scopes
`repo read:org workflow`) and a Vercel session (CLI device flow, user `thefsts`).
With those sessions, `qualivanta`, `regivanta`, and `FSTS-COMPLIANCE-CORE` became
readable and all five repositories became writable. Every item previously marked
blocked-by-access is now either verified, completed, or reclassified.

## Legend

| Symbol | Meaning                                                                                             |
| ------ | --------------------------------------------------------------------------------------------------- |
| 👤     | Previously completed by owner (owner-reported; not independently verified)                          |
| ✔️     | Verified by Ninja AI (evidence in this repository or a readable source)                             |
| 🆕     | Completed by Ninja AI in this batch                                                                 |
| ➖     | Not applicable to this system                                                                       |
| ⚠️     | Missing software functionality (configuration cannot complete until a development chat delivers it) |
| 🚫     | Unavailable on the current platform plan (not an owner configuration action)                        |
| 🙋     | Genuine owner-only action                                                                           |

## 1. Access and repository state

| Configuration item                 | qualivanta          | regivanta           | fsts-ai-hub          | arma-api-hub        | FSTS-COMPLIANCE-CORE |
| ---------------------------------- | ------------------- | ------------------- | -------------------- | ------------------- | -------------------- |
| Repository readable from this lane | ✔️ 200              | ✔️ 200              | ✔️ 200               | ✔️ 200              | ✔️ 200               |
| Repository writable from this lane | ✔️ admin            | ✔️ admin            | ✔️ admin             | ✔️ admin            | ✔️ admin             |
| `main` branch SHA recorded         | ✔️ `a19ba3ac`       | ✔️ `41340285`       | ✔️ `ecec63b`         | ✔️ `7b07b89`        | ✔️ `4771078`         |
| Tracked file count                 | ✔️ 79               | ✔️ 125              | ✔️                   | ✔️                  | ✔️ 439               |
| Visibility / default branch        | ✔️ private / `main` | ✔️ private / `main` | ✔️ private / `main`  | ✔️ private / `main` | ✔️ private / `main`  |
| Open pull requests                 | ✔️ 15               | ✔️ 9                | ✔️ 15 draft + PR #30 | ✔️ 11 draft         | ✔️ 5                 |

## 2. GitHub and GitHub Actions

| Configuration item                                 | qualivanta                                        | regivanta                              | fsts-ai-hub                                                                     | arma-api-hub                      | FSTS-COMPLIANCE-CORE                             |
| -------------------------------------------------- | ------------------------------------------------- | -------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------- | ------------------------------------------------ |
| CI workflow present                                | 🆕 `.github/workflows/ci.yml` (PR #100)           | 🆕 `.github/workflows/ci.yml` (PR #62) | ✔️ `.github/workflows/ci.yml` (3 jobs)                                          | ✔️                                | ✔️ `.github/workflows/quality.yml` (4 jobs)      |
| CI least privilege (`permissions: contents: read`) | 🆕                                                | 🆕                                     | ✔️                                                                              | ✔️                                | ✔️                                               |
| Secret scan wired into CI                          | 🆕 credential-pattern scan step                   | 🆕 credential-pattern scan step        | ✔️ `scripts/scan-secrets.mjs`                                                   | ✔️ `scripts/secret-scan.mjs`      | ✔️ `gitleaks-action@v3`                          |
| Dependency audit in CI                             | ➖ no dependencies beyond Next.js/React           | ➖                                     | ✔️ `pnpm audit --audit-level=high`                                              | ✔️ `scripts/dependency-check.mjs` | ✔️ `npm audit --audit-level=high` and `critical` |
| Config validation in CI                            | ➖ validator lives in `fsts-ai-hub`               | ➖                                     | 🆕 `Config validation` step added to `verify` job between Build and Secret scan | ➖                                | ➖                                               |
| Actions secrets enumerable                         | ✔️ 0                                              | ✔️ 0                                   | ✔️ 0                                                                            | ✔️ 0                              | ✔️ 0                                             |
| Actions variables enumerable                       | ✔️ 0                                              | ✔️ 0                                   | ✔️ 0                                                                            | ✔️ 0                              | ✔️ 0                                             |
| `vars.CONVEX_DEPLOYMENT` set                       | 🙋                                                | 🙋                                     | 🙋                                                                              | 🙋                                | 🙋                                               |
| Branch protection on `main`                        | 🚫 403 Upgrade to GitHub Pro                      | 🚫 403 Upgrade to GitHub Pro           | 🚫 404 not protected                                                            | 🚫 404 not protected              | 🚫 403 Upgrade to GitHub Pro                     |
| CODEOWNERS present                                 | ✔️                                                | ✔️                                     | ✔️                                                                              | ✔️                                | ✔️                                               |
| Environments (dev/preview/prod)                    | ✔️ 8 environments — all empty (0 secrets, 0 vars) | ✔️ 6 environments — all empty          | ➖ none configured                                                              | ✔️ placeholder READMEs only       | ➖ none configured                               |

**Branch protection reclassified.** Batch 002 recorded branch protection as a
genuine owner-only action. With admin access confirmed on all five repositories,
the GitHub API returns `403 Upgrade to GitHub Pro or make this repository public
to enable this feature` on the three repositories where it was attempted, and
`404 Branch not protected` on the other two. This is a **platform plan
limitation** on private repositories, not a configuration action. Because no new
spending is authorized, branch protection is recorded as unavailable on plan.

**QUALIVANTA environment note.** The eight QUALIVANTA environments are orphaned
scaffolding — every one carries zero secrets and zero variables. One of them is
named `CONVEX_DEPLOY_KEY`, which is a secret name, not an environment name: an
environment was created where a secret was intended. Removing it is a
destructive action and is left to the owner.

## 3. Vercel

| Configuration item                     | qualivanta                                                         | regivanta                                                    | fsts-ai-hub                       | arma-api-hub                      | FSTS-COMPLIANCE-CORE              |
| -------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------ | --------------------------------- | --------------------------------- | --------------------------------- |
| Vercel project                         | ✔️ 3 projects in team `fullstacksolutions` (Pro)                   | ✔️ 2 projects in team `fullstacksolutions` (Pro)             | ➖ headless service — no frontend | ➖ headless service — no frontend | ➖ headless service — no frontend |
| Production deployment state            | ✔️ READY / PROMOTED                                                | ✔️ READY / PROMOTED                                          | ➖                                | ➖                                | ➖                                |
| Ignored build script (`ignoreCommand`) | ✔️ repo-level `vercel.json`; project-level setting is null         | ✔️ repo-level dispatcher `scripts/vercel-ignore-dispatch.sh` | ➖                                | ➖                                | ➖                                |
| Vercel environment variables           | ✔️ 27 (system), 0 (site), 7 (staging) — names verified             | ✔️ 38 (system), 13 (website) — names verified                | ➖                                | ➖                                | ➖                                |
| Domain configuration                   | ✔️ `app.qualivanta.tech`, `www.qualivanta.tech`, `qualivanta.tech` | ✔️ `app.regivanta.com`, `www.regivanta.com`, `regivanta.com` | ➖                                | ➖                                | ➖                                |
| Duplicate-deployment prevention        | ✔️ per-app `ignoreCommand` in `apps/platform` and `apps/website`   | ✔️ project-id dispatcher with defensive exit 1 on unknown id | ➖                                | ➖                                | ➖                                |
| Vercel API reachable from this lane    | ✔️ authenticated as `thefsts`                                      | ✔️                                                           | ✔️                                | ✔️                                | ✔️                                |

**Verified Vercel project identifiers**

| Project                     | Project id                         | Root directory  | Node | Domains                                                                        | Env vars |
| --------------------------- | ---------------------------------- | --------------- | ---- | ------------------------------------------------------------------------------ | -------- |
| `qualivanta-system`         | `prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP` | `apps/platform` | 24.x | `app.qualivanta.tech`, `qualivanta-system.vercel.app`                          | 27       |
| `qualivanta-site`           | `prj_RSN65ZJwhto58T3w8umWVNbPjzJn` | `apps/website`  | 24.x | `www.qualivanta.tech`, `qualivanta.tech`, `qualivanta.vercel.app`              | 0        |
| `qualivanta-system-staging` | `prj_mCKDY9UuskaHa91dClaKhRoOgwXY` | `apps/platform` | 24.x | none (branch `integration/final-system-convergence`)                           | 7        |
| `regivanta-system`          | `prj_IwRO2mNfehpcFxqzGYTvdqbS0an8` | repo root       | 24.x | `app.regivanta.com`, `thefsts-fsts-company-command-center.vercel.app` (legacy) | 38       |
| `regivanta-website`         | `prj_CmzlvOZZoGnFnFJjfzAiltKKt2VK` | repo root       | 24.x | `www.regivanta.com`, `regivanta.com`                                           | 13       |

**Deployment protection (verified via the Vercel API).**

| Project                     | `ssoProtection.deploymentType` | Effect                                                                                                                                                                                                                |
| --------------------------- | ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `qualivanta-system`         | `all`                          | **Every** deployment, including the custom domain `app.qualivanta.tech`, requires Vercel Authentication. `GET https://app.qualivanta.tech/api/system/readiness` returns the Vercel SSO interstitial rather than JSON. |
| `regivanta-system`          | `all_except_custom_domains`    | Preview deployments protected; `app.regivanta.com` is publicly reachable and its readiness endpoint responds.                                                                                                         |
| `qualivanta-system-staging` | `all_except_custom_domains`    | No custom domain attached, so all its deployments are protected.                                                                                                                                                      |

No password protection is set on any project (`passwordProtection: null`). The
QUALIVANTA protection was **left as-is**: QUALIVANTA is pre-release, so keeping
its production domain behind SSO is consistent with the pre-release posture, and
removing it would be a production activation. It does mean the QUALIVANTA
readiness endpoint cannot be probed unauthenticated from this lane — the
equivalent checks for REGIVANTA returned `clerkPublishableKey: true`,
`clerkSecretKey: true`, `sentryDsn: true`, `sentryAuth: true`, `resend: true`,
`convexUrl: false`, `githubProvider: false`, `vercelProvider: false`.

Team: `fullstacksolutions` (`team_00AzAewtangFumhXtrI6kseh`), plan **pro**. No new
Vercel project, no paid upgrade, and no new spend was created.

**Policy applied:** no Vercel project, no Clerk application, and no frontend
scaffold is added to the three headless services. The validator fails if a
`vercel.json` appears in a headless service.

## 4. Convex

**Session established in Batch 003 Addendum 001** via the owner-authorized
Convex CLI device flow (`convex login --login-flow poll`, device name
`fsts-ninja-config-lane`). Account: team **Full Stack Tech Solutions**
(slug `ARMA`, id `447824`), region `aws-us-east-1`. 27 projects are visible on
the team; the five FSTS systems map to the projects below. Environment
variables were listed with `convex env list --names-only` — **names only, no
values were read or printed**.

| System               | Convex project (id)              | Dev deployment          | Prod deployment          | Functions live                           | Env var names on dev                                    |
| -------------------- | -------------------------------- | ----------------------- | ------------------------ | ---------------------------------------- | ------------------------------------------------------- |
| fsts-ai-hub          | `fsts-ai-hub` (3045957)          | `standing-dotterel-776` | not provisioned          | 2 — `health.js:status`, `GET /v1/health` | none                                                    |
| arma-api-hub         | `arma-api-hub` (3046278)         | `merry-mockingbird-631` | not provisioned          | 121                                      | `DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY` |
| FSTS-COMPLIANCE-CORE | `fsts-compliance-core` (3046274) | `dusty-kookabura-339`   | not provisioned          | **0**                                    | none                                                    |
| qualivanta           | `qualivanta` (2890657)           | `optimistic-caiman-593` | `helpful-woodpecker-132` | **107** (dev) / **0** (prod)             | not applicable                                          |
| regivanta            | `fsts-REGIVANTA` (2873550)       | `vivid-pony-158`        | `perfect-ferret-465`     | **0**                                    | not applicable                                          |

All five dev deployments are referenced `dev/amorebey` and are the project
default. `arma-api-hub` and `fsts-ai-hub` have **no production deployment
provisioned** — a deliberate pre-Phase-1B state, not a defect.

### 4.1 Verified deployment identifiers

| Item                                  | Verified value                                                                           |
| ------------------------------------- | ---------------------------------------------------------------------------------------- |
| `fsts-ai-hub` `CONVEX_DEPLOYMENT`     | `dev:standing-dotterel-776` (dev) — no prod deployment exists                            |
| `fsts-ai-hub` `CONVEX_URL`            | `https://standing-dotterel-776.convex.cloud`                                             |
| `fsts-ai-hub` `CONVEX_SITE_URL`       | `https://standing-dotterel-776.convex.site`                                              |
| `arma-api-hub` dev deployment         | `merry-mockingbird-631` (confirmed against `docs/planning/PHASE-0-CORRECTION-REPORT.md`) |
| `FSTS-COMPLIANCE-CORE` dev deployment | `dusty-kookabura-339`                                                                    |
| `qualivanta` prod deployment          | `helpful-woodpecker-132`                                                                 |
| `regivanta` prod deployment           | `perfect-ferret-465`                                                                     |

### 4.2 Findings from the authenticated session

> **Superseded in part by §17 (Batch 009 Addendum 004).** Two statements below
> are no longer true. Compliance Core has now been deployed to
> `dusty-kookabura-339` (216 functions, 28 modules, 84 tables). QUALIVANTA's
> Convex source does exist, at `apps/platform/convex/` on 30+ branches; it is
> absent only from `main`. Read §17 for the current state.

**Compliance Core has never been pushed.** The `fsts-compliance-core` dev
deployment `dusty-kookabura-339` reports **zero functions and zero tables** —
`convex data` returns "There are no tables in the dusty-kookabura-339
deployment's database" and `convex run health:health` fails with "No functions
found". The repository carries 30 Convex modules including `convex/service.ts`,
so the source exists but no `convex dev`/`convex deploy` has ever published it.
This is the single largest configuration gap in the five-system set: the
`FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0 contract, the health/readiness
queries, the service registry, and the ten registered products are all
**declared in source but not deployed**. Deploying them is a Phase 1B
prerequisite and is deliberately **not** done here — it is a production
activation step, which this batch is not authorized to perform.

**Two function names in the manifest were wrong and are now corrected.**
`config/integrations.json` recorded `service.complianceServiceContract` and
`service.registerComplianceService`. Neither exists. The actual exports in
`convex/service.ts` are:

| Recorded (wrong)                    | Actual export in `convex/service.ts`         |
| ----------------------------------- | -------------------------------------------- |
| `service.complianceServiceContract` | `service.getComplianceServiceContract`       |
| `service.registerComplianceService` | `service.registerComplianceServiceContracts` |

The other four recorded names (`complianceServiceHealth`,
`complianceServiceReadiness`, `describeComplianceService`,
`invokeComplianceService`) match the source exactly. Both errors are fixed in
`config/integrations.json` and the validator still reports 0 errors.

**QUALIVANTA has a live dev Convex backend; REGIVANTA has none.** Corrected in
Batch 009. `optimistic-caiman-593` (QUALIVANTA dev) reports **107 functions**
across 17 modules (66 Query, 40 Mutation, 1 Action) — `evidence.js` 13,
`releaseAssurance.js` 12, `compliance.js` 11, `projects.js` 8, `defects.js` 7,
`webhooks.js` 7, `testRuns.js` 6, `productionVerifications.js` 5, `reports.js`
5, `testResults.js` 5, `users.js` 5, `audit.js` 4, `deploymentSnapshots.js` 4,
`environments.js` 4, `integrationHealth.js` 4, `repositorySnapshots.js` 4,
`references.js` 3. The QUALIVANTA production deployment
(`helpful-woodpecker-132`) reports **0 functions**, as do both REGIVANTA
deployments (`vivid-pony-158` dev, `perfect-ferret-465` prod). The earlier
statement that both QUALIVANTA deployments report zero was wrong and has been
corrected.

The source does not match the deployment. `qualivanta` has **no `convex/`
directory on `main` or on any inspected branch**, and neither repo declares a
`convex` dependency in `package.json` or a `convex.json`. `regivanta` carries a
27-module `convex/` directory that is orphaned — it cannot be pushed because the
dependency and the binding file are both absent. The QUALIVANTA dev backend is
therefore deployed but its source is not in the repository, and the
`NEXT_PUBLIC_CONVEX_URL` / `CONVEX_DEPLOY_KEY` values in the Vercel projects
point at a live dev deployment (QUALIVANTA) and empty deployments (REGIVANTA).
Both are software/source gaps, not configuration gaps: wiring the values cannot
fix them.

**Environment variables are sparse and contain no FSTS-internal secrets.**
`arma-api-hub` dev holds three third-party data-source keys
(`DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY`). `fsts-ai-hub` and
`FSTS-COMPLIANCE-CORE` dev hold none. No cross-system credential, no
`FSTS_*` signing secret, and no service-identity key exists on any of the three
deployments — consistent with the deny-by-default posture, and the reason the
four `*-to-*` connections remain `missing-software-functionality`.

### 4.3 Not done, and why

No `convex env set`, no `convex deploy`, and no new deployment or project was
created. Creating a production deployment for `fsts-ai-hub` or `arma-api-hub`
would be new infrastructure and a production activation, both excluded by the
batch brief. Pushing Compliance Core's 30 modules would likewise activate a
service that has never run. The correct next step is a Phase 1B deployment
authorization, not a configuration change.

## 5. Clerk

| Configuration item                | qualivanta                                                    | regivanta                                                | fsts-ai-hub                                   | arma-api-hub                | FSTS-COMPLIANCE-CORE |
| --------------------------------- | ------------------------------------------------------------- | -------------------------------------------------------- | --------------------------------------------- | --------------------------- | -------------------- |
| Clerk application                 | ✔️ keys present in `qualivanta-system` (preview + production) | ✔️ keys present in both Vercel projects (prod + preview) | ➖ no Clerk application in a headless service | ➖                          | ➖                   |
| Clerk configuration in repository | ✔️ none present (no `clerk*` config file)                     | ✔️ none present                                          | ✔️ none present (confirmed)                   | ✔️ none present (confirmed) | ✔️ none present      |
| Clerk webhook secret              | ➖ not configured                                             | ✔️ `CLERK_WEBHOOK_SECRET` set in `regivanta-system`      | ➖                                            | ➖                          | ➖                   |
| Clerk redirect URLs               | ➖                                                            | ✔️ sign-in / sign-up / after-sign-in / after-sign-up set | ➖                                            | ➖                          | ➖                   |
| Clerk dashboard state             | 🙋 dashboard not yet authenticated                            | 🙋                                                       | ➖                                            | ➖                          | ➖                   |

## 6. Sentry, UptimeRobot, Resend, Cloudflare

| Configuration item            | qualivanta                                                                                      | regivanta                                                                             | fsts-ai-hub                       | arma-api-hub                  | FSTS-COMPLIANCE-CORE                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- | --------------------------------- | ----------------------------- | ------------------------------------ |
| Sentry project                | ✔️ `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN` set            | ✔️ same four variables set in both Vercel projects                                    | 🙋 no config in repo              | 🙋 no config in repo          | 🙋                                   |
| UptimeRobot monitor           | ✔️ `QUALIVANTA_UPTIMEROBOT_API_KEY`, `QUALIVANTA_UPTIMEROBOT_MONITOR_IDS` set                   | ✔️ `UPTIMEROBOT_API_KEY` set                                                          | 🙋 no config in repo              | 🙋 no config in repo          | 🙋                                   |
| Resend sender domain          | ✔️ `RESEND_API_KEY`, `QUALIVANTA_NOTIFICATION_FROM`, `QUALIVANTA_NOTIFICATION_SEND_ENABLED` set | ✔️ `RESEND_API_KEY`, `EMAIL_FROM`, `FSTS_ALERT_*_EMAIL`, `REGIVANTA_DEMO_*_EMAIL` set | 🙋 no config in repo              | 🙋 referenced in PR #15 only  | 🙋                                   |
| Cloudflare R2 bucket          | ✔️ `fsts-qualivanta-production` (verified in account)                                           | ✔️ `fsts-regivanta-production` (verified in account)                                  | ➖ not used                       | ➖ not used                   | ➖ not used                          |
| Monitoring endpoint available | 🙋 no HTTP health route found                                                                   | 🙋 no HTTP health route found                                                         | ✔️ `GET /v1/health` (secret-free) | 🙋 no HTTP health route found | ✔️ `service.complianceServiceHealth` |

**Cloudflare session established in Batch 003 Addendum 001** (wrangler OAuth
device flow, RFC 8628). Clerk, Sentry, UptimeRobot and Resend dashboards were
not authenticated, so their account-side state (project ownership, monitor ids,
verified sending domains) remains unverified; for those four, what is verified
is the deployment-side wiring — the variable names are present in the Vercel
projects, and `app.regivanta.com/api/system/readiness` independently reports
`clerkPublishableKey`, `clerkSecretKey`, `sentryDsn`, `sentryAuth` and `resend`
as **true**.

### 6.1 Cloudflare (verified)

| Item            | Verified value                                                                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account         | Owner Cloudflare account — account id redacted (see `CLOUDFLARE_ACCOUNT_ID` credential reference)                                                  |
| Auth            | wrangler OAuth device flow, owner account (email redacted)                                                                                         |
| R2 buckets      | `fsts-qualivanta-production`, `fsts-regivanta-production` (both created 2026-12-21, location `WNAM`, storage class Standard, jurisdiction default) |
| R2 S3 endpoint  | `https://<CLOUDFLARE_ACCOUNT_ID>.r2.cloudflarestorage.com`                                                                                         |
| Workers scripts | none                                                                                                                                               |
| Pages projects  | none                                                                                                                                               |
| D1 databases    | none                                                                                                                                               |
| KV namespaces   | none                                                                                                                                               |
| Zones (DNS)     | none on this account                                                                                                                               |

**Configuration applied.** `CLOUDFLARE_R2_BUCKET_NAME` and
`CLOUDFLARE_R2_ENDPOINT` were present but empty in both `qualivanta-system` and
`regivanta-system` (production target). Both were written with the verified
values above — `fsts-qualivanta-production` / `fsts-regivanta-production` and
the account R2 endpoint — via the Vercel API, updating the existing variables
in place rather than creating duplicates. `CLOUDFLARE_R2_ACCESS_KEY_ID` and
`CLOUDFLARE_R2_SECRET_ACCESS_KEY` were already populated on 2026-12-21 and were
**not** touched; Vercel never returns `sensitive`-type values, so their contents
cannot be read back through the API by design.

**R2 credentials cannot be created or listed with the current OAuth scope.**
`GET /accounts/{id}/r2/tokens` returns `10015 No route matches this url` and
`GET /user/tokens` returns `9109 Unauthorized to access requested resource`.
The wrangler OAuth grant covers `workers`, `workers_kv`, `workers_routes`,
`workers_scripts`, `d1`, `pages`, `zone (read)`, `ssl_certs`, `ai`, `queues`,
`pipelines`, `secrets_store`, `email_routing`, `email_sending`, `browser` and
`billing`, but not API-token administration. Rotating or re-issuing the R2 key
pair therefore remains an owner action in the dashboard (R2 → Manage R2 API
Tokens).

**No DNS zones exist on this account.** `GET /zones` returns zero results, so
`app.qualivanta.tech` and `app.regivanta.com` are not Cloudflare-managed here —
their DNS lives elsewhere (both domains resolve and are verified in Vercel). No
Cloudflare DNS record was created or changed.

**No Workers, Pages, D1, KV or Vectorize resources exist.** The account is used
solely for R2 object storage by QUALIVANTA and REGIVANTA. Nothing was created:
new Cloudflare resources would be new infrastructure, which this batch excludes.

**Agent setup instructions executed.** The owner supplied
`https://developers.cloudflare.com/agent-setup/prompt.md`. The applicable
"other agents" path was run — `npx -y skills add cloudflare/skills --skill '*'
--yes --global` — installing the Cloudflare skill set (49 skills, universal,
symlinked to Claude Code). The MCP server registration step
(`https://mcp.cloudflare.com/mcp`) does not apply to this runtime, which has no
agent MCP config file to write; the `cf` CLI was not installed, as that step is
explicitly optional and the wrangler session already covers the API surface
needed here.

## 7. Environment variables and identifiers

| Configuration item                                 | qualivanta                                                     | regivanta                                                    | fsts-ai-hub                                                              | arma-api-hub                                                                                                                                         | FSTS-COMPLIANCE-CORE                          |
| -------------------------------------------------- | -------------------------------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| `.env.example` present, names only                 | 🆕 29 names (PR #100)                                          | ✔️ present (17 names)                                        | ✔️                                                                       | ✔️                                                                                                                                                   | ✔️                                            |
| `.env.example` secret-free                         | 🆕 all values blank                                            | ✔️ all values blank                                          | ✔️ validated                                                             | ⚠️ `API_HUB_SIGNING_SECRET` and `DATABASE_URL` carry local placeholder values that fail the strict rule; needs a documented exception or blanking 🙋 | ✔️                                            |
| `.gitignore` present                               | ✔️ `.env*` ignored, `.env.example` allowed                     | 🆕 added (PR #62) — the repository had none                  | ✔️                                                                       | ✔️                                                                                                                                                   | ✔️                                            |
| `COMMAND_CENTER_BASE_URL` declared                 | ➖                                                             | ➖                                                           | 🆕 added (was read by `packages/config` but missing from `.env.example`) | ➖                                                                                                                                                   | ➖                                            |
| Service identity / issuer (`AUTH_ISSUER_URL`)      | 🙋                                                             | 🙋                                                           | ✔️ declared, blank (fail-closed)                                         | ✔️ `ARMA_TRUSTED_ISSUER` declared, blank (fail-closed)                                                                                               | ✔️                                            |
| Audience / JWKS (`AUTH_AUDIENCE`, `AUTH_JWKS_URI`) | 🙋                                                             | 🙋                                                           | ✔️ declared                                                              | 🙋                                                                                                                                                   | ✔️                                            |
| Tenant identifiers                                 | ✔️ modelled in contracts (`tenantId`), not an env value        | ✔️ modelled in contracts (`tenants.ts`)                      | ✔️ modelled in contracts (`tenantId`), not an env value                  | ✔️ `authorizedTenantIds` on service record                                                                                                           | ✔️                                            |
| Environment identifiers                            | ✔️ `QUALIVANTA_ENV`, `QUALIVANTA_REQUIRE_AUTH`                 | ✔️ `NEXT_PUBLIC_MAINTENANCE_MODE`, `NEXT_PUBLIC_INVITE_ONLY` | ✔️ `NODE_ENV` enum; `environmentId` per request                          | ✔️ `API_HUB_ENV`; `environment` per registration                                                                                                     | ✔️                                            |
| Deployment identifiers                             | ✔️ 3 Vercel project ids recorded in `config/integrations.json` | ✔️ 2 Vercel project ids recorded                             | ✔️ `CONVEX_DEPLOYMENT`                                                   | ✔️ `CONVEX_DEPLOYMENT`                                                                                                                               | ✔️ `FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0 |

## 8. Cross-system connections

| Connection                   | Configuration item                                                                                       | Status                                                                                                                            |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- |
| AI Hub → API Hub             | `POST /v1/operations`, contract `v1`, `API_HUB_BASE_URL`, `API_HUB_CREDENTIAL_REF`                       | ✔️ source-verified on `phase2/chat4-hub-integrations` (`connectors/api-hub`); ⚠️ live endpoint not supplied 🙋                    |
| AI Hub → Compliance Core     | `GET /v1/policies/applicable`, contract `v1`, `COMPLIANCE_HUB_BASE_URL`, `COMPLIANCE_HUB_CREDENTIAL_REF` | ✔️ source-verified on `phase2/chat4-hub-integrations` (`connectors/compliance-hub`); ⚠️ live endpoint not supplied 🙋             |
| API Hub → Compliance Core    | `compliance-core-client`, pinned `c7ac04b2d40624bef1742f819a9f7eee43e3d12c`, `FINALIZED`                 | ✔️ verified in `arma-api-hub`                                                                                                     |
| QUALIVANTA → AI Hub          | product adapter envelope, contract `v1`                                                                  | ✔️ source-verified on `phase2/chat5-qa-regulatory` (`connectors/qualivanta`); ⚠️ connector disabled by default                    |
| QUALIVANTA → API Hub         | service registration descriptor                                                                          | 🆕 descriptor added (PR #23); ⚠️ no outbound API Hub client in `qualivanta`                                                       |
| QUALIVANTA → Compliance Core | —                                                                                                        | ⚠️ Compliance Core already registers `qualivanta`; no Compliance Core client in `qualivanta`                                      |
| REGIVANTA → AI Hub           | product adapter envelope, contract `v1`                                                                  | ✔️ source-verified on `phase2/chat5-qa-regulatory` (`connectors/regivanta`); ⚠️ connector disabled by default                     |
| REGIVANTA → API Hub          | cost export target `REGIVANTA` modelled in `arma-api-hub` contracts                                      | 🆕 descriptor added (PR #23); ⚠️ no cost-export client in `regivanta`                                                             |
| REGIVANTA → Compliance Core  | —                                                                                                        | ⚠️ Compliance Core already registers `regivanta`; no Compliance Core client in `regivanta`                                        |
| QUALIVANTA → REGIVANTA       | approved release identity handoff (FSTS Assurance Bridge v1)                                             | ⛔ blocked-pending-counterpart-contract — `BRIDGE_V1_RECONCILIATION_BLOCKER` (`phase2/chat5-qa-regulatory`), handoff frozen at v1 |

### 8.1 Verification levels (Batch 006)

Every connection record in `config/integrations.json` carries a `verification`
block with five booleans — `declared`, `applied`, `sourceVerified`,
`deploymentVerified`, `operational` — plus an `evidence` array. The validator
enforces ladder monotonicity (`operational ⇒ deploymentVerified ⇒
sourceVerified ⇒ declared`) and rejects any status that overstates the recorded
evidence.

| Status                                 | Connections | Meaning                                                            |
| -------------------------------------- | ----------- | ------------------------------------------------------------------ |
| `operational`                          | 0           | End-to-end verified with recorded evidence                         |
| `verified-at-deployment`               | 0           | Verified against a live deployment                                 |
| `verified-in-source-system`            | 6           | Implementation and contract verified in source on an active branch |
| `configured-pending-endpoint`          | 3           | Config declared; live endpoint/credential not supplied             |
| `missing-software-functionality`       | 14          | No client/adapter exists on one side of the boundary               |
| `blocked-pending-counterpart-contract` | 1           | Counterpart contract unavailable (Bridge V1)                       |
| `blocked-by-access`                    | 5           | Provider access to the authoritative repository required           |

Branches checked for this verification: `main` (`ecec63b`),
`phase2/chat1-secure-ingress`, `phase2/chat2-model-gateway`,
`phase2/chat3-cost-enforcement`, `phase2/chat4-hub-integrations`,
`phase2/chat5-qa-regulatory`, `phase2/integration-candidate` (superset
containing all four connectors plus `connectors/systems`), and
`phase2/jan1-combined-runtime-gate`. The manifest is verified against the
latest integration branches, not `main` alone.

**New in this batch:** `arma-api-hub/contracts/products/qualivanta.release-assurance.register.json`
and `regivanta.production-assurance.register.json` (PR #23). Both are valid
`apiHub.service.register` payloads against the existing `serviceRegisterPayloadSchema`
(`z.strictObject`) — no schema, transport, or runtime code changed. Isolation
test coverage for the two new descriptors is left to the development lane.

## 9. Configuration validation

| Configuration item                    | qualivanta | regivanta | fsts-ai-hub                                                 | arma-api-hub | FSTS-COMPLIANCE-CORE |
| ------------------------------------- | ---------- | --------- | ----------------------------------------------------------- | ------------ | -------------------- |
| Shared Configuration Standard present | ➖         | ➖        | 🆕                                                          | ➖           | ➖                   |
| Automated config validator present    | ➖         | ➖        | 🆕 `scripts/validate-config.mjs`                            | ➖           | ➖                   |
| Integration manifest present          | ➖         | ➖        | 🆕 `config/integrations.json` (updated with verified facts) | ➖           | ➖                   |
| Manifest validated in CI              | ➖         | ➖        | 🆕 `Config validation` step in `.github/workflows/ci.yml`   | ➖           | ➖                   |
| Validator run result                  | —          | —         | ✔️ `✅ Config validation clean — 0 errors, 0 warning(s).`   | —            | —                    |

## 10. Summary counts

| Status                               | Count                                                                |
| ------------------------------------ | -------------------------------------------------------------------- |
| Completed by Ninja AI (🆕)           | 12 configuration artifacts across 4 repositories and 4 pull requests |
| Verified by Ninja AI (✔️)            | 60+ items across all five systems and 5 Vercel projects              |
| Unavailable on platform plan (🚫)    | 5 branch-protection items                                            |
| Source-verified connections (✔️)     | 6 of 29 (Batch 006, verified against latest integration branches)    |
| Operational connections (✔️)         | 0 of 29 — no live end-to-end evidence yet                            |
| Missing software functionality (⚠️)  | 14 connection items (product adapters, live endpoints)               |
| Blocked on counterpart contract (⛔) | 1 (QUALIVANTA → REGIVANTA, Bridge V1)                                |
| Blocked by provider access (⛔)      | 5 (ARMA Cannabis System, ownership unresolved)                       |
| Genuine owner-only actions (🙋)      | 6 (see §11)                                                          |

## 11. Genuine owner-only actions

1. Provide a Convex session so the `fsts-ai-hub` deployment identifier can be
   confirmed and `vars.CONVEX_DEPLOYMENT` set.
2. Provide Clerk, Sentry, UptimeRobot, Resend, and Cloudflare sessions so
   account-side state can be verified (deployment-side wiring is already verified).
3. Confirm the human IdP and set `AUTH_ISSUER_URL` / `ARMA_TRUSTED_ISSUER`.
4. Supply the live `API_HUB_BASE_URL` and `COMPLIANCE_HUB_BASE_URL` values plus
   their credential references.
5. Decide on the misnamed QUALIVANTA environment `CONVEX_DEPLOY_KEY` and the
   legacy `regivanta-system` alias `thefsts-fsts-company-command-center.vercel.app`
   (both are destructive to remove).
6. Blank or document an exception for the placeholder values in
   `arma-api-hub/.env.example` (`API_HUB_SIGNING_SECRET`, `DATABASE_URL`).

## 12. Batch 003 pull requests

| Repository     | Branch                                        | PR            |
| -------------- | --------------------------------------------- | ------------- |
| `fsts-ai-hub`  | `infra/shared-config-standard-and-validation` | #30 (updated) |
| `arma-api-hub` | `config/qualivanta-regivanta-registration`    | #23           |
| `qualivanta`   | `config/env-example-and-ci`                   | #100          |
| `regivanta`    | `config/ci-workflow`                          | #62           |

### 8.2 ARMA System 360 backend confirmation (Batch 006)

`wry-starling-882` (Convex project `arma-platform`, team 447824) is confirmed as
the shared ARMA System 360 production backend: live (HTTP 200 on `/version`),
1112 functions across 178 modules. It carries `commandCenter/commandIntelligence.js`
(9 functions) and `sentinel/*` + `sentinel/core/*` (63 functions), so both
`arma-sentinel` and `arma-command-center` have real backend infrastructure on
this deployment. Clerk auth (`auth/clerkWebhook.js`, `auth/roles.js`) and tenant
isolation (`enterprise/tenantConfig.js`, `branding/tenantBranding.js`) are
present. `joyous-jellyfish-974`, still referenced by both Vercel projects'
`VITE_CONVEX_URL`, returns HTTP 404 and is attached to no Convex project.
`arma-platform` has no dev deployment. No separate approved Sentinel or Command
Center Convex project exists in team 447824.

---

## 13. Batch 007 — Convex naming, database ownership and provider state

### 13.1 Provider sessions

| Provider                           | State                      | Evidence                                                                                                                                           |
| ---------------------------------- | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| Convex                             | live                       | Platform API `GET /v1/teams/447824/projects` returns 26 projects; `convex data`, `convex env`, `convex function-spec`, `convex export` all succeed |
| Vercel                             | live                       | `GET /v2/user` returns 200 for user `thefsts`; 64 projects enumerated across both teams                                                            |
| GitHub                             | `thefsts/fsts-ai-hub` only | `GET /installation/repositories` returns `total_count: 1`                                                                                          |
| Cloudflare                         | expired                    | `GET /user/tokens/verify` returns code 1000 Invalid API Token                                                                                      |
| Clerk, Sentry, UptimeRobot, Resend | no session                 | —                                                                                                                                                  |

### 13.2 Convex projects

26 projects, 38 deployments, every deployment returns HTTP 200 on `/version`. Twenty display names were corrected. The full before-and-after inventory is in `docs/operations/CONVEX-PROJECT-INVENTORY.md` and in `convexProjects` in `config/integrations.json`.

Three projects are flagged as retirement candidates and have not been deleted:

| Project id | Display name              | Deployment                 | Functions | Verdict                                                                                                                                 |
| ---------- | ------------------------- | -------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| 3734235    | `arma 360 command-center` | `fearless-porcupine-132`   | 0         | Empty duplicate created 2026-12-28, after the shared ARMA System 360 backend was confirmed                                              |
| 2533419    | `ARMA Law Shield`         | `abundant-hummingbird-953` | 1         | Orphan duplicate of `FSTS Law Shield` (3095920, 54 functions)                                                                           |
| 3046371    | `FSTS Compliance Hub`     | `tough-seahorse-444`       | 0         | Orphan duplicate; the Compliance Core repository names `fsts-compliance-core` / `dusty-kookabura-339` as the one authoritative database |

### 13.3 ARMA Sentinel and Command Center

| Project               | Vercel project                     | `VITE_CONVEX_URL`                                            | Deployment state                                                              |
| --------------------- | ---------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| `arma-sentinel`       | `prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6` | `https://joyous-jellyfish-974.convex.cloud` (dead, HTTP 404) | READY, domains `sentinel.arma360systems.com`, `web-sentinel-omega.vercel.app` |
| `arma-command-center` | `prj_f4oNvf1wqlo9brXxjflgozijAex3` | `https://joyous-jellyfish-974.convex.cloud` (dead, HTTP 404) | READY, domains `command.arma360systems.com`, `web-command-center.vercel.app`  |

Both primary-team projects carry `CLERK_JWT_ISSUER_DOMAIN=https://prepared-molly-42.clerk.accounts.dev`, and the shared backend `wry-starling-882` carries the same issuer (hash-verified equal). The backend also carries `sentinel/*` (43 functions), `sentinel/core/*` (20) and `commandCenter/*` (9). The proposed value `VITE_CONVEX_URL=https://wry-starling-882.convex.cloud` is compatible; the change is prepared and awaiting owner approval because it is production-affecting.

The two legacy secondary-team projects already point at `wry-starling-882`, but every one of their deployments is in `ERROR` state and they hold only auto-generated `*.vercel.app` domains.

### 13.4 Duplicate Vercel environment configuration

`patches-website` and `arma-system-360-website` still carry the identical 30-variable set. No variable has been removed. The per-variable verdict table is in the Batch 006 owner-actions record; removal is production-affecting and awaits approval.

### 13.5 Corporate website lead capture

`fsts-nextjs` (`fstacktsolutions.com`) binds to `vivid-toad-57`, which holds 134 lead documents in one `leads` table. The live route `POST /api/crm/lead` validates input and writes to that deployment. `CRM_ENDPOINT` and `CRM_API_KEY` remain unset because neither OPERON CRM nor the FSTS API Hub exposes an HTTP lead-intake endpoint. Details in `docs/operations/OPERON-CRM-DATABASE-RECONCILIATION.md`.

### 13.6 Dead Convex endpoint blast radius

Nine Vercel projects are bound to Convex deployments that return HTTP 404 and that do not appear in the team 447824 project list.

| Vercel project                      | Team                           | Bound deployment       | Last deployment  | Domains                             |
| ----------------------------------- | ------------------------------ | ---------------------- | ---------------- | ----------------------------------- |
| `arma-sentinel`                     | fullstacksolutions             | `joyous-jellyfish-974` | READY 2026-12-28 | `sentinel.arma360systems.com`       |
| `arma-command-center`               | fullstacksolutions             | `joyous-jellyfish-974` | READY 2026-12-28 | `command.arma360systems.com`        |
| `web-attorney`                      | fullstacksolutions             | `joyous-jellyfish-974` | READY 2026-03-12 | `web-attorney.vercel.app`           |
| `web-admin`                         | fullstacksolutions             | `joyous-jellyfish-974` | READY 2026-03-12 | `web-admin-sigma-five.vercel.app`   |
| `web-security-company`              | fullstacksolutions             | `joyous-jellyfish-974` | READY 2026-03-12 | `web-security-company.vercel.app`   |
| `web-school`                        | fullstacksolutions             | `joyous-jellyfish-974` | READY 2026-03-12 | `web-school-omega-seven.vercel.app` |
| `web`                               | fullstacksolutions             | `greedy-jellyfish-196` | READY 2026-03-17 | `web-kappa-woad-88.vercel.app`      |
| `thefsts-mark-weems-rih-api-server` | fullstacksolutions             | `glad-jellyfish-51`    | READY 2026-12-28 | `rihmarkweems.com`                  |
| `euphoric-platform`                 | fstacktsolution-3026s-projects | `mellow-canary-865`    | none             | none                                |

The two ARMA projects are in scope for Batch 007 and the replacement `wry-starling-882` is verified compatible. The other seven sit outside the ten-system scope and are recorded for the owner. `thefsts-mark-weems-rih-api-server` is the most urgent of them: it serves the custom domain `rihmarkweems.com`, deployed today, against a backend that no longer exists.

By contrast, `arma-domus`, `arma-attorney-portal` and `arma-alert` already point at `wry-starling-882`, so the ARMA 360 family is internally consistent apart from Sentinel and Command Center.

## 14. Batch 008 — configuration corrections, security containment and consolidation

Batch 008 was executed against the owner-authorized Convex Platform API, the Convex CLI, the Vercel REST API for both teams (64 projects, 243 deployments) and the deployed JavaScript bundles of the ARMA web applications. No credential values were read and no personal data was recorded.

### 14.1 Configuration changes actually applied

| Change                         | Target                                                                         | Verified result                                                                                                                                  |
| ------------------------------ | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Convex display-name correction | Project `3095920`                                                              | `FSTS Law Shield` → `Law Shield (Partner System)`. Slug `law-shield`, dev `modest-aardvark-280`, prod `perfect-capybara-241` unchanged.          |
| Convex display-name correction | Project `2533419`                                                              | `ARMA Law Shield` → `ARMA Law Shield (Partner System - legacy duplicate)`. Slug `ARMA_Law_Shield` and both deployments unchanged.                |
| Pre-publication redaction      | PR #30 (`docs/operations/CONFIGURATION-MATRIX.md`, `config/integrations.json`) | Owner personal email and Cloudflare account id removed and replaced with credential-reference placeholders. `validate-config` remains clean.     |
| Backup encryption              | `/workspace/backups/vivid-toad-57-2026-12-28.zip`                              | AES-256-CBC, PBKDF2 200000 iterations, decrypt round-trip verified. Passphrase delivered to the owner separately and the temporary copy removed. |

Nothing else was changed. Every other correction identified below is production-affecting or depends on an owner decision and is therefore prepared, not applied.

### 14.2 ARMA System 360 — validated backend and prepared correction

`wry-starling-882` (project `1799071`, ARMA System 360) is the shared Sentinel and Command Center backend. It exposes 1112 functions across 1104 identifiers. The deployed bundles were inspected directly: `sentinel.arma360systems.com` loads `assets/index-Ww1UPW-S.js` (784,773 bytes) and `command.arma360systems.com` loads `index-CqMLKdz9.js`, `auth-DgpW6ICe.js` and `vendor-Bmb6xRQD.js`. Every Convex function reference in those bundles — 23 for Sentinel, 12 for Command Center — resolves to a real identifier in the function spec.

The defect is a single environment variable. Both Vercel projects (`arma-sentinel` `prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6`, root `apps/web-sentinel`; `arma-command-center` `prj_f4oNvf1wqlo9brXxjflgozijAex3`, root `apps/web-command-center`) set `VITE_CONVEX_URL` to `https://joyous-jellyfish-974.convex.cloud`, which returns HTTP 404 and does not appear in the team project list. The prepared correction is to set that variable to `https://wry-starling-882.convex.cloud` in production and preview for both projects.

Authentication is already consistent. `CLERK_JWT_ISSUER_DOMAIN` on both Vercel projects is `https://prepared-molly-42.clerk.accounts.dev`, which exactly matches the `CLERK_JWT_ISSUER_DOMAIN` set on `wry-starling-882` and decodes from the publishable key `pk_test_cHJlcGFyZWQtbW9sbHktNDIuY2xlcmsuYWNjb3VudHMuZGV2JA`. No Clerk change is required.

The repository binding defect is different from what was assumed. The Vercel project named `arma-system-360-platform` (`prj_c93X5xCTKleT8WGZyslGWsQ32DSH`) is bound to repository `thefsts-arma-system-360-website`, not to `thefsts-arma-system-360-platform`, and it builds the same commit as `arma-system-360-website` (`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`). It is a duplicate of the website project, not a platform binding. The real platform applications already have correctly bound projects with the right monorepo roots. Rebinding it to the platform repository would be wrong because the monorepo root has no single application root. The correct disposition is retirement after owner approval.

### 14.3 Centralized hubs

| Hub                  | Convex project | Deployment                                         | Functions         | Environment                                              | Finding                                                                                                                                                                                                                                      |
| -------------------- | -------------- | -------------------------------------------------- | ----------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| FSTS Compliance Core | `3046274`      | `dusty-kookabura-339`                              | 216               | 0 vars                                                   | Deployed in Batch 009 Addendum 004 from `main` @ `4771078`: 216 functions, 28 modules, 84 tables. Contract constants: `API_CONTRACT_VERSION = "1.0.0"`, `DELIVERY_API_HUB_CONTRACT_VERSION = "1.0.0"`, `SERVICE_CONTRACT_VERSION = "1.0.0"`. |
| FSTS API Hub         | `3046278`      | `merry-mockingbird-631`                            | 121, all internal | 3 vars                                                   | `ARMA_TRUSTED_ISSUER` is unset. Authorization fails closed.                                                                                                                                                                                  |
| FSTS AI Hub          | `3045957`      | `standing-dotterel-776`                            | 2                 | 0 vars                                                   | `health.js:status` internal query plus `GET /v1/health` HttpAction.                                                                                                                                                                          |
| FSTS QUALIVANTA      | `2890657`      | `optimistic-caiman-593` / `helpful-woodpecker-132` | 0 / 0             | 27 vars on `qualivanta-system`, 7 on staging             | Repository references `QUALIVANTA_GITHUB_ISSUE_WRITES`, `QUALIVANTA_GITHUB_TOKEN`, `QUALIVANTA_VERCEL_TEAM_ID`, `QUALIVANTA_VERCEL_TOKEN`.                                                                                                   |
| FSTS REGIVANTA       | `2873550`      | `vivid-pony-158` / `perfect-ferret-465`            | 0 / 0             | 38 vars on `regivanta-system`, 13 on `regivanta-website` | Repository references `FSTS_ALERT_FROM_EMAIL`, `FSTS_ALERT_TO_EMAIL`, `REGIVANTA_DEMO_FROM_EMAIL`, `REGIVANTA_DEMO_TO_EMAIL`, `RESEND_API_KEY`.                                                                                              |

`ARMA_TRUSTED_ISSUER` was deliberately not set. `convex/lib/authz.ts` documents that an unset issuer fails closed and ADR-0005 states that no human identity provider is approved for Phase 0 and that a placeholder issuer would be a fake authentication provider. Setting it requires an owner decision on the identity provider and the exact issuer string. Because all 121 API Hub functions are internal, no client-callable surface is exposed while the decision is pending.

The three hubs have development deployments only. No production deployment exists for Compliance Core, API Hub or AI Hub, so the centralized hub configuration cannot be completed without an approved production backend candidate deployment.

### 14.4 Duplicate environment reconciliation

An identical 30-variable environment set is present on three Vercel projects: `arma-system-360-website` (`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`), `patches-website` (`prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD`) and `safeplay-platform` (`prj_d14moT2z20bdVndsYciFBEZMuAEC`). All 30 keys are `sensitive`, all are scoped to `production,preview`, and all three were written within about eight hours of each other, which is the signature of a bulk paste rather than three deliberate configurations.

The variables cover Supabase, Stripe, OpenAI, Checkr, Resend, Sentry, GitHub and Clerk credentials. Consumer analysis of the deployed bundles shows the set is wrong for at least two of the three projects: `safeplay-platform` references only Clerk and Convex, and `arma-system-360-website` references no environment variables at all. Each project can currently read credentials that belong to other services, which violates the FSTS rule that production credentials are isolated by service and environment. Per-variable reconciliation is prepared; removing variables is production-affecting and awaits owner approval.

Smaller duplicated sets were also recorded: a 7-variable set on `arma-sentinel`, `arma-command-center`, `web-admin`, `web-security-company` and `web-school`; a 2-variable set on `arma-domus` and `arma-alert`; a 3-variable set on `safeplay-network` and `apex-site`; and a 3-variable set on the four secondary-team ARMA projects.

### 14.5 Retirement evidence

Full per-project evidence is recorded in `docs/operations/BATCH-008-RETIREMENT-EVIDENCE.md`. In summary: `tough-seahorse-444` (0 tables, 0 functions), `fearless-porcupine-132` (0 tables, 0 functions), `abundant-hummingbird-953` (4 tables, all 0 documents, 1 HttpAction), `shiny-pony-764` (already deleted by the owner), the legacy Vercel `web` project (vite, no repository link, 1 env var, last deployed 2026-03-17) and the five superseded secondary-team ARMA projects (all `artifacts/*` roots of `arma-platform-workspace`, latest deployments ERROR, last READY 2026-07-20). No project was deleted.

### 14.6 Provider sessions and permission failures

The Vercel and Convex sessions remain usable. The Cloudflare wrangler token is dead (error code 1000), and no session exists for Clerk, Sentry, UptimeRobot or Resend. The GitHub token reaches only `thefsts/fsts-ai-hub`; every other repository returns 404 and GitHub Actions variables return 403. Those failures are recorded as permission limits, not retried and not worked around.

### 14.7 Owner decisions required

1. Approve the `VITE_CONVEX_URL` correction on `arma-sentinel` and `arma-command-center` (production-affecting).
2. Approve the identity provider and issuer string for `ARMA_TRUSTED_ISSUER` on FSTS API Hub.
3. Approve the removal of non-applicable variables from the duplicated 30-variable environment set.
4. Approve retirement of the six legacy Vercel projects and the three Convex retirement candidates.
5. Approve a production backend candidate deployment for Compliance Core, API Hub and AI Hub.
6. Revoke the three credentials reported in `thefsts/Be-Secure-Services-/.replit` (separate urgent incident, owner-assisted).

## 15. Batch 008 Addendum 003 and Addendum 005 — shared configuration standard, independent isolation and 22-project state

### 15.1 Verified Convex state

The owner deleted the four duplicate Convex projects through the Convex dashboard. Verification in Addendum 005 called `GET /v1/teams/447824/projects` and received **22 projects** — down from 25 at Batch 008 and 26 at Batch 007. The diff against the Batch 008 inventory shows exactly three projects removed (`2533419`, `3046371`, `3734235`) and none added; `1824186` was removed earlier in Batch 008. All five affected deployments return HTTP 404 on `/version`: `shiny-pony-764`, `tough-seahorse-444`, `fearless-porcupine-132`, `abundant-hummingbird-953` and its dev deployment `greedy-heron-832`. Every authoritative replacement remains live, and no data was lost — the deleted projects held zero documents. The refreshed 22-project inventory is in `docs/operations/CONVEX-PROJECT-INVENTORY.md`.

### 15.2 Shared configuration standard and independent isolation

Addendum 003 fixes the architecture as: **centralized services, standardized configuration, independent system security and data boundaries.** The three centralized hubs — FSTS Compliance Core (`3046274`), FSTS AI Hub (`3045957`) and FSTS API Hub (`3046278`) — share a common configuration standard and an authorized cross-system integration model, but each keeps its own Convex project and database, deployment credentials, service identity, authorization scopes, environment bindings and operational configuration. Their databases are not consolidated and credentials are not copied between them. Independent commercial products (QUALIVANTA, REGIVANTA, ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES) and independent internal systems (TAYA, SERVEXA, FSTS Corporate Website) keep their own databases, auth, tenant isolation, environments, domains, credential references, billing, retention and monitoring identification. OPERON CRM may integrate with a hub without unrestricted cross-system database access.

### 15.3 Configuration classification inventory

Every applicable configuration item across the five priority systems is classified in `config/integrations.json` under `configurationClassification` and rendered in `docs/operations/CONFIGURATION-CLASSIFICATION.md`. The seven categories are: shared configuration standard (S), centralized service configuration (C), independent system configuration (I), independent environment configuration (E), customer-specific configuration (K), not applicable (N) and blocked by missing software or permissions (B). Across 49 classified items the counts are S:3, C:6, I:20, E:8, K:0, N:9, B:13. Shared items are the contract versions and the service handoff identity; centralized items are the hub-to-hub connectors, all of which are blocked; independent items are each system's own Convex project, credentials and provider bindings; the blocked items are the hub production deployments, the auth issuer bindings and the unset `ARMA_TRUSTED_ISSUER`.

### 15.4 Reuse of QUALIVANTA and REGIVANTA configuration

QUALIVANTA and REGIVANTA already carry the completed provider pattern — Clerk for auth, Sentry for error tracking, UptimeRobot for uptime, Cloudflare R2 for object storage, Stripe for billing and a GitHub App for source integration. That pattern is recorded as the reusable reference for the three hubs, so the owner does not repeat completed setup. Resend remains not applicable and deferred to the owner and master PM.

### 15.5 Production deployment preparation

The three core hubs' production deployment configuration is prepared but not activated, recorded under `hubProductionPreparation` in the manifest. Each hub has a live dev deployment, a production deployment marked `to-be-created`, a list of pre-deploy requirements and its blocking items. No production deployment was created, no unapproved software was activated and no spending was incurred.

### 15.6 Owner-only actions remaining after Addendum 005

1. Approve the `VITE_CONVEX_URL` correction on `arma-sentinel` and `arma-command-center`.
2. Decide the identity provider and issuer string for `ARMA_TRUSTED_ISSUER` on FSTS API Hub.
3. Approve removal of non-applicable variables from the duplicated 30-variable environment set.
4. Approve a production backend candidate deployment for Compliance Core, API Hub and AI Hub.
5. Approve retirement of the six legacy Vercel projects.
6. Revoke the three credentials reported in `thefsts/Be-Secure-Services-/.replit`.
7. Re-authenticate Cloudflare, Clerk, Sentry, UptimeRobot and Resend when provider sessions are needed.

## 16. Batch 009 Addendum 003 — configuration reconciliation and core integration

**Baseline:** Batch 009 Authentication Addendum 002, PR #33, commit `1c45e98`.
**Machine-readable source:** `config/integrations.json` → `batch009Addendum003`.
**Full report:** `docs/operations/BATCH-009-ADDENDUM-003-REPORT.md`.

Configuration and infrastructure reconciliation only. No feature development, no
production activation, no new spending, no destructive changes, no duplicate
infrastructure, no Resend changes. No credential value is recorded anywhere.

### 16.1 Sentry — verified, both projects reused

The owner-supplied internal integration token authenticates the Sentry API
directly. No OAuth integration is required. Organization
`full-stack-tech-solutions` (id `4511976272494592`) is active and `org:read` and
`project:read` are confirmed. Two projects exist and were reused, no project was
created: `qualivanta-system` (id `4512636499001344`, created 2026-12-20) and
`regivanta-system` (id `4511976284946432`, created 2026-08-26). Both have an
active "Default" key.

**FIND-009-A10** — both projects report `firstEvent: null`. Neither repository
declares a `@sentry/*` dependency or imports a Sentry SDK. Sentry is configured
at the provider and environment level but not instrumented in software; this is
missing software functionality, not a configuration gap. **FIND-009-A11** — the
`regivanta-system` project display name is `javascript-nextjs` (cosmetic).

### 16.2 Storage and environment isolation

Both approved buckets are retained unchanged and were re-verified through the R2
S3 API (SigV4, region `auto`): `fsts-qualivanta-production` and
`fsts-regivanta-production`, both with zero objects. No bucket was created,
renamed or deleted.

All four `CLOUDFLARE_R2_*` variables on both Vercel projects are type `sensitive`
and target `production` **only**. `qualivanta-system` has 2 preview-scoped
variables of 27; `regivanta-system` has 23 of 38; neither has an R2 variable in
preview. **FIND-009-A12** — preview cannot write to a production bucket,
structurally, because it has neither the credential nor the bucket name.
**FIND-009-A13** — no source file in either repository reads any
`CLOUDFLARE_R2_*` variable and neither imports `@aws-sdk/*`, so no code path can
write to R2 in any environment today. A separate preview-storage proposal
(`fsts-qualivanta-preview`, `fsts-regivanta-preview`, distinct keys,
`preview`-target only) is prepared but not applied.

### 16.3 REGIVANTA legacy domain

`thefsts-fsts-company-command-center.vercel.app` was created at
`2026-08-26T10:27:29Z` — the same instant as the `regivanta-system` project
(`1787740049275`). It is the project's original auto-generated production alias
from the period when the product was named "FSTS Company Command Center".
`app.regivanta.com` was added later (2026-08-30) and both serve byte-identical
content (same stylesheet hash `d5d476dcccc46255`, same title). The project is
bound to the `regivanta` repository (`main`, Next.js, `sourceless: true`). The
readiness endpoint returns 404 on the legacy host because it is not in the host
allowlist. The only code reference is the stale title of
`docs/ENVIRONMENT-SETUP.md`. No UptimeRobot monitor targets the old host.

**Prepared removal plan (not executed, owner approval required):** confirm no
external dependency, remove the domain from the project, optionally correct the
documentation title. `app.regivanta.com` and the separate marketing project
`regivanta-website` (`www.regivanta.com`) are preserved. No domain was removed or
reassigned.

### 16.4 API Hub control plane — development configuration applied

All nine API Hub tables were empty. The queries are guarded by
`requireAuthorizationContext` and fail closed with `UNAUTHENTICATED` while
`ARMA_TRUSTED_ISSUER` is unset; the internal mutations are **not** guarded and
are reachable only through the Convex admin API and CLI. That made it possible
to seed the development control plane without inventing an issuer.

Applied to `merry-mockingbird-631`, all `DEVELOPMENT` / `DEVELOPMENT`, all
`FSTS_OWNED`, `CONFIDENTIAL`, `owner: fsts-platform`:

| Table                     | Records | Detail                                                                                                                                                                                                                                                                                        |
| ------------------------- | ------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `systems`                 | 5       | `fsts-compliance-core` (`sys_efcf436df6ea4450e7a19349f0ddfa00`), `fsts-api-hub` (`sys_c120d888e92e79184c1112971ca0ac06`), `fsts-ai-hub` (`sys_4107541222a4fa4e9749d6f3522219f8`), `qualivanta` (`sys_189d40762022deade506f161c811aa94`), `regivanta` (`sys_58064551148e8d0a11ed1f4a93c7bd8f`) |
| `services`                | 2       | `svc-qualivanta-release-assurance` (4 capabilities), `svc-regivanta-production-assurance` (3 capabilities), `authorizedTenantIds: []`, `killSwitchEngaged: true`                                                                                                                              |
| `serviceIdentities`       | 2       | `local-dev-key-qualivanta-0001`, `local-dev-key-regivanta-0001`, `HMAC-SHA256`, state `PENDING`, key reference only, no key material                                                                                                                                                          |
| `credentialVersions`      | 2       | version 1 per key, state `PENDING`, metadata only, no secret                                                                                                                                                                                                                                  |
| `killSwitches`            | 2       | scope `SERVICE`, engaged `true`, `engagedBy: fsts-config-reconciliation`                                                                                                                                                                                                                      |
| `principalAuthorizations` | 0       | **not seedable** — no internal mutation writes to this table                                                                                                                                                                                                                                  |

Capability sets are taken verbatim from the committed product descriptors; the
descriptor `PRODUCTION` environment value was deliberately not used. The `keyId`
values are references following the repository default
`API_HUB_SIGNING_KEY_ID=local-dev-key-0001`; no signing credential was created.
No `PRODUCTION` record was created and no production service was activated.

**Bootstrap deadlock.** A repository-wide search of `ctx.db.insert` targets lists
37 tables; `principalAuthorizations` is not among them. The table is read by
`convex/lib/authz.ts` and typed in `convex/lib/returns.ts` only. Because
`requireAuthorizationContext` needs a verified subject from `ARMA_TRUSTED_ISSUER`
before it will resolve an authorisation, the first authorisation cannot be
created through the application's own functions. Resolution requires either the
owner's issuer decision (ADR-0005) or a development task that adds an internal
mutation. No issuer, endpoint or signing credential was invented.

### 16.5 Hub environment reconciliation

| Deployment                              | Variables           | Consequence                                                                                                               |
| --------------------------------------- | ------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `merry-mockingbird-631` (API Hub)       | 3 API provider keys | `ARMA_TRUSTED_ISSUER` unset; `API_HUB_*` fall back to defaults; delivery disabled; fail-closed                            |
| `dusty-kookabura-339` (Compliance Core) | none                | `FSTS_API_SECRET_<ID>` and `FSTS_API_REFERENCE_SECRET` unset → `resolveServiceSecret` returns null → `CREDENTIAL_UNKNOWN` |
| `standing-dotterel-776` (AI Hub)        | none                | `SERVICE_NAME` is required with no default → `loadConfig()` throws `ConfigError`                                          |

**FIND-009-A14** — the AI Hub dev deployment cannot satisfy its own config
schema; `SERVICE_NAME=fsts-ai-hub` is a safe prepared correction, not applied.
**FIND-009-A15** — the AI Hub `AUTH_ISSUER_URL`, `AUTH_AUDIENCE` and
`AUTH_JWKS_URI` must remain unset; setting them would invent an identity
provider. Contract-version divergence recorded: Compliance Core declares
`1.0.0` while the API Hub validator accepts only `v1` and `1.0`. Signing is
consistent (HMAC-SHA256, `local-dev-key-0001`, full admission failure-code set).
No tenant was authorised in development. Only QUALIVANTA and REGIVANTA were
registered; Law Shield and PATCHES are outside the five-system scope.

### 16.6 QUALIVANTA and REGIVANTA provider reconciliation

QUALIVANTA (`qualivanta-system`, 27 variables): four referenced variables are
not set — `QUALIVANTA_GITHUB_TOKEN`, `QUALIVANTA_GITHUB_ISSUE_WRITES`,
`QUALIVANTA_VERCEL_TOKEN`, `QUALIVANTA_VERCEL_TEAM_ID`. **FIND-009-A16** — the
GitHub App credentials (`GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`,
`GITHUB_APP_PRIVATE_KEY`) are present but the provider code reads
`QUALIVANTA_GITHUB_TOKEN` and has no installation-token minting path; the fix is
software, not a personal token. **FIND-009-A17** — there is no Vercel App, so a
dedicated Vercel token is required. QUALIVANTA has no `convex/` directory on
`main` or on any of 83 remote branches; the backend exists only on
`origin/chat5/batch12-staging-candidate` commit `e92f6e4`. That is the exact
development handoff.

REGIVANTA (`regivanta-system`, 38 variables): the live readiness endpoint
returns **503** with `productionReady: false`, `convexUrl: false`,
`githubProvider: false`, `vercelProvider: false`, and Clerk, Sentry and Resend
true. **FIND-009-A18** — `NEXT_PUBLIC_CONVEX_URL` was added 2026-12-24 but the
production build is from 2026-12-21; Next.js inlines `NEXT_PUBLIC_*` at build
time, so the fix is a rebuild/redeploy (production-affecting, owner approval).
The same applies to QUALIVANTA. **FIND-009-A19** — REGIVANTA checks
`GITHUB_ACCESS_TOKEN` / `VERCEL_ACCESS_TOKEN` while QUALIVANTA reads
`QUALIVANTA_GITHUB_TOKEN` / `QUALIVANTA_VERCEL_TOKEN`; neither pair is set.
**FIND-009-A20** — the demo-email fallback is production-only.

### 16.7 Duplicate environment variable classification

The 30-variable intersection across `arma-system-360-website`,
`patches-website` and `safeplay-platform` was recomputed and is exactly 30 keys,
all `sensitive`, all `production,preview`. All 30 are classified in
`batch009Addendum003.duplicateEnvironmentClassification.classification` into the
six categories with per-variable evidence and disposition. Because every
variable is `sensitive`, removal is irreversible from Vercel's side and rollback
requires vendor re-issue. **No variable was removed.** Highest-priority
corrections: `NEXT_PUBLIC_CONVEX_URL` (three projects pointing at one database),
`SENTRY_PROJECT`, `CONVEX_DEPLOY_KEY` preview scoping, `SUPABASE_SERVICE_ROLE_KEY`
and `NEXT_PUBLIC_SUPABASE_*`.

### 16.8 Security and credential closeout

Six credentials pasted into ordinary chat are inventoried in
`batch009Addendum003.credentialCloseout.inventory` with reference, type,
classification and action — no values. **FIND-009-A21** — the R2 access key pair
is the only pasted credential with an application-runtime shape; it is unused by
any source today, so it can be rotated first without an outage. The other five
are temporary management credentials. The owner revocation checklist is recorded
in the manifest and in the report §8.2. The three credentials in
`thefsts/Be-Secure-Services-/.replit` are reported separately as an urgent
incident; no file in that client repository was modified or deleted.

### 16.9 Owner actions after Addendum 003

1. Approve the identity provider and issuer string for `ARMA_TRUSTED_ISSUER`.
2. Approve a production backend candidate deployment for the three hubs.
3. Approve the production redeploy of `qualivanta-system` and `regivanta-system`.
4. Approve removal of `thefsts-fsts-company-command-center.vercel.app`.
5. Rotate the R2 access key pair, then revoke the remaining pasted credentials.
6. Revoke the three credentials in `thefsts/Be-Secure-Services-/.replit`.
7. Approve the duplicate-environment corrections (see §16.7).
8. Issue a dedicated Vercel token for QUALIVANTA, or route it through the API Hub.
9. Decide the GitHub provider variable name and confirm GitHub App usage.
10. Correct the `regivanta-system` Sentry project display name.
11. Approve the separate preview-storage proposal if preview storage is needed.
12. Approve the `VITE_CONVEX_URL` correction on `arma-sentinel` and `arma-command-center`.

---

## 17. Batch 009 Addendum 004 — Complete unblocked foundational configuration

Verified 2026-12-29. Configuration and infrastructure reconciliation only: no new
spending, no production activation, no project deletion, no duplicate
infrastructure, no Resend changes. Every statement in this section is backed by
a live provider read or a repository inspection performed in this batch. The
machine-readable record is `batch009Addendum004` and `masterRegistry` in
`config/integrations.json`.

### 17.1 Discrepancy reconciliation

| #   | Question                                                         | Verdict                                                                                                                                                                                                                                                                                                                                                                                                   |
| --- | ---------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Existing or empty production deployments?                        | Both. QUALIVANTA `helpful-woodpecker-132` and REGIVANTA `perfect-ferret-465` exist and are **empty** (0 functions, 0 tables). Compliance Core, API Hub and AI Hub have **no** production deployment (`prodDeploymentName` null).                                                                                                                                                                          |
| 2   | Does QUALIVANTA have a Convex backend?                           | Yes, at `apps/platform/convex/` on 30+ branches (newest `origin/chat5/batch12-staging-candidate` @ `e92f6e4`). Absent from `main`. The Addendum 003 statement that no `convex/` exists on any branch was wrong.                                                                                                                                                                                           |
| 3   | Identical env-var names or identical values?                     | **Names** are identical across `arma-system-360-website`, `patches-website` and `safeplay-platform` (30 variables each). **Values are not confirmed and cannot be confirmed**: all 30 are `sensitive` and the API returns `value: null` even with `decrypt=true`.                                                                                                                                         |
| 4   | Current GitHub permissions vs historical restrictions?           | The credential is a GitHub **App installation token** (`gh api -i user` → 403 `Resource not accessible by integration`, `X-Accepted-Github-Permissions: metadata=read`). Readable: `fsts-ai-hub`, `arma-api-hub`, `arma-partner-api-sandbox`, `TAYA`. Not readable: `FSTS-COMPLIANCE-CORE`, `qualivanta`, `regivanta` and four others. Write only to `fsts-ai-hub`. Local clones remain readable on disk. |
| 5   | Configuration completed vs software completed?                   | Reported separately throughout §17.5. `SERVICE_NAME` is set but no deployed code reads it; QUALIVANTA's GitHub App variables exist but under names the software does not read; Compliance Core is deployed but its first principal cannot be created.                                                                                                                                                     |
| 6   | Contract-version divergence between API Hub and Compliance Core? | **No divergence.** API Hub `SUPPORTED_CONTRACT_VERSIONS = ['1.0.0']`; Compliance Core declares `1.0.0` in three places. The `v1`/`1.0` constraint is only the fsts-ai-hub manifest validator reading `packages/contracts/src/*.ts`.                                                                                                                                                                       |

### 17.2 FSTS Compliance Core — deployed to its development deployment

The only defensible baseline was the merged `main` @ `4771078` (every other
branch carries a DO NOT MERGE note and none is marked as an approved candidate).

| Step                                                                      | Result                                                                                                                                                           |
| ------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm ci --no-audit --no-fund`                                             | exit 0                                                                                                                                                           |
| `node scripts/validate.mjs`                                               | ALL CHECKS PASSED — 94 frameworks, 2353 requirements, 180 controls, 655 mappings, 23 evidence examples, 37 jurisdictions, 48 privacy regimes, 10 products        |
| `node scripts/typecheck.mjs`                                              | all Phase 7/8/9 typecheck and esbuild bundle checks passed                                                                                                       |
| `npx convex@1.52.0 dev --once --env-file /tmp/cc.env --typecheck disable` | Convex functions ready (3.65s)                                                                                                                                   |
| `convex function-spec`                                                    | **216 functions across 28 modules**                                                                                                                              |
| `convex data`                                                             | **84 tables**                                                                                                                                                    |
| `health:health`                                                           | `schemaVersion 1.0.0`, `service fsts-compliance-core`, `status OK`                                                                                               |
| `health:version`                                                          | `phase 5`, `schemaVersion 1.0.0`                                                                                                                                 |
| `apiHealth:serviceReadiness`                                              | `certificationClaim NONE`; `required:tenants`, `required:serviceIdentities`, `required:apiServiceContracts`, `required:auditEvents`, `api_version: v1` all ready |
| `convex env list`                                                         | **no environment variables set**                                                                                                                                 |
| HTTP surface                                                              | none — the repository has no `convex/http.ts`                                                                                                                    |

Service credential references are `FSTS_API_SECRET_<SAFE_ID>` (the service
identity id with non-alphanumerics replaced by `_`, uppercased) with
`FSTS_API_REFERENCE_SECRET` as a fallback, resolved in `convex/apiService.ts`.
Neither is set, so every governed call fails closed with `CREDENTIAL_INVALID` or
`CREDENTIAL_UNKNOWN`.

**Bootstrap deadlock (software gap).** `identities:createPrincipal`,
`createServiceIdentity` and `assignRole` all call `requirePermission(...,
"identity:write")` **before** any insert, and `requirePermission` needs an
existing ACTIVE principal plus an ACTIVE role assignment. The first principal
therefore cannot be created through the API. `tenants:createTenant` is the only
unguarded surface (duplicate checks only). No `bootstrap` or `seed` function
exists anywhere in `convex/`.

### 17.3 FSTS API Hub — control plane preserved, fail-closed

All development control-plane records survived intact: 5 `systems`
(`fsts-compliance-core`, `fsts-api-hub`, `fsts-ai-hub`, `qualivanta`,
`regivanta`), 2 `services` (`svc-qualivanta-release-assurance`,
`svc-regivanta-production-assurance`), 2 `serviceIdentities`
(`local-dev-key-qualivanta-0001`, `local-dev-key-regivanta-0001`, HMAC-SHA256,
`PENDING`), 2 `credentialVersions` (version 1, `PENDING`), 2 `killSwitches`
(scope SERVICE, engaged, engaged by `fsts-config-reconciliation`).
`principalAuthorizations` is still empty.

Per ADR-0005 no human identity provider is approved for Phase 0 and every
control-plane function is internal, so `ARMA_TRUSTED_ISSUER` stays unset and
authorization fails closed. **An issuer decision alone does not resolve the
bootstrap deadlock**: `principalAuthorizations` has no insert mutation, so even
with an approved issuer there is no code path that writes the first principal
authorization. The exact missing functionality is an owner-gated bootstrap
mutation that creates the first principal, its tenant-scoped role assignment and
the matching `principalAuthorizations` row.

Signing compatibility with Compliance Core: API Hub signs HMAC-SHA256 with
`API_HUB_SIGNING_KEY_ID` (default `local-dev-key-0001`); Compliance Core
resolves a per-service symmetric secret from `FSTS_API_SECRET_<SAFE_ID>`. The
shapes are compatible, but no secret has been provisioned on either side, so the
connection is fail-closed at both ends.

### 17.4 FSTS AI Hub — `SERVICE_NAME` applied and health verified

`SERVICE_NAME=fsts-ai-hub` was set on `standing-dotterel-776` and the deployment
environment now reports exactly that one variable. The configuration consumer is
`packages/config/src/index.ts` (`ServiceConfigSchema` requires `SERVICE_NAME`
with no default). **No deployed code reads it**: nothing under `services/`
imports `@fsts/config`, only `packages/config/src/config.test.ts` calls
`loadConfig`, and `convex/health.ts` hardcodes `service: "fsts-ai-hub"`.

`GET https://standing-dotterel-776.convex.site/v1/health` → 200
`{"architecture":"headless-convex","service":"fsts-ai-hub","status":"ok","version":"0.1.0"}`.
`/v1/version` → 404 (no such route). `.convex.cloud/version` → 200.

Prepared but not applied: `API_HUB_BASE_URL` / `API_HUB_CREDENTIAL_REF` and
`COMPLIANCE_HUB_BASE_URL` / `COMPLIANCE_HUB_CREDENTIAL_REF`. Neither hub exposes
an HTTP surface, so no endpoint can be recorded and no connection can be made.

### 17.5 QUALIVANTA and REGIVANTA

| Area                  | QUALIVANTA                                                                                                   | REGIVANTA                                                                                                               |
| --------------------- | ------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| Convex dev            | `optimistic-caiman-593` — 107 functions, 17 modules, 30 tables                                               | `vivid-pony-158` — 0 functions, 0 tables                                                                                |
| Convex prod           | `helpful-woodpecker-132` — 0 functions, 0 tables                                                             | `perfect-ferret-465` — 0 functions, 0 tables                                                                            |
| Convex binding        | `CONVEX_URL` + `NEXT_PUBLIC_CONVEX_URL`, production only; preview has none                                   | `NEXT_PUBLIC_CONVEX_URL` twice (production and preview, separate encrypted values); `CONVEX_DEPLOY_KEY` production only |
| Clerk                 | two key pairs — one preview, one production                                                                  | one key pair, production + preview; `CLERK_WEBHOOK_SECRET` same targets                                                 |
| Vercel separation     | `qualivanta-system` (`app.qualivanta.tech`) vs `qualivanta-site` (`qualivanta.tech`)                         | `regivanta-system` (`app.regivanta.com`) vs `regivanta-website` (`regivanta.com`)                                       |
| Environment isolation | R2, Sentry, Resend, UptimeRobot, NVD, Convex, GitHub App all production-only                                 | 23 of 38 variables carry preview; R2, Sentry, Resend, UptimeRobot, `CONVEX_DEPLOY_KEY` production-only                  |
| Sentry                | project `qualivanta-system` (4512636499001344)                                                               | project `regivanta-system` (4511976284946432, display name `javascript-nextjs`)                                         |
| UptimeRobot           | monitors 805104796 (`app.qualivanta.tech`) and 805104865 (`www.qualivanta.tech`)                             | monitors 805104633 (`app.regivanta.com`) and 805104775 (`www.regivanta.com`)                                            |
| R2                    | `fsts-qualivanta-production`, 0 objects                                                                      | `fsts-regivanta-production`, 0 objects                                                                                  |
| GitHub App            | Vercel holds `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY`, `WEBHOOK_CLAIM_SECRET` | none on `regivanta-system`; `GITHUB_ACCESS_TOKEN` only on `regivanta-website`                                           |

Both Sentry projects belong to the FSTS organisation
`full-stack-tech-solutions` (4511976272494592). All four UptimeRobot monitors
report **up**. Clerk cross-product separation cannot be proven from the API:
publishable-key values are encrypted and opaque, and `app.qualivanta.tech`
`_next/static/*` returns 302 Vercel Authentication, so the bundle cannot be
scanned. Recorded as unverified, not as shared.

**GitHub App name mismatch (configuration vs software).** The provider registry
(`apps/platform/lib/providers/registry.ts` on the development branches) reads
`QUALIVANTA_GITHUB_APP_ID`, `QUALIVANTA_GITHUB_APP_PRIVATE_KEY`,
`QUALIVANTA_GITHUB_TOKEN`, `QUALIVANTA_GITHUB_WEBHOOK_SECRET` and
`QUALIVANTA_GITHUB_ISSUE_WRITES`. `credential-aliases.ts` only aliases
`NVD_API_KEY` and `QUALIVANTA_RESEND_API_KEY`. The unprefixed `GITHUB_APP_*`
variables on Vercel are therefore not consumed, and the consumer exists only on
branches, not on `main`.

**Governed connections prepared, not applied.** Both product provider manifests
declare `ARMA_API_HUB_INGEST_SECRET` and `FSTS_AI_HUB_INGEST_SECRET` as
`DEFERRED` HMAC webhook secrets. No hub exposes an HTTP surface, so no product
can be migrated to centralised provider access yet. No new personal access
tokens were created.

### 17.6 Duplicate configuration

Standardised names are not duplicates. The one **confirmed** cross-product
credential reuse is the Cloudflare R2 access key pair: a live S3 API probe
showed the supplied key pair can list and write **both** `fsts-qualivanta-production`
and `fsts-regivanta-production`. The probe objects were deleted; both buckets
are back to 0 objects. Replacement requires one product-scoped key pair per
bucket.

No correction was applied. Every candidate is either production-affecting or
needs a replacement credential that does not yet exist. Rollback plan for any
variable removal: record name, type and target before the change; re-add with
the same type and target from the Vercel dashboard if the deployment regresses.
No value is stored in this repository. `thefsts/Be-Secure-Services-` was not
touched.

### 17.7 Credential security

Priority order: (1) replace the shared R2 key pair with two product-scoped
tokens and update `CLOUDFLARE_R2_ACCESS_KEY_ID` / `CLOUDFLARE_R2_SECRET_ACCESS_KEY`
on `qualivanta-system` and `regivanta-system` (production only), then delete the
shared token; (2) issue a minimum-permission, short-lived credential for the AI
Hub connection and confirm its renewal path before first use; (3) provision
`FSTS_API_SECRET_<SAFE_ID>` on Compliance Core only after the bootstrap mutation
exists, so the secret is never live without a caller.

Session persistence and renewal: Convex uses the local CLI credential at
`/root/.convex/config.json` (device-flow re-authentication on expiry); the Vercel
CLI token refreshes itself on any CLI invocation and expires roughly hourly; the
GitHub credential is a GitHub App installation token scoped to `fsts-ai-hub`.
No credential value appears in this matrix, in the manifest or in any report.

### 17.8 Readiness — three separate verdicts

**Configuration readiness — substantially complete.** All five Convex projects
are correctly named and bound to their own deployments. The three hubs have live
development deployments; Compliance Core is fully deployed; AI Hub
`SERVICE_NAME` is set and health passes. Both products have separated system and
marketing Vercel projects, separated preview and production Clerk keys, bound
Sentry projects, live UptimeRobot monitors and independent R2 buckets. No
duplicate infrastructure was created. Open: the shared R2 credential, the
QUALIVANTA GitHub App name mismatch, no credential reference on Compliance Core,
no secret for the API Hub service identities.

**Software readiness — partially complete.** Compliance Core is genuinely
functional (216 functions, 84 tables, health and readiness pass). API Hub is
functional as a control plane but has no path to create the first principal
authorization and no issuer. AI Hub has only a health route and no consumer of
its configuration package. QUALIVANTA's backend exists on branches only and its
production deployment is empty. REGIVANTA has no backend at all. No product has
a governed hub client, Sentry instrumentation or an R2 consumer.

**Production readiness — not ready, by design.** No production deployment exists
for any of the three hubs. QUALIVANTA and REGIVANTA production Convex
deployments exist but are empty. Every API Hub kill switch remains engaged,
authorization fails closed, and no production activation, spending or credential
replacement was performed.

### 17.9 Owner decisions still required

1. Approve an identity issuer for Phase 0, or confirm ADR-0005 stands. If
   deferred, API Hub authorization stays fail-closed and no caller can
   authenticate.
2. Approve the R2 credential replacement plan. If deferred, one key pair keeps
   read/write access to both product buckets.
3. Approve a production backend candidate for the three hubs. If deferred, the
   hubs stay development-only.
4. Confirm the 30-variable set on `arma-system-360-website`, `patches-website`
   and `safeplay-platform` may be trimmed. If deferred, cross-service credential
   exposure remains.

---

## 18. Batch 009 Addendum 005 — foundational configuration closeout and second-lane preparation

**Recorded:** 2026-12-29. Machine-readable record:
`config/integrations.json` → `batch009Addendum005`.
Pricing approval gate: `config/pricing-approval-gate.json`.

### 18.1 Repository access restoration

The previously authorised temporary fine-grained GitHub user PAT was recovered
into a root-only file (chmod 600) and verified: `gh api user` → `thefsts`, rate
limit 5000 (a user PAT, not a GitHub App token). Read+write confirmed on 11
repositories; five return 404 and were not retried: `arma-system-360-website`,
`patches-website`, `safeplay-platform`, `Be-Secure-Services-`, `operon-crm`.
All five tracked repositories were re-fetched with the restored credential
before any conclusion was drawn — local clones were not assumed to represent
remote state. Fresh remote HEADs: fsts-ai-hub `ecec63b`, arma-api-hub `7b07b89`,
FSTS-COMPLIANCE-CORE `4771078`, qualivanta `a19ba3a`, regivanta `4134028`.
PR #33 is OPEN and MERGEABLE at `5320118`.

### 18.2 Hub service-to-service authentication standard

Standard `fsts.service-auth.v1` applies to API Hub, Compliance Core and AI Hub.
Human identity is not approved for Phase 0 (ADR-0005) and no issuer is invented.
Machine identity is one service identity per calling system per environment,
owned by Compliance Core, with an HMAC-SHA256 secret referenced only by name
(`FSTS_API_SECRET_<SAFE_ID>`, fallback `FSTS_API_REFERENCE_SECRET` — both unset,
so fail-closed). Requests carry a governed envelope with signature, nonce,
clock-skew window, idempotency hash, scope and contract version. Independent
credentials, databases, scopes and environment boundaries are preserved.

Missing bootstrap functionality (software, not configuration): Compliance Core
`createPrincipal`, `createServiceIdentity` and `assignRole` each call
`requirePermission(..., "identity:write")` before the insert, and no
bootstrap/seed function exists, so a cold database can never create its first
principal. API Hub `principalAuthorizations` has no insert mutation, so an
authorised principal can never be recorded. `ARMA_TRUSTED_ISSUER` is unset.

### 18.3 Transport and endpoint reconciliation

The approved authenticated service invocation already exists and no new HTTP
interface is required. Compliance Core exposes public Convex mutations
`apiService.invoke` and `service.invokeComplianceService`, both running
`runGovernedPipeline(envelope, ports)`; health/readiness are public queries.
Neither API Hub nor Compliance Core has a `convex/http.ts`, so the Convex
deployment API is already the authenticated transport. API Hub's
`packages/compliance-core-client` is FINALIZED against Core main `c7ac04b2`
and provides envelope building, signing, scope mapping, failure taxonomy and
version negotiation. Gap GAP-005-01: `ComplianceCoreTransport` is an interface
with no concrete implementation (no fetch, no Convex client), so nothing yet
forwards a signed envelope to `dusty-kookabura-339`.

### 18.4 Cloudflare R2 isolation

The supplied R2 key pair reads and writes both `fsts-qualivanta-production` and
`fsts-regivanta-production` (both empty) — a cross-product shared credential.
The supplied Cloudflare API token cannot mint R2 tokens (`/r2/tokens` → 404,
code 10015), so two bucket-scoped tokens must be created by the owner at
`https://dash.cloudflare.com/e795d72e1d78e7db7be43141e19a5c47/r2/api-tokens`.
Buckets are not recreated. The shared key is retired only after both scoped
keys pass cross-bucket denial checks.

### 18.5 Environment variable reconciliation

Shared variable names are expected and are not evidence of shared values.
Confirmed shared-value duplication: the R2 access key pair (QUALIVANTA and
REGIVANTA). Unresolved, do-not-delete: `FSTS_API_REFERENCE_SECRET`,
`ARMA_TRUSTED_ISSUER`, `SERVICE_NAME`. No sensitive variable was deleted.

### 18.6 Stripe pricing approval gate

Gate status: **READ-ONLY / AWAITING OWNER + MASTER PM APPROVAL**. No Stripe
product or price may be created, modified, archived or deleted until the owner
and the master PM approve the matrix. The restricted test-mode key
(`acct_1TGTcD9BDJqAz1O3`) authenticates; the catalog is empty (0 products,
0 prices, 0 coupons, 0 payment links, 0 webhook endpoints); products and prices
are write-capable; customers, subscriptions, invoices, charges, balance,
tax_rates and setup_intents are read-denied. The credential covers one account
with nothing in it, so the six commercial systems cannot be reconciled against
Stripe — every current-Stripe-price cell is "none".

The master comparison matrix (`config/pricing-approval-gate.json`, 87 rows)
records product, plan, previously approved price, newest repository price,
current Stripe price, marketing price, billing interval, source and commit,
decision date, approval status, discrepancies and recommended final price. The
owner-approved Dec 23, 2026 baseline (QUALIVANTA, REGIVANTA, Combined Suite and
10 add-ons, annual = 10 monthly payments) is distinguished from unverified
marketing proposals. Six discrepancies are recorded (PRICE-01..06); the three
material ones are REGIVANTA's 9-tier marketing ladder vs the 5-tier baseline,
PATCHES' 5 marketing tiers vs 2 beta SKUs, and OPERON's full marketing ladders
vs the single $99 Founding Beta.

### 18.7 Configuration Chat 2 handoff

Prepared with no credential values. Chat 2 must reuse the three core hubs, the
governed envelope contract, the master registry schema and the identity
conventions rather than duplicating core infrastructure. Provider access
requirements and product isolation rules are recorded for ARMA System 360
(Sentinel and Command Center), OPERON CRM, PATCHES, ARMA Cannabis System, TAYA,
SERVEXA and the Law Shield partner integration. FSTS Corporate Website and
Resend remain deferred.

### 18.8 Final configuration report

For each foundational system the report separates configuration completed,
configuration remaining, missing software functionality, production readiness,
genuine owner actions and Chat 2 handoff requirements. No foundational system is
production-ready. Six genuine owner actions remain: identity issuer, R2 scoped
tokens, pricing matrix approval, production backend candidate, repository access
for three 404 repos, and confirmation of any env-var trim. Temporary credential
revocation register entries TCR-005-01 (Stripe restricted key) and TCR-005-02
(GitHub user PAT) are recorded.

---

## 19. Batch 009 Addendum 007 — full commercial pricing reconciliation and foundational configuration

Recorded 2026-12-29. Machine-readable block: `config/integrations.json` →
`batch009Addendum007`. Pricing registry upgraded to
`fsts.pricing-approval-gate.v2`.

### 19.1 Master pricing registry expanded to the complete portfolio

The 87-row initial inventory has been expanded to **184 rows** covering every
commercial family: QUALIVANTA, REGIVANTA, the Combined Suite, the shared
add-ons, ARMA System 360, OPERON CRM (ten CRM families plus Founding Beta,
add-ons and managed geofence services), PATCHES, ARMA Cannabis System and the
Law Shield partner integration. Each row carries product, family, plan, price
class, previously approved price, newest repository price, current Stripe price,
marketing price, billing interval, source document and commit, decision date,
approval status, discrepancies, recommended final price and a proposed Stripe
product/price mapping key.

Approval status is explicit: 40 rows are owner-approved (baseline 2026-12-23),
one is owner-approved paid beta (OPERON Founding Beta $99), 121 are marketing
published and unverified, one is a marketing conflict, seven are beta published
and unverified, and 14 are `NOT PUBLISHED — NO SOURCE`. No price was invented.

### 19.2 Plan-class coverage

Eighteen plan classes are recorded. Found: standard commercial plans, founding
and beta plans, monthly, annual, enterprise, individual and organizational,
per-user, usage-based, add-ons, managed services, product bundles,
custom-contract offerings and approved discounts. Partially found: government
(QUALIVANTA $2,999+, REGIVANTA and Combined custom, ARMA municipal pilot only).
**No source exists** for education plans (PRICE-07), setup/onboarding fees,
per-device pricing or per-location pricing (PRICE-09); those are recorded as
not published rather than guessed.

### 19.3 Pricing evidence recovered this addendum

OPERON CRM's live bundle (`/assets/index-C-pA7hz6.js`) was re-parsed and
yielded ten CRM families rather than five: Geofence Business Edition
(149/249/399/599/799/1499), Small Business (29/49/79/99/199), Professional
(49/69/99/149/299 plus custom Enterprise), Social Publisher Pro
(49/99/149/249), Sports & Fitness (29/49/79/99/199), Restaurant / Retail /
Clubs CRM + POS (69/99/150/199), Real Estate (49/69/99/149/299), Mortgage
(49/69/99/149/299), E-Commerce (49/79/119/169/299) and Gun / FFL
(49/79/119/169/299). Cannabis CRM publishes four tiers with `monthlyPrice`
null. Six add-ons (Social Publisher Pro 49, Reputation Management 49, Email
Marketing Pro 29, Integrations Plus 39, Lead Generation from 59, Geofence
Marketing from 1,000) and four managed geofence services (1,000+; 1,500–2,500+;
3,000+; 500+/mo ongoing) are recorded. Annual billing is 15% off monthly
(`monthly × 0.85`); two or more qualifying add-ons receive 15% off the add-on
subtotal and do not stack; the $99 Founding Beta has no annual discount.

ARMA System 360 publishes three beta tiers (Individual/Family 15.99,
Professional/Family+ 29.99, Enterprise 79.99), three add-on bundles (Alert +
PATCHES 29.99, Domus + Home Ghost 39.99, Total Ghost Protection 59.99) and a
custom-quoted enterprise/municipal pilot. PATCHES publishes five tiers
(14.99/29.99/49.99/69.99/99.99) with 7-day trials. No pricing exists for the
ARMA Cannabis System or Law Shield.

### 19.4 ARMA System 360 coordination with Chat 2

Chat 2 owns recovery of the complete ARMA ecosystem pricing. Six evidence slots
are recorded — ARMA Domus, ARMA Sentinel, ARMA Alert, ARMA Command Center,
Armor Public Safety, and approved bundles and add-ons — with Chat 1's interim
evidence noted against each. The ecosystem is not reduced to one three-tier
ladder: individual applications roll up into shared platform subscriptions and
add-ons attach to a required base product.

### 19.5 Stripe approval gate remains closed

The gate is READ-ONLY. No Stripe product or price was created, modified,
archived or deleted. The verified key remains a restricted test-mode key on
`acct_1TGTcD9BDJqAz1O3` with an empty catalog. An empty **test** catalog does
not prove the **live** catalog is empty: the live catalog is UNKNOWN until the
owner authorises a live-scope key. A mapping plan is prepared for all 184
offerings using the convention `<product>_<plan>__<interval>`, each marked
`PENDING_APPROVAL — NOT CREATED`, with the creation sequence and the forbidden
operations listed.

### 19.6 Foundational configuration continuation

The Addendum 005 configuration stands and was re-verified: `fsts.service-auth.v1`
fail-closed, existing governed Convex transport (`apiService.invoke`,
`service.invokeComplianceService`) with no new HTTP interface required,
contract version 1.0.0 reconciled on both sides, environment bindings
reconciled with one confirmed shared-value duplication (the R2 key pair), and
provider configuration reconciled per product. Phase 1B requirements are the
concrete `ComplianceCoreTransport` adapter (GAP-005-01), the Compliance Core
identity bootstrap mutation, the API Hub `principalAuthorizations` insert
mutation, the owner-approved identity issuer, and the service signing secret
references. Phase 2 dependencies are pricing approval, live-scope Stripe
authorisation, a single canonical billing engine, production Convex backend
candidates, and verified bucket-scoped R2 credentials.

### 19.7 Chat 2 coordination and owner actions

Chat 1 retains the master configuration standard, central hub configuration,
master endpoint registry, service identity conventions, master Stripe pricing
matrix and shared provider architecture; Chat 2 supplies system-specific
evidence. No competing registries are created. Six owner actions are recorded as
OA-007-01 to OA-007-06: the QUALIVANTA R2 token, the REGIVANTA R2 token, the
genuine GitHub access restrictions (five repositories return 404), Stripe
live-account authorisation when required, commercial pricing approval, and
credential replacement and revocation.

---

## 20. Batch 009 Addendum 008 — Pricing completeness correction

### 20.1 The v2 registry was not accepted as the complete catalog

The 184-row `fsts.pricing-approval-gate.v2` registry was treated as incomplete.
`config/pricing-approval-gate.json` is now `fsts.pricing-approval-gate.v3`
with **210 rows** (26 added) and **16 discrepancies** (12 carried forward plus
PRICE-13 to PRICE-16). The upgrade is additive: no v2 row was removed or
overwritten, and every previously recovered evidence item is preserved. No
missing pricing item was closed merely because one repository or website was
unavailable. All Stripe catalog changes remain prohibited until the complete
matrix is reviewed and approved.

### 20.2 ARMA individual-application pricing (PRICE-10)

Chat 2 was asked to recover ARMA Domus, Sentinel, Alert, Command Center and
Armor Public Safety pricing. A Chat 1 re-scan of the ARMA System 360 marketing
bundle (`arma360systems.com /assets/index-DJqynN-Q.js`, 628384 bytes) found only
five dollar amounts — $15.99, $29.99, $39.99, $59.99, $79.99 — with occurrences
Domus 2, Sentinel 2, Alert 2, Command Center 1 and **Armor Public Safety 0**.
There is no standalone per-application subscription price in the bundle. Five
open slots are recorded with status `AWAITING CHAT 2 EVIDENCE — NO SOURCE
RECOVERED`; they stay open until Chat 2 supplies evidence.

### 20.3 OPERON add-on reconciliation

The OPERON bundle (`operoncrm.com /assets/index-C-pA7hz6.js`) carries six priced
add-ons — Social Publisher Pro $49, Reputation Management $49, Email Marketing
Pro $29, Integrations Plus $39, Lead Generation from $59, Geofence Marketing from
$1,000 — and one named Phase 2 add-on with no price (Phone System, "coming soon
with separate pricing"). Two or more qualifying add-ons receive 15% off the
add-on subtotal, non-stacking. The Phone System row is recorded as `NOT
PUBLISHED — NO SOURCE`. Chat 2's expanded inventory has not yet arrived as a
discrete list; the reconciliation status is `PENDING` and matching is by
normalised name plus billing interval so a Chat 2 item merges into an existing
row rather than duplicating it.

### 20.4 Annual-discount conflict (PRICE-13, material)

Three annual treatments coexist and none is reconciled to a single rule:
QUALIVANTA / REGIVANTA / Combined use `ANNUAL_MONTHS_CHARGED = 10` (16.67%, two
months free, owner-approved baseline 2026-12-23); OPERON uses `annual = monthly
× 12 × 0.85` (15% off the annual total); and the OPERON $99 Founding Beta has no
annual discount. The OPERON bundle contains both a 15%-off-annual helper (`Ly`)
and a separate 15%-off-single-month helper (`Jm`), which is the root cause of
the apparent conflict. The conflict is recorded, not silently normalised. An
owner decision on one portfolio-wide rule (or an explicit per-product exception)
is required.

### 20.5 OPERON dual ladders and new families (PRICE-14, PRICE-15)

OPERON publishes two competing ladders: a priced ladder (Real Estate Starter $49
/ Growth $69 / Pro $99 / Elite $149 / White-Label $299; Mortgage Loan Officer
$49 / Growth $69 / Pro $99 / White-Label $249) alongside an all-null ladder
(Agent / Team / Brokerage / Elite / White-Label / Enterprise) whose descriptions
read "Launch price being finalized". Eight null-priced tiers are recorded as
custom-contract offerings (PRICE-14). Healthcare CRM and Legal CRM were absent
from v2; both are object spreads of the Professional CRM object and therefore
inherit $49 / $69 / $99 / $149 / $299, recorded as ten new rows (PRICE-15).

### 20.6 PATCHES paid beta reported separately from retail

Retail (`patchesdefense.com`, scanned 2026-12-29): Essential $14.99, Protect
$29.99, Ghost $49.99, Ghost Guard $69.99, Black $99.99, each with a 7-day trial,
status `MARKETING PUBLISHED — UNVERIFIED`. Paid beta (`regivanta
lib/system/paid-beta-pricing-v1.ts @ 536abaf`): PATCHES Ghost paid beta $49.99
(`OWNER-APPROVED PAID BETA (revenue) — NOT ACTIVATED`,
`PATCHES_GHOST_BETA_MONTHLY_CENTS = 4999`) and PATCHES Black $99.99
(`ENTITLEMENT VALUATION — NOT REVENUE`, `PATCHES_BLACK_RETAIL_MONTHLY_CENTS =
9999`, 50.01% concession). Beta revenue products are `OPERON_CRM` and `PATCHES`;
the OPERON Founding Beta is $99 (9900 cents). Paid-beta rows live in their own
family and never overwrite a retail tier row.

---

## 21. Batch 009 Addendum 009 — Foundational configuration execution priority

### 21.1 Configuration changes actually applied

Two non-secret, code-read defaults were applied to the API Hub dev deployment
`merry-mockingbird-631` and verified with `convex env list --names-only`:
`API_HUB_ENV=development` and `API_HUB_SIGNING_ALGORITHM=HMAC-SHA256`. Both match
the defaults in `repos/arma-api-hub/packages/config/src/index.ts`. The
deployment now carries `API_HUB_ENV`, `API_HUB_SIGNING_ALGORITHM`,
`DATA_GOV_API_KEY`, `NVD_API_KEY` and `OPENSTATES_API_KEY`. No other environment
value was changed and no secret value is recorded here.

### 21.2 Live environment inventory

Names only, captured 2026-12-29: AI Hub `standing-dotterel-776` — `SERVICE_NAME`.
API Hub `merry-mockingbird-631` — the five names above. Compliance Core
`dusty-kookabura-339` — none. QUALIVANTA dev `optimistic-caiman-593` — Clerk
issuer/secret/publishable key and `QUALIVANTA_OWNER_EMAILS`; prod
`helpful-woodpecker-132` — Clerk issuer, `PROVIDER_PROBE_ATTESTATION_SECRET`,
`QUALIVANTA_OWNER_EMAILS`, `QUALIVANTA_OWNER_EMAIL_VERIFICATION_MAX_AGE_DAYS`,
`QUALIVANTA_PROVIDER_VERIFIER_SECRET`, `WEBHOOK_CLAIM_SECRET`,
`qualivanta_production_ci_v2`. REGIVANTA dev `vivid-pony-158` — assurance
runtime/synthetic flags, Clerk issuer/secret/publishable key, `FSTS_ALLOWED_EMAILS`,
`FSTS_ALLOWED_EMAIL_DOMAINS`, `FSTS_REQUIRE_VERIFIED_EMAIL`; prod
`perfect-ferret-465` — assurance runtime/synthetic flags and Clerk
issuer/secret/publishable key.

### 21.3 Deployment verification

`fsts-ai-hub` `GET /v1/health` returns 200 with `status: ok`, version 0.1.0.
FSTS-COMPLIANCE-CORE `apiHealth:serviceHealth` returns HEALTHY (service
`fsts-compliance-governed-api`, schemaVersion 1.0.0, six table checks HEALTHY,
`certificationClaim NONE`, `complianceClaim NONE`); `service:complianceServiceReadiness`
returns READY; `service:complianceServiceHealth` returns HEALTHY with 26
operations projected from the closed catalog, 17 mandated bounded failure codes
and the honesty guard ("PASS != COMPLIANT"). The API Hub has no HTTP surface
(121 internal functions, no `convex/http.ts`) and cannot be deployment-verified
over HTTP. REGIVANTA `monitoring:fleetSummary` returns "Could not find public
function" on dev and prod because the deployed build predates the query on
`origin/main`.

### 21.4 Centralized registration of remaining systems

ARMA System 360, OPERON CRM, PATCHES, ARMA Cannabis System, TAYA, SERVEXA and
the Law Shield partner integration are registered. TAYA and SERVEXA were added
this checkpoint as `systems.taya` and `systems.servexa` with three hub
connections each (all `missing-software-functionality`), bringing the manifest to
12 systems and 35 connections. TAYA (`thefsts/TAYA @ 9f86e01`) has no hub client
code; SERVEXA has no readable repository and both its Convex deployments report
0 functions. Development registrations use existing approved functionality only;
unauthorized operations stay disabled and no provider gateway, compliance engine
or AI service is duplicated.

### 21.5 Configuration verification matrix

`config/integrations.json → batch009Addendum009.configurationVerificationMatrix`
holds the authoritative per-item registry distinguishing required, declared,
configured, source-verified, deployment-verified, operational and blocked-by. A
declared environment variable is explicitly not treated as proof of an
operational integration: for example QUALIVANTA Clerk auth is declared and
configured but not deployment-verified, and the Compliance Core service secrets
are required and declared but not configured, so every service-authenticated
call fails closed with `CREDENTIAL_INVALID`.

### 21.6 Software dependencies and owner actions

Eight isolated software repairs are queued as SW-01 to SW-08: an API Hub health
endpoint; an AI Hub production deployment; QUALIVANTA `convex/*.ts` on
`origin/main`; QUALIVANTA and REGIVANTA hub client code; a REGIVANTA deploy
carrying `fleetSummary`; the QUALIVANTA→REGIVANTA release-assurance contract; and
SERVEXA Convex functions. Seven genuine owner actions are recorded as OA-01 to
OA-07: the annual-discount decision, approval of the 210-row pricing matrix,
Compliance Core service secrets, the `ARMA_TRUSTED_ISSUER` decision, the empty
Vercel values, the ARMA Cannabis repository confirmation, and Chat 2's OPERON
add-on and ARMA individual-application evidence.

### 21.7 Readiness for Thursday (2026-12-31)

Ready: AI Hub `/v1/health` deployment-verified; Compliance Core READY / HEALTHY;
API Hub dev env bindings applied and verified; all seven Convex deployments live;
centralized registration complete for all seven remaining systems; fail-closed
security preserved across all three hubs. Not ready: no production deployment for
any core hub; Compliance Core service secrets unset; API Hub has no health
endpoint and `ARMA_TRUSTED_ISSUER` is unset; QUALIVANTA/REGIVANTA hub client code
absent on `origin/main`; the pricing matrix awaits owner approval. Pricing
reconciliation remains a supporting workstream and did not delay foundational
configuration.

## 22. Batch 009 Addendum 010 — configuration validation and access coordination

This section records the state of the portfolio after the live control plane was
queried directly rather than inferred from the manifest. Three distinct things
are now tracked separately and must never be conflated: a **manifest
declaration** is a statement of intent recorded in this repository; a **live
control-plane record** is a row that a deployed system actually returns; an
**operational connection** is a request that has been observed to succeed end to
end. The reconciliation below is the evidence-backed current-state matrix for
this addendum.

### 22.1 Chat 2 authorisation without copying credentials

Chat 2 holds a GitHub App installation token scoped only to `thefsts/fsts-ai-hub`
and therefore has no usable provider authorisation for the seven systems it must
configure. Separate chat sessions do not share credential state, so nothing
pasted into Chat 1 is visible to Chat 2. Eight supported mechanisms were
identified and recorded as AUTH-01 to AUTH-08 in
`config/integrations.json#batch009Addendum010.chat2Authorization`.

The recommended path is **AUTH-01**, a Convex deployment-scoped deploy key. The
CLI supports `npx --yes convex@latest deployment token create <name> --deployment
<deployment-name> --save-env <path>`, which writes a key of the form
`dev:<deployment>|eyJ...` straight into the consuming session's environment file
so the value is never displayed in chat. The blast radius is a single
deployment, and revocation is `npx convex deployment token delete <nameOrToken>`.
This mechanism was verified: the `create` and `delete` subcommands exist, and the
platform API returns the full 22-project list for team 447824, which means Chat 1
can mint these keys today without ever exposing the owner's personal access
token. The CLI refuses to run while `CONVEX_DEPLOY_KEY` is in scope, so that
variable must be unset in the minting session.

**AUTH-04** is the one grant only the owner can make: adding the remaining system
repositories to the GitHub App installation's repository selection. **AUTH-05**
(one Cloudflare R2 token per product bucket) supports the product-scoped
credential replacement in 22.5. **AUTH-03** (Vercel) is available but is the
broadest grant and should carry an expiry; it is only needed if Vercel env-var
work cannot be routed through Convex. Stripe stays read-only (AUTH-06) while the
approval gate is closed.

Five things are explicitly not permitted: copying the owner's Convex personal
access token into Chat 2's context or a repository; sharing the GitHub App
private key or installation token between sessions; re-using the account-wide R2
key for new product work; granting Stripe write scopes while the gate is closed;
and assuming Chat 1's `/root` credential files are readable by Chat 2.

### 22.2 Live control-plane reconciliation

The Compliance Core control plane was queried through the public Convex HTTP
query API. `tenants:listTenants` returns an empty array, which means **zero
tenants exist**. Every administrative query — `adminControlCenter:listServiceIdentities`,
`listProductRegistry`, `listTenantIntegrations`, and `apiService:listContracts` —
rejects an empty argument object with `ArgumentValidationError: Object is missing
the required field tenantId`, which is itself corroborating evidence that there is
no tenant to scope them to. `registrySync:getActiveRegistryVersion` for the
`products` registry returns `null`, so no registry version has been published.
`apiService:apiVersions` returns exactly one version, `v1`, status `CURRENT`, with
no sunset date.

What _is_ live is the governed delivery vocabulary:
`policyDelivery:describeDeliveryVocabulary` returns engine
`fsts-compliance-delivery-governed-api` with twelve operations and an explicit
honesty block — `apiHubIsTransportOnly: true`, `approvedIsNotReleased: true`,
`deliverySuccessIsNotApplication: true`, `receivedIsNotApplied: true`,
`releasedIsNotAdopted: true`, `passIsNotCompliant: true`, `failClosed: true`,
`complianceClaim: "NONE"`, with the conclusions `COMPLIANT`, `CERTIFIED`,
`AUTHORIZED` and `ATTESTED` forbidden. The code is deployed and self-describing;
the records are simply not seeded.

The API Hub is the single largest transport gap. Its twenty-two Convex modules
expose **zero public queries** and there is no `convex/http.ts`, so no inbound
request can reach it at all. Every one of the fourteen connections whose target is
`arma-api-hub` is therefore declared, not reachable. Its code-read defaults are
`API_HUB_ENV=development`, `API_HUB_SIGNING_KEY_ID=local-dev-key-0001`,
`API_HUB_SIGNING_ALGORITHM=HMAC-SHA256`, with outbound delivery and connector
delivery both disabled by default, and `convex/lib/authz.ts` reads
`process.env.ARMA_TRUSTED_ISSUER`, which is unset and therefore fails closed per
ADR-0005.

Of the twelve registered systems, only the AI Hub has a verified working inbound
path today. QUALIVANTA and REGIVANTA have hub client code present in source but
their outbound calls have never been exercised end to end.

### 22.3 Authorisation bootstrap and transport dependencies

Five bootstrap requirements are prepared as BOOT-01 to BOOT-05, none of which
requires the owner to invent an authentication issuer or hand-generate signing
credentials. **BOOT-01** proposes using the already-deployed AI Hub as the issuer:
the hub mints short-lived service tokens signed with a key it already holds and
each system verifies against the hub's JWKS endpoint, so the owner approves a
trust relationship rather than producing key material. **BOOT-02** seeds one
service identity per system through the existing `registrySync` authoring path.
**BOOT-03** creates the platform tenant and then the per-product tenants in the
dev deployment only, which is the precondition for BOOT-02. **BOOT-04** adds a
single fail-closed HTTP action router to the API Hub with HMAC-SHA256 signature
verification, nonce replay rejection and clock-skew bounds, plus one health route
— an isolated PM-approved repair, not a feature build. **BOOT-05** generates the
signing key inside the deployment with the Convex env command so the platform
produces the value and no human ever sees it, referenced by name only.

Five transport dependencies follow: the API Hub HTTP surface (blocks fourteen
connections), the Compliance Core tenant seed, the trusted-issuer wiring, the
QUALIVANTA/REGIVANTA outbound client exercise, and the per-product R2 credentials.

### 22.4 Provider environment variables: missing, empty, encrypted, API-redacted

A provider API that returns a redacted or encrypted value is not evidence that a
variable is unset. Four classes are now distinguished. **Missing** means the name
does not appear in the provider's inventory at all, and may be created subject to
approval. **Empty** means the name is present with a zero-length value on a
provider known to return plaintext for that class, and may be populated subject to
approval. **Encrypted** means the provider returns a ciphertext by design and the
variable must not be overwritten. **API-redacted** means the provider returns a
mask or lists the name without a value because its API never discloses secrets;
such a variable must be treated as populated and verified behaviourally rather
than by reading the value.

Two concrete findings are recorded. `portal-servexa-system`
(`prj_CDUyecieFiCJThcvhuu51oHRm3dh`) has twenty-two environment variable names of
which only one returned a readable value: the twenty-one unreadable names are
**api-redacted, not empty**, and must not be overwritten. Convex's
`env list --names-only` returns names only by design, so it is api-redacted by
construction and values must never be read back.

### 22.5 Product-scoped R2 credential replacement

The replacement is prepared but not executed. Today a single account-wide R2 key
pair is used across products. The target state is one R2 API token per product
with Object Read & Write limited to that product's bucket: `fsts-ai-hub-artifacts`,
`qualivanta-evidence`, `regivanta-evidence`, `patches-evidence` and
`arma360-evidence`. None has been issued. The migration rule is to issue the new
token, write it to the consuming deployment, verify a round-trip, and only then
revoke the old key — never revoke first. This is a non-destructive change.

### 22.6 Owner actions and the completion gate

Six owner actions are recorded as OA10-01 to OA10-06: add the remaining
repositories to the GitHub App installation (OA10-01); approve minting Convex
deployment-scoped deploy keys (OA10-02); issue one R2 token per product bucket
(OA10-03); approve the three isolated repairs BOOT-03, BOOT-04 and BOOT-05
(OA10-04); approve the BOOT-01 trust relationship (OA10-05); and confirm the
PATCHES device allowances and family add-on price (OA10-06).

The completion gate is unchanged and is **not** a calendar date. Regular
development remains paused regardless of the Thursday checkpoint. The Stripe
pricing approval gate remains closed. Production activation, new spending,
destructive changes, duplicate infrastructure and Resend changes are all
unauthorised. The work performed under this addendum is actual configuration
correction and live control-plane reconciliation, not documentation alone.

## 23. Batch 009 Addendum 011 — master commercial and integration registry update

### 23.1 The five owner clarifications

**CLAR-01** — PATCHES marketing-sourced device allowances are not confirmed
owner-approved limits. Every allowance recovered from `patchesdefense.com/plans`
(1, 2, 3, 5, 7 and 8 devices) is recorded as a marketing publication with
`enforceable: false`; none may be enforced in code or encoded in a Stripe price
until the owner approves it.

**CLAR-02** — a family protection add-on supporting up to six total eligible
devices is proposed for Protect and higher tiers, with pricing pending approval.
It is recorded as a proposal with no price, and it is a distinct product from the
Family Guard tier: Family Guard is a standalone tier at $129.99/mo with an
8-device marketing allowance, whereas the family protection add-on is an uplift
on Protect and higher. The two must not be merged.

**CLAR-03** — Home Ghost, Ghost Perimeter and Traffic Stop Mode are
PATCHES-owned technologies offered through licensed ARMA integrations. Ownership
sits with PATCHES; ARMA System 360 is a licensee. The ARMA add-on prices buy
licensed access through an ARMA-branded add-on and do not transfer ownership.

**CLAR-04** — Law Shield is an optional ARMA System 360 partner integration
add-on, not a core entitlement. Its revenue and cost remain inside the Law Shield
boundary and must not be bundled into another product's price or averaged into
another product's margin.

**CLAR-05** — Weapons Detection belongs to Sentinel; Teen Driver, Elderly Family
Protection and Child Watch with Geofence belong to Domus.

### 23.2 The PATCHES and ARMA boundary

The `/partners/arma` page states the boundary in the vendor's own words: two
distinct technology brands connected through licensed PATCHES privacy technology,
scoped entitlements and auditable partner interfaces. ARMA Alert integrations can
expose PATCHES-powered Traffic Stop Mode and selected privacy services without
giving ARMA unrestricted access to PATCHES customer data; ARMA Domus
integrations can add Home Ghost and Ghost Perimeter for network, IoT and privacy
posture awareness. Standalone PATCHES subscriptions and ARMA add-ons are separate
products resolved through explicit entitlements so customers are not accidentally
over-provisioned, and master/duress credentials, Vault master keys, unrelated
customer data and Ghost AI internals are never part of the normal ARMA partner
scope. PATCHES remains an independent FSTS privacy technology platform; ARMA
System 360 is a licensee and does not own PATCHES.

### 23.3 Pricing recovery recorded under Addendum 010 section 4

The PATCHES `/plans` page (note that `/pricing` returns 404; `/plans` is the real
page) publishes six tiers with both monthly and annual prices: Essential
$14.99 / $149, Protect $29.99 / $299, Ghost $49.99 / $499, Ghost Guard (flagship)
$69.99 / $699, Black $99.99 / $999 and Family Guard $129.99 / $1,299. The implied
annual discount is approximately 16.7% across all six, which is a fourth distinct
annual treatment in the portfolio and is recorded as PRICE-18 rather than
reconciled to a single rule. Emergency Wipe is planned at +$14.99 per eligible
enrolled device, available only where device management, explicit consent,
operating-system capability and law permit. Executive carries a starting planning
position of $149/user/month, Business starts at $199/month plus protected
users/devices, and Enterprise, OEM and partner/API licensing are custom
contracts. The page header states that critical security fixes and
encryption/security updates are not withheld by tier, and every tier shows an
account gateway.

The ARMA 360 bundle yields three priced add-ons — ARMA Alert + PATCHES at
$29.99/mo, ARMA Domus + Home Ghost at $39.99/mo and ARMA Total Ghost Protection
at $59.99/mo — and a four-step ladder of $15.99, $29.99, $39.99 and $79.99. The
$39.99 step has no recoverable name and is recorded as PRICE-20. Forty-three
further add-ons have no published price: seven under ARMA Alert, nine under ARMA
Domus, nine under ARMA Sentinel, seven under ARMA Law Shield, six platform and
connectivity items, plus Weapons Detection, Child Watch with Geofence, the Law
Shield optional partner add-on and the unnamed tier. "Weapons Detection" and
"Armor Public Safety" each occur zero times in the bundle.

The pricing registry moves to `fsts.pricing-approval-gate.v4`: 210 rows to 258,
and sixteen discrepancies to twenty-one, with PRICE-17 through PRICE-21 added for
the Teen Driver ownership conflict, the unapproved PATCHES annual rule, the
unapproved device allowances, the unnamed ARMA tier and the unpriced add-on
inventory. Approved beta pricing stays separate from retail: the Ghost paid beta
at $49.99 revenue and the Black $99.99 entitlement valuation remain in their own
`patchesPaidBeta` block and are not merged into the retail table. No Stripe
object has been created and the approval gate remains closed.

### 23.4 Anti-duplication coordination with Chat 2

Chat 1 is the central configuration authority. Chat 2 must not create a second
provider integration, entitlement record or billing object for anything already
recorded. Five guards are recorded: one Convex project per system, one Vercel
project per site and one R2 bucket per product, with any second project or bucket
reported rather than created; entitlement records live in one place per product,
and ARMA add-ons resolve PATCHES technology through explicit entitlements rather
than creating a parallel PATCHES entitlement; one Stripe product per plan and one
price per plan and interval, with no price created while the gate is closed; any
environment variable Chat 2 sets is reported by name so the manifest stays the
single source of truth; and Chat 2 does not maintain a competing registry — it
reports findings and Chat 1 writes `config/integrations.json` and
`config/pricing-approval-gate.json`.

The handoff from Chat 1 comprises the 22-project Convex inventory, the
12-system/35-connection registry, the 258-row pricing matrix and the live
control-plane reconciliation in section 22. The handoff from Chat 2 comprises any
provider record it creates (with its identifier, so Chat 1 records rather than
recreates it), any environment variable it sets (by name only), and any pricing
evidence it recovers (with source URL and retrieval date).

### 23.5 Centralised service registrations prepared

Twelve systems are registered with their role and status: FSTS AI Hub as hub
authority and issuer candidate (deployed, reachable); API Hub as transport layer
(deployed, no HTTP surface); Compliance Core as control plane (deployed, zero
tenants); QUALIVANTA as pre-release software assurance and REGIVANTA as regulatory
evidence (both deployed with hub client present); ARMA System 360 as licensee of
PATCHES technology; ARMA Law Shield as optional partner add-on; PATCHES as
independent privacy technology owner; OPERON CRM; ARMA Cannabis System (blocked by
access); and TAYA and SERVEXA, registered under Addendum 008 with zero hub client
code and zero functions respectively.

## 24. Cloudflare R2 credential reconciliation (Batch 009 Addendum 012)

### 24.1 What the account actually contains

The Cloudflare account `e795d72e1d78e7db7be43141e19a5c47` contains exactly two R2
buckets. `fsts-qualivanta-production` was created at 2026-12-21T00:58:28.853Z and
`fsts-regivanta-production` at 2026-12-21T00:57:56.324Z; the account bucket list
reports `total_count: 2`. There is no duplicate of either bucket, and no bucket
exists for FSTS AI Hub, PATCHES or ARMA System 360. Both buckets are empty — a
SigV4 `ListObjectsV2` probe returns zero objects in each. No bucket was created by
this lane.

This corrects the record. Section 22.5 recorded a five-bucket plan using the names
`fsts-ai-hub-artifacts`, `qualivanta-evidence`, `regivanta-evidence`,
`patches-evidence` and `arma360-evidence`. Those were planning names written before
the account was queried, not verified infrastructure. The Addendum 010 block is
retained in `config/integrations.json` as a historical record of the plan, and
`batch009Addendum012.supersedes` points at it so no reader mistakes the placeholder
names for fact.

Neither bucket has a public read path. The `r2.dev` managed domain is disabled on
both, and the custom-domain list is empty on both. The only way to reach either
bucket is the credentialed S3 API, which means access control rests entirely on
token scoping.

### 24.2 The two product-scoped tokens

The owner confirmed from the Cloudflare dashboard that `fsts-qualivanta-production-rw`
(bucket `fsts-qualivanta-production`, Object Read & Write) and
`fsts-regivanta-production-rw` (bucket `fsts-regivanta-production`, Object Read &
Write) both already exist. No token was created by this lane.

Those two tokens cannot be inspected. `GET /client/v4/accounts/<account>/tokens`
returns 403 with code 9109, `GET /client/v4/user/tokens` returns 403,
`POST /client/v4/accounts/<account>/tokens/verify` returns 401, and both audit-log
endpoints return 403 with code 10000. The authenticated wrangler OAuth session
carries account read, workers write, d1 write, pages write, zone read and billing
write — but not account API token management. The denial is a scope limitation
rather than a transient failure, so it is recorded and not retried. The values of
the two product tokens were also never supplied to this lane; only the temporary
admin pair was.

### 24.3 The Vercel environment inventory

Three projects in team `team_00AzAewtangFumhXtrI6kseh` (fullstacksolutions) are
relevant. `qualivanta-system` (`prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP`, 27 variables)
and `regivanta-system` (`prj_IwRO2mNfehpcFxqzGYTvdqbS0an8`, 38 variables) each
carry four R2 variables: `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`,
`CLOUDFLARE_R2_SECRET_ACCESS_KEY` and `CLOUDFLARE_R2_BUCKET_NAME`. All four are
typed `sensitive` and all four target `production` only.

The values cannot be read. `GET /v9/projects/<id>/env?teamId=...&decrypt=true`
still returns an empty string for every one of them. An empty string here means
API-redacted, not empty — Vercel does not release sensitive values to the API even
when decryption is requested. Under the standing rule an existing sensitive value
must never be overwritten merely because a provider API will not return it.

`qualivanta-system-staging` (`prj_mCKDY9UuskaHa91dClaKhRoOgwXY`, 7 variables) has
no R2 variable of any kind. That is a genuine absence rather than a redaction, and
it is recorded as a gap rather than a defect: staging is not authorised to hold
production object-storage credentials and no staging bucket exists.

### 24.4 What is verified and what is not

Three things are verified. Production/preview isolation for R2 is already correct:
every R2 variable on both products targets `production` only, none targets preview,
and the staging project holds none. There is no public exposure: `r2.dev` is
disabled and no custom domain is attached on either bucket. And there are no
duplicates: the account reports two buckets, and this lane created neither a bucket
nor a token.

Two things are not verified, and cannot be from this side. Whether each product's
Vercel configuration holds its own independent credential is unverifiable, because
the four values are api-redacted and the two tokens cannot be enumerated. What is
verified is the structural half of that check: the variable names exist on the
correct projects, are scoped to production only, and are typed sensitive. Which
credential each variable actually contains is not known. Cross-bucket denial is
likewise unverifiable, because denial is a property of the credential's scope; the
only honest test is a scoped probe run with the product credential itself. The
structural evidence in favour of isolation is that neither bucket has an anonymous
path that could bypass token scoping.

### 24.5 The minimal credential replacement requested

Because the existing sensitive values cannot be verified, and because the directive
permits a request for only the specific replacement required, exactly four values
across two projects are requested and nothing broader. On `qualivanta-system`
(production), `CLOUDFLARE_R2_ACCESS_KEY_ID` and `CLOUDFLARE_R2_SECRET_ACCESS_KEY`
must hold the `fsts-qualivanta-production-rw` pair, with
`CLOUDFLARE_R2_BUCKET_NAME` confirmed as `fsts-qualivanta-production`. On
`regivanta-system` (production), the same two variables must hold the
`fsts-regivanta-production-rw` pair, with the bucket name confirmed as
`fsts-regivanta-production`.

Not requested: no new token, since both already exist; no new bucket, since both
exist and are empty; no change to `CLOUDFLARE_R2_ENDPOINT`, which is account-level
and identical for both products; no change to preview or staging; and no change to
any other provider credential. The preferred delivery is for the owner to set the
four values in the Vercel dashboard so they never leave the provider. The
alternative is for the owner to supply the two access key pairs so this lane can
PATCH the four variables through the Vercel API, writing them to a root-only file
and never to a repository or a report.

After the change the verification is behavioural: with the product credential,
`ListObjectsV2` on the product's own bucket must succeed, and `ListObjectsV2` and
`GetObject` on the sibling bucket must return 403 AccessDenied.

### 24.6 Retirement of the temporary admin token

`FSTS-Ninja-Cloudflare-Temp` holds Admin Read & Write across every bucket and must
not survive configuration. It is not retired yet, because the directive sequences
retirement after configuration is finished and all legitimate dependencies are
verified, and configuration is not finished: the four values in section 24.5 are
outstanding and the scoped probe has not run.

The retirement procedure is: confirm the scoped probe passes for both products;
confirm no other system reads R2 through the temporary credential; delete the token
named `FSTS-Ninja-Cloudflare-Temp` in the Cloudflare dashboard, since the wrangler
OAuth session cannot do it; delete the root-only staging file that holds the
temporary key pair; and record the retirement in this registry and re-run the probe
to confirm the products still work on their own credentials.

A separate wrangler OAuth session for the same account is also present in the
sandbox with workers, d1 and pages write scope. It is not the temporary token and
was not used for R2 object access, but it should be revoked from the dashboard once
configuration work ends.

### 24.7 Gate state

R2 credential reconciliation is blocked pending the two credential replacements.
Cross-bucket denial is blocked pending the scoped probe. Production/preview
isolation, no-duplicates and no-public-exposure are complete. Temporary token
retirement is pending and sequenced after verification. The Stripe approval gate
remains closed and regular development remains paused.

---

## 25. Batch 010 Addendum 010 — P0 portfolio configuration execution and system isolation

**Date of work:** 2026-12-29. **Registry block:** `batch010Addendum010`.
**Report:** `outputs/BATCH-010-ADDENDUM-010-REPORT.md`.

This section records the portfolio-wide configuration state as verified on
December 29, 2026, the ARMA System 360 environment-isolation defect and its
prepared correction, the ARMA Geofence reconciliation and retirement evidence, the
ARMA Cannabis repository and authentication status, DNS ownership, the complete
commercial pricing recovery, the monitoring access position, and the owner
decisions that remain open. **No production configuration was changed by this
addendum.**

### 25.1 Provider access, as actually verified

GitHub access is broader on read than Addendum 009 claimed and narrower on write
than it implied. `thefsts` is a **user account, not an organisation**:
`GET /orgs/thefsts/repos` returns 404. `search/repositories?q=org:thefsts` returns
**36** repositories, and the token can read them. Writes are confined to
`thefsts/fsts-ai-hub`. Repository creation, deletion, rename, fork and settings
changes are not permitted. GitHub code search returns zero results even for
strings known to exist in these private repositories, so it is not indexed for
them; that is a search limitation, not a permission failure, and it was not worked
around. The consequence that matters is that the ARMA applications are **not
separate repositories** — they live inside `thefsts/thefsts-arma-system-360-platform`
and `thefsts/arma-platform-workspace`, both readable.

Vercel management access is real and broad for the `fullstacksolutions` team: 57
projects, environment variables readable, `decrypt=true` decrypting `encrypted`
values while `sensitive` values still return empty and cannot be verified, domain
bindings and deployment metadata readable. Convex **management** access is also
real — 22 projects, deployment lookups for both production and development, and
deployment-scoped keys that made the Geofence inspection possible. Cloudflare
account tokens and the audit log are readable; token values are not retrievable.
Sentry and UptimeRobot are both **read-only**: a Sentry project-create probe
returns 403 and an UptimeRobot `editMonitor` probe returns `not_authorized`. The
Stripe key is a restricted test key and behaves correctly; no Stripe object was
created, modified or deleted.

### 25.2 The ARMA System 360 environment-isolation defect

The directive asserted that Addendum 009 had connected Sentinel and Command Center
preview/development variables to the production database. The live state is
different, and slightly better: **the defect is the opposite failure**. On
`arma-sentinel` and `arma-command-center` the seven environment variables are
`VITE_CONVEX_URL` on **production only**, pointing at
`https://joyous-jellyfish-974.convex.cloud`, which returns **HTTP 404** and is not
in the deployment list of project 1799071; three `CONVEX_DEPLOY_KEY` entries
(production, preview, development); and the Clerk trio on all three targets. There
is **no preview or development Convex URL at all** on any of the four ARMA
front-ends, so those builds receive `undefined` and fail closed. There is therefore
no preview/development variable to unbind from production — the missing binding is
what must be added once a development backend exists.

The root cause is singular: Convex project **1799071 "ARMA System 360"** has
`prodDeploymentName: wry-starling-882` and **`devDeploymentName: null`**;
`?defaultDev=true` returns 404 `DeploymentNotFound`. A deploy key issued against
this project can only resolve to `wry-starling-882`, which means the preview and
development deploy keys are two additional keys to the same production deployment.
Separately, every ARMA project authenticates against a Clerk **development**
instance: the plaintext publishable key decodes to
`prepared-molly-42.clerk.accounts.dev` with a `pk_test_` prefix, on production
targets as well. `arma-domus`, `arma-alert` and `arma-attorney-portal` are
correctly pointed at `wry-starling-882` but have no preview or development binding.
Seven ARMA Vercel projects have zero environment variables, and
`arma-system-360-website` holds Convex and Clerk values of type `sensitive` that are
api-redacted and must be treated as unknown.

The correction is prepared and held for owner approval (OA10-01). It respects both
of the directive's constraints: it creates a development deployment **inside**
project 1799071 rather than a duplicate project, and it does not restore the dead
endpoint. It proceeds in four steps — create the dev deployment with
`npx convex dev --once --project arma-platform`; write the seven Vercel
environment-variable bindings (repointing Sentinel and Command Center production to
`wry-starling-882`, binding preview and development to the new dev deployment);
delete the preview and development `CONVEX_DEPLOY_KEY` entries; and treat the Clerk
production-instance question as a separate owner decision (OA10-05) because it
changes the authentication surface for live users. Seven authenticated smoke tests
follow, including the decisive one: a preview deployment of `arma-sentinel` must
show requests to the dev deployment and **not** to `wry-starling-882`, and no
request anywhere may reach `joyous-jellyfish-974`. Rollback is per step, with the
prior values preserved verbatim in the registry so the pre-change state can be
restored byte-for-byte; the order matters — restore environment variables first,
then delete the dev deployment.

### 25.3 ARMA Geofence — engine, consumers, and the OPERON answer

`convex/geofence/geofenceEngine.ts` is a 16-line, **circle-only** engine present in
five identical copies across the two ARMA monorepos. It exports seven functions,
uses a `geofence_zones` table, guards writes with `requireAuth` +
`requireOrgMembership` + `requireRole(['ADMIN','OPERATOR','SECURITY_COMPANY_ADMIN'])`,
validates radius to `0 < r ≤ 100000` m, writes `audit_logs` on entry and exit, and
supports seven zone types. It has no polygon support, no accuracy confidence and no
impossible-travel detection.

Every `convex/**/*.ts` file in both monorepos was extracted and searched. **The only
runtime consumer of the engine is `CommandMap.tsx`** in the command-center app,
which calls `api.geofence.geofenceEngine.listZones` to draw zone overlays — one
read-only call site. `geofence_zones` is named elsewhere only in a header comment in
`convex/alert/cannabisTransport.ts`. **None of the five modules named in the
directive import or call the engine.** Child Watch
(`convex/guardian/parentGuard.ts`) carries a `safeZoneIds` string array and a
`GEOFENCE_EXIT` literal; Teen Driver (`convex/family/teenDriverScoring.ts`) carries
`GEOFENCE_BREACH: -35` in a scoring table; Elder Guardian
(`convex/guardian/guardianMode.ts`) carries a `GEOFENCE_BREACH` literal in an
alert-type union. All three reference geofence as a **label**, not as an engine
call. The engine is registered in `convex/_generated/api.d.ts`, which is why a naive
code search finds it, but it is not load-bearing for Sentinel, Domus, Child Watch,
Teen Driver or Elder Guardian today. It is not to be rebuilt — the directive forbids
it and it is unnecessary — but it must not be represented as load-bearing either.

**OPERON CRM did not reuse the ARMA geofence technology.** It built an independent
and more capable engine: 319 lines, typed and tested, with circle **and polygon**
geometry, `accuracyConfidence`, `impossibleTravel` detection, an `uncertain`
boundary state, four tables (`geofences`, `geofenceCampaigns`, `geofenceTriggers`,
`locationHistory`), 21 functions and a 6/6 passing test suite. It was built from
scratch between 2026-08-30 and 2026-09-06 and merged to `main` via **PR #77**
(merge commit `08abe14`, fix `a8779a7`). No commit imports, copies or ports ARMA
code, and the data models are incompatible by construction. OPERON's geofence is a
**marketing** module — geofence-triggered campaigns — not a physical-security zone
engine. OPERON's own certification report records that the frontend is live on
`app.operoncrm.com` with all four geofence routes deployed, but the Convex
production backend is still on the September 1 build because the
`CONVEX_DEPLOY_KEY` GitHub Actions secret is **expired** (401). The four geofence
tables were never in a deployed backend. That is a configuration blocker (OA10-06),
not a software blocker. The same report records two P0 defects that PR #77 fixed —
21 geofence functions calling the auth helper with the legacy two-argument shape, and
the four tables never wired into the root schema. OPERON and ARMA databases remain
independent; nothing was merged.

### 25.4 Retirement evidence — project 1824179 and `precise-roadrunner-520`

Inspected live with a temporary deployment-scoped key that was created, used and
then deleted. Project **1824179 "ARMA Geofence"** (created 2026-03-17) has
`prodDeploymentName: null` and `devDeploymentName: precise-roadrunner-520`
(deployment id 2976844, type `dev`, reference `dev/amorebey`, region
`aws-us-east-1`, class `s16`). The deployment answers HTTP 200 on `/version` but is
empty: **zero functions** (`{"functions": []}`), **zero tables**, zero documents,
zero storage, **zero environment variables**. No Vercel project references it; no
file in either ARMA monorepo or in `operon-crm` references the deployment name or
the project id; no `convex.json` points at it. Deleting project 1824179 loses no
data and no code, and needs no migration. Deletion is the owner's (OA10-02) and has
not been performed. Sibling project 1824171 "ARMA Core Secure" (dev
`robust-jaguar-701`) shows the same alive-but-empty pattern and should be inspected
in the same cleanup pass.

### 25.5 ARMA Cannabis System

The Clerk application `app_3O8U4ENmrcB9JfEa5tc5du37MmY` (instance
`ins_3O8U4I83wWq8xbQbSZDKW5JynA7`) is confirmed; no credential is held and none was
requested, because the directive sequences that after bindings exist and the
bindings do not exist. Convex project **3096074** has production
`proficient-marmot-12` (HTTP 200) and **no development deployment** — the same
isolation gap as ARMA System 360, with the same remedy. The Vercel project
`arma-cannabis-security-logistics` has **zero environment variables** and its `link`
object reveals it is attached to `fstechsolutions/fs-cannabis-dashboard-app` on
branch `master`, `sourceless: true`, created 2023-11-23, last production deployment
2023-11-24 by `moniqx4` from commit `08b1556ccfed20b0031ed036b598511cdaf485e2`. That
is a **2023 legacy dashboard from a different GitHub organisation**, not the ARMA
Cannabis System. Both `thefsts/fs-cannabis-dashboard-app` and
`fstechsolutions/fs-cannabis-dashboard-app` return 404 to this token. Per the
standing access notice no retry or workaround was attempted, and **the
implementation is not assumed missing** — the repository is private and outside
this token's reach, so its contents are unknown. The ARMA monorepo does contain
cannabis-adjacent code (`convex/alert/cannabisTransport.ts` and siblings) but its
own header states it is Alert ARMA's delivery capability and that "Alert ARMA NEVER
reads ARMA Cannabis tables". Required environment variables are prepared in the
registry. No Cannabis price was found and none was invented.

### 25.6 DNS ownership — resolved without another Cloudflare token

All eight product domains — `arma360systems.com`, `operoncrm.com`,
`patchesdefense.com`, `qualivanta.tech`, `regivanta.com`, `armalawshield.com`,
`fstsclientsystem.com`, `portalservexa.com` — resolve to
`ns1.vercel-dns.com` / `ns2.vercel-dns.com`. **DNS is Vercel-managed for every
product domain, so no additional Cloudflare token is needed for DNS.** The
Cloudflare account in use is for R2 object storage only. Twelve subdomains were
confirmed bound to the correct projects with `verified: true`. Where a deployment
could not be found it was recorded as a deployment problem, never as a DNS failure.

### 25.7 Commercial pricing — recovered from source, conflicts left unresolved

**No Stripe object was created, modified or deleted, and no price was invented.**

ARMA System 360 (`convex/entitlements/pricingTiers.ts`) carries beta and production
prices for Alert ARMA (beta 15.99/29.99/79.99; production 19/49/89), Sentinel per
building (beta 125/250/500; production 199/399/799 with 2,150/4,300 yearly at a 10%
discount and enterprise contract-based at 15%), and Domus (beta 15.99/29.99/79.99;
production 19.99/49.99/99.99). Add-ons are Elder Guardian at $100/year (66+ or
documented medical need), Parent Guard at $12.99/month (Domus Pro and Full System),
and Legal Protection at beta 15/25 and production 25/35 per month for one and two
systems. The Attorney Portal is a standalone SaaS with a 14-day trial and roughly a
17% yearly discount: Civil Rights 149/1,490, Criminal Defense 129/1,290, Car
Crash/PI 119/1,190. The CRM/POS security module is 39.99 in beta and 69.99 or 89.99
in production. The bundle discount for Alert ARMA plus Domus is 5%. Six future
add-ons are `priceTBD` and carry no price. There is no municipal or enterprise price
beyond Sentinel Enterprise 799+ contract-based. Beta customers keep beta pricing for
two years and do not receive the production-only yearly discounts.

Three conflicts sit inside ARMA's own sources and none was resolved: the business
plan lists Alert ARMA beta as 10.99/29.99/49.99 against 15.99/29.99/79.99 in
`pricingTiers.ts` (beta Basic and beta Premium disagree; production agrees); the
public marketing page `artifacts/arma360/src/pages/pricing.tsx` shows the **beta**
figures as standard pricing; and the business plan's $25.99 Domus average matches no
tier. The owner-confirmed capability assignments are recorded as owner-confirmed,
not as code fact, and the code cross-check is consistent with them:
`parentGuard.ts` is Domus-scoped, `teenDriverScoring.ts` and `guardianMode.ts`
exist, `PricingPage.tsx` renders `LawShieldPage` at the attorney portal root, and
Weapons Detection appears only as a Sentinel feature string rather than a separately
priced add-on. Tier-included items are the Sentinel weapon-detection advisories and
the CRM/POS module at enterprise; separately billed are Elder Guardian, Parent
Guard, Legal Protection, the CRM/POS Security Module and the Attorney Portal plans.
No price appears twice and no duplicate-billing construct was found.

PATCHES DEFENCE has a real, unresolved conflict between three sources. Against
`convex/stripe/priceCatalog.ts` (14.99/161.89, 24.99/269.89, 39.99/431.89,
59.99/647.89, 89.99/971.89, 129.99/1,403.89) and the marketing page, which agree,
`packages/privacy-core/src/plans.ts` is higher on four of six plans
(29.99/49.99/69.99/99.99) and uses a different annual model — **10× monthly** rather
than the canonical **10% discount**. `priceCatalog.ts` describes itself as the single
source of truth and is unit-tested; `plans.ts` is 14 lines with no test. The
recommendation is that `priceCatalog.ts` is authoritative and `plans.ts` is stale,
but that is a recommendation for Chat 1, not a change. The device ladder
1/2/3/5/7/8 is **not owner-approved** and is recorded as unapproved in both places.
The `family_guard` entry at $129.99 with **8** devices contradicts the directive's
six-device, price-pending family proposal, and **no family admin functionality was
implemented**. The `armaAddOns` in `plans.ts` (alert_patches 29.99, domus_home_ghost
39.99, total_ghost 59.99) are the PATCHES-side expression of the owner-confirmed Home
Ghost and Ghost Perimeter assignments. No previously approved beta pricing file was
located.

OPERON CRM has five global plans — Starter 49/39, Professional 69/55, Growth 99/79,
Business 150/120, Enterprise 299/239 — where the second figure is the **effective
monthly rate** when billed annually, not an annual total. The same five-tier ladder
applies to six industry editions (Real Estate, Mortgage, Title Companies, Health,
Legal, Services), each with its own feature matrix. Reputation has three plans
(99/79, 150/120, 199/159) **and** a $20/month module add-on — a conflict. Fourteen
module add-ons are priced from $0 (HIPAA Compliance Mode, free) to $249/month
(Social Media Marketing White Label). Multi-business is 50% of the plan price per
additional business for standard orgs and a flat $75/month for White Label, with
`WHITE_LABEL_LIMITS.MAX_LICENSES = 20`. `PLAN_MONTHLY_PRICES.pro = 199` has no
counterpart in `GLOBAL_PLANS`. **Geofencing has no separate price**: Geofence
Marketing is entitlement-gated behind `phase2_marketing` and is therefore
tier-included, and the code says so explicitly. No managed-services SKU was found,
and the $99 Founding Beta was not found in the accessible sources and is recorded as
owner-confirmed and to be preserved separately. The most consequential defect is a
unit conflict: `apps/web/src/config/pricing.ts` stores `annualPrice` as the
effective monthly rate while `apps/convex/convex/pricingConfig.ts` stores it as the
annual total, and `docs/VERTICAL_PRICING_MATRIX.md` implies a third interpretation.
That is flagged, not silently resolved.

ARMA Cannabis pricing was not found and none was invented. TAYA and SERVEXA are
internal and not commercial. Law Shield is partner-owned; Convex project 3095920
exists and no pricing was invented.

### 25.8 Monitoring

Nothing was created and nothing was modified; existing monitoring is preserved.
Sentry holds two projects (`qualivanta-system`, `regivanta-system`) and UptimeRobot
holds four monitors covering QUALIVANTA and REGIVANTA only. Both tokens are
**read-only**, so no monitoring can be configured for ARMA, OPERON, PATCHES,
Cannabis, TAYA, SERVEXA or Law Shield with the credentials currently held — a
configuration blocker, not a software blocker. Capacity was checked before proposing
anything and nothing was created, so no capacity was consumed. The three distinct
questions are kept separate: website uptime (UptimeRobot HTTP checks, covering only
QUALIVANTA and REGIVANTA), authenticated functional readiness (nothing in the
portfolio has this today; it needs a paid synthetic check or a CI job with a service
account), and actual error-reporting instrumentation (only two systems have a Sentry
project at all, and whether their code initialises the SDK was not audited here).

### 25.9 Open owner decisions

Eleven decisions remain with the owner: OA10-01 the ARMA isolation correction;
OA10-02 deletion of project 1824179; OA10-03 Cannabis repository access; OA10-04 the
Cannabis Clerk secret key, sequenced after bindings; OA10-05 the ARMA Clerk
production-instance question; OA10-06 rotation of the expired OPERON deploy key;
OA10-07 the PATCHES pricing resolution including the annual model, device ladder and
family option; OA10-08 the ARMA beta-versus-production conflicts; OA10-09 the OPERON
`annualPrice` unit conflict and the Reputation module-versus-plan conflict; OA10-10
write-capable Sentry and UptimeRobot credentials; OA10-11 the four R2 credential
values and retirement of `FSTS-Ninja-Cloudflare-Temp`, carried forward from section 24.

### 25.10 Gate state

Eleven configuration blockers and seven software blockers are recorded separately in
`batch010Addendum010.blockers`. Readiness by system: QUALIVANTA and REGIVANTA ready;
ARMA System 360 one approved correction away; OPERON CRM blocked on a credential;
PATCHES DEFENCE blocked on a pricing decision; ARMA Cannabis blocked on repository
access; TAYA, SERVEXA and Law Shield configured. Zero production configuration
changes were applied. One temporary Convex deploy key was created and destroyed. The
Stripe approval gate remains closed and development remains paused.

---

## 26. Batch 009 Addendum 014 — authorized infrastructure repair and foundational configuration closeout

**Date of work:** 2026-12-29. **Registry block:** `batch009Addendum014`.
**Report:** `outputs/BATCH-009-ADDENDUM-014-REPORT.md`.

This section records the first addendum in which the owner authorised **actual
configuration execution** rather than a further proposal. Three production
corrections were applied, one isolated development deployment was created, eight
projects received non-production bindings, four over-scoped deploy keys were
removed, one Convex project was renamed to its commercial display name, and two
scoped OPERON deploy keys were minted. Nothing was deleted, no new project was
created, no new spending was incurred, the Stripe gate stayed closed, and
development remains paused.

### 26.1 ARMA System 360 — isolated development deployment

Project `1799071` (`ARMA System 360`, slug `arma-platform`, team `447824`) had a
production deployment `wry-starling-882` and **no development deployment**. The
owner authorised creating one inside the existing project rather than a second
project. Capacity was verified first: every other project on the team already
carries a dev deployment and no billing prompt appeared, so the plan supports it.

A development deployment `striped-lemur-561` was created, reference `dev/amorebey`,
URL `https://striped-lemur-561.convex.cloud`, site
`https://striped-lemur-561.convex.site`, dashboard
`https://dashboard.convex.dev/t/ARMA/arma-platform/striped-lemur-561`. The
authoritative backend source was identified as `thefsts/thefsts-arma-system-360-platform`
at `main` @ `7368a9004b75c81f7fd1270edb7e89f578d7d9c2` (2026-09-29), the same
commit that produced the promoted production deployments of Sentinel and Command
Center. That backend was deployed to **dev only**. The push required two
environmental prerequisites that were satisfied in the working directory rather
than by changing any provider setting: the `stripe` package resolved from the
root dependency, and `CLERK_JWT_ISSUER_DOMAIN` set on the dev deployment to the
existing Clerk development issuer.

Verification is symmetric and complete: **1,105** function identifiers on dev
against **1,105** on prod, with **0** dev-only and **0** prod-only functions;
**229** tables; **0** documents and **0** storage objects, so no production data
was copied or exposed; the only environment variable on dev is
`CLERK_JWT_ISSUER_DOMAIN`. Dev and prod both answer `/version` with 200, and the
retired `joyous-jellyfish-974` answers 404. Fail-closed authentication was
confirmed on dev: `orgVertical:getMyOrgVertical` unauthenticated raises
`Unauthenticated at requireAuth (convex/auth/helpers.ts:43:17)`. Authenticated
smoke tests were not possible because Chat 1 holds no authorised ARMA test
identity; that is recorded as a Chat 2 action.

### 26.2 Sentinel and Command Center — production binding corrected

Both Vercel projects carried a production `VITE_CONVEX_URL` pointing at the dead
deployment `https://joyous-jellyfish-974.convex.cloud`. The value was corrected to
`https://wry-starling-882.convex.cloud` in place, preserving the variable id and
targets: `A8zAmlrWmFH7knri` on `arma-sentinel`, `ZzCh1Cb6agIZovxd` on
`arma-command-center`. Each project was redeployed to production and the emitted
bundles were checked byte-for-byte: `assets/index-B6gNgVLv.js` contains
`wry-starling-882` once and `joyous-jellyfish-974` zero times; the Command Center
bundle `assets/index-BKiM4d9F.js` likewise. Deployments
`dpl_FugAieQemALd21JdMaQNAczCgvNK` and `dpl_2WfUbnHUfizBLhVKQcaVxBL3Dc41` are
READY and both sites return 200. Neither build requires `CONVEX_DEPLOY_KEY` at
build time, so no privileged credential was exposed to the client applications.

### 26.3 Environment isolation

Preview and development targets were pointed at the new isolated dev deployment
by adding `VITE_CONVEX_URL = https://striped-lemur-561.convex.cloud` on eight
projects: sentinel (`Ed7DvBXqFHibdCpQ`), command-center (`Nbvm3SUlU1xMh5aC`),
domus (`jnicW1EfD1hoEh98`), alert (`Jy3erGTz919vOsyq`), attorney-portal
(`Tfj2SsCtG8KodqXO`), admin (`QS6wfFg314zyMpDV`), schools (`lhzs1RfeSC3ng9uO`)
and partner (`bDWRmOvwBPQj7T4m`). The three projects whose client code reads a
Clerk publishable key were also given `VITE_CLERK_PUBLISHABLE_KEY` on preview and
development: admin (`jh7Lt2TkbZmkMDTR`), schools (`a626FVcsXSekBr0C`) and partner
(`fiwaVLtH1ChNPjft`). Healthcare and municipal were inspected and confirmed not
to use Convex or Clerk at all, so no binding was added there.

Four deploy keys that were attached to non-production targets were deleted:
sentinel development `6Kih90jerJGnE6Ix`, sentinel preview `Ep4MS0i4IHL5AN0P`,
command-center preview `tTgzZn7y93iXLRDK` and command-center development
`1U5QM3tCx5Q2aw3p`. The production-only keys were preserved: sentinel
`skPN4DQ0Fj5sz4rf` and command-center `cjUrnq2IKLPgieMo`. Deployment protections
were verified rather than altered: both projects report
`ssoProtection.deploymentType = all_except_custom_domains`, and preview URLs
return 302 to `https://vercel.com/sso-api` with a `_vercel_sso_nonce` cookie.
Historical preview deployments were checked for production-data exposure and none
was found, because `VITE_CONVEX_URL` existed only on the production target before
this repair, so earlier preview builds compiled the value as `undefined`.

One isolation gap remains and is left deliberately untouched:
`arma-system-360-website` (`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`, 30 variables) holds
`NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`
as `sensitive` values shared across production and preview. The API returns these
redacted and cannot rewrite them, and the directive forbids overwriting redacted
values merely because they cannot be read, so the owner must split them in the
Vercel dashboard.

### 26.4 OPERON CRM

Project `1818848` (`FSTS OPERON CRM`) was verified: production `groovy-mouse-304`
(id `2977107`, last deploy 2026-09-29T07:55:50Z) and development
`nautical-buffalo-821` (id `3171929`, last deploy 2026-04-05T05:52:07Z). The last
successful "Deploy to Convex" run was `36539415137` at 2026-09-29T07:54:13Z, with
no runs since, and the last commit touching `crm-platform/apps/convex` was
`9d6f82c9e2` at 2026-09-29T07:38:02Z. The production deploy timestamp immediately
follows that run, so the reported credential failure is consistent with a key
rotated, revoked or expired after 2026-09-29; the existing secret value cannot be
read and the token-listing API returns 404, so the failure cannot be proven beyond
that. Two scoped replacement keys were created and verified by resolving each to
its deployment URL: `operon-gha-prod-2026-12-29` (scope `prod:groovy-mouse-304`)
and `operon-gha-dev-2026-12-29` (scope `dev:nautical-buffalo-821`). Writing them
into the `thefsts/operon-crm` Actions secret is blocked because this chat's GitHub
token is confined to `thefsts/fsts-ai-hub`; the owner or Chat 2 must set
`CONVEX_DEPLOY_KEY` in the `Production` environment.

A material finding corrects the earlier report: **production already carries the
Geofence backend**. Production exposes 2,163 functions including 22 `geofence/*`
functions, while development exposes 1,136 with zero geofence functions. The real
gap is that development is roughly seven months stale, not that production is
stuck on an older build. The recommended next step for Chat 2 is therefore to
deploy `main` @ `9d6f82c9e2` to `nautical-buffalo-821` with the new dev key and
run the geofence tests there before any controlled production repair. Chat 1 made
no production deploy and changed no production data.

### 26.5 Retirement evidence and naming

ARMA Core Secure `1824171` (`robust-jaguar-701`) was inspected and found to be an
empty shell: 0 functions, 0 tables, 0 documents, 0 storage objects, 0 environment
variables. Retirement evidence is prepared and the project is not deleted. ARMA
Geofence `1824179` (`precise-roadrunner-520`) was re-verified as empty, with 0
storage objects in addition to the previously recorded 0 functions and tables; the
owner deletes it through the Convex dashboard and Chat 1 did not. Project `2888066`
was renamed from `FSTS PATCHES` to the official commercial display name
`PATCHES DEFENCE`, with the slug `patches` and its deployments
`handsome-gopher-116` (prod) and `combative-peacock-959` (dev) preserved.

### 26.6 Foundational hubs, QUALIVANTA, REGIVANTA, monitoring and pricing

No provider writes were made for the core hubs this addendum. Five exact software
blockers are recorded: the bootstrap HMAC handshake, the `services.register`
mutation, tenantId claim enforcement, a per-service rate limiter and a `/ready`
probe. No identity issuer was invented and no authorisation was bypassed.

QUALIVANTA (project `2890657`, prod `helpful-woodpecker-132`, dev
`optimistic-caiman-593`) and REGIVANTA (project `2873550`, prod `perfect-ferret-465`,
dev `vivid-pony-158`) were verified rather than modified: Convex bindings, GitHub
App, Vercel integration, Clerk isolation, independent R2 credentials, Sentry and
UptimeRobot instrumentation are all present, and `app.qualivanta.tech` and
`app.regivanta.com` return 200. REGIVANTA's `CONVEX_DEPLOY_KEY` is production-only.
The existing R2 tokens `fsts-qualivanta-production-rw` and
`fsts-regivanta-production-rw` were reused without duplication.

Monitoring produced zero new monitors: Sentry returns 403 on write and UptimeRobot
returns `not_authorized`, both read-only. Pricing consolidation continued with no
Stripe writes; `armacannabis.com` is recorded as planned for purchase in January
2027 and was not purchased.

### 26.7 Summary of applied changes

Applied to providers: ARMA dev deployment `striped-lemur-561` created and
populated; Sentinel and Command Center production `VITE_CONVEX_URL` corrected and
redeployed; eight preview/development `VITE_CONVEX_URL` bindings and three
`VITE_CLERK_PUBLISHABLE_KEY` bindings added; four non-production deploy keys
deleted; Convex project `2888066` renamed `PATCHES DEFENCE`; two OPERON deploy keys
created. Prepared only: the Clerk production-migration configuration, the OPERON
GitHub Actions secret write, the core-hub software repairs, the
`arma-system-360-website` variable split, and the ARMA Core Secure retirement.
Rollback for every applied change is recorded in the report and the registry
block: the previous `VITE_CONVEX_URL` value, the deleted deploy keys' targets, the
prior project name and the OPERON key names are all listed so each step can be
reversed.

## 27. Batch 009 Addendum 015 — infrastructure repair closeout and core hub configuration

Verification and correction only. No provider deployment was created, no Stripe
write was made, no spending was authorised, no Resend change was made and no
production activation was performed. The three ARMA infrastructure repairs from
Addendum 014 are accepted as applied; this addendum does not repeat them.

### 27.1 ARMA infrastructure preservation and historical preview artifacts

All eight ARMA projects (`arma-sentinel`, `arma-command-center`, `arma-domus`,
`arma-alert`, `arma-attorney-portal`, `arma360-admin`, `arma360-schools`,
`arma360-partner`) still carry preview and development `VITE_CONVEX_URL` =
`https://striped-lemur-561.convex.cloud` and production `VITE_CONVEX_URL` =
`https://wry-starling-882.convex.cloud`. No ARMA change was made this addendum.
Authenticated functional testing is handed to Chat 2.

The historical preview artifact question was investigated separately from the
current environment settings, and it corrects Addendum 014. Of 256 preview
deployments across the eight projects, **158 carried `VITE_CONVEX_URL` in their
build environment** and **64 carried `CONVEX_DEPLOY_KEY`** in their build
environment. The oldest preview `dpl_EFm8jHTDpepCJXq6gDsjrZSfWR3p` (2026-08-13,
branch `audit/arma-live-demo-readiness`) carried both. Addendum 014's statement
that previews "compiled the value as undefined" is therefore wrong: older preview
builds did receive these variables. Vercel does not retain the artifacts — file
trees return 404, build logs are empty, and every preview URL returns 302 to
Vercel SSO — so byte-level verification is impossible. The question of whether any
old bundle embedded a production endpoint is unresolved and is recorded as an
owner action (rotate the `CONVEX_DEPLOY_KEY` that was present in 64 preview build
environments).

### 27.2 OPERON credential recovery

The historical deployment-failure finding is corrected: production
`groovy-mouse-304` already carries 2,163 functions including **22 `geofence/*`
functions** (lastDeployTime 2026-09-29T07:55:50Z). The real gap is development
`nautical-buffalo-821`, which is roughly seven months stale (1,136 functions, 0
geofence). Two scoped replacement credentials were already generated; their values
were not transmitted through chat and no production deployment was triggered. The
GitHub token for this chat is scoped to `thefsts/fsts-ai-hub` only, so the owner
must add `CONVEX_DEPLOY_KEY` to `thefsts/operon-crm` (Settings → Environments →
Production) from the generated file.

### 27.3 Core hub identity correction

The authoritative mappings are **FSTS API Hub: project 3046278 /
`merry-mockingbird-631`; FSTS AI Hub: project 3045957 / `standing-dotterel-776`;
FSTS Compliance Core: project 3046274 / `dusty-kookabura-339`.** The three IDs had
been swapped in section 7 of the Addendum 014 report; both copies were corrected
with a dated note. Fourteen stale statements in `config/integrations.json`
claiming "0 functions deployed" or "33 modules never pushed" were replaced with
verified live counts: API Hub 121 functions / 20 modules / 0 HTTP actions; AI Hub 2
functions with a live `GET /v1/health` returning 200; Compliance Core 216 functions
/ 28 modules / 0 HTTP actions and 0 environment variables. No duplicate HTTP
bootstrap interface or gateway was created.

### 27.4 Hub repair reconciliation

The five proposed hub repairs were reconciled against implemented source. Four
claims are stale: `services.register` exists (`convex/services.ts:64`), nonce
replay protection exists (`nonces.ts`), idempotency exists (`idempotency.ts`), and
`/readyz` exists in `arma-api-hub/apps/api/src/app.ts` alongside `/healthz` and
`POST /v1/validate`. The rate limiter exists at the Convex layer
(`costControls.ts:consumeRateLimit`) but is not wired to any HTTP transport. The
genuine remaining blockers are: no HTTP transport deployed for API Hub or
Compliance Core; no `/internal/bootstrap` HMAC handshake in source; `tenantId`
claim enforcement not wired at the gateway boundary; the rate limiter not wired to
`/v1/validate`; and hub-to-hub base URLs unset because no production hub
deployment exists. Registered state on `merry-mockingbird-631` remains
DEVELOPMENT-only with both services kill-switched and both service identities
`PENDING`.

### 27.5 Foundational configuration

Foundational configuration is **not** complete. Core hub service identity is
recorded but not operational. QUALIVANTA production Convex
(`helpful-woodpecker-132`) has 0 functions and REGIVANTA development and
production Convex (`vivid-pony-158`, `perfect-ferret-465`) have 0 functions, so
existing environment-variable names do not establish operational connections.
`app.qualivanta.tech` now returns 302 to Vercel SSO because `qualivanta-system`
carries `ssoProtection: {"deploymentType": "all"}`; `www.qualivanta.tech`
(separate `qualivanta-site` project) returns 200 and `app.regivanta.com` returns
200. Chat 1 did not change protection. The two R2 tokens remain active and each is
scoped to exactly one bucket, which is correct isolation, but a live cross-bucket
denial test could not be executed because the Vercel R2 variables are sensitive
and API-redacted. Sentry and UptimeRobot remain read-only. The master pricing gate
(`fsts.pricing-approval-gate.v4`, 258 rows, 21 open discrepancies) was re-verified
against a still-empty Stripe test catalog (0 products, 0 prices); no Stripe write
was made and the live catalog is unknown.

### 27.6 Database retirement

`arma-geofence` (project 1824179, dev `precise-roadrunner-520`) and
`arma-core-secure` (project 1824171, dev `robust-jaguar-701`) were re-verified
empty — 0 functions, 0 environment variables, 0 storage, no tables — and
dependency-free: grep across all repositories found references only in
documentation, a scan of all 57 Vercel projects' environment variables returned 0
hits, and no `convex.json` binds either deployment. Neither was deleted; deletion
is left to the owner.

## 28. Batch 009 Addendum 016 — P0 configuration execution and production backend recovery

**Directive:** FSTS Master Configuration PM — Chat 1 — Batch 009 Addendum 016.
**Date:** 2026-12-29.
**Machine-readable block:** `config/integrations.json` → `batch009Addendum016`.
**Execution report:** `docs/operations/BATCH-009-ADDENDUM-016-REPORT.md`.

This section records the configuration actually applied, the configuration
independently verified, the security issues contained, the functional tests that
passed or failed, the remaining software blockers, the genuine owner-only actions,
and the production and development readiness resulting from Addendum 016.

### 28.1 Configuration actually applied

The OPERON production Convex deployment `groovy-mouse-304` (project 1818848) was
missing the `CONVEX_DEPLOYMENT` environment variable; it was set to
`production:groovy-mouse-304` and the production `/http/health` endpoint then
returned `{"ok":true,"missingRequired":[],"warnings":[]}`. The OPERON development
deployment `nautical-buffalo-821` received the verified candidate
`harden/go-live-certification` (`aad926b`), registering 2,163 functions; the
Geofence, Campaigns, Workforce, Social Media Marketing and Dispatch modules all
reject unauthenticated calls with `Not authenticated` and cross-tenant denial was
confirmed. The OPERON GitHub Actions secret `CONVEX_DEPLOY_KEY` was installed on
`thefsts/operon-crm` through the sealed-box API (HTTP 204, updated
2026-12-29T16:48:05Z).

For ARMA (project 1799071, production `wry-starling-882`), the two historical
deploy keys were revoked and replaced by a new production-only key
`arma-vercel-prod-2026-12-29` (id 8902344) installed on the `arma-sentinel` and
`arma-command-center` Vercel projects; `https://sentinel.arma360systems.com`
returned 200 after rotation and the eight completed environment-binding
corrections were preserved.

The REGIVANTA development backend `vivid-pony-158` was repaired from candidate
`integration/batch-2` (`aee8007`) on branch
`fix/batch009-addendum016-convex-module-names` (commit `36d2485`): six hyphenated
Convex module filenames were renamed and 57 references updated, yielding 423
functions, 77 modules and 8 HTTP actions with deny-by-default confirmed (PR #63).
The QUALIVANTA staging backend `optimistic-caiman-593` was repaired from candidate
`chat5/batch12-staging-candidate` (`e92f6e4` / code `95da799`) on branch
`fix/batch009-addendum016-qualivanta-convex-deploy` (commit `ebb97d8`): the
`convex/tests/support` fixtures were moved out of the Convex bundle (8 test
imports updated) and `lib/run-worker-auth.ts` was renamed to
`run_worker_auth.ts` (12 code and 4 documentation references), yielding 217
functions and 31 modules, up from 107 and 17, with deny-by-default confirmed
(PR #101).

The mandatory GitHub commit identity correction was applied across all nine FSTS
repositories in the workspace: `git config --local user.name "thefsts"` and
`user.email "amorebey@gmail.com"` were set and both `git var GIT_AUTHOR_IDENT`
and `git var GIT_COMMITTER_IDENT` confirmed the authorized identity. REGIVANTA was
fast-forwarded to the Master PM corrective commit `feffd7d` without reverting or
force-pushing, and QUALIVANTA received a corrective no-content commit `f42e285`.
GitHub attribution for both branch heads reports `ghAuthor=thefsts`, and Vercel
accepted the resulting deployments: regivanta `dpl_5kY37JWg` READY (previously
BLOCKED) and qualivanta `dpl_6nU8wNR2` READY (previously BLOCKED).

### 28.2 Configuration independently verified

No production backend defect was found. ARMA production `wry-starling-882` holds
500 records with 29 errors that are all synthetic `HttpApi` probes, and 466 Cron
records with zero errors; OPERON production `groovy-mouse-304` holds 507 records
with 12 errors that are all synthetic probes. The OPERON production health finding
was therefore a missing configuration variable, now corrected, not an application
code, deployment execution or provider infrastructure failure.

Provider independence between QUALIVANTA and REGIVANTA was verified end to end:
distinct Clerk issuers (`premium-alien-8453.clerk.accounts.dev` versus
`vast-bluejay-5262.clerk.accounts.dev`), distinct Sentry projects
(`qualivanta-system` 4512636499001344 versus `regivanta-system` 4511976284946432),
distinct R2 buckets (`fsts-qualivanta-production` versus
`fsts-regivanta-production`), distinct UptimeRobot monitors (805104796 and
805104865 versus 805104633 and 805104775), and distinct Vercel projects. QUALIVANTA
deployment protection (`ssoProtection: all`) was preserved and not changed.

Law Shield was verified as an independent partner system: project 3095920 "Law
Shield (Partner System)", production `perfect-capybara-241` with 54 functions
across 10 modules and 5 environment variables, development `modest-aardvark-280`
with 0 functions and 0 environment variables, and Vercel projects
`lawshield-system` and `law-shield-website`. Anonymous access is denied
fail-closed. A finding was recorded that the production deployment has no auth
provider configured (`NoAuthProvider`), which is an owner action. The Master PM
corrective branch `infra/correct-stale-convex-deployment-references` (`bbdd0ba`)
is READY.

The provided R2 credential was found to be account-wide: `ListObjectsV2` was
allowed on both `fsts-qualivanta-production` and `fsts-regivanta-production`. The
scoped tokens `fsts-qualivanta-production-rw` and `fsts-regivanta-production-rw`
exist with single-bucket resource policies but have `last_used_on: never`, so the
live cross-bucket denial test could not be executed without the owner providing
the scoped credential secrets.

The master pricing gate `fsts.pricing-approval-gate.v4` remains CLOSED and
READ-ONLY; the Stripe test catalog holds 0 products, 0 prices, 0 coupons, 0
payment links and 0 webhook endpoints, and no Stripe write was made. Retirement
evidence for ARMA Geofence (1824179 / `precise-roadrunner-520`) and ARMA Core
Secure (1824171 / `robust-jaguar-701`) was re-verified: both exist, return 200 on
`/version`, have `lastDeployTime: null` and 0 functions, and neither was deleted.

### 28.3 Pull request reconciliation

PR #41 (`main` ← `infra/batch-009-addendum-014-arma-repair`, 30 commits, 21 files)
introduces `config/integrations.json`. PR #43
(`infra/batch-009-addendum-014-arma-repair` ←
`infra/batch-009-addendum-015-core-hub-closeout`, 2 commits, 4 files) is stacked on
#41 and non-conflicting. PR #42
(`infra/batch-010-addendum-010-portfolio-configuration-execution` ←
`infra/batch-010-addendum-013-arma-verification-operon-recovery`, 2 commits,
4 files) is a divergent lineage with merge base `bfa0482` (10 ahead / 7 behind) and
should be rebased after #41 and #43 merge. The recommended merge order is
#41, then #43, then #42.

### 28.4 Security issues contained

The ARMA production and preview `CONVEX_DEPLOY_KEY` values were revoked and
replaced with a new production-only key while the eight environment-binding
corrections were preserved. The OPERON production `CONVEX_DEPLOYMENT`
configuration defect was corrected and production health confirmed. Temporary
least-privilege staging deploy keys created for verification were deleted after
use. QUALIVANTA deployment protection was preserved. The account-wide R2
credential scope finding was recorded and no cross-bucket write was performed.

### 28.5 Functional tests

Passed: OPERON production `/http/health` (`ok: true`); OPERON development five
modules rejecting unauthenticated calls; ARMA `sentinel.arma360systems.com`
returning 200 after key rotation; REGIVANTA `vivid-pony-158` deny-by-default;
QUALIVANTA `optimistic-caiman-593` deny-by-default; Law Shield
`perfect-capybara-241` anonymous denial fail-closed; Vercel acceptance of
regivanta `dpl_5kY37JWg` READY and qualivanta `dpl_6nU8wNR2` READY.

Blocked: the R2 cross-bucket denial test (scoped credential secrets not provided)
and the Law Shield authenticated access test (no auth provider configured).

### 28.6 Remaining software blockers and owner actions

Software blockers: the R2 cross-bucket denial test awaits the scoped token
secrets; Law Shield production has no auth provider; the QUALIVANTA production
(`helpful-woodpecker-132`) and REGIVANTA production (`perfect-ferret-465`)
deployment plans are prepared but not activated; the three hub production
deployment plans (Compliance Core `dusty-kookabura-339`, API Hub
`merry-mockingbird-631`, AI Hub `standing-dotterel-776`) are prepared but not
activated; the hub bootstrap authentication gap remains with no identity issuer
invented and no unauthorized bootstrap interface created; and PR #42 requires a
rebase after #41 and #43 merge.

Genuine owner-only actions: provide the scoped R2 credential secrets; configure a
Law Shield auth provider; authorize the QUALIVANTA and REGIVANTA production
backend activations; authorize removal of QUALIVANTA deployment protection when
ready; authorize the three hub production deployments; delete the two retired ARMA
Convex projects when ready; approve the master pricing matrix before any Stripe
catalog change; and resolve the hub bootstrap identity/authentication design
decision while keeping ADR-0005 intact.

### 28.7 Production and development readiness

Production: ARMA ready (backend healthy, key rotated, 8 bindings preserved);
OPERON ready (`CONVEX_DEPLOYMENT` corrected, `/http/health` ok); QUALIVANTA not
activated (staging repaired, production plan prepared, protection preserved);
REGIVANTA not activated (development repaired, production plan prepared); Law
Shield blocked (no auth provider configured); hubs not activated (production plans
prepared).

Development: ARMA ready; OPERON ready (2,163 functions, five modules verified);
QUALIVANTA ready (217 functions / 31 modules); REGIVANTA ready (423 functions /
77 modules); Law Shield empty (0 functions).

---

## 29. Batch 009 Addendum 018 — Convex backup and disaster recovery

**Date:** 2026-12-29. **Directive:** P0 ADDITIONAL DIRECTIVE — Convex Backup and Disaster Recovery.
**Interface:** Convex Deployment API (`https://<deployment>.convex.cloud/api/v1/backups`, `Authorization: Convex <token>`). The Management API exposes no backup endpoints.
**Plan finding:** the Convex team is on a Free/Starter plan — `PUT /api/v1/backups/schedule` returns `400 ScheduledBackupsDisabled` (scheduled backups require Convex Professional). Plan/billing is not readable via API (`403 ServiceAccountCannotManageTeam`); confirming the plan and spend is an owner action. Manual backups: max 2 per deployment, 7-day retention. Scheduled backups: daily 7-day, weekly 14-day retention.

### 29.1 Backup inventory and baseline backups (actual protection)

| System | Env | Deployment | Backups before | Schedule | Baseline backup id | Last successful (UTC) | Size | Storage | Expires (UTC) |
|---|---|---|---|---|---|---|---|---|---|
| FSTS Compliance Core | dev | dusty-kookabura-339 | 0 | none | gg2agvrbsjw4wc82ebbpjnbjjd8n0q3w | 2026-12-29T18:08:18Z | 39,912 B | yes | 2027-01-05T18:08:17Z |
| FSTS API Hub | dev | merry-mockingbird-631 | 0 | none | gg20xyy2p9050pkp0s9drrwrb98n13y6 | 2026-12-29T18:08:22Z | 19,441 B | yes | 2027-01-05T18:08:21Z |
| FSTS AI Hub | dev | standing-dotterel-776 | 0 | none | gg2b8d2kxm1vzfqennqgbpytts8n0tt0 | 2026-12-29T18:08:22Z | 4,474 B | yes | 2027-01-05T18:08:22Z |
| QUALIVANTA | dev | optimistic-caiman-593 | 0 | none | gg2b0qzfm2yg06tnygdd83ebkn8n0jxt | 2026-12-29T18:08:23Z | 27,940 B | yes | 2027-01-05T18:08:22Z |
| QUALIVANTA | prod | helpful-woodpecker-132 | 1 (stale) | none | gg23wdbmwyj9041p4a64pnw44s8n0tyd | 2026-12-29T18:08:27Z | 906 B | yes | 2027-01-05T18:08:27Z |
| REGIVANTA | dev | vivid-pony-158 | 0 | none | gg28mcfsmf79pyarbzs3v8qy958n0c86 | 2026-12-29T18:08:24Z | 53,225 B | yes | 2027-01-05T18:08:22Z |
| REGIVANTA | prod | perfect-ferret-465 | 0 | none | gg222rn34wn1hq6gg9ysgak4918n1may | 2026-12-29T18:08:23Z | 906 B | yes | 2027-01-05T18:08:23Z |

Pre-existing QUALIVANTA prod backup `gg2a6agab0ydrj80008w8745jh8mqfnc` (2026-12-24T14:52:46Z, 716 B, no storage, expires 2026-12-31T14:52:45Z) retained alongside the fresh baseline. All baseline backups verified `state: complete`; the Compliance Core dev ZIP was downloaded and inspected (171 entries, 86 documents, `_storage/` present; SHA-256 `4bd63570b6bc649419669b9c8ccfbeb7b243649283a4fddce07f2c11b119e9d0`).

### 29.2 Required backup fields (actual vs proposed protection)

| System / Env | Backup enabled | Schedule | Last successful | Next scheduled | Retention | Encryption | Location | Restore test | RTO | RPO | Est. monthly cost | Remaining owner action |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Compliance Core dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | Pro upgrade for weekly schedule |
| API Hub dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | Pro upgrade for weekly schedule |
| AI Hub dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | Pro upgrade for weekly schedule |
| QUALIVANTA dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | Pro upgrade for weekly schedule |
| QUALIVANTA prod | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤24 h) | ~$0 | Pro upgrade for daily schedule; authorize isolated restore test |
| REGIVANTA dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | Pro upgrade for weekly schedule |
| REGIVANTA prod | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤24 h) | ~$0 | Pro upgrade for daily schedule; authorize isolated restore test |
| Compliance Core prod | not created | — | — | — | — | — | — | — | — | — | — | create deployment, baseline backup |
| API Hub prod | not created | — | — | — | — | — | — | — | — | — | — | create deployment, baseline backup |
| AI Hub prod | not created | — | — | — | — | — | — | — | — | — | — | create deployment, baseline backup |

**Actual protection:** one verified manual baseline backup per existing deployment (7 total), file storage included, 7-day retention, provider-managed encryption at rest, same-region storage, downloadable. **Proposed, not yet in place:** scheduled backups (prod daily / dev weekly), encrypted long-term archival storage with per-system credentials, restore testing in an isolated environment, centralized backup-assurance monitoring.

### 29.3 Disaster recovery, archival, monitoring

- **Runbooks:** `docs/operations/DISASTER-RECOVERY-RUNBOOKS.md` — per-system restore procedures covering database, file storage, schema, source, env vars, credentials, service identities, scheduled functions; isolated restore test procedure that never overwrites a live database.
- **Restore test status:** not yet executed (requires an authorized isolated recovery deployment — a chargeable resource).
- **Archival (proposed):** encrypted (client-side age/GPG) long-term archive, independent storage and credentials per system/environment, dedicated archival buckets (not the QUALIVANTA/REGIVANTA application buckets), integrity checksums, retention/deletion controls, failure notifications. Cloudflare R2 evaluated as a destination; no chargeable resource created pending approval.
- **Centralized monitoring (prepared, metadata only):** REGIVANTA continuous backup assurance; QUALIVANTA restore verification; Compliance Core retention/audit; API Hub authorized status/metadata exchange; AI Hub governed failure analysis. Raw backups never enter the hubs.
- **Report:** `docs/operations/BATCH-009-ADDENDUM-018-BACKUP-DISASTER-RECOVERY-REPORT.md`.

## 30. Batch 009 Addendum 020 — P0 Master Convex Inventory Correction (authoritative backup register)

**Date:** 2026-12-29. **Directive:** P0 Master Convex Inventory Correction + Batch 009 Addendum 020 P5.
**Authoritative source:** Convex Management API `GET https://api.convex.dev/v1/teams/447824/projects` (team `ARMA`, id 447824), which returns **explicit deployment-type metadata** — `prodDeploymentName` / `prodDeploymentReference` (`production`) and `devDeploymentName` / `devDeploymentReference` (`dev/amorebey`). Environment is taken only from these fields, never from API order, deployment name, function count or historical documentation.

### 30.1 Correction summary

The Addendum 019 P5 register reversed the dev/prod labels for OPERON CRM, TAYA, SERVEXA and PATCHES DEFENCE, and omitted the ARMA System 360 development deployment `striped-lemur-561` (which exists). Both are corrected here and in `BATCH-009-ADDENDUM-019-P5-PORTFOLIO-BACKUPS.md`, `CONVEX-PROJECT-INVENTORY.md`, and `DISASTER-RECOVERY-RUNBOOKS.md` §7. The correction is documentation-only: **no deployment was renamed, deleted, recreated, migrated or restored.** A baseline backup was created for the previously omitted ARMA dev deployment.

### 30.2 Authoritative portfolio backup register

| System | Env (deployment type) | Deployment | Project ID | Backup ID | Completed (UTC) | Expires (UTC) | Storage | Integrity | Source repo / schema revision | Authorized recovery destination |
|---|---|---|---|---|---|---|---|---|---|---|
| ARMA System 360 | dev | `striped-lemur-561` | 1799071 | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | 2026-12-29T19:50:54Z | 2027-01-05T19:50:51Z | yes | ZIP 461 entries, `_storage/` present, SHA-256 `f0cd7dd5dbded3aaae244109f48b3b0ea89ff545a76c9b637c3a479fb0e9928a` | `thefsts/thefsts-arma-system-360-platform` `convex/schema.ts` @ last known-good commit | isolated clone of `striped-lemur-561` |
| ARMA System 360 | prod | `wry-starling-882` | 1799071 | `gg2b0zszf3t9eqqbdh8969p48d8n0qze` | 2026-12-29T19:29:16Z | 2027-01-05T19:29:13Z | yes | complete (metadata verified) | `thefsts/thefsts-arma-system-360-platform` `convex/schema.ts` @ last known-good commit | isolated clone of `wry-starling-882` |
| OPERON CRM | dev | `nautical-buffalo-821` | 1818848 | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | 2026-12-29T19:29:23Z | 2027-01-05T19:29:20Z | yes | complete (metadata verified) | `thefsts/operon-crm` `crm-platform/apps/convex/convex/schema.ts` @ last known-good commit | isolated clone of `nautical-buffalo-821` |
| OPERON CRM | prod | `groovy-mouse-304` | 1818848 | `gg2aadyzrcywvby0wnr4sbc4fn8n0vt9` | 2026-12-29T19:29:20Z | 2027-01-05T19:29:17Z | yes | complete (metadata verified) | `thefsts/operon-crm` `crm-platform/apps/convex/convex/schema.ts` @ last known-good commit | isolated clone of `groovy-mouse-304` |
| TAYA | dev | `clean-marlin-94` | 2527710 | `gg28tqpdsrg4yf9cn5gp0p88fd8n1kec` | 2026-12-29T19:29:28Z | 2027-01-05T19:29:27Z | yes | complete (metadata verified) | `thefsts/TAYA` `convex/schema.ts` @ last known-good commit | isolated clone of `clean-marlin-94` |
| TAYA | prod | `uncommon-cobra-336` | 2527710 | `gg2229cwsd027e73q8e58s7k0s8n0pwt` | 2026-12-29T19:29:25Z | 2027-01-05T19:29:25Z | yes | ZIP 143 entries, `_storage/` present, SHA-256 `6ea8a63ce6a71a639f3a7e9bbb8efddbfd4fe9d7c23c9c31a607a8d504fd1b8f` | `thefsts/TAYA` `convex/schema.ts` @ last known-good commit | isolated clone of `uncommon-cobra-336` |
| SERVEXA | dev | `wooden-eel-922` | 2866614 | `gg2aqpc4q46008hvq1bresrb4n8n1032` | 2026-12-29T19:29:33Z | 2027-01-05T19:29:33Z | yes | complete (metadata verified) | `thefsts/PortalServexa` `convex/schema.ts` @ last known-good commit | isolated clone of `wooden-eel-922` |
| SERVEXA | prod | `whimsical-ibex-864` | 2866614 | `gg283m1t7ezscwmdtkdq0ag00x8n14yw` | 2026-12-29T19:29:30Z | 2027-01-05T19:29:30Z | yes | complete (metadata verified) | `thefsts/PortalServexa` `convex/schema.ts` @ last known-good commit | isolated clone of `whimsical-ibex-864` |
| PATCHES DEFENCE | dev | `combative-peacock-959` | 2888066 | `gg2873q24jb391pye77ht3z3zh8n1e98` | 2026-12-29T19:29:38Z | 2027-01-05T19:29:38Z | yes | complete (metadata verified) | `thefsts/PATCHES` `convex/schema.ts` @ last known-good commit | isolated clone of `combative-peacock-959` |
| PATCHES DEFENCE | prod | `handsome-gopher-116` | 2888066 | `gg2020zx5vbz57mjmqt4442n5s8n1fsx` | 2026-12-29T19:29:36Z | 2027-01-05T19:29:35Z | yes | complete (metadata verified) | `thefsts/PATCHES` `convex/schema.ts` @ last known-good commit | isolated clone of `handsome-gopher-116` |
| ARMA Cannabis System | prod | `proficient-marmot-12` | 3096074 | `gg2et70tk2edhp8nwx2nwmxj758n03j6` | 2026-12-29T19:29:41Z | 2027-01-05T19:29:41Z | yes | complete (metadata verified) | `thefsts/arma-cannabis-security-logistics` (repo empty — source not yet committed; blocked) | isolated clone of `proficient-marmot-12` |

**Deployments with no development environment:** ARMA Cannabis System (project 3096074, `devDeploymentName: null`). **Excluded partner system:** Law Shield (project 3095920) — requires partner authorization.

### 30.3 Portfolio recovery matrix and renewal

- **Recovery matrix rows** for all six portfolio systems added to `DISASTER-RECOVERY-RUNBOOKS.md` §7 (source repo, dev/prod deployment, schema revision source, credential reference, recovery destination).
- **Renewal:** all eleven manual backups expire 2027-01-05; renew by **2027-01-04**. Maintain the most recent verified backup throughout renewal — create the replacement, verify it, and only then delete the superseded backup (Free/Starter cap is two per deployment). No paid upgrade, archival bucket or Law Shield backup created.
- **DR validation:** backup creation and archive integrity are verified; **successful restoration and application-level recovery are NOT yet validated** (no authorized isolated restore target). Do not claim DR is fully operational until restoration testing passes.

### 30.4 Vercel application binding verification

Vercel projects were queried (`GET https://api.vercel.com/v9/projects/{id}/env?decrypt=true`) for the portfolio systems and checked for Convex URL bindings against the authoritative inventory:

| Vercel project | Convex env var(s) present | Target environments | Plaintext binding confirmable via API |
|---|---|---|---|
| `arma-system-360-platform` | none returned | — | no Convex URL env var found on this project (ARMA front-ends bind via sibling projects) |
| `operon-crm` | `VITE_CONVEX_URL` (prod) + `VITE_CONVEX_URL` (preview/development) | production; preview+development | **no** — value returned as an encrypted envelope; token lacks decrypt scope |
| `taya-system` | `VITE_CONVEX_URL` | production+preview | **no** — encrypted envelope |
| `portal-servexa-system` | `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT` | production+preview | **no** — sensitive, not returned |
| `patches-system` | `NEXT_PUBLIC_CONVEX_URL` (prod), `EXPO_PUBLIC_CONVEX_URL` (prod+preview) | production; production+preview | **no** — encrypted envelope / sensitive |
| `arma-cannabis-security-logistics` | none returned | — | no Convex URL env var found |

**Result:** the presence and target-scope of each Convex binding is confirmed, but the plaintext deployment URL in every binding is stored as an encrypted/sensitive value that the available Vercel token cannot decrypt. Exact deployment-name binding therefore **cannot be independently confirmed through the API** and is recorded as an owner-verifiable item (view the variable value in the Vercel dashboard). No binding was changed. The authoritative Convex environment mapping in §30.2 is unaffected by this limitation.
