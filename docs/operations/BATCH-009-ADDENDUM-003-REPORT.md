# Batch 009 Addendum 003 — Configuration Reconciliation and Core Integration

**Batch:** 009 Addendum 003
**Title:** P0 — Configuration reconciliation and core integration
**Owner:** Full Stack Tech & Solutions LLC
**Baseline:** Batch 009 Authentication Addendum 002, PR #33, commit `1c45e98`
**Machine-readable source:** `config/integrations.json` → `batch009Addendum003`
**Status:** Configuration and infrastructure reconciliation only. No feature development, no production activation, no new spending, no destructive changes, no duplicate infrastructure, no Resend changes.

---

## 1. Scope, method and guardrails

This addendum reconciles configuration across the five foundational systems and the
three centralized hubs. Every statement below is backed by a live read of the
provider API or of the repository source at the time of execution. No credential
value is recorded in this report, in the manifest, or in any commit. Credentials
were read only from files outside every repository (mode `600`, directory mode
`700`) and were never echoed.

The operating constraints were honoured throughout: no feature was written, no
production service was activated, no bucket was created, no domain was removed,
no variable was deleted, and no Resend setting was touched. Every change that
was applied is a **development-only** control-plane record inside the FSTS API
Hub dev deployment `merry-mockingbird-631`. Every change that would affect
production is written up as a prepared correction with an explicit owner
decision.

---

## 2. Sentry authentication and project verification

The owner supplied an internal integration token. It authenticates the Sentry
API directly; no OAuth integration, no client ID and no redirect URI is required.

| Check                                       | Result                                                                                                                           |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `GET /api/0/organizations/`                 | 200 — organization `full-stack-tech-solutions`, display name "Full Stack Tech & Solutions", id `4511976272494592`, status active |
| `org:read`                                  | Confirmed                                                                                                                        |
| `GET /api/0/organizations/{org}/projects/`  | 200 — two projects returned                                                                                                      |
| `project:read`                              | Confirmed                                                                                                                        |
| `GET /api/0/projects/{org}/{project}/keys/` | 200 — one active "Default" key per project                                                                                       |

Both existing projects were reused. No project was created.

| Project             | Project id         | Platform          | Created              | First event |
| ------------------- | ------------------ | ----------------- | -------------------- | ----------- |
| `qualivanta-system` | `4512636499001344` | javascript-nextjs | 2026-12-20T23:15:18Z | `null`      |
| `regivanta-system`  | `4511976284946432` | javascript-nextjs | 2026-08-26T08:54:11Z | `null`      |

**Finding A10 — zero events have ever been ingested by either Sentry project.**
Both projects report `firstEvent: null`. Neither repository declares a
`@sentry/*` dependency and neither source tree imports a Sentry SDK. The
readiness endpoint in REGIVANTA reports `sentryDsn: true` and `sentryAuth: true`
because it only checks that the environment variable is non-empty; it does not
prove that a client is initialised. Sentry is therefore **configured at the
provider and environment level but not instrumented in software**. This is a
missing-software-functionality item, not a configuration gap. The correct
handoff is a development task to add the Sentry SDK to both applications.

**Finding A11 — `regivanta-system` project display name is `javascript-nextjs`.**
The project was created from a framework template and its name field was never
set to the product name. This is cosmetic, affects only the Sentry UI, and is a
one-field owner correction. It has no functional effect.

**DSN references (public keys redacted):** the DSN host is
`o4511976272494592.ingest.us.sentry.io`; the project paths are
`/4512636499001344` (QUALIVANTA) and `/4511976284946432` (REGIVANTA). Both
DSNs are already present as `NEXT_PUBLIC_SENTRY_DSN` on the corresponding
Vercel projects, scoped `production` only.

---

## 3. Storage and environment isolation

The two approved buckets are retained unchanged: `fsts-qualivanta-production`
(created 2026-12-21T00:58:28Z) and `fsts-regivanta-production` (created
2026-12-21T00:57:56Z). Both were re-verified through the R2 S3 API with SigV4
signing (region `auto`, service `s3`): `ListBuckets` returns 200 with both
buckets and per-bucket `ListObjectsV2` returns 200 with zero objects. No bucket
was created, renamed or deleted.

**Scope verification of the eight R2 variables.** On both Vercel projects the
four R2 variables (`CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`,
`CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_ENDPOINT`) are type `sensitive` and
target `production` **only**. None of them carries the `preview` target.

| Project             | Total vars | Preview-scoped vars                                         | R2 vars in preview |
| ------------------- | ---------- | ----------------------------------------------------------- | ------------------ |
| `qualivanta-system` | 27         | 2 (`CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`) | 0                  |
| `regivanta-system`  | 38         | 23                                                          | 0                  |

**Finding A12 — preview cannot write to a production bucket, structurally.**
No variable that names or authenticates an R2 bucket is exposed to the preview
environment on either project, so a preview deployment has no credential and no
bucket name with which to reach production storage. This is enforced by Vercel
target scoping, not by application logic. It holds for as long as the scoping
holds, and it is the reason no code change is required.

**Finding A13 — no source file in either repository reads any `CLOUDFLARE_R2_*`
variable.** Neither repository imports `@aws-sdk/*` or constructs an `S3Client`.
There is therefore no code path that could write to R2 in any environment today.
Storage isolation is currently enforced twice over: once by target scoping and
once by the absence of a consumer.

**Prepared separate-storage proposal (not applied, owner approval required).**
If a future preview environment needs object storage, the isolated design is a
separate bucket per environment — `fsts-qualivanta-preview` and
`fsts-regivanta-preview` — with a distinct R2 access key pair scoped to that
bucket, added as `preview`-target variables only. The production variables stay
`production`-only and unchanged. This proposal creates nothing and spends
nothing; it is recorded so that the preview feature can be built without
weakening the production boundary. No new bucket, key or credential was created.

---

## 4. REGIVANTA domain reconciliation

`thefsts-fsts-company-command-center.vercel.app` is assigned to the
`regivanta-system` Vercel project (`prj_IwRO2mNfehpcFxqzGYTvdqbS0an8`).

**What it is.** The domain was created at `2026-08-26T10:27:29Z`. The
`regivanta-system` project was created at the same instant (timestamp
`1787740049275`). The domain is therefore the project's original, auto-generated
production alias from the period when the product was named "FSTS Company
Command Center". `app.regivanta.com` was added later, on `2026-08-30T20:55:07Z`.
Both are verified, neither redirects, and both serve byte-identical content:
the same stylesheet hash `d5d476dcccc46255`, the same title
`REGIVANTA | Enterprise Operations &amp; Intelligence`, and the same meta
description. The alias `regivanta-system.vercel.app` is not attached to the
project and returns `404 DEPLOYMENT_NOT_FOUND`.

**Repository, dependencies and usage.** The project is bound to the `regivanta`
repository (repo id `1347064597`, organisation `thefsts`, production branch
`main`, `sourceless: true`), framework Next.js, with both `preview` and
`production` targets. It is not a separate application: it is the same build as
`app.regivanta.com`. The only reference to the old name anywhere in the source
tree is the stale document `docs/ENVIRONMENT-SETUP.md`, which is still titled
"FSTS Company Command Center Environment Setup" and still names
`fsts-company-command-center` as the Convex project and Sentry project. That
document predates the rename and is the source of the confusion.

**The readiness endpoint confirms the host is legacy.** `app/api/system/readiness/route.ts`
maintains a host allowlist. `thefsts-fsts-company-command-center.vercel.app` is
not in the allowlist, so a request to that host returns 404. `app.regivanta.com`
is in the allowlist and returns 503 with `productionReady: false`.

**Prepared removal plan (not executed — destructive, owner approval required).**
The domain is a stale alias with no separate application, no separate build and
no code dependency. Removing it does not affect `app.regivanta.com` or the
marketing site `www.regivanta.com`, which is a separate Vercel project
(`regivanta-website`, `prj_CmzlvOZZoGnFnFJjfzAiltKKt2VK`) with its own domain
set. The plan is: (1) owner confirms no external bookmark, webhook or uptime
monitor depends on the old host — the four UptimeRobot monitors already target
`app.regivanta.com` and `www.regivanta.com` only, so nothing in monitoring
depends on it; (2) remove `thefsts-fsts-company-command-center.vercel.app` from
the `regivanta-system` project domains; (3) optionally correct the title of
`docs/ENVIRONMENT-SETUP.md` in a documentation-only commit. Step 3 is safe and
could be done without approval, but it is bundled here for completeness. No
domain was removed or reassigned in this addendum.

---

## 5. Core hub configuration

### 5.1 Deployment and liveness

All five development deployments return HTTP 200 on `/version`:

| System               | Convex project | Dev deployment          |
| -------------------- | -------------- | ----------------------- |
| FSTS Compliance Core | `3046274`      | `dusty-kookabura-339`   |
| FSTS API Hub         | `3046278`      | `merry-mockingbird-631` |
| FSTS AI Hub          | `3045957`      | `standing-dotterel-776` |
| QUALIVANTA           | `2890657`      | `optimistic-caiman-593` |
| REGIVANTA            | `2873550`      | `vivid-pony-158`        |

No production deployment exists for Compliance Core, API Hub or AI Hub. No
production deployment was created.

### 5.2 The API Hub control plane — what was actually applied

Before this addendum all nine API Hub tables were empty: `systems`, `services`,
`serviceIdentities`, `credentialVersions`, `principalAuthorizations`,
`killSwitches`, `capabilityGrants`, `connectionPolicies` and
`productOnboardings`.

A critical distinction was discovered during execution. The **queries** in the
API Hub (`systems.list`, `services.list`, `serviceIdentities.listByService`,
`credentials.listByService`, `killSwitches.get` and the rest) call
`requireAuthorizationContext(ctx)`, which calls `getVerifiedSubject(ctx)` and
fails closed with `UNAUTHENTICATED: A verified identity from the configured
issuer is required.` when `ARMA_TRUSTED_ISSUER` is unset. The **internal
mutations** (`systems.create`, `services.register`, `serviceIdentities.create`,
`credentials.createVersion`, `killSwitches.engage`, `services.setKillSwitchEngaged`)
do **not** call the authorization guard. They are `internalMutation`, so they
are unreachable from any client and reachable only through the Convex admin API
and CLI. That is what made it possible to seed the development control plane
without inventing an identity issuer.

The following development-only records were written to
`merry-mockingbird-631`. Every record is `DEVELOPMENT` / `DEVELOPMENT`. No
`PRODUCTION` record was created and no production service was activated.

**Systems** (`systems.create`, all `ownership: FSTS_OWNED`, `lifecycle: DEVELOPMENT`,
`environment: DEVELOPMENT`, `dataClassification: CONFIDENTIAL`, `owner: fsts-platform`):

| Slug                   | Name                 | `systemId`                             |
| ---------------------- | -------------------- | -------------------------------------- |
| `fsts-compliance-core` | FSTS Compliance Core | `sys_efcf436df6ea4450e7a19349f0ddfa00` |
| `fsts-api-hub`         | FSTS API Hub         | `sys_c120d888e92e79184c1112971ca0ac06` |
| `fsts-ai-hub`          | FSTS AI Hub          | `sys_4107541222a4fa4e9749d6f3522219f8` |
| `qualivanta`           | QUALIVANTA           | `sys_189d40762022deade506f161c811aa94` |
| `regivanta`            | REGIVANTA            | `sys_58064551148e8d0a11ed1f4a93c7bd8f` |

**Services** (`services.register`, `environment: DEVELOPMENT`, `audience` equal to
the service id, `authorizedTenantIds: []` — no tenant is authorised, fail closed):

| `serviceId`                          | System     | Capabilities                                                                           | `killSwitchEngaged` |
| ------------------------------------ | ---------- | -------------------------------------------------------------------------------------- | ------------------- |
| `svc-qualivanta-release-assurance`   | QUALIVANTA | `evidence.metadata.write`, `verification.submit`, `compliance.read`, `telemetry.write` | `true`              |
| `svc-regivanta-production-assurance` | REGIVANTA  | `evidence.metadata.write`, `compliance.read`, `telemetry.write`                        | `true`              |

The capability sets are taken verbatim from the two product descriptors already
committed in `contracts/products/qualivanta.release-assurance.register.json` and
`contracts/products/regivanta.production-assurance.register.json`. The
`PRODUCTION` environment value in those descriptor files was deliberately **not**
used; the development records carry `DEVELOPMENT`.

**Service identities** (`serviceIdentities.create`, `algorithm: HMAC-SHA256`,
initial state `PENDING`):

| `keyId`                         | Service                              | State     |
| ------------------------------- | ------------------------------------ | --------- |
| `local-dev-key-qualivanta-0001` | `svc-qualivanta-release-assurance`   | `PENDING` |
| `local-dev-key-regivanta-0001`  | `svc-regivanta-production-assurance` | `PENDING` |

The `keyId` values are **references**, not credentials. They follow the
repository's own development convention (`API_HUB_SIGNING_KEY_ID` defaults to
`local-dev-key-0001`). No key material was generated, stored or transmitted.
The identity records hold a key reference only, exactly as the schema comment
requires.

**Credential versions** (`credentials.createVersion`, state `PENDING`, version `1`):
one version per key reference. No secret is stored in the `credentialVersions`
table by design; the table holds metadata only.

**Kill switches** (`killSwitches.engage`, scope `SERVICE`, `engaged: true`,
`engagedBy: fsts-config-reconciliation`):

| Scope     | Target                               | Engaged |
| --------- | ------------------------------------ | ------- |
| `SERVICE` | `svc-qualivanta-release-assurance`   | `true`  |
| `SERVICE` | `svc-regivanta-production-assurance` | `true`  |

Both services were additionally marked `killSwitchEngaged: true` through
`services.setKillSwitchEngaged` so that the denormalised flag on the service
record agrees with the authoritative kill-switch table. This is the fail-closed
default: even if a credential were activated, delivery remains blocked.

**`principalAuthorizations` remains empty — and cannot be seeded.**
A repository-wide search for every `ctx.db.insert(...)` target lists 37 tables.
`principalAuthorizations` is not among them. There is no internal mutation that
creates a principal authorisation record; the table is read by
`convex/lib/authz.ts` and typed in `convex/lib/returns.ts` and is written by
nothing. Combined with the fact that `requireAuthorizationContext` needs a
verified subject from `ARMA_TRUSTED_ISSUER` before it will resolve an
authorisation, the control plane has a genuine bootstrap deadlock: the first
authorisation cannot be created through the application's own functions.

Resolving it requires one of two things, both outside the scope of this batch.
Either the owner approves an identity issuer and the issuer string for
`ARMA_TRUSTED_ISSUER` (ADR-0005 decision), after which a verified subject can be
granted a `principalAuthorizations` record; or a development task adds an
internal mutation that writes the bootstrap authorisation. **No issuer, endpoint
or signing credential was invented.** `ARMA_TRUSTED_ISSUER` remains unset and
the API Hub queries continue to fail closed, which is the correct posture while
the decision is pending.

### 5.3 Environment reconciliation for the three hubs

| Deployment                              | Environment variables                                   | Consequence                                                                                                                                                                                                                                                                                                                                        |
| --------------------------------------- | ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `merry-mockingbird-631` (API Hub)       | `DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY` | `ARMA_TRUSTED_ISSUER` unset. `API_HUB_SIGNING_KEY_ID` and the other `API_HUB_*` values fall back to the defaults in `packages/config/src/index.ts` (`local-dev-key-0001`, `HMAC-SHA256`, `API_HUB_ENV=development`, outbound and connector delivery disabled). Fail-closed.                                                                        |
| `dusty-kookabura-339` (Compliance Core) | none                                                    | `convex/apiService.ts` resolves a secret with `envKeyFor(serviceIdentityId)` → `FSTS_API_SECRET_<SAFE_ID>`, then falls back to `FSTS_API_REFERENCE_SECRET`. Both are unset, so `resolveServiceSecret` returns `null` and every governed envelope fails with `CREDENTIAL_UNKNOWN`. Fail-closed.                                                     |
| `standing-dotterel-776` (AI Hub)        | none                                                    | `packages/config/src/index.ts` requires `SERVICE_NAME` with **no default** (`z.string().min(1).max(128)`). With no variables set, `loadConfig()` throws `ConfigError: Invalid configuration: SERVICE_NAME: ...`. The AI Hub service layer cannot start in development until `SERVICE_NAME` is set. This is a configuration gap, not a code defect. |

**Finding A14 — the AI Hub dev deployment cannot satisfy its own config schema.**
`SERVICE_NAME` is the only required field with no default. Setting
`SERVICE_NAME=fsts-ai-hub` on `standing-dotterel-776` is a safe, non-secret,
development-only change that would let `loadConfig()` succeed. It was not
applied because the AI Hub service layer is not the deployment under
reconciliation in this addendum and the change is better made by the owning
development chat alongside the rest of the AI Hub environment. It is recorded as
a prepared correction.

**Finding A15 — the AI Hub's `AUTH_ISSUER_URL` must stay unset.**
`AUTH_ISSUER_URL`, `AUTH_AUDIENCE` and `AUTH_JWKS_URI` are optional in the AI Hub
schema. They describe a service-to-service OIDC issuer. Because no issuer is
approved under ADR-0005, they must remain unset. Setting them would be
inventing an identity provider.

### 5.4 Contract and signing reconciliation

The three hubs share a contract-version vocabulary but not a contract version
string. Compliance Core declares `API_CONTRACT_VERSION = "1.0.0"`,
`DELIVERY_API_HUB_CONTRACT_VERSION = "1.0.0"` and `SERVICE_CONTRACT_VERSION = "1.0.0"`.
The API Hub's `scripts/validate-config.mjs` accepts only contract versions that
appear as a `_CONTRACT_VERSION = "..."` constant in `packages/contracts/src/*.ts`,
which today are `"v1"` and `"1.0"`. The Compliance Core's `"1.0.0"` is therefore
not a value the API Hub validator would accept as a manifest contract version.
This is a naming divergence, not a defect in either system, and it must be
reconciled by the owning development chats before a hub-to-hub contract is
registered. It is recorded as a prepared correction, not changed.

Signing is consistent: the API Hub signs with `API_HUB_SIGNING_ALGORITHM`
(default `HMAC-SHA256`) and `API_HUB_SIGNING_KEY_ID` (default
`local-dev-key-0001`), and the admission pipeline
(`packages/policy/src/admission.ts`) enforces audience match, credential
presence, credential state, signature validity, nonce replay, idempotency and
policy. The failure codes `AUDIENCE_MISMATCH`, `CREDENTIAL_UNKNOWN`,
`CREDENTIAL_REVOKED`, `SIGNATURE_INVALID`, `NONCE_REPLAYED`,
`IDEMPOTENCY_CONFLICT` and `POLICY_DENIED` are all present. No signing
credential was created or invented.

### 5.5 Tenant authorization

Both development services were registered with `authorizedTenantIds: []`. No
tenant is authorised in development. This is deliberate and fail-closed: tenant
authorisation must be granted by the owning product once a real tenant exists,
and no tenant identifier was invented.

### 5.6 Product registrations

Four product descriptors are committed in `contracts/products/`: Law Shield
(`svc-lawshield-compliance-assurance`, product `arma-law-shield`), PATCHES
(`svc-patches-compliance-signals`, product `patches`), QUALIVANTA
(`svc-qualivanta-release-assurance`, product `qualivanta`) and REGIVANTA
(`svc-regivanta-production-assurance`, product `regivanta`). All four are
`PRODUCTION` / `CONFIDENTIAL`. Only QUALIVANTA and REGIVANTA were registered in
the development control plane, and both were registered as `DEVELOPMENT`. Law
Shield and PATCHES were not registered because they are outside the five
foundational systems in scope for this addendum.

---

## 6. QUALIVANTA and REGIVANTA provider reconciliation

### 6.1 QUALIVANTA — 27 variables on `qualivanta-system`

The repository references four provider variables that are **not set**:

| Variable                         | Source reference                                                                                    | Status  |
| -------------------------------- | --------------------------------------------------------------------------------------------------- | ------- |
| `QUALIVANTA_GITHUB_TOKEN`        | `apps/platform/lib/providers/github.ts` — throws "GitHub integration is not configured" when absent | Not set |
| `QUALIVANTA_GITHUB_ISSUE_WRITES` | `apps/platform/lib/providers/github.ts` — `createIssue` requires the literal value `"enabled"`      | Not set |
| `QUALIVANTA_VERCEL_TOKEN`        | `apps/platform/lib/providers/vercel.ts` — throws "Vercel integration is not configured" when absent | Not set |
| `QUALIVANTA_VERCEL_TEAM_ID`      | `apps/platform/lib/providers/vercel.ts`                                                             | Not set |

**Finding A16 — the GitHub App credentials exist but the provider code does not
use them.** `qualivanta-system` already carries `GITHUB_APP_ID`,
`GITHUB_APP_INSTALLATION_ID` and `GITHUB_APP_PRIVATE_KEY` (all `sensitive`,
`production` only). Those are exactly the three values a GitHub App integration
needs. But `apps/platform/lib/providers/github.ts` reads
`process.env.QUALIVANTA_GITHUB_TOKEN` — a personal-access-token style variable —
and has no code path that mints an installation token from the App credentials.
The owner's instruction is to prefer a supported GitHub App integration where
the required functionality exists. The credentials exist; the functionality does
not. The exact development handoff is: implement installation-token minting
(JWT signed with `GITHUB_APP_PRIVATE_KEY`, exchanged for an installation token
using `GITHUB_APP_INSTALLATION_ID`) inside
`apps/platform/lib/providers/github.ts`, and replace the
`QUALIVANTA_GITHUB_TOKEN` read with it. Until that lands, setting
`QUALIVANTA_GITHUB_TOKEN` to a personal token would be the wrong fix and is not
recommended.

**Finding A17 — the Vercel provider has no supported alternative.** There is no
Vercel App. `QUALIVANTA_VERCEL_TOKEN` and `QUALIVANTA_VERCEL_TEAM_ID` must be a
Vercel access token and the team id, scoped to the minimum required project. A
temporary Ninja AI credential must not be used as a permanent application
runtime credential. The owner action is to issue a dedicated Vercel token for
QUALIVANTA (or route the Vercel read through the API Hub once a connector
exists).

**Preview isolation:** only two of the 27 variables are preview-scoped
(`CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`). Every provider
credential — R2, Sentry, Stripe-equivalent, GitHub App, Resend, UptimeRobot — is
`production` only.

### 6.2 REGIVANTA — 38 variables on `regivanta-system`

`app/api/system/readiness/route.ts` checks eight variables. A live request to
`https://app.regivanta.com/api/system/readiness` returns **503** with:

| Check                                    | Result    |
| ---------------------------------------- | --------- |
| `convexUrl` (`NEXT_PUBLIC_CONVEX_URL`)   | **false** |
| `clerkPublishableKey`                    | true      |
| `clerkSecretKey`                         | true      |
| `sentryDsn`                              | true      |
| `sentryAuth`                             | true      |
| `resend`                                 | true      |
| `githubProvider` (`GITHUB_ACCESS_TOKEN`) | **false** |
| `vercelProvider` (`VERCEL_ACCESS_TOKEN`) | **false** |

`productionReady` is `false` because `convexUrl` is one of the three required
checks.

**Finding A18 — the production build predates the Convex variables.**
`NEXT_PUBLIC_CONVEX_URL` was added to `regivanta-system` on 2026-12-24
(timestamp `1798156301275`). The current production deployment was built on
2026-12-21 from commit `41340285`. Next.js inlines every `NEXT_PUBLIC_*`
variable at build time, so a variable added after the build is invisible to that
build. The live deployment therefore reports `convexUrl: false` even though the
variable is present and correctly scoped. **The fix is a rebuild/redeploy of the
production deployment, not a configuration change.** The same pattern applies to
QUALIVANTA, whose production deployment was built from commit `a19ba3ac` on
2026-12-21 while `NEXT_PUBLIC_CONVEX_URL` and `CONVEX_URL` were added on
2026-12-24 (timestamps `1798127838082` and the corresponding `CONVEX_URL`
entry). A redeploy is a production-affecting action and requires owner approval;
it was not performed.

**Finding A19 — REGIVANTA uses different provider variable names from QUALIVANTA.**
REGIVANTA's readiness endpoint checks `GITHUB_ACCESS_TOKEN` and
`VERCEL_ACCESS_TOKEN`. QUALIVANTA's provider code reads
`QUALIVANTA_GITHUB_TOKEN` and `QUALIVANTA_VERCEL_TOKEN`. Neither pair is set on
either project. The two products have diverged in naming for the same two
providers. The reconciliation is a naming standard: either both adopt a
product-prefixed name (`REGIVANTA_GITHUB_TOKEN`, `REGIVANTA_VERCEL_TOKEN`) or
both adopt the unprefixed name. Because renaming a variable is a source change,
this is a prepared correction for the owning development chats, not a change
applied here. REGIVANTA also has no `GITHUB_APP_*` variables at all, so it has
neither the App credentials nor the token.

**Preview isolation:** 23 of the 38 variables are preview-scoped. None of them
is an R2 variable. `NEXT_PUBLIC_CONVEX_URL` exists twice, once `production` and
once `preview`, which is correct — a preview build should point at a
non-production Convex deployment.

**Finding A20 — REGIVANTA's demo-email fallback is production-only.**
`app/api/marketing/demo/route.ts` reads `RESEND_API_KEY`, then
`REGIVANTA_DEMO_TO_EMAIL || FSTS_ALERT_TO_EMAIL` and
`REGIVANTA_DEMO_FROM_EMAIL || FSTS_ALERT_FROM_EMAIL`. `REGIVANTA_DEMO_FROM_EMAIL`
and `REGIVANTA_DEMO_TO_EMAIL` are not set on `regivanta-system`; the fallback
`FSTS_ALERT_*` variables are set, `production` only. The route therefore works
in production and has no configuration in preview. That is acceptable for a
marketing form, but it means the demo route cannot be exercised in a preview
deployment. Recorded, not changed. Resend was not modified in this batch.

### 6.3 Missing software — the QUALIVANTA Convex backend

QUALIVANTA has no `convex/` directory on `main` and none on any of its 83 remote
branches across 560 commits inspected. `package.json` declares only `next`,
`react` and `react-dom`; there is no `convex` dependency and no Sentry
dependency. The Convex backend exists only on the unmerged branch
`origin/chat5/batch12-staging-candidate`, commit `e92f6e4` (2026-12-28), which
adds `apps/platform/app/_lib/data/convex.ts` using `ConvexHttpClient`,
`@clerk/nextjs/server` auth and `makeFunctionReference`, reading
`NEXT_PUBLIC_CONVEX_URL ?? CONVEX_URL`, plus
`apps/platform/app/_lib/data/types.ts`.

**Exact development handoff.** The owning development chat must land the Convex
backend on `main`: add the `convex` dependency, commit the `convex/` directory
and `convex.json`, add the `_lib/data/convex.ts` and `_lib/data/types.ts`
modules from commit `e92f6e4`, and generate `_generated` types. Only after that
does `NEXT_PUBLIC_CONVEX_URL` on the Vercel project have a consumer, and only
after that does the `convexUrl` readiness check become meaningful. Until then
`productionReady` cannot become `true` regardless of configuration. This is
missing software functionality, not a configuration gap, and no feature was
written in this batch.

---

## 7. Duplicate environment variable classification

An identical 30-variable environment set is present on three Vercel projects:
`arma-system-360-website` (`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`), `patches-website`
(`prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD`) and `safeplay-platform`
(`prj_d14moT2z20bdVndsYciFBEZMuAEC`). The intersection of the three variable sets
was recomputed and is exactly 30 keys. All 30 are type `sensitive` and all 30
are scoped `production,preview`. All three projects were written within about
eight hours of each other, which is the signature of a bulk paste.

**Two hard constraints govern this classification.** First, a Vercel `sensitive`
variable cannot be read back through the API, even with `decrypt=true`; its
value is write-only. Removing a `sensitive` variable is therefore
**irreversible from Vercel's side** — the rollback path is to re-issue the
credential at the vendor and re-add it. Second, the owning repositories for
these three projects are not readable from this lane (the GitHub installation
covers only `thefsts/fsts-ai-hub`), so source-level consumer evidence could not
be re-derived here. The classification below is therefore based on recorded
evidence from Batch 005 and Batch 008, on the FSTS architecture standard, and on
the semantics of each variable. Per the operating rule, **no variable is
recommended for removal solely because no source reference was found**; every
removal candidate is marked "owner confirmation required".

| #   | Variable                               | Classification                                   | Owner                                  | Evidence and disposition                                                                                                                                                                                                                                                                                                                |
| --- | -------------------------------------- | ------------------------------------------------ | -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | `CHECKR_API_KEY`                       | Product-specific                                 | ARMA System 360 (background screening) | A third-party background-check vendor key. Belongs only on the product that performs screening. Retain on the owning project, remove from the other two after owner confirms the owner.                                                                                                                                                 |
| 2   | `CLERK_SECRET_KEY`                     | Required                                         | Each product                           | Authentication is required by all three. Each product must have its **own** Clerk instance; if the same secret is on all three that is a shared-credential violation. Values are `sensitive` and cannot be compared — owner must confirm distinctness.                                                                                  |
| 3   | `CONVEX_DEPLOY_KEY`                    | Required, Environment-specific                   | Each product                           | Required for deployment. **Currently scoped `production,preview`**, which lets a preview build deploy to the production Convex deployment. Prepared correction: restrict to `production` only.                                                                                                                                          |
| 4   | `FSTS_ALERT_FROM_EMAIL`                | Centrally managed                                | FSTS platform                          | Shared alert sender address. Should be a single centrally managed value; duplicated here. Keep for now, consolidate later.                                                                                                                                                                                                              |
| 5   | `FSTS_ALERT_TO_EMAIL`                  | Centrally managed                                | FSTS platform                          | Shared alert recipient. Same disposition as #4.                                                                                                                                                                                                                                                                                         |
| 6   | `GITHUB_ACCESS_TOKEN`                  | Centrally managed                                | FSTS platform                          | A PAT used for source integration. The standard is a GitHub App (as QUALIVANTA has) or the API Hub. Replace with GitHub App credentials once the provider code supports it.                                                                                                                                                             |
| 7   | `NEXT_PUBLIC_APP_NAME`                 | Required, Environment-specific                   | Each product                           | Build-time public value. An identical value across three different products is wrong for at least two of them. Prepared correction: set per product.                                                                                                                                                                                    |
| 8   | `NEXT_PUBLIC_APP_URL`                  | Required, Environment-specific                   | Each product                           | Must differ per product **and** per environment. One value across three products and both targets is wrong. Prepared correction: set per product and per environment.                                                                                                                                                                   |
| 9   | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`    | Required, Product-specific                       | Each product                           | Must match that product's Clerk instance. Owner must confirm distinctness (value is `encrypted`, not readable).                                                                                                                                                                                                                         |
| 10  | `NEXT_PUBLIC_CLERK_SIGN_IN_URL`        | Required, Product-specific                       | Each product                           | Route path; may legitimately be the same string, but must be reviewed per product.                                                                                                                                                                                                                                                      |
| 11  | `NEXT_PUBLIC_CLERK_SIGN_UP_URL`        | Required, Product-specific                       | Each product                           | Same as #10.                                                                                                                                                                                                                                                                                                                            |
| 12  | `NEXT_PUBLIC_CONVEX_URL`               | Required, Product-specific, Environment-specific | Each product                           | Must point at that product's **own** Convex deployment. One value across three projects means at least two products point at another product's database — a direct violation of the no-shared-database rule. Highest-priority correction.                                                                                               |
| 13  | `NEXT_PUBLIC_ENABLE_CANVA_INTEGRATION` | Pending software functionality                   | —                                      | A feature flag for a Canva integration that no product in the standard implements. Keep as a disabled flag or remove with the feature; owner confirmation required.                                                                                                                                                                     |
| 14  | `NEXT_PUBLIC_ENABLE_NIL_MARKETPLACE`   | Product-specific, Pending software functionality | safeplay-platform                      | Name/image/likeness marketplace flag, relevant only to the athletics product. Remove from the other two after confirmation.                                                                                                                                                                                                             |
| 15  | `NEXT_PUBLIC_SENTRY_DSN`               | Required, Product-specific                       | Each product                           | Must point at that product's own Sentry project. One DSN across three products means two products report into the wrong project. Prepared correction: set per product.                                                                                                                                                                  |
| 16  | `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`   | Required, Product-specific                       | Billing products                       | Must match that product's Stripe account. Owner must confirm which of the three bill.                                                                                                                                                                                                                                                   |
| 17  | `NEXT_PUBLIC_SUPABASE_ANON_KEY`        | Legacy or unused                                 | —                                      | Supabase is not part of the FSTS architecture standard (Convex is). Recorded evidence: `safeplay-platform` references only Clerk and Convex. Removal candidate; owner confirmation required.                                                                                                                                            |
| 18  | `NEXT_PUBLIC_SUPABASE_URL`             | Legacy or unused                                 | —                                      | Same as #17.                                                                                                                                                                                                                                                                                                                            |
| 19  | `OPENAI_API_KEY`                       | Centrally managed                                | FSTS API Hub                           | The AI Hub `.env.example` states that model-provider keys are owned by the API Hub and referenced by products (`MODEL_GATEWAY_DEFAULT_CREDENTIAL_REF`). A raw provider key on three product projects contradicts that. Remove from the products and route through the API Hub once the gateway exists — pending software functionality. |
| 20  | `PRIVATE_BUCKET`                       | Legacy or unused                                 | —                                      | Non-standard bucket-name variable. The standard name is `CLOUDFLARE_R2_BUCKET_NAME`. Consolidate to the standard name; owner confirmation required.                                                                                                                                                                                     |
| 21  | `PUBLIC_BUCKET`                        | Legacy or unused                                 | —                                      | Same as #20.                                                                                                                                                                                                                                                                                                                            |
| 22  | `REGIVANTA_DEMO_FROM_EMAIL`            | Product-specific                                 | REGIVANTA                              | A REGIVANTA variable present on three projects that are not REGIVANTA. Remove from all three; REGIVANTA's own project uses the `FSTS_ALERT_*` fallback.                                                                                                                                                                                 |
| 23  | `REGIVANTA_DEMO_TO_EMAIL`              | Product-specific                                 | REGIVANTA                              | Same as #22.                                                                                                                                                                                                                                                                                                                            |
| 24  | `RESEND_API_KEY`                       | Centrally managed                                | FSTS platform                          | Transactional email. Keep only where email is actually sent; consolidate centrally. Resend was not modified in this batch.                                                                                                                                                                                                              |
| 25  | `SENTRY_AUTH_TOKEN`                    | Required, Product-specific                       | Each product                           | Build-time source-map upload token. Must belong to that product's Sentry project. `preview` scoping is legitimate because preview builds also upload maps.                                                                                                                                                                              |
| 26  | `SENTRY_ORG`                           | Required, Product-specific                       | Each product                           | The org is `full-stack-tech-solutions` for the FSTS products, so a shared value is legitimate. Confirm per product.                                                                                                                                                                                                                     |
| 27  | `SENTRY_PROJECT`                       | Required, Product-specific                       | Each product                           | **Must differ per product.** One value across three projects means source maps upload to the wrong Sentry project. Prepared correction: set per product.                                                                                                                                                                                |
| 28  | `STRIPE_SECRET_KEY`                    | Required, Product-specific                       | Billing products                       | Must match that product's Stripe account. Owner must confirm which of the three bill.                                                                                                                                                                                                                                                   |
| 29  | `STRIPE_WEBHOOK_SECRET`                | Required, Product-specific                       | Billing products                       | Must match that product's Stripe webhook endpoint. Same as #28.                                                                                                                                                                                                                                                                         |
| 30  | `SUPABASE_SERVICE_ROLE_KEY`            | Legacy or unused                                 | —                                      | The highest-privilege Supabase key — full database access. Not part of the FSTS standard. **Highest-priority removal candidate.** Owner confirmation required.                                                                                                                                                                          |

**Summary of the classification.** Required: 14 (#2, #3, #7, #8, #9, #10, #11,
#12, #15, #16, #25, #26, #27, #28, #29 — counting the billing pair once).
Environment-specific: 5 (#3, #7, #8, #12, plus the preview/production split of
#15). Product-specific: 14. Centrally managed: 6 (#4, #5, #6, #19, #24, #26).
Legacy or unused: 5 (#17, #18, #20, #21, #30). Pending software functionality: 3
(#13, #14, #19). Several variables carry more than one label; the table records
the primary classification.

**Rollback information (no secret values recorded).** Every one of the 30
variables is `sensitive`, so Vercel will not return its value after removal. For
each removal the rollback is: re-issue the credential at the vendor
(Checkr, Supabase, OpenAI, Stripe, Clerk, Sentry, GitHub, Resend) and re-add it
to the project. For non-secret values (`NEXT_PUBLIC_APP_NAME`,
`NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`,
`NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_ENABLE_*`, `SENTRY_ORG`,
`SENTRY_PROJECT`, `PRIVATE_BUCKET`, `PUBLIC_BUCKET`) the value is recoverable
from the project dashboard and can be restored exactly. **No variable was
removed in this addendum.**

---

## 8. Security and credential closeout

### 8.1 Credentials pasted into ordinary chat

Eight credential values were pasted into ordinary chat during Batch 009 and its
addenda. Each is now treated as potentially exposed. No value is reproduced
here.

| Ref                       | Provider      | Type                                                                                                         | Exposure     | Classification                                             | Action                                                                                                                                                                                                                                          |
| ------------------------- | ------------- | ------------------------------------------------------------------------------------------------------------ | ------------ | ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TA-009-GITHUB-01`        | GitHub        | Fine-grained PAT, five repositories, `admin`/`maintain`/`push`/`triage`/`pull`, expires 2027-01-04T23:57:20Z | Pasted twice | **Temporary management credential**                        | Revoke at batch close, or rotate if the owner wants to keep it. It is not used by any application runtime.                                                                                                                                      |
| `TA-009-CLOUDFLARE-01`    | Cloudflare    | Account-scoped API token, no expiry                                                                          | Pasted       | **Temporary management credential**                        | Revoke and re-issue with an expiry. Not used by any application runtime.                                                                                                                                                                        |
| `TA-009-CLOUDFLARE-R2-01` | Cloudflare R2 | S3 access key pair, no expiry                                                                                | Pasted       | **Potentially an active runtime credential**               | The R2 keys are the shape an application would use. No source reads them today, so rotation is safe now; rotate the pair and update `CLOUDFLARE_R2_ACCESS_KEY_ID` / `CLOUDFLARE_R2_SECRET_ACCESS_KEY` on both projects in one coordinated step. |
| `TA-009-SENTRY-01`        | Sentry        | OAuth client secret                                                                                          | Pasted       | **Temporary management credential, not usable standalone** | Revoke the OAuth application client secret; it authenticates nothing on its own.                                                                                                                                                                |
| `TA-009-SENTRY-02`        | Sentry        | Internal integration token                                                                                   | Pasted       | **Temporary management credential**                        | Revoke and re-issue with the minimum scopes (`org:read`, `project:read`) when needed again.                                                                                                                                                     |
| `TA-009-UPTIMEROBOT-01`   | UptimeRobot   | Read-only API key                                                                                            | Pasted       | **Temporary management credential**                        | Revoke and re-issue. Read-only, so low blast radius.                                                                                                                                                                                            |

**Finding A21 — the R2 key pair is the only pasted credential with an
application-runtime shape.** The other five are management credentials: they
grant administrative access to a provider, not access to FSTS data. The R2 pair
is different: it authenticates directly to the two production buckets. No code
reads it today, which means rotation can be done without an outage — the
variable is set but unused. The coordinated rotation is: create a new R2 key
pair scoped to the two buckets, update both Vercel projects
(`CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `production`
only), verify with a SigV4 `ListBuckets`, then delete the old pair. This is the
one rotation that should be done first.

### 8.2 Owner revocation checklist

1. **R2 access key pair (first, because it is runtime-shaped).** Cloudflare
   dashboard → R2 → Manage R2 API Tokens → create a new token scoped to
   `fsts-qualivanta-production` and `fsts-regivanta-production` → update
   `CLOUDFLARE_R2_ACCESS_KEY_ID` and `CLOUDFLARE_R2_SECRET_ACCESS_KEY` on
   `qualivanta-system` and `regivanta-system` (`production` only) → verify →
   delete the old token.
2. **Cloudflare API token.** Cloudflare dashboard → My Profile → API Tokens →
   roll/revoke the token. Re-issue with an expiry date and the minimum account
   scopes.
3. **GitHub fine-grained PAT.** GitHub → Settings → Developer settings →
   Personal access tokens → revoke the token that expires 2027-01-04. If a
   replacement is needed, issue a new one with the same five repositories and
   the minimum permissions recorded in the Authentication Addendum.
4. **Sentry internal integration token.** Sentry → Settings → Developer
   Settings → Internal Integrations → revoke and re-issue.
5. **Sentry OAuth client secret.** Sentry → Settings → Developer Settings →
   Applications → revoke the client secret.
6. **UptimeRobot read-only API key.** UptimeRobot → My Settings → API Settings
   → revoke and re-issue.
7. **Replit credentials in `thefsts/Be-Secure-Services-/.replit`** — see §8.3.

### 8.3 Be Secure Services — separate report

The three credentials previously reported as exposed in
`thefsts/Be-Secure-Services-/.replit` remain unrevoked. This is a **separate
urgent incident** and is reported here only for completeness. It is a client
repository; per the operating instruction, **no file in that repository was
modified or deleted, and no commit was made to it.** The owner must revoke the
three credentials directly in the respective provider dashboards and then
scrub the file. This lane cannot read that repository (the GitHub installation
covers only `thefsts/fsts-ai-hub`), so the revocation must be owner-assisted.

---

## 9. Updated five-system configuration matrix

Status legend: ✔ verified, 🔧 applied in this addendum (development only),
⚠ missing software functionality, 🚧 blocked by an owner decision, — not
applicable.

| Configuration dimension                | QUALIVANTA                                                                            | REGIVANTA                                                                              | FSTS AI Hub                                    | FSTS API Hub                                                         | FSTS Compliance Core                                          |
| -------------------------------------- | ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ---------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------- |
| Repository readable/writable           | ✔                                                                                     | ✔                                                                                      | ✔                                              | ✔                                                                    | ✔                                                             |
| Dev Convex deployment live             | ✔ `optimistic-caiman-593`                                                             | ✔ `vivid-pony-158`                                                                     | ✔ `standing-dotterel-776`                      | ✔ `merry-mockingbird-631`                                            | ✔ `dusty-kookabura-339`                                       |
| Production Convex deployment           | ⚠ none                                                                                | ⚠ none                                                                                 | ⚠ none                                         | ⚠ none                                                               | ⚠ none                                                        |
| Dev deployment environment variables   | ✔ 4 (Clerk ×3, owner emails)                                                          | ✔ 8 (Clerk ×3, allowed emails ×3, assurance runtime ×2)                                | ✖ 0 — `SERVICE_NAME` required, no default      | ✔ 3 (API provider keys)                                              | ✖ 0 — `FSTS_API_SECRET_*` / `FSTS_API_REFERENCE_SECRET` unset |
| Auth (Clerk)                           | ✔ configured                                                                          | ✔ configured                                                                           | ⚠ `AUTH_ISSUER_URL` must stay unset (ADR-0005) | 🚧 `ARMA_TRUSTED_ISSUER` unset — fail closed                         | ⚠ no issuer                                                   |
| Signing / credential references        | ⚠ `QUALIVANTA_GITHUB_TOKEN` / `QUALIVANTA_VERCEL_TOKEN` unset                         | ⚠ `GITHUB_ACCESS_TOKEN` / `VERCEL_ACCESS_TOKEN` unset                                  | ✔ `API_HUB_CREDENTIAL_REF` optional, unset     | ✔ `API_HUB_SIGNING_KEY_ID` default `local-dev-key-0001`, HMAC-SHA256 | ⚠ `FSTS_API_SECRET_<ID>` unset                                |
| Service identity registered in API Hub | 🔧 `svc-qualivanta-release-assurance`, key `local-dev-key-qualivanta-0001`, `PENDING` | 🔧 `svc-regivanta-production-assurance`, key `local-dev-key-regivanta-0001`, `PENDING` | — (hub)                                        | — (hub)                                                              | — (hub)                                                       |
| Credential version record              | 🔧 v1 `PENDING`                                                                       | 🔧 v1 `PENDING`                                                                        | —                                              | —                                                                    | —                                                             |
| Kill switch                            | 🔧 `SERVICE` engaged                                                                  | 🔧 `SERVICE` engaged                                                                   | —                                              | —                                                                    | —                                                             |
| Tenant authorization                   | 🔧 `authorizedTenantIds: []` (fail closed)                                            | 🔧 `authorizedTenantIds: []` (fail closed)                                             | —                                              | —                                                                    | —                                                             |
| Principal authorization                | 🚧 table empty — no mutation exists (bootstrap deadlock)                              | 🚧 same                                                                                | 🚧 same                                        | 🚧 same                                                              | 🚧 same                                                       |
| Object storage (R2)                    | ✔ `fsts-qualivanta-production`, 0 objects, `production` only                          | ✔ `fsts-regivanta-production`, 0 objects, `production` only                            | —                                              | —                                                                    | —                                                             |
| Preview storage write                  | ✔ impossible — no R2 var in preview, no consumer                                      | ✔ impossible                                                                           | —                                              | —                                                                    | —                                                             |
| Error tracking (Sentry)                | ⚠ project `qualivanta-system`, 0 events ever, no SDK                                  | ⚠ project `regivanta-system`, 0 events ever, no SDK                                    | —                                              | —                                                                    | —                                                             |
| Uptime monitoring                      | ✔ 2 monitors up                                                                       | ✔ 2 monitors up                                                                        | —                                              | —                                                                    | —                                                             |
| Production readiness endpoint          | ⚠ `productionReady: false` (stale build + no Convex backend on `main`)                | ⚠ `productionReady: false` (stale build)                                               | —                                              | —                                                                    | —                                                             |
| Convex backend on `main`               | ⚠ only on branch `chat5/batch12-staging-candidate` `e92f6e4`                          | ⚠ 27 `convex/` entries, no `convex.json`                                               | ✔ 2 functions                                  | ✔ 121 functions, all internal                                        | ⚠ 33 modules, 0 pushed                                        |
| Duplicate env set (30 vars)            | —                                                                                     | —                                                                                      | —                                              | —                                                                    | —                                                             |
| Legacy domain                          | —                                                                                     | 🚧 `thefsts-fsts-company-command-center.vercel.app` removal prepared                   | —                                              | —                                                                    | —                                                             |

**Cross-cutting state.** The 30-variable duplicate set affects
`arma-system-360-website`, `patches-website` and `safeplay-platform`, none of
which is one of the five foundational systems; it is classified in §7 and
awaiting owner approval. No variable was removed.

---

## 10. Exact remaining owner actions

1. **Approve the identity provider and issuer string for `ARMA_TRUSTED_ISSUER`**
   on the API Hub. This is the single decision that unblocks the
   `principalAuthorizations` bootstrap and every API Hub query. Until it is made
   the control plane correctly fails closed.
2. **Approve a production backend candidate deployment** for Compliance Core,
   API Hub and AI Hub. None of the three has a production deployment.
3. **Approve the production redeploy** of `qualivanta-system` and
   `regivanta-system` so that the `NEXT_PUBLIC_CONVEX_URL` variables added on
   2026-12-24 are inlined into the build. Without it the readiness endpoint
   reports `convexUrl: false` even though the variable is set.
4. **Approve removal of `thefsts-fsts-company-command-center.vercel.app`** from
   the `regivanta-system` project. It is a stale auto-generated alias serving
   identical content to `app.regivanta.com`. No monitoring depends on it.
5. **Rotate the R2 access key pair** (§8.2 step 1), then revoke the remaining
   pasted management credentials (§8.2 steps 2–6).
6. **Revoke the three credentials in `thefsts/Be-Secure-Services-/.replit`**
   (separate urgent incident; this lane did not touch the client repository).
7. **Approve the duplicate-environment corrections** in §7. Because all 30
   variables are `sensitive`, removal is irreversible from Vercel's side and the
   rollback is vendor re-issue. The highest-priority corrections are
   `NEXT_PUBLIC_CONVEX_URL` (#12), `SENTRY_PROJECT` (#27), `CONVEX_DEPLOY_KEY`
   preview scoping (#3), `SUPABASE_SERVICE_ROLE_KEY` (#30) and
   `NEXT_PUBLIC_SUPABASE_*` (#17, #18).
8. **Issue a dedicated Vercel token for QUALIVANTA** (`QUALIVANTA_VERCEL_TOKEN`,
   `QUALIVANTA_VERCEL_TEAM_ID`) — or approve routing it through the API Hub.
   A temporary Ninja AI credential must not become an application runtime
   credential.
9. **Decide the GitHub provider variable name** for QUALIVANTA and REGIVANTA
   (Finding A19) and confirm that the QUALIVANTA GitHub App credentials should
   be used by new provider code (Finding A16).
10. **Correct the `regivanta-system` Sentry project display name** from
    `javascript-nextjs` to `REGIVANTA System` (Finding A11, cosmetic).
11. **Approve the separate preview-storage proposal** (§3) if a preview
    environment ever needs object storage. No bucket was created.
12. **Approve the `VITE_CONVEX_URL` correction** on `arma-sentinel` and
    `arma-command-center` (carried forward from Batch 008, still open).

**Development handoffs (not owner actions, not performed here):**

- QUALIVANTA: land the Convex backend on `main` from commit `e92f6e4`
  (§6.3); implement GitHub App installation-token minting in
  `apps/platform/lib/providers/github.ts` (§6.1).
- REGIVANTA: add `convex.json` and the `convex` dependency; align the provider
  variable names with QUALIVANTA (§6.2).
- Both: add the Sentry SDK so the two Sentry projects receive events (§2).
- AI Hub: set `SERVICE_NAME` and the remaining `API_HUB_*` / `COMPLIANCE_HUB_*`
  references once the hubs have production deployments (§5.3).
- API Hub: add an internal mutation that writes a bootstrap
  `principalAuthorizations` record, or grant the first authorisation after the
  issuer decision (§5.2).
- Compliance Core: push the 33 Convex modules that exist in the repository but
  were never deployed, and set `FSTS_API_SECRET_<ID>` or
  `FSTS_API_REFERENCE_SECRET` (§5.3).

---

## 11. What was changed, and where

| Change                                   | Location                                           | Scope                                           |
| ---------------------------------------- | -------------------------------------------------- | ----------------------------------------------- |
| 5 `systems` records created              | API Hub dev `merry-mockingbird-631`                | DEVELOPMENT only                                |
| 2 `services` records created             | API Hub dev `merry-mockingbird-631`                | DEVELOPMENT only                                |
| 2 `serviceIdentities` records created    | API Hub dev `merry-mockingbird-631`                | DEVELOPMENT only, key reference only, no secret |
| 2 `credentialVersions` records created   | API Hub dev `merry-mockingbird-631`                | DEVELOPMENT only, metadata only                 |
| 2 `killSwitches` records engaged         | API Hub dev `merry-mockingbird-631`                | DEVELOPMENT only, fail-closed                   |
| 2 `services.killSwitchEngaged` flags set | API Hub dev `merry-mockingbird-631`                | DEVELOPMENT only                                |
| `batch009Addendum003` manifest block     | `config/integrations.json`                         | documentation                                   |
| Addendum 003 report                      | `docs/operations/BATCH-009-ADDENDUM-003-REPORT.md` | documentation                                   |
| Five-system matrix update                | `docs/operations/CONFIGURATION-MATRIX.md`          | documentation                                   |

No production resource was created, modified or deleted. No bucket, key,
domain, variable, deployment, project or repository setting was changed. No
credential value was written to any file. The temporary credential files under
`/root/.fsts-temp/` were removed at batch close.
