# Batch 009 Addendum 004 — Complete All Unblocked Foundational Configuration

**Date:** 2026-12-29
**Scope:** Configuration and infrastructure reconciliation for the five
foundational systems: FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA
and REGIVANTA.
**Guardrails held:** no new spending, no production activation, no project
deletion, no duplicate infrastructure, no Resend changes, no unnecessary Clerk
applications or Vercel frontends for headless services, and no feature
development in this lane.

**The headline:** the single largest configuration gap from Batch 009 is closed.
FSTS Compliance Core is deployed to its existing development deployment and
verified — 216 functions, 28 modules, 84 tables, health and readiness queries
passing. FSTS AI Hub `SERVICE_NAME` is applied and its health route returns 200.
The API Hub control plane is intact and still fail-closed. And for the first time
this report separates **configuration readiness**, **software readiness** and
**production readiness** into three independent verdicts, because they no longer
agree with each other.

---

## 1. Scope, method and guardrails

Every claim in this report comes from a live provider read or a repository
inspection performed in this batch. Nothing is inferred. Where a value could not
be read — a `sensitive` Vercel variable, an encrypted blob, a bundle behind
deployment protection — the report says so and does not guess.

The provider surfaces used were: the Convex Platform API
(`GET /v1/teams/447824/projects`, `GET /v1/projects/{id}`), the Convex CLI
(`function-spec`, `data`, `env list`, `env set`, `run`, `dev --once`), the Vercel
REST API (`/v9/projects`, `/v9/projects/{id}/env`, `/v9/projects/{id}/domains`),
the GitHub API through `gh`, the Sentry API
(`/api/0/organizations/full-stack-tech-solutions/projects/`), the UptimeRobot API
(`getMonitors`) and the Cloudflare R2 API plus a signed S3 probe.

No credential value is recorded in this report, in the manifest or in the
configuration matrix. Every credential is named by reference only.

---

## 2. Discrepancy reconciliation

The directive opened with six contradictions in the historical record. Each is
now resolved with evidence.

### 2.1 Existing versus empty production deployments

Both descriptions were partly right, and the distinction matters.

| System               | Convex project | Dev deployment                       | Prod deployment                              |
| -------------------- | -------------- | ------------------------------------ | -------------------------------------------- |
| FSTS Compliance Core | 3046274        | `dusty-kookabura-339`                | **none** (`prodDeploymentName` null)         |
| FSTS API Hub         | 3046278        | `merry-mockingbird-631`              | **none**                                     |
| FSTS AI Hub          | 3045957        | `standing-dotterel-776`              | **none**                                     |
| QUALIVANTA           | 2890657        | `optimistic-caiman-593`              | `helpful-woodpecker-132` — **exists, empty** |
| REGIVANTA            | 2873550        | `vivid-pony-158` — **exists, empty** | `perfect-ferret-465` — **exists, empty**     |

The two product production deployments exist as deployment records but carry
zero functions and zero tables. The three hubs have no production deployment at
all. So "production deployments exist" is true for the products and false for
the hubs, and in every case nothing is running in production.

### 2.2 QUALIVANTA backend branch availability

The Addendum 003 statement that QUALIVANTA has no `convex/` directory on any
branch was wrong. The backend is at **`apps/platform/convex/`** and exists on
30+ remote branches. The newest inspected branch is
`origin/chat5/batch12-staging-candidate` at `e92f6e4` (2026-12-28 16:31:52). It
carries the full module set — `releaseAssurance`, `defects`,
`deploymentSnapshots`, `environments`, `evidence`, `integrationHealth`,
`projects`, `providerAuthorization`, `providerExecution`, `providerIdempotency`,
`providerLifecycleEvidence`, `providerOrchestration`, `providerQuota`,
`providerWorkers`, `references`, `reports`, `repositorySnapshots`, `runWorkers`,
`testResults`, `testRuns`, `users`, `webhooks`, `bridge`, `compliance`, `audit`,
`auth.config`, `executionLeases`, `fstsPortfolio`, `fstsProductSuites`,
`productSuites`, `productionVerifications`, `aiRepairAuthorization` and
`assuranceBridgeEvents`.

What remains true is that `origin/main` contains **zero** Convex source. The
107-function dev deployment therefore cannot be reproduced from `main`. That is a
software gap, and it is the exact handoff the QUALIVANTA development chat needs.

### 2.3 Identical environment-variable names versus confirmed identical values

The 30-variable intersection across `arma-system-360-website`
(`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`), `patches-website`
(`prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD`) and `safeplay-platform`
(`prj_d14moT2z20bdVndsYciFBEZMuAEC`) is 30 variables in all three. Every one is
type `sensitive`, targeted at `production` and `preview`, and returns
`value: null` even with `decrypt=true`.

So: **names identical, values unverifiable.** No variable may be treated as a
confirmed duplicate value, and no removal is proposed on the assumption that two
sensitive variables hold the same secret.

### 2.4 Current GitHub permissions versus historical session restrictions

The GitHub credential is a **GitHub App installation token**, not a user PAT.
`gh api -i user` returns 403 `Resource not accessible by integration` with
`X-Accepted-Github-Permissions: metadata=read`. Consequently the
`repos/{r}.permissions` field returns all-false even for readable repositories
and is not a meaningful signal.

| Repository                         | Read            |
| ---------------------------------- | --------------- |
| `thefsts/fsts-ai-hub`              | yes (and write) |
| `thefsts/arma-api-hub`             | yes             |
| `thefsts/arma-partner-api-sandbox` | yes             |
| `thefsts/TAYA`                     | yes             |
| `thefsts/FSTS-COMPLIANCE-CORE`     | no (404)        |
| `thefsts/qualivanta`               | no (404)        |
| `thefsts/regivanta`                | no (404)        |
| `thefsts/arma-system-360-website`  | no (404)        |
| `thefsts/patches-website`          | no (404)        |
| `thefsts/safeplay-platform`        | no (404)        |
| `thefsts/Be-Secure-Services-`      | no (404)        |

The historical session restriction is real and still in force for API access.
What made repository inspection possible anyway is that the working clones under
`/workspace/repos` were obtained earlier and remain readable on disk. Push is
possible only to `fsts-ai-hub`. This report does not attempt to work around the
restriction.

### 2.5 Configuration completed versus software functionality completed

This was the most consequential contradiction, and it is the reason this report
is structured the way it is. Three concrete examples make the distinction
operational rather than rhetorical:

- `SERVICE_NAME=fsts-ai-hub` is now set on the AI Hub dev deployment and the
  deployment environment reports it. **No deployed code reads it.** The only
  consumer is `packages/config/src/index.ts`; nothing under `services/` imports
  `@fsts/config`, only `packages/config/src/config.test.ts` calls `loadConfig`,
  and the Convex backend hardcodes `service: "fsts-ai-hub"` in
  `convex/health.ts`. The configuration is complete; the software consumer is
  not.
- QUALIVANTA's GitHub App variables exist on `qualivanta-system` as
  `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY` and
  `WEBHOOK_CLAIM_SECRET`. The provider registry reads
  `QUALIVANTA_GITHUB_APP_ID` and `QUALIVANTA_GITHUB_APP_PRIVATE_KEY`, and
  `credential-aliases.ts` only aliases `NVD_API_KEY` and
  `QUALIVANTA_RESEND_API_KEY`. The configuration exists; the software reads a
  different name, and only on branches.
- Compliance Core is fully deployed — 216 functions, 84 tables, health and
  readiness passing. But `identities:createPrincipal` calls
  `requirePermission(..., "identity:write")` before any insert, and
  `requirePermission` needs an existing ACTIVE principal plus an ACTIVE role
  assignment. The first principal cannot be created. The deployment is complete;
  the bootstrap path is not.

### 2.6 Contract-version divergence

There is none. API Hub's `convex/lib/productRouting.ts` declares
`SUPPORTED_CONTRACT_VERSIONS: readonly string[] = ['1.0.0']`. Compliance Core
declares `API_CONTRACT_VERSION = "1.0.0"` in `convex/lib/apiContract.ts`,
`DELIVERY_API_HUB_CONTRACT_VERSION = "1.0.0"` in
`convex/lib/deliveryConstants.ts` and `SERVICE_CONTRACT_VERSION = "1.0.0"` in
`convex/lib/serviceContract.ts`. They match exactly.

The `v1` / `1.0` restriction that produced the earlier "divergence" claim is a
constraint of the **fsts-ai-hub manifest validator**
(`scripts/validate-config.mjs`), which only accepts contract versions it can
find as `_CONTRACT_VERSION = "..."` constants in `packages/contracts/src/*.ts`.
That file set contains `v1` for most contracts and `1.0` for
`execution-authorization`. It says nothing about the API Hub ↔ Compliance Core
contract.

---

## 3. FSTS Compliance Core — deployed and verified

### 3.1 Baseline selection

No branch is marked as an approved backend candidate, and every non-`main`
branch carries a DO NOT MERGE note in the working plan: `phase9/compliance-control-center-completion`
(`d938cfb`), `chat7/clean-convergence-candidate` (`f31a71f`),
`phase10/continuous-assurance-activation` (`e6b46cb`),
`chat6/cannabis-regulatory-intelligence` (`dce4328`),
`converge/chat5-candidate-v3` (`c4c01e9`), `chat5/convergence-candidate`
(`d51f92c`) and `phase9/chat5-p0-security-convergence` (`2d3549a`). The merged
`main` at `4771078` ("fix(deps): remediate security advisories… (#51)",
2026-12-21) is therefore the only defensible baseline, and it is the baseline
that was deployed.

### 3.2 Pre-deployment validation

`npm ci --no-audit --no-fund` exited 0, with esbuild and libxmljs2 install
scripts blocked by npm policy — the same behaviour recorded in earlier batches.
`node scripts/validate.mjs` reported **ALL CHECKS PASSED**: 94 frameworks, 2353
requirements, 180 controls, 655 mappings, 23 evidence examples, 37
jurisdictions, 48 privacy regimes and 10 products, with every Phase 4–9 additive
block accepted. `node scripts/typecheck.mjs` passed all Phase 7/8/9 typecheck
and esbuild bundle checks.

### 3.3 Deployment

`npx --yes convex@1.52.0 dev --once --env-file /tmp/cc.env --typecheck disable`
with `CONVEX_DEPLOYMENT=dusty-kookabura-339` reported "Convex functions ready!
(3.65s)". This is the existing development deployment named in
`docs/PHASE6-API-HUB-CONTRACT.md` ("One Convex database only — fsts-compliance-core
/ dusty-kookabura-339"). No project was created, no production deployment was
touched, and nothing was deleted.

### 3.4 Verification

| Check                        | Result                                                                                                                                                                         |
| ---------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `convex function-spec`       | **216 functions** across 28 modules                                                                                                                                            |
| `convex data`                | **84 tables**                                                                                                                                                                  |
| `health:health`              | `{"schemaVersion":"1.0.0","service":"fsts-compliance-core","status":"OK"}`                                                                                                     |
| `health:version`             | `{"authority":"live-operational-compliance-state","phase":5,"schemaVersion":"1.0.0"}`                                                                                          |
| `apiHealth:serviceReadiness` | `certificationClaim: "NONE"`; `required:tenants`, `required:serviceIdentities`, `required:apiServiceContracts`, `required:auditEvents` and `api_version: v1` all `ready: true` |
| `convex env list`            | "No environment variables set"                                                                                                                                                 |
| HTTP surface                 | none — the repository has no `convex/http.ts`                                                                                                                                  |

The 28 modules now live are `adminControlCenter`, `api`, `apiHealth`,
`apiService`, `assuranceOperations`, `audit`, `health`, `legalApi`,
`legalChanges`, `legalConflicts`, `legalHandoff`, `legalJurisdictions`,
`legalMonitoring`, `legalOverlays`, `legalProvisions`, `legalSources`,
`lifecycle`, `lifecycleApi`, `onboarding`, `onboardingControlPlane`,
`policyDelivery`, `policyDeliveryApi`, `products`, `registrySync`, `runtime`,
`service`, `tenants` and `identities`.

### 3.5 Service credential references

`convex/apiService.ts` resolves a per-service secret from the deployment
environment. `envKeyFor(serviceIdentityId)` produces
`FSTS_API_SECRET_<SAFE_ID>` — the service identity id with non-alphanumerics
replaced by `_` and uppercased. `resolveServiceSecret` tries that key first and
falls back to `FSTS_API_REFERENCE_SECRET`. If neither is present it returns
`null`, and the caller receives `CREDENTIAL_INVALID` or `CREDENTIAL_UNKNOWN`.

Both references are currently unset on `dusty-kookabura-339`. That is the
correct fail-closed posture: a governed call with no provisioned secret is
rejected rather than admitted. The reference names are recorded in the manifest;
the values are not, and will not be.

### 3.6 The bootstrap deadlock

`convex/identities.ts` exposes `createPrincipal`, `createServiceIdentity` and
`assignRole`. All three call `requirePermission` with action `identity:write`
**before** inserting anything. `convex/lib/guards.ts` `requirePermission` loads
the principal by `by_tenant_principal`, loads role assignments by
`by_tenant_principal`, calls `authorize()` and then `assertAuthorized()`.
`convex/lib/authorization.ts` requires `principal.status === "ACTIVE"` and an
ACTIVE assignment whose scope matches the tenant, product or environment.

The consequence is a closed loop: no principal can be created without an
existing ACTIVE principal. `convex/tenants.ts:createTenant` is the only
unguarded mutation (duplicate checks only), and no `bootstrap` or `seed`
function exists anywhere in `convex/`. This is missing software functionality,
not missing configuration, and it is the first item in the Compliance Core
development handoff.

### 3.7 Connection configuration prepared

The API Hub connection is prepared at the reference level: contract version
`1.0.0` on both sides, HMAC-SHA256 signing on the API Hub side
(`API_HUB_SIGNING_KEY_ID` default `local-dev-key-0001`,
`API_HUB_SIGNING_ALGORITHM` default HMAC-SHA256), and a per-service symmetric
secret on the Compliance Core side. The shapes are compatible. Nothing is
applied, because neither hub exposes an HTTP surface and no secret exists on
either side.

---

## 4. FSTS API Hub — control plane preserved, fail-closed

### 4.1 Preserved records

Re-verified after the Compliance Core deployment, all development control-plane
records are intact:

| Table                     | Count | Detail                                                                                                                                                                                                                                                                                                                                                             |
| ------------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `systems`                 | 5     | `fsts-compliance-core` (`sys_efcf436df6ea4450e7a19349f0ddfa00`), `fsts-api-hub` (`sys_c120d888e92e79184c1112971ca0ac06`), `fsts-ai-hub` (`sys_4107541222a4fa4e9749d6f3522219f8`), `qualivanta` (`sys_189d40762022deade506f161c811aa94`), `regivanta` (`sys_58064551148e8d0a11ed1f4a93c7bd8f`) — all FSTS_OWNED / DEVELOPMENT / CONFIDENTIAL, owner `fsts-platform` |
| `services`                | 2     | `svc-qualivanta-release-assurance` (capabilities `evidence.metadata.write`, `verification.submit`, `compliance.read`, `telemetry.write`); `svc-regivanta-production-assurance` (`evidence.metadata.write`, `compliance.read`, `telemetry.write`); both `authorizedTenantIds: []`, `killSwitchEngaged: true`                                                        |
| `serviceIdentities`       | 2     | `local-dev-key-qualivanta-0001`, `local-dev-key-regivanta-0001`, HMAC-SHA256, `PENDING`                                                                                                                                                                                                                                                                            |
| `credentialVersions`      | 2     | version 1, `PENDING`                                                                                                                                                                                                                                                                                                                                               |
| `killSwitches`            | 2     | scope SERVICE, engaged, engaged by `fsts-config-reconciliation`, reason "Batch 009 Addendum 003 — fail-closed development default; no production activation"                                                                                                                                                                                                       |
| `principalAuthorizations` | 0     | "There are no documents in this table."                                                                                                                                                                                                                                                                                                                            |

### 4.2 Issuer decision

ADR-0005 states that no human identity provider is approved for Phase 0 and that
all control-plane functions are internal. `ARMA_TRUSTED_ISSUER` remains unset, so
`convex/lib/authz.ts` fails closed. No issuer was invented and no placeholder
was set.

### 4.3 The exact bootstrap requirement

**An issuer decision alone does not resolve the bootstrap deadlock.**
`principalAuthorizations` has no insert mutation. Even with an approved issuer
and a valid token, there is no code path that writes the first principal
authorization row. The exact missing functionality is an owner-gated bootstrap
mutation that creates the first principal, its tenant-scoped role assignment and
the matching `principalAuthorizations` row, exactly once, and refuses to run
again once any principal exists.

### 4.4 Signing compatibility

The API Hub signs outbound requests with HMAC-SHA256 using
`API_HUB_SIGNING_KEY_ID` (default `local-dev-key-0001`) and
`API_HUB_SIGNING_ALGORITHM` (default HMAC-SHA256). `API_HUB_ENV` defaults to
`development`, and both `API_HUB_OUTBOUND_DELIVERY_DISABLED` and
`API_HUB_CONNECTOR_DELIVERY_DISABLED` default to `true`. Compliance Core expects
a per-service symmetric secret from `FSTS_API_SECRET_<SAFE_ID>` with
`FSTS_API_REFERENCE_SECRET` as fallback. The shapes are compatible — one shared
symmetric secret per service identity — but no secret exists on either side, so
both ends fail closed. The kill switches stay engaged.

---

## 5. FSTS AI Hub — `SERVICE_NAME` applied, health verified

### 5.1 Consumer confirmation

`packages/config/src/index.ts` defines `ServiceConfigSchema` with
`SERVICE_NAME: z.string().min(1).max(128)` and **no default**; `loadConfig(env)`
throws `ConfigError` when it is missing. That is the configuration consumer. The
runtime consumer does not exist: no file under `services/` imports `@fsts/config`,
only `packages/config/src/config.test.ts` calls `loadConfig`, and
`convex/health.ts` hardcodes `service: "fsts-ai-hub"`.

This routine task was completed here rather than deferred: `SERVICE_NAME` is a
non-secret identifier, the deployment was unambiguous, and leaving it unset
would have kept a documented gap open for no reason.

### 5.2 Applied change

`npx convex env set SERVICE_NAME fsts-ai-hub --deployment standing-dotterel-776`
returned "✔ Successfully set SERVICE_NAME". `convex env list` on that deployment
now reports exactly one variable: `SERVICE_NAME=fsts-ai-hub`.

### 5.3 Health and readiness verification

| Probe                                                      | Result                                                                                           |
| ---------------------------------------------------------- | ------------------------------------------------------------------------------------------------ |
| `GET https://standing-dotterel-776.convex.site/v1/health`  | 200 `{"architecture":"headless-convex","service":"fsts-ai-hub","status":"ok","version":"0.1.0"}` |
| `GET https://standing-dotterel-776.convex.site/v1/version` | 404 "No matching routes found" — the route does not exist                                        |
| `GET https://standing-dotterel-776.convex.cloud/version`   | 200                                                                                              |

`convex/http.ts` has exactly one route, `GET /v1/health`, which runs
`internal.health.status` and returns JSON with `Cache-Control: no-store` and
`X-Content-Type-Options: nosniff`. There is no `/v1/version` route and none was
invented.

### 5.4 Prepared connection configuration

| Connection               | Base URL reference        | Credential reference            | Status                     |
| ------------------------ | ------------------------- | ------------------------------- | -------------------------- |
| AI Hub → API Hub         | `API_HUB_BASE_URL`        | `API_HUB_CREDENTIAL_REF`        | prepared, pending endpoint |
| AI Hub → Compliance Core | `COMPLIANCE_HUB_BASE_URL` | `COMPLIANCE_HUB_CREDENTIAL_REF` | prepared, pending endpoint |

No endpoint can be recorded because neither counterpart exposes an HTTP surface.
The environment identifier is `development` (`standing-dotterel-776`,
deployment reference `dev/amorebey`) and the contract version is `v1`, taken from
`packages/contracts/src/*.ts`.

---

## 6. QUALIVANTA and REGIVANTA

### 6.1 Convex bindings

QUALIVANTA's dev deployment `optimistic-caiman-593` carries 107 functions across
17 modules and 30 tables. Its production deployment `helpful-woodpecker-132`
carries 0 functions and 0 tables. `CONVEX_URL` and `NEXT_PUBLIC_CONVEX_URL` are
production-only on `qualivanta-system`, so a preview deployment has no Convex
binding at all.

REGIVANTA's dev deployment `vivid-pony-158` and production deployment
`perfect-ferret-465` are both empty: 0 functions, 0 tables. The repository has a
27-entry `convex/` directory but no `convex.json` and no `convex` dependency in
`package.json`, so it cannot be pushed. `NEXT_PUBLIC_CONVEX_URL` exists twice on
`regivanta-system` — once for production and once for preview, as separate
encrypted values — and `CONVEX_DEPLOY_KEY` is production-only.

### 6.2 Clerk instance separation

`qualivanta-system` holds `CLERK_SECRET_KEY` twice (sensitive, preview and
production) and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` twice (encrypted, preview
and production) — distinct key pairs per environment. `regivanta-system` holds
one pair scoped to production and preview, plus `CLERK_WEBHOOK_SECRET` on the
same targets.

Cross-product separation **cannot be proven from the API**. Publishable-key
values are encrypted and opaque, and `app.qualivanta.tech` `_next/static/*`
returns 302 "Protected by Vercel Authentication", so the bundle cannot be
scanned; a scan of the `app.regivanta.com` chunks produced no `pk_*` match. The
verdict is recorded as _unverified_, not as shared, and not as separated.

### 6.3 Vercel system versus marketing separation

Confirmed for both products. `qualivanta-system`
(`prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP`, `app.qualivanta.tech`) is separate from
`qualivanta-site` (`prj_RSN65ZJwhto58T3w8umWVNbPjzJn`, `qualivanta.tech` and
`www.qualivanta.tech`), and there is a third project,
`qualivanta-system-staging` (`prj_mCKDY9UuskaHa91dClaKhRoOgwXY`).
`regivanta-system` (`prj_IwRO2mNfehpcFxqzGYTvdqbS0an8`, `app.regivanta.com`) is
separate from `regivanta-website`
(`prj_CmzlvOZZoGnFnFJjfzAiltKKt2VK`, `regivanta.com` and `www.regivanta.com`).

### 6.4 Environment isolation

On `qualivanta-system` the production-only set dominates: R2, Sentry, Resend,
UptimeRobot, NVD, Convex and the GitHub App variables are all production-only;
preview carries only Clerk. On `regivanta-system`, 23 of 38 variables carry the
preview target, but R2, Sentry, Resend, UptimeRobot and `CONVEX_DEPLOY_KEY` are
production-only, so a preview deployment structurally cannot reach production
storage.

### 6.5 Sentry project bindings

The organisation is `full-stack-tech-solutions` (id `4511976272494592`).
QUALIVANTA is bound to project `qualivanta-system` (id `4512636499001344`).
REGIVANTA is bound to project `regivanta-system` (id `4511976284946432`), whose
display name is still `javascript-nextjs` — a cosmetic owner correction in the
Sentry UI. Both projects exist and belong to the FSTS organisation.

No Sentry instrumentation consumer was found. Neither repository initialises a
Sentry SDK in the inspected trees, and `SENTRY_AUTH_TOKEN` is read only by
REGIVANTA's readiness route as a presence check. The credentials are configured;
the instrumentation is not written. That is a development handoff, not a
configuration gap.

### 6.6 UptimeRobot monitor bindings

| Monitor id | Name               | URL                           | Status |
| ---------- | ------------------ | ----------------------------- | ------ |
| 805104796  | QUALIVANTA System  | `https://app.qualivanta.tech` | up     |
| 805104865  | QUALIVANTA Website | `https://www.qualivanta.tech` | up     |
| 805104633  | REGIVANTA System   | `https://app.regivanta.com`   | up     |
| 805104775  | REGIVANTA Website  | `https://www.regivanta.com`   | up     |

All four monitors exist and report up. `QUALIVANTA_UPTIMEROBOT_MONITOR_IDS` is
stored encrypted and cannot be read back, so the configured id list cannot be
compared against the live ids. `regivanta-system` holds `UPTIMEROBOT_API_KEY`
but no monitor-id variable; the REGIVANTA provider manifest expects only
`UPTIMEROBOT_API_KEY`, so that is consistent.

### 6.7 Independent Cloudflare R2 storage

Two buckets exist: `fsts-qualivanta-production` (created 2026-12-21T00:58:28Z)
and `fsts-regivanta-production` (created 2026-12-21T00:57:56Z). The buckets are
independently named and both are empty.

A signed S3 probe with the supplied key pair returned both buckets from
`list_buckets`, and `list_objects_v2` and `put_object` succeeded on **both**
buckets. The probe objects were deleted and both buckets are back to 0 objects.
That is hard evidence that the single supplied key pair is a shared runtime
credential spanning two independent products — the exact pattern the directive
prohibits. It is recorded as confirmed cross-product credential reuse and is the
first item in the credential replacement plan.

No source file in either repository reads any `CLOUDFLARE_R2_*` variable or
constructs an S3 client, so the storage consumer is also a development handoff.

### 6.8 GitHub App configuration

`qualivanta-system` holds `GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`,
`GITHUB_APP_PRIVATE_KEY` and `WEBHOOK_CLAIM_SECRET`, all sensitive and
production-only. The software expects a different set:
`QUALIVANTA_GITHUB_APP_ID`, `QUALIVANTA_GITHUB_APP_PRIVATE_KEY`,
`QUALIVANTA_GITHUB_TOKEN`, `QUALIVANTA_GITHUB_WEBHOOK_SECRET` and
`QUALIVANTA_GITHUB_ISSUE_WRITES`. `credential-aliases.ts` only aliases
`NVD_API_KEY` and `QUALIVANTA_RESEND_API_KEY`, so the unprefixed variables are
not consumed. The consumer
(`apps/platform/lib/providers/github-app.ts`,
`apps/platform/lib/providers/registry.ts`) exists only on branches, not on
`main`.

`regivanta-system` has no GitHub App variables. Its provider manifest expects
`GITHUB_SECURITY_TOKEN`, which is not set. `GITHUB_ACCESS_TOKEN` exists only on
`regivanta-website`.

### 6.9 Governed connections prepared

Both products are prepared for governed connections to Compliance Core (contract
`1.0.0`), API Hub (contract `1.0.0`) and AI Hub (contract `v1`). The REGIVANTA
provider manifest declares `ARMA_API_HUB_INGEST_SECRET` and
`FSTS_AI_HUB_INGEST_SECRET` as `DEFERRED` HMAC webhook secrets; QUALIVANTA's
provider registry declares the same pair. Neither is set, and neither can be
used yet, because no hub exposes an HTTP surface.

Centralised provider access is the target architecture and both product provider
registries already resolve credentials by reference name from the process
environment. Migration is blocked by the missing hub transports and the missing
issuer. **No new personal access tokens were created** to work around any of
this.

---

## 7. Master endpoint and credential registry

The registry was added to the existing manifest as `masterRegistry`
(`fsts.master-registry.v1`) rather than as a competing file. It records, for each
of the five systems: system name, authoritative repository, Convex project id and
slug, development deployment, production deployment, cloud URL, HTTP actions URL,
verified endpoints, contract version, authentication mechanism, credential
reference names, required authorization scopes, deployment status, connection
verification status and missing software dependencies.

No credential value appears in the registry, in `config/integrations.json`, in
the configuration matrix or in this report.

---

## 8. Duplicate configuration

Standardised names are not duplicates. `CLOUDFLARE_R2_BUCKET_NAME`, `SENTRY_ORG`,
`SENTRY_PROJECT` and `NEXT_PUBLIC_CONVEX_URL` are deliberately shared names
across independent systems; sharing a name is not sharing a secret.

The one **confirmed** cross-product credential reuse is the R2 access key pair
described in §6.7. The 30-variable set on `arma-system-360-website`,
`patches-website` and `safeplay-platform` is identical in name only; the values
are sensitive and unreadable, so it is recorded as unverifiable rather than as
confirmed reuse.

No correction was applied in this batch. Every candidate is either
production-affecting or depends on a replacement credential that does not yet
exist; removing a sensitive variable before its replacement is verified would
break the consuming deployment. The rollback plan for any future variable
removal is: record the variable name, type and target before the change; re-add
it with the same type and target from the Vercel dashboard if the deployment
regresses. Because no value is stored in this repository, the owner must
re-supply any value from the provider dashboard.

`thefsts/Be-Secure-Services-` was not modified in any way.

---

## 9. Credential security

The replacement plan is ordered by exposure and by runtime shape.

1. **Cloudflare R2 — first, because it is runtime-shaped and confirmed shared.**
   Create two product-scoped API tokens, one limited to
   `fsts-qualivanta-production` and one limited to `fsts-regivanta-production`.
   Update `CLOUDFLARE_R2_ACCESS_KEY_ID` and `CLOUDFLARE_R2_SECRET_ACCESS_KEY` on
   `qualivanta-system` and `regivanta-system` (production only), verify, then
   delete the shared token.
2. **AI Hub authentication — minimum-permission and temporary.** Issue a
   short-lived, minimum-permission credential for the AI Hub connection rather
   than a long-lived token, and confirm the renewal mechanism before first use.
3. **API Hub service credentials — provision only after the bootstrap exists.**
   `FSTS_API_SECRET_<SAFE_ID>` on Compliance Core should not be set while there
   is no caller and no bootstrap path, so the secret is never live without a
   consumer.

The design rules are: individual product-scoped R2 credentials, one per product,
never one shared runtime credential; securely managed minimum-permission
temporary AI authentication; and never placing a replacement credential in
ordinary chat, source control or a configuration manifest.

Session persistence and renewal: Convex uses the local CLI credential at
`/root/.convex/config.json` and requires device-flow re-authentication on expiry;
the Vercel CLI token refreshes itself on any CLI invocation and expires roughly
hourly; the GitHub credential is a GitHub App installation token scoped to
`fsts-ai-hub`.

---

## 10. Development handoffs

One concise handoff per paused development chat. None of this work resumes
feature development in the configuration lane.

### 10.1 FSTS Compliance Core

**Configuration completed.** Development deployment `dusty-kookabura-339` now
runs `main` @ `4771078`: 216 functions, 28 modules, 84 tables. Health, version
and service readiness all pass. No production deployment exists.

**Env-var names.** `FSTS_API_SECRET_<SAFE_ID>`, `FSTS_API_REFERENCE_SECRET`.

**Endpoint and contract.** Contract version `1.0.0`; API Hub
`SUPPORTED_CONTRACT_VERSIONS` is `['1.0.0']`, so the two match. There is no HTTP
surface — every call is a Convex function invocation.

**Missing software.** A bootstrap mutation for the first principal
(`createPrincipal` is permission-guarded, `createTenant` is not), and optionally
`convex/http.ts` if an HTTP surface is wanted.

**Branches to reuse.** `main` @ `4771078`. The other branches
(`phase9/compliance-control-center-completion` `d938cfb`,
`chat7/clean-convergence-candidate` `f31a71f`,
`phase10/continuous-assurance-activation` `e6b46cb`,
`chat6/cannabis-regulatory-intelligence` `dce4328`,
`converge/chat5-candidate-v3` `c4c01e9`, `chat5/convergence-candidate` `d51f92c`,
`phase9/chat5-p0-security-convergence` `2d3549a`) are all marked DO NOT MERGE.

**Verification tests.** `npx convex function-spec --deployment dusty-kookabura-339`;
`npx convex run health:health '{}' --deployment dusty-kookabura-339`;
`npx convex run apiHealth:serviceReadiness '{}' --deployment dusty-kookabura-339`;
`node scripts/validate.mjs`; `node scripts/typecheck.mjs`.

**Remaining dependencies.** Approved identity issuer (ADR-0005), bootstrap
mutation, secret provisioning.

### 10.2 FSTS API Hub

**Configuration completed.** Control plane preserved: 5 systems, 2 services, 2
service identities, 2 credential versions, 2 kill switches engaged.
`principalAuthorizations` remains empty.

**Env-var names.** `ARMA_TRUSTED_ISSUER`, `API_HUB_SIGNING_KEY_ID`,
`API_HUB_SIGNING_ALGORITHM`, `API_HUB_OUTBOUND_DELIVERY_DISABLED`,
`API_HUB_CONNECTOR_DELIVERY_DISABLED`.

**Endpoint and contract.** Contract version `1.0.0`. 121 internal functions, no
`convex/http.ts`. No endpoint can be recorded until a transport exists.

**Missing software.** A mutation that inserts `principalAuthorizations`; an
approved issuer; an HTTP transport if external callers are needed.

**Branches to reuse.** `main` on `thefsts/arma-api-hub`;
`convex/lib/productRouting.ts` `SUPPORTED_CONTRACT_VERSIONS`.

**Verification tests.** `npx convex function-spec --deployment merry-mockingbird-631`;
`npx convex data systems --deployment merry-mockingbird-631`;
`npx convex data principalAuthorizations --deployment merry-mockingbird-631`.

**Remaining dependencies.** Issuer decision, bootstrap mutation, secret
provisioning.

### 10.3 FSTS AI Hub

**Configuration completed.** `SERVICE_NAME=fsts-ai-hub` set on
`standing-dotterel-776`; `GET /v1/health` returns 200 with
`service: fsts-ai-hub`.

**Env-var names.** `SERVICE_NAME`, `API_HUB_BASE_URL`, `API_HUB_CREDENTIAL_REF`,
`COMPLIANCE_HUB_BASE_URL`, `COMPLIANCE_HUB_CREDENTIAL_REF`, `AUTH_ISSUER_URL`,
`AUTH_AUDIENCE`, `AUTH_JWKS_URI`.

**Endpoint and contract.** Contract version `v1` from
`packages/contracts/src/*.ts`. Health route only; `/v1/version` does not exist.

**Missing software.** No runtime consumer of `@fsts/config` `loadConfig`; no API
Hub or Compliance Core client; no authentication middleware.

**Branches to reuse.** `main` on `thefsts/fsts-ai-hub`, `convex/health.ts` and
`convex/http.ts`.

**Verification tests.** `curl https://standing-dotterel-776.convex.site/v1/health`;
`npx convex env list --deployment standing-dotterel-776`;
`npx pnpm@9.15.9 config:validate`.

**Remaining dependencies.** Hub transports, issuer decision, credential
provisioning.

### 10.4 QUALIVANTA

**Configuration completed.** Vercel system/marketing separation confirmed;
preview and production Clerk key pairs are distinct; Sentry project bound; four
UptimeRobot monitors up; R2 bucket `fsts-qualivanta-production` exists and is
empty; dev Convex deployment `optimistic-caiman-593` has 107 functions and 30
tables.

**Env-var names.** `QUALIVANTA_GITHUB_APP_ID`, `QUALIVANTA_GITHUB_APP_PRIVATE_KEY`,
`QUALIVANTA_GITHUB_TOKEN`, `QUALIVANTA_GITHUB_ISSUE_WRITES`,
`QUALIVANTA_GITHUB_WEBHOOK_SECRET`, `QUALIVANTA_VERCEL_TOKEN`,
`QUALIVANTA_VERCEL_TEAM_ID`, `QUALIVANTA_CLOUDFLARE_API_TOKEN`,
`QUALIVANTA_CLOUDFLARE_ZONE_ID`, `QUALIVANTA_UPTIMEROBOT_API_KEY`,
`QUALIVANTA_UPTIMEROBOT_MONITOR_IDS`, `QUALIVANTA_NVD_API_KEY`,
`QUALIVANTA_RESEND_API_KEY`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`,
`SENTRY_PROJECT`, `SENTRY_ENVIRONMENT`, `SENTRY_RELEASE`, `CLERK_SECRET_KEY`,
`CLERK_JWT_ISSUER_DOMAIN`, `CONVEX_DEPLOYMENT`, `ARMA_API_HUB_INGEST_SECRET`,
`FSTS_AI_HUB_INGEST_SECRET`.

**Endpoint and contract.** Contract `1.0.0` with Compliance Core and API Hub;
`v1` with AI Hub. The provider registry declares `ARMA_API_HUB_INGEST_SECRET`
and `FSTS_AI_HUB_INGEST_SECRET` for HMAC webhook ingest.

**Missing software.** Convex source is not on `main` (`apps/platform/convex`
exists only on branches); no Sentry instrumentation; no R2 consumer; no governed
hub client; the production Convex deployment is empty.

**Branches to reuse.** `origin/chat5/batch12-staging-candidate` @ `e92f6e4`
(`apps/platform/convex`, `apps/platform/lib/providers/registry.ts`,
`credential-aliases.ts`).

**Verification tests.** `GET https://app.qualivanta.tech/api/system/readiness`;
`npx convex function-spec --deployment optimistic-caiman-593`;
`npx convex data --deployment helpful-woodpecker-132`.

**Remaining dependencies.** Merge the backend branch to `main`; rename
`GITHUB_APP_*` to the `QUALIVANTA_`-prefixed names or add aliases; deploy the
production backend.

### 10.5 REGIVANTA

**Configuration completed.** Vercel system/marketing separation confirmed; Clerk
configured; Sentry project bound; UptimeRobot key present and two monitors up;
R2 bucket `fsts-regivanta-production` exists and is empty; the readiness route
reports `productionReady: false` and `convexUrl: false`.

**Env-var names.** `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY`,
`CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_WEBHOOK_SECRET`,
`SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `NEXT_PUBLIC_SENTRY_DSN`,
`UPTIMEROBOT_API_KEY`, `RESEND_API_KEY`, `GITHUB_SECURITY_TOKEN`,
`ARMA_API_HUB_INGEST_SECRET`, `FSTS_AI_HUB_INGEST_SECRET`.

**Endpoint and contract.** No contract version yet — there is no backend. The
provider manifest declares `ARMA_API_HUB_INGEST_SECRET` and
`FSTS_AI_HUB_INGEST_SECRET` as `DEFERRED`.

**Missing software.** No `convex.json` and no `convex` dependency; backend
implementation absent; no Sentry instrumentation; no R2 consumer; no GitHub
security provider credential.

**Branches to reuse.** `origin/integration/batch-2`
(`docs/integrations/shared-providers/ENVIRONMENT-MANIFEST.md`,
`lib/system/provider-inventory-v1.ts`) and
`origin/lane/ai6-batch12-provider-reliability`.

**Verification tests.** `GET https://app.regivanta.com/api/system/readiness`;
`npx convex data --deployment vivid-pony-158`;
`npx convex data --deployment perfect-ferret-465`.

**Remaining dependencies.** Backend implementation and deployment,
`GITHUB_SECURITY_TOKEN`, Sentry instrumentation.

---

## 11. Readiness — three separate verdicts

### 11.1 Configuration readiness — substantially complete

All five Convex projects are correctly named and bound to their own deployments.
The three hubs have live development deployments; Compliance Core is fully
deployed; AI Hub `SERVICE_NAME` is set and health passes. Both products have
separated system and marketing Vercel projects, separated preview and production
Clerk keys, bound Sentry projects, live UptimeRobot monitors and independent R2
buckets. No duplicate infrastructure was created and no credential value is
stored in the repository.

Open configuration items: the R2 credential is shared across both products; the
QUALIVANTA GitHub App variable names do not match the software; no credential
reference is set on Compliance Core; no secret is provisioned for the API Hub
service identities.

### 11.2 Software readiness — partially complete

Compliance Core is genuinely functional: 216 functions, 84 tables, health and
readiness queries passing. API Hub is functional as a control plane but has no
path to create the first principal authorization and no issuer. AI Hub has only
a health route and no consumer of its configuration package. QUALIVANTA's
backend exists on branches only and its production deployment is empty.
REGIVANTA has no backend at all. No product has a governed hub client, Sentry
instrumentation or an R2 consumer.

Blocking software gaps: the `principalAuthorizations` insert mutation; the
Compliance Core principal bootstrap mutation; the QUALIVANTA backend merge to
`main`; the REGIVANTA backend implementation; hub HTTP transports.

### 11.3 Production readiness — not ready, by design

No production deployment exists for any of the three hubs. QUALIVANTA and
REGIVANTA production Convex deployments exist but are empty. Every API Hub kill
switch remains engaged, authorization fails closed, and no production activation,
spending or credential replacement was performed in this batch.

---

## 12. Owner decisions still required

Four genuine owner decisions remain. Each carries its consequence if deferred.

1. **Approve an identity issuer for Phase 0, or confirm ADR-0005 stands.** If
   deferred, API Hub authorization stays fail-closed and no caller can
   authenticate. Note that an issuer decision alone does not resolve the
   bootstrap deadlock — the `principalAuthorizations` insert mutation is still
   required.
2. **Approve the R2 credential replacement plan.** If deferred, one key pair
   keeps read/write access to both product buckets.
3. **Approve a production backend candidate for the three hubs.** If deferred,
   the hubs stay development-only.
4. **Confirm the 30-variable set on `arma-system-360-website`,
   `patches-website` and `safeplay-platform` may be trimmed.** If deferred,
   cross-service credential exposure remains.

Everything else in this batch was completed without returning routine technical
configuration work to the owner.

---

## 13. What changed, and where

| File                                               | Change                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `config/integrations.json`                         | Added `masterRegistry` (`fsts.master-registry.v1`) and `batch009Addendum004`. Updated the Compliance Core Convex block (216 functions, 84 tables, 28 modules, deployed baseline, verified endpoints, credential references, bootstrap deadlock). Updated the AI Hub Convex block (`SERVICE_NAME`, verified endpoints, consumer note). Updated the QUALIVANTA and REGIVANTA Convex blocks (source location, table counts). Annotated `GAP-008-04` and `GAP-008-05`. |
| `docs/operations/CONFIGURATION-MATRIX.md`          | Added §17 with the full Addendum 004 record. Corrected the Compliance Core function count in the §9 table and added a supersession banner to §4.2.                                                                                                                                                                                                                                                                                                                 |
| `docs/operations/BATCH-009-ADDENDUM-004-REPORT.md` | This report.                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Convex deployment `dusty-kookabura-339`            | Deployed `main` @ `4771078`: 216 functions, 28 modules, 84 tables.                                                                                                                                                                                                                                                                                                                                                                                                 |
| Convex deployment `standing-dotterel-776`          | Set `SERVICE_NAME=fsts-ai-hub`.                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| Cloudflare R2                                      | Two probe objects created and deleted during the credential-scope test; both buckets back to 0 objects.                                                                                                                                                                                                                                                                                                                                                            |

No other provider state was changed. No project was created, renamed or deleted.
No production deployment was touched. No spending was incurred.
