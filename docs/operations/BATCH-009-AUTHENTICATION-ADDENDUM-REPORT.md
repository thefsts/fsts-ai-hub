# Batch 009 — Authentication Addendum Report

**Scope.** Owner-assisted authentication for the five foundational systems, reuse of the
existing Vercel and Convex sessions, and owner-assisted authentication preparation for
Cloudflare, Clerk, Sentry and UptimeRobot. Configuration only: no feature development, no
additional spending, no destructive change and no production activation.

**Secret handling.** No credential value appears in this document, in the manifest, in any
repository, in a log or in an application file. Only provider, scope, reference label and
expiration are recorded. The temporary GitHub authorization is held outside every repository
in a mode-600 file and is deleted when the batch closes.

---

## 1. GitHub — existing integration could not be refreshed

The existing integration is the `superninja-app[bot]` GitHub App installation. Its
installation scope was read directly: `installation/repositories` returns `total_count = 1`,
covering only `thefsts/fsts-ai-hub`. Requests to the other four repositories through the app
token return 404.

That scope is an app-owner setting in GitHub. It cannot be widened from inside the sandbox,
and no in-sandbox mechanism exists to re-select repositories on the installation. The
existing GitHub App integration therefore **cannot** be refreshed to cover the five
repositories.

The officially supported secure mechanism for this scope is a **temporary fine-grained
personal access token**. The owner supplied one, and it is now in use.

### Temporary authorization record

| Field          | Value                              |
| -------------- | ---------------------------------- |
| Reference      | `TA-009-GITHUB-01`                 |
| Type           | fine-grained personal access token |
| Account        | `thefsts` (id 265047701)           |
| Expiration     | 2027-01-04 23:57:20 UTC            |
| Value recorded | no                                 |
| Removal        | at batch close                     |

### Access confirmed across all five repositories

| Repository                     | Visibility | Permissions returned                | Default branch |
| ------------------------------ | ---------- | ----------------------------------- | -------------- |
| `thefsts/FSTS-COMPLIANCE-CORE` | private    | admin, maintain, push, triage, pull | main           |
| `thefsts/fsts-ai-hub`          | public     | admin, maintain, push, triage, pull | main           |
| `thefsts/arma-api-hub`         | public     | admin, maintain, push, triage, pull | main           |
| `thefsts/qualivanta`           | private    | admin, maintain, push, triage, pull | main           |
| `thefsts/regivanta`            | private    | admin, maintain, push, triage, pull | main           |

All four previously unreachable repositories were fetched successfully and are level with
`origin/main`.

### Minimum required permissions

| Permission        | Level          | Why                                               |
| ----------------- | -------------- | ------------------------------------------------- |
| metadata          | read           | required by every fine-grained token              |
| contents          | read and write | configuration branches and commits                |
| pull_requests     | read and write | open and update configuration pull requests       |
| actions           | read           | workflow run status                               |
| actions_variables | read           | repository variables such as `CONVEX_DEPLOYMENT`  |
| actions_secrets   | read           | secret **names** only, never values               |
| collaborators     | read           | access inventory                                  |
| environments      | read           | deployment environment inventory                  |
| issues            | write          | only if owner blockers are to be raised as issues |

The token supplied carries broader repository permissions than this minimum. The excess is
not used: every write in this batch is a configuration branch plus a pull request.

### Permissions not granted

Per-endpoint probing returned `403` for `issues` on `FSTS-COMPLIANCE-CORE`, `qualivanta` and
`regivanta`, and for `webhooks` and `branches/main/protection` on `qualivanta`. All five
repositories report `has_issues = true`, so the 403 is a missing token permission rather than
a repository setting. None of these endpoints is needed for the batch.

### Configuration branches found already prepared

| Repository             | Branch                                     | PR   | Files | Insertions |
| ---------------------- | ------------------------------------------ | ---- | ----- | ---------- |
| `thefsts/arma-api-hub` | `config/qualivanta-regivanta-registration` | #23  | 2     | 72         |
| `thefsts/qualivanta`   | `config/env-example-and-ci`                | #100 | 2     | 160        |
| `thefsts/regivanta`    | `config/ci-workflow`                       | #62  | 2     | 91         |

All three branches are secret-scan clean; the only matches are the regex patterns inside the
secret-scan workflow steps. Both new CI workflows trigger on `pull_request` to `main` and on
`workflow_dispatch` only, so merging them cannot activate a production deployment.

---

## 2. Existing Vercel and Convex sessions reused

The existing Vercel CLI authorization was reused across both teams (fullstacksolutions and
fstacktsolution-3026s-projects, 64 projects) and the existing Convex platform token was
reused across the team's 22 projects. No replacement token was requested.

---

## 3. Environment reconciliation unlocked by the new access

Method: Vercel project environment variable **names** were read with `decrypt=false` and
compared against every environment reference in the product source trees. No value was read
or printed.

### QUALIVANTA (`qualivanta-system`)

25 keys are set; 8 are read by source. Four variables that the platform source reads are
absent:

| Variable                         | Read by                                 |
| -------------------------------- | --------------------------------------- |
| `QUALIVANTA_GITHUB_TOKEN`        | `apps/platform/lib/providers/github.ts` |
| `QUALIVANTA_GITHUB_ISSUE_WRITES` | `apps/platform/lib/providers/github.ts` |
| `QUALIVANTA_VERCEL_TOKEN`        | `apps/platform/lib/providers/vercel.ts` |
| `QUALIVANTA_VERCEL_TEAM_ID`      | `apps/platform/lib/providers/vercel.ts` |

Both adapters fail closed with `GitHub integration is not configured` and `Vercel
integration is not configured`. The GitHub App variables that are set (`GITHUB_APP_ID`,
`GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY`) are declared in `.env.example` but no
source file reads them, so they do not satisfy the adapters. This is a genuine owner
decision: either supply the four variables or approve replacing the token path with a GitHub
App implementation. The values cannot be invented.

### REGIVANTA (`regivanta-system`)

37 keys are set; 10 are read by source. `REGIVANTA_DEMO_FROM_EMAIL` and
`REGIVANTA_DEMO_TO_EMAIL` are absent, but `app/api/marketing/demo/route.ts` falls back to
`FSTS_ALERT_TO_EMAIL` and `FSTS_ALERT_FROM_EMAIL`, both set on `regivanta-system` for the
production target, and `RESEND_API_KEY` is set. No defect in production. Residual risk: the
fallback variables are scoped to the production target only, so a preview deployment of the
demo route would have no sender.

---

## 4. New findings

**FIND-009-A01 — API Hub signing defaults.** `API_HUB_SIGNING_KEY_ID` defaults to
`local-dev-key-0001` and `API_HUB_SIGNING_ALGORITHM` defaults to `HMAC-SHA256` in
`packages/config`. The key identifier is therefore provisioned by default. No signing secret
is resolvable, and `computeHmacSha256` throws `SIGNER_SECRET_REQUIRED` on an empty secret.
The Batch 009 statement that signing configuration is not provisioned applies to the secret
only; the defaults must not be treated as production values.

**FIND-009-A02 — API Hub control-plane tables empty.** All four tables on the development
deployment `merry-mockingbird-631` are empty: `credentialVersions`, `serviceIdentities`,
`principalAuthorizations` and `killSwitches`. No service identity is registered and no
credential version exists. The prepared QUALIVANTA and REGIVANTA registration descriptors
were checked field-for-field against the contract schemas (`serviceRegisterPayloadSchema`,
`serviceIdSchema`, `opaqueIdSchema`, `dataClassificationSchema`, `ownerSchema`,
`capabilitySchema`) and are valid, but they are unapplied, so admission fails closed.

**FIND-009-A03 — QUALIVANTA provider variables absent.** Recorded in section 3.

**FIND-009-A04 — REGIVANTA demo sender resolves through fallback.** Recorded in section 3.

---

## 5. Owner-assisted authentication prepared

Cloudflare, Clerk, Sentry and UptimeRobot were opened. None of the four offers a device-code
flow for the interfaces that matter here, so no device authorization code can be issued.

| Provider    | Mechanism                                                          | Login link                                                                         | Status            |
| ----------- | ------------------------------------------------------------------ | ---------------------------------------------------------------------------------- | ----------------- |
| Cloudflare  | wrangler OAuth (PKCE, localhost:8976 callback) or scoped API token | https://dash.cloudflare.com/login · https://dash.cloudflare.com/profile/api-tokens | awaiting owner    |
| Clerk       | browser session                                                    | https://dashboard.clerk.com/sign-in                                                | awaiting owner    |
| Sentry      | browser session                                                    | https://sentry.io/auth/login/                                                      | awaiting owner    |
| UptimeRobot | browser session                                                    | https://uptimerobot.com/dashboard#mySettings                                       | awaiting owner    |
| Resend      | deferred                                                           | https://resend.com/login                                                           | deferred by owner |

`wrangler login` was run. It prints an OAuth URL whose `redirect_uri` is
`http://localhost:8976/oauth/callback`. That callback only resolves inside the sandbox, so
the flow cannot be completed from a remote browser, and the PKCE state and challenge are
per-process. The supported remote path for Cloudflare is a scoped API token placed in the
sandbox by the owner, or a browser session handed over in the sandbox browser. The previous
wrangler credential is dead (Cloudflare API error code 1000).

Sentry and UptimeRobot already have credentials present on both product Vercel projects
(`SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN`,
`QUALIVANTA_UPTIMEROBOT_API_KEY`, `QUALIVANTA_UPTIMEROBOT_MONITOR_IDS`,
`UPTIMEROBOT_API_KEY`). The owner session is needed only to confirm organisation, project and
monitor ownership and to confirm read-only scope.

Clerk publishable keys already present in the Convex and Vercel environments were decoded to
confirm the issuer host. No secret key value was read.

---

## 6. Still blocked

Cloudflare, Clerk, Sentry and UptimeRobot owner sessions; the QUALIVANTA provider variables;
`ARMA_TRUSTED_ISSUER` awaiting the owner identity-provider decision under ADR-0005; the
`VITE_CONVEX_URL` correction awaiting owner approval; the 30-variable duplicate environment
set awaiting owner approval; the three previously exposed credentials in
`thefsts/Be-Secure-Services-/.replit` remaining unrevoked as a separate urgent owner-only
revocation task; and Resend, which remains deferred.

---

## 8. Addendum 002 — provider credentials supplied and verified

The owner supplied Cloudflare, Sentry and UptimeRobot credentials out of band. All were
stored outside every repository in mode-600 files, verified against the provider APIs, and
recorded here by reference only. No value appears in this document, in the manifest, in a
repository, in a log or in an application file.

### Temporary authorization register

| Reference                 | Provider      | Type                               | Verified | Expiration              |
| ------------------------- | ------------- | ---------------------------------- | -------- | ----------------------- |
| `TA-009-GITHUB-01`        | GitHub        | fine-grained personal access token | yes      | 2027-01-04 23:57:20 UTC |
| `TA-009-CLOUDFLARE-01`    | Cloudflare    | account-scoped API token           | yes      | no expiry set by owner  |
| `TA-009-CLOUDFLARE-R2-01` | Cloudflare R2 | S3-compatible access key pair      | yes      | no expiry set by owner  |
| `TA-009-UPTIMEROBOT-01`   | UptimeRobot   | read-only API key                  | yes      | no expiry set by owner  |
| `TA-009-SENTRY-01`        | Sentry        | OAuth client secret                | **no**   | not applicable          |

### Cloudflare — verified, configuration complete

The account-scoped API token succeeds on the account, R2, Workers, KV, Pages, zones and
members endpoints. `/user/tokens/verify` returns error code 1000, which is expected for an
account-scoped token with no user-level permission — the token is valid, and the earlier
dead wrangler credential is superseded.

Account inventory: one member, **zero zones, zero Workers scripts, zero KV namespaces, zero
Pages projects, two R2 buckets**.

| Bucket                       | Created              | Objects sampled | Owner      |
| ---------------------------- | -------------------- | --------------- | ---------- |
| `fsts-qualivanta-production` | 2026-12-21 00:58 UTC | 0               | QUALIVANTA |
| `fsts-regivanta-production`  | 2026-12-21 00:57 UTC | 0               | REGIVANTA  |

The R2 access key pair was verified with a SigV4 `ListBuckets` (200, both buckets) and a
per-bucket `ListObjectsV2` (200, no objects).

Cloudflare is therefore R2-only in this portfolio: no DNS and no compute. That is consistent
with the zero-zone result, and both `qualivanta.tech` and `regivanta.com` resolve to
`ns1.vercel-dns.com` / `ns2.vercel-dns.com`, so DNS is managed by Vercel. The two buckets are
one per product, so no bucket is shared and the independent data boundary holds.

One boundary question for the owner: the buckets carry a `-production` suffix while the
Vercel projects carry both production and preview targets. If a preview deployment writes to
the same bucket, preview data lands in the production bucket. That cannot be resolved by
configuration alone because the bucket name is a value.

### UptimeRobot — verified, four monitors, all up

| ID        | Name               | URL                         | Interval | Status | HTTP probe | Vercel project    |
| --------- | ------------------ | --------------------------- | -------- | ------ | ---------- | ----------------- |
| 805104796 | QUALIVANTA System  | https://app.qualivanta.tech | 300s     | up     | 302        | qualivanta-system |
| 805104865 | QUALIVANTA Website | https://www.qualivanta.tech | 300s     | up     | 200        | qualivanta-site   |
| 805104633 | REGIVANTA System   | https://app.regivanta.com   | 300s     | up     | 200        | regivanta-system  |
| 805104775 | REGIVANTA Website  | https://www.regivanta.com   | 300s     | up     | 200        | regivanta-website |

All four monitors map one-to-one onto the four product Vercel projects and all four targets
respond. The three FSTS hubs are **not** monitored — that is a genuine owner action, because
monitoring them needs production hostnames that are not yet approved for activation.

`QUALIVANTA_UPTIMEROBOT_MONITOR_IDS` is stored as an encrypted Vercel variable and returns an
opaque blob even with `decrypt=true`, and `UPTIMEROBOT_API_KEY` is `sensitive` and returns an
empty value. The monitor list above is therefore the authoritative record; whether the
encrypted variable matches it can only be confirmed in the Vercel dashboard.

### Sentry — still unverified

The supplied OAuth client secret returns 401 on `/api/0/` and `/api/0/organizations/` when
presented as a bearer token. A Sentry OAuth client secret only authenticates as part of the
authorization-code flow and needs the paired client ID plus a registered redirect URI. Sentry
therefore remains blocked: an organisation auth token, or the client ID for the OAuth flow,
is required. `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN` and `NEXT_PUBLIC_SENTRY_DSN`
are already set on both product Vercel projects.

### New findings

**FIND-009-A05 — Cloudflare inventory.** Two R2 buckets, both empty, no other Cloudflare
resources. Configuration is complete; no change needed.

**FIND-009-A06 — Cloudflare verify code 1000.** Expected for an account-scoped token, not a
dead credential.

**FIND-009-A07 — Sentry client secret unusable standalone.** Recorded above.

**FIND-009-A08 — stray domain on regivanta-system.** The `regivanta-system` Vercel project
carries a second verified domain, `thefsts-fsts-company-command-center.vercel.app`, alongside
`app.regivanta.com`. A company command-centre hostname pointing at the REGIVANTA system
project crosses the product boundary and should be removed or reassigned unless it is
intentional. Flagged for owner decision.

**FIND-009-A09 — encrypted variables unreadable.** Recorded above.
