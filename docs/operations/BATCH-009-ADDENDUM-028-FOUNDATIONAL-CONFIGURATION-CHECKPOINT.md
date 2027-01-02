# Batch 009 Addendum 028 — Foundational Configuration Execution Checkpoint

**Owner identity:** `thefsts <amorebey@gmail.com>`
**Executed:** 2026-12-30, 15:05–15:20 UTC
**Lane:** Chat 1 — FSTS Master Configuration
**Scope:** P0-01 … P0-08 of the Addendum 028 directive, plus the five required conclusion answers.
**Authority:** all actions below were either already authorized (Addenda 019–027, the Core Identity
owner authorization of 2026-12-30) or are read-only verification. No bootstrap was executed, no
kill switch was released, no production deployment was activated, no PR was merged, no credential
was revoked, no spend was incurred, and no Stripe setting was touched.

**Evidence basis:** every value in this report was read live during this run — Convex Management
API, per-deployment Convex env and data, Vercel project env, UptimeRobot, the GitHub API, and the
live Convex hosts of the five systems. Nothing is inferred from earlier documents. Where a check
could not be performed, that is stated explicitly rather than assumed.

---

## 0. Repairs executed in this run

The directive required outstanding authorized repairs to be executed before reporting. Five were
performed:

| #   | Repair                                                                                                                                      | Result                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| R1  | Fresh storage-included backup of Compliance Core dev `dusty-kookabura-339` (both existing backups predated the 15:00 UTC activation deploy) | `gg2232fjnfv1z0kbsamq9729h58n3j57`, `complete`, expires 2027-01-06 15:13 UTC                                           |
| R2  | Refresh of three deployments whose backups predated their latest deploy (`combative-peacock-959`, `striped-lemur-561`, `wooden-eel-922`)    | three new `complete` storage-included backups, all expiring 2027-01-06 15:13 UTC                                       |
| R3  | Retirement of the archive expiring 2026-12-31 14:52 UTC on QUALIVANTA prod `helpful-woodpecker-132` and replacement                         | `gg2ar1f2cb8abzbgqnae7vvgbs8n3cmm`, `complete`, expires 2027-01-06 15:16 UTC; no archive now expires before 2027-01-05 |
| R4  | Master Convex environment registry updated with Chat 2's Addendum 024/026 changes and the backup refresh                                    | `docs/operations/FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` §2, §2.2, §2.3, §5, §6                                           |
| R5  | Live governed-transport probe against Compliance Core (new evidence, no state written)                                                      | `health()` → `AVAILABLE`; `forward()` with an unprovisioned identity → `AUTHENTICATION_FAILED`                         |

Two archives were retired under the manual cap of 2 backups per deployment, each already superseded
by a newer complete backup on the same deployment: `gg2agvrbsjw4wc82ebbpjnbjjd8n0q3w`
(`dusty-kookabura-339`, 18:08 UTC) and `gg2a6agab0ydrj80008w8745jh8mqfnc` (`helpful-woodpecker-132`,
non-storage 716-byte archive). Every other existing recovery point was preserved.

---

## P0-01 — Compliance Core

**ADR-0005 amendment.** `docs/security/ADR-0005-FSTS-CORE-CLERK-IDP.md` is now status
**"Accepted — activated on the development deployment `dusty-kookabura-339` (2026-12-30)"** with an
explicit "owner bootstrap **not executed**; no production activation" qualifier, an activation
authorization line, and a new **§3.7 Activation record (2026-12-30)** containing the seven-step
action table, the seven-case live negative-test table, the "not performed" list and the rollback
instructions. Committed as `eaed8bb` on PR #53.

**Issuer / audience configuration.** `convex/auth.config.ts` carries a single static provider:

```ts
export default {
  providers: [
    {
      domain: "https://content-eel-9091.clerk.accounts.dev",
      applicationID: "convex",
    },
  ],
};
```

The file header comment was changed from "ACTIVATION CANDIDATE — NOT DEPLOYED" to "ACTIVATED on the
development deployment `dusty-kookabura-339` (2026-12-30) … owner bootstrap has NOT been executed;
no production deployment is activated." The provider block itself is unchanged.

**Dev deployment.** `dusty-kookabura-339`, `lastDeployTime` **2026-12-30 15:00 UTC**, deployment
type `dev`, reference `dev/amorebey`. Environment on the deployment:

| Variable                        | Present | Purpose                                                     |
| ------------------------------- | ------- | ----------------------------------------------------------- |
| `FSTS_AUTH_ISSUER_DOMAIN`       | yes     | Issuer the bootstrap path requires on the verified identity |
| `FSTS_BOOTSTRAP_OWNER_IDENTITY` | yes     | Owner subject `user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`            |
| `FSTS_BOOTSTRAP_TOKEN`          | yes     | Single-use bootstrap secret (64 bytes, **not consumed**)    |

**Verified owner identity binding.** `bootstrap:status` on the live deployment returns
`authIssuerConfigured: true`, `ownerIdentityConfigured: true`, `bootstrapConfigured: true`,
`initialized: false`, `consumedAt: null`, `blockingTenantCount: 0`, `syntheticProbeTenantCount: 1`,
`tenantCount: 1`. The owner subject is bound in configuration but **no principal exists**:
`principals` = 0 documents, `roleAssignments` = 0 documents, and the only tenant is the suspended
`SYNTHETIC_PROBE` tenant (`probe-synthetic-f782270c`).

**Auth and unauthorized-access regression tests.** 63 security tests pass in the repository suite
(1375 total tests, typecheck exit 0). Seven live negative cases were run against the live host and
all were rejected before any write: no JWT → `UNAUTHENTICATED`; forged RS256 with correct
issuer/audience → `Unauthenticated`; wrong issuer → `NoAuthProvider`; wrong audience →
`NoAuthProvider`; HS256 alg-confusion → `Unauthenticated`; expired token → `Unauthenticated`;
malformed header → `InvalidAuthHeader`. `allRejected: true`.

**Single-use bootstrap readiness.** Ready but **not executed**. `bootstrap:initialize` requires, in
order: a verified `ctx.auth.getUserIdentity()`, a token identifier, an identity matching
`FSTS_BOOTSTRAP_OWNER_IDENTITY` under `FSTS_AUTH_ISSUER_DOMAIN`, the correct `FSTS_BOOTSTRAP_TOKEN`,
an unconsumed bootstrap, a valid plan, and the identity binding check. Execution is owner-gated
(decision D3).

**Is authentication operational?** **Yes, on the development deployment only.** Issuer verification
is live and rejects every unauthorized caller tested; no principal or role assignment exists yet,
so the system is authenticated but not yet populated. Production is not activated.

---

## P0-02 — API Hub

**Governed Compliance Core transport.** Implemented in PR #24 (`9935f62`) in
`packages/compliance-core-client/src/transport.ts` (621 lines) and `index.ts`. The transport:

- validates its configuration at construction (`assertTransportConfig`) and fails closed on a
  non-https origin, a path, a query or a fragment; requires `serviceIdentityId` and a
  `resolveSecret` function;
- resolves a **credential reference at call time** — the secret is never persisted, logged or
  embedded; an unresolved reference fails closed with no request sent;
- binds to one deployment host and rejects redirects (`REDIRECT_BLOCKED`) and any response from a
  host other than the bound deployment (`DESTINATION_INVALID`);
- calls Core over the Convex HTTP API: `POST /api/query` with path `service:complianceServiceHealth`
  for health, and `POST /api/mutation` with path `service:invokeComplianceService` for governed
  forward;
- requires an explicit `allowProduction` opt-in before any production Core URL can be addressed.

**Credential resolution / service-identity configuration.** The transport is credential-reference
only; it holds no secret. Service identities live in API Hub's `serviceIdentities` table (HMAC-SHA256
keyed). Live dev state on `merry-mockingbird-631`:

| Key id                          | Bound service                        | Algorithm   |
| ------------------------------- | ------------------------------------ | ----------- |
| `local-dev-key-qualivanta-0001` | `svc-qualivanta-release-assurance`   | HMAC-SHA256 |
| `local-dev-key-regivanta-0001`  | `svc-regivanta-production-assurance` | HMAC-SHA256 |

**Authenticated dev integration test results.** 33/33 transport unit tests pass locally
(`node --test tests/integration/compliance-core-transport.test.mjs`), including a boundary test
that the adapter embeds no credential material. The live harness
(`tests/integration/compliance-core-transport.live.mjs`) is gated behind `FSTS_CORE_LIVE_TEST=1`
plus a provisioned Core service identity and secret, and is skipped in CI. A live probe was run
this session against `https://dusty-kookabura-339.convex.cloud` with an **unprovisioned** service
identity:

| Call                                     | Live result                                                                                        |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `transport.health()`                     | `{status: "AVAILABLE", killSwitchEngaged: false, contractVersion: "1.0.0"}`                        |
| `transport.forward()` (unknown identity) | `{ok: false, error: {error: "AUTHENTICATION_FAILED", errorClass: "DOWNSTREAM", retryable: false}}` |

So the transport is proven live end-to-end and fails closed for an unprovisioned identity. A
**successful** authenticated dev exchange cannot yet be produced because Core holds **0
`serviceIdentities` and 0 `apiServiceContracts`** — there is no provisioned Core-side identity to
authenticate against.

**Registered products / scopes / authorization boundaries.** API Hub dev holds 5 systems (FSTS API
Hub, FSTS Compliance Core, FSTS AI Hub, QUALIVANTA, REGIVANTA), 2 services (both
`lifecycle: DEVELOPMENT`, `environment: DEVELOPMENT`), 2 `principalAuthorizations` (both
`DEVELOPMENT`, `ACTIVE`), 2 `serviceIdentities`, 2 `auditEvents`, and **0 `productOnboardings`**.
All 177 functions are internal (90 `internalMutation`, 87 `internalQuery`, 0 public), so the
authorization boundary is fail-closed by construction.

**Outstanding issuer configuration.** `ARMA_TRUSTED_ISSUER` is **unset** on `merry-mockingbird-631`.
`convex/lib/authz.ts` `trustedIssuer()` returns null when it is unset and the authorization path
fails closed. API Hub dev env holds only `API_HUB_ENV`, `API_HUB_SIGNING_ALGORITHM`,
`DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY`.

**Kill-switch status.** Both services are **`killSwitchEngaged: true`** — governed operations are
halted by design.

**Exact conditions to enable governed dev operations.** All of the following, in order:

1. Set `ARMA_TRUSTED_ISSUER` on `merry-mockingbird-631` to the approved dev issuer
   (`https://content-eel-9091.clerk.accounts.dev`) — owner decision **B7**.
2. Provision a Core-side `serviceIdentities` record and an `apiServiceContracts` record for the API
   Hub service identity on `dusty-kookabura-339` (currently 0 of each), with the matching HMAC key
   held as a credential reference.
3. Create at least one `productOnboardings` record for the product being exercised (currently 0).
4. Release the kill switch on the two DEVELOPMENT services (`killSwitchEngaged: false`) — owner
   decision, **not authorized**.
5. Run the live harness with `FSTS_CORE_LIVE_TEST=1` and the provisioned identity/secret.

---

## P0-03 — AI Hub

**Reconciled runtime candidate status.** `standing-dotterel-776`, `lastDeployTime` 2026-12-29
20:04 UTC, `dev/amorebey`. PR #50 head `fcac75c`, CI run `52776115804` **SUCCESS**, OPEN, MERGEABLE.
Env on the deployment holds **only `SERVICE_NAME`**.

**Model gateway / approval / cost governance / audit verification.** `runtimeConfig:summary` on the
live deployment returns:

```json
{
  "approvedProviders": [],
  "logLevel": "info",
  "nodeEnv": "development",
  "paidModelExecutionEnabled": false,
  "policyVersionCompatibility": null,
  "serviceName": "fsts-ai-hub"
}
```

No provider is approved, paid model execution is **disabled**, and no policy version compatibility
is asserted. The gateway, cost pipeline, cost-attempt integration, cost-dispatch-hold, cost-gateway
handoff, cost-pending-settlement, dispatch-gate-coverage, emergency-control, rate-limit and
signed-request suites are present in `convex/` and covered by the CI run above. **Paid model
execution remains disabled** as required.

**Working API Hub and Compliance Core connections.** The repository carries
`connectors/api-hub`, `connectors/compliance-hub`, `connectors/qualivanta` and
`connectors/regivanta`. All are **credential-reference only**: they accept a `baseUrl` and a
`resolveSecret`/token resolver, hold no credential, and no `process.env` reference exists anywhere
in `convex/`. No live base URL is configured on the deployment, so the connections are wired in code
and unit-tested but not pointed at live endpoints. This is the intended credential-reference design,
not a defect.

**Dev credential persistence / isolation.** The dev ECDSA P-256 signing key is persisted outside the
repository at `/root/.fsts-temp/aihub_dev_signing_key.json`, mode `0600`, 458 bytes, keyId
`dev-live-aihub-key-0001`, fingerprint
`5708ff1a2b1b4d314de17918594de2e2296ed0c9dedb61696ffbe282c54947bf`. No key material is in git or in
the deployment env.

**Current CI and deployment status.** CI `52776115804` SUCCESS. `GET
https://standing-dotterel-776.convex.site/v1/health` returns **200** with
`{"architecture":"headless-convex","service":"fsts-ai-hub","status":"ok","version":"0.1.0"}`. The
signed-request contract (`POST /v1/executions/authorize`, canonical string of 16 fields prefixed
`fsts-ai-hub-signed-request-v1`, ECDSA P-256/SHA-256 raw 64-byte `r||s` hex) was previously
exercised live with allow, replay 401, bad capability 403, tampered 401, unknown keyId 401, other
tenant 403, other system 403 and wrong environment 403.

---

## P0-04 — QUALIVANTA

**Scoped R2 credential validation.** All four Addendum 025 §5.3 steps passed for
`fsts-qualivanta-production`: own-bucket `list_objects_v2` (`KeyCount 0`); put/get/delete on
`fsts-selftest/<uuid>.txt` with post-delete HEAD confirming the object is gone; cross-bucket
`list_objects_v2` on `fsts-regivanta-production` returning `AccessDenied`; and target-scoping
evidence. Result recorded in registry §4.4 and the Addendum 027 report.

**Own-bucket read/write test.** PASS (step 2 above).

**REGIVANTA cross-bucket denial.** PASS — `AccessDenied` (step 3 above).

**Dev / preview / production storage isolation.** `qualivanta-system`
(`prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP`) holds `CLOUDFLARE_R2_ACCESS_KEY_ID`,
`CLOUDFLARE_R2_BUCKET_NAME`, `CLOUDFLARE_R2_ENDPOINT` and `CLOUDFLARE_R2_SECRET_ACCESS_KEY` as
**production-only** sensitive variables. `qualivanta-system-staging`
(`prj_mCKDY9UuskaHa91dClaKhRoOgwXY`) holds **0 R2 variables**. All four QUALIVANTA/REGIVANTA Convex
deployments hold **0 R2 variables**. Isolation is intact.

**Staging Convex binding correction.** `qualivanta-system-staging` now points both `preview` and
`production` `NEXT_PUBLIC_CONVEX_URL` at `https://optimistic-caiman-593.convex.cloud`. The
production project `qualivanta-system` points at `https://helpful-woodpecker-132.convex.cloud`.

**Clerk authentication.** `optimistic-caiman-593` `CLERK_JWT_ISSUER_DOMAIN` =
`https://premium-alien-8453.clerk.accounts.dev` (dev instance);
`helpful-woodpecker-132` = `https://clerk.app.qualivanta.tech` (live instance). Vercel publishable
keys match: `pk_test` → `premium-alien-8453.clerk.accounts.dev` for preview/staging, `pk_live` →
`clerk.app.qualivanta.tech` for production.

**Governed hub integration.** `apps/platform/lib/compliance/service-auth-contract.ts` mirrors the
AI Hub service-auth contract (header `keyId`, `timestamp`, `nonce`, `signature`; canonical string
`METHOD\npathname\ntimestamp\nnonce\nlowercase(bodyDigest)`), pure and offline, holding no key
material. `apps/platform/lib/assurance/regivanta-bridge.ts` is the Assurance Bridge producer. The
live signed exchange has never been performed (blocker **QLV-01**, see P0-05).

**Application-level QA verification.** UptimeRobot monitors `805104796 QUALIVANTA System`
(`https://app.qualivanta.tech`) and `805104865 QUALIVANTA Website` (`https://www.qualivanta.tech`)
both report status **2 (up)**. Sentry error-level QA could **not** be verified: the available Sentry
token returns **403 Forbidden** for the `full-stack-tech-solutions/qualivanta-system` issues
endpoint. This is a token-scope limitation, not evidence of a clean Sentry project, and is reported
as an open verification gap.

**Production credential cutover.** Prepared but **not executed**. The scoped product credential is
validated; the shared R2 credential has **not** been revoked (decision D4 / blocker B5, eligible).

---

## P0-05 — REGIVANTA

**Scoped R2 validation.** All four steps passed for `fsts-regivanta-production` (own-bucket list
`KeyCount 0`; put/get/delete self-test; cross-bucket `AccessDenied`; target scoping).

**Own-bucket read/write.** PASS. **QUALIVANTA cross-bucket denial.** PASS (`AccessDenied`).

**Environment isolation.** `regivanta-system` (`prj_IwRO2mNfehpcFxqzGYTvdqbS0an8`) holds the four
R2 variables as **production-only**. `NEXT_PUBLIC_CONVEX_URL` is
`https://perfect-ferret-465.convex.cloud` for production and `https://vivid-pony-158.convex.cloud`
for preview. No R2 variable exists on any Convex deployment.

**Clerk authentication.** `vivid-pony-158` `CLERK_JWT_ISSUER_DOMAIN` =
`https://vast-bluejay-5262.clerk.accounts.dev`; `perfect-ferret-465` =
`https://clerk.app.regivanta.com`. **Blocker B6 remains open:** the Vercel publishable key is
`pk_live` → `clerk.app.regivanta.com` for **both** production and preview, and `CLERK_SECRET_KEY`
is shared across both targets, so the preview environment authenticates against the live Clerk
instance. This is a genuine isolation defect requiring owner action (D7).

**Assurance Bridge V1 compatibility.** REGIVANTA implements the bridge with four HTTP ingress
surfaces in `convex/http.ts` (`/bridge/v1/gold-baseline`, `/bridge/v1/retest-result`, and the
retest-request/dispatch pair), HMAC verification, key-rotation state, a failure-code vocabulary, an
authority split and a release gate (`convex/assuranceBridge.ts`, ~1,500 lines). QUALIVANTA has the
matching producer. The bridge is built and tested offline on both sides; **blocker QLV-01 remains
OPEN** because no live signed exchange between QUALIVANTA and a REGIVANTA deployment has ever
occurred. It is recorded as `BLOCKS_INTERNAL_PRODUCTION` and cannot be cleared from either side
alone.

**Governed hub integration and application verification.** Service-auth contract consumption is
present in the repo; no live hub endpoint is configured (credential-reference design). UptimeRobot
monitors `805104633 REGIVANTA System` (`https://app.regivanta.com`) and `805104775 REGIVANTA
Website` (`https://www.regivanta.com`) both report status **2 (up)**. Sentry error-level QA is not
verifiable with the available token (403), as for QUALIVANTA.

---

## P0-06 — Centralized backup configuration

**Master registry updated with Chat 2's latest changes.** `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`
now records: ARMA System 360 dev last deploy 2026-12-29 23:29 UTC; PATCHES DEFENCE dev last deploy
2026-12-29 23:19 UTC; SERVEXA dev last deploy 2026-12-30 14:42 UTC; a new **§2.3** with the Clerk
issuer for every Chat 2 deployment (ARMA System 360 `prepared-molly-42`, OPERON CRM
`possible-tadpole-35`, PATCHES DEFENCE `mature-phoenix-1255`, SERVEXA `brief-gannet-3507`, ARMA
Cannabis `firm-muskox-5407`), the Vercel projects touched, the fact that ARMA Cannabis was **not**
redeployed after its env change, and Chat 2's four remaining owner actions.

**Backup coverage for each authorized deployment.** Live inventory at 2026-12-30 15:16 UTC: **35
deployments, 19 carrying backups, 29 backups total, all `state: complete`, all storage-included**.
Every core deployment carries at least one backup: `dusty-kookabura-339` (2), `merry-mockingbird-631`
(2), `standing-dotterel-776` (2), `optimistic-caiman-593` (1), `helpful-woodpecker-132` (2),
`vivid-pony-158` (1), `perfect-ferret-465` (1).

**Backups refreshed following authorized configuration changes.** Five backups were requested and
all completed (table in §0). Two superseded archives were retired to stay within the cap of 2 per
deployment; every other recovery point was preserved.

**Renewal before 2027-01-04.** After this run no archive expires before **2027-01-05 18:08 UTC**
(earliest) and the latest expires 2027-01-06 15:16 UTC. The previous 2026-12-31 14:52 UTC exception
no longer exists. Renewal remains due **before 2027-01-04**.

**Backup verification is not disaster recovery.** Every archive is confirmed `complete` and
storage-included by the provider. One archive (Cannabis dev) was previously downloaded and checked
with SHA-256 and `zipfile.testzip()`. **No restore drill has been run against a scratch
deployment**, so operational disaster recovery is **not** claimed from archive integrity alone.

**16 deployments still carry no backup:** `cautious-peacock-467`, `ceaseless-hummingbird-357`,
`chatty-octopus-520`, `cheery-jaguar-311`, `doting-puffin-606`, `elated-chameleon-623`,
`gregarious-stoat-477`, `handsome-ox-126`, `laudable-parakeet-367`, `lovable-mastiff-231`,
`modest-aardvark-280`, `perfect-capybara-241`, `precise-roadrunner-520`, `robust-jaguar-701`,
`tidy-dachshund-729`, `vivid-toad-57`. All are non-core/partner or never-deployed; backing them up
is not authorized in this batch and is recommended separately.

---

## P0-07 — Candidate PR status

All five candidate PRs are **OPEN** and **MERGEABLE**; none has been merged.

| PR   | Repository                     | Head commit | Base branch                       | CI run        | CI      | Remaining defects                                                                        | Deployment consequence if merged                                                    |
| ---- | ------------------------------ | ----------- | --------------------------------- | ------------- | ------- | ---------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- |
| #52  | `thefsts/FSTS-COMPLIANCE-CORE` | `06d2ffb`   | `main`                            | —             | —       | Superseded by #53; must be closed, not merged                                            | None — superseded                                                                   |
| #53  | `thefsts/FSTS-COMPLIANCE-CORE` | `eaed8bb`   | `main`                            | `52775777400` | SUCCESS | None known; bootstrap and production activation still owner-gated                        | Merging to `main` does not deploy; the dev deployment already carries the same code |
| #24  | `thefsts/arma-api-hub`         | `9935f62`   | `main`                            | `52626215163` | SUCCESS | No Core-side service identity or contract provisioned, so the live harness stays skipped | No deploy; dev `merry-mockingbird-631` already carries the transport                |
| #50  | `thefsts/fsts-ai-hub`          | `fcac75c`   | `phase2/integration-candidate`    | `52776115804` | SUCCESS | No live connector base URL configured (by design)                                        | No deploy; docs-only reconciliation on top of the candidate                         |
| #101 | `thefsts/qualivanta`           | `55b482e`   | `chat5/batch12-staging-candidate` | `52623134380` | SUCCESS | QLV-01 (live Assurance Bridge exchange) open; Sentry QA unverifiable                     | No deploy; staging binding already corrected in Vercel                              |
| #63  | `thefsts/regivanta`            | `06edf02`   | `integration/batch-2`             | `52622748853` | SUCCESS | B6 (preview shares the live Clerk key); QLV-01 open                                      | No deploy; preview would still use the live Clerk instance                          |

Merging is owner-gated (decision D6) and was **not** performed.

---

## P0-08 — Final foundational status (one table per system)

Configuration completion is a judgement backed by the evidence cited in the row; it is not a
provider-reported metric.

| System              | Config completion (evidence)                                                                                                                                                     | Dev backend                                                       | Auth                                                                         | Integration                                                                                        | Backup                                                         | Open errors / security defects                                                   | Production readiness                                                                | Remaining genuine owner actions                                                                                           |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| **Compliance Core** | **~90%** — ADR-0005 amended, `auth.config.ts` live, 3 env vars set, 1375 tests + typecheck green, 7 live negative cases rejected, 0 principals/0 roleAssignments                 | **Operational** (dev `dusty-kookabura-339`, 2026-12-30 15:00 UTC) | **Operational** (dev only; issuer verified; bootstrap not executed)          | **Partial** — governed entrypoint live and fail-closed; 0 serviceIdentities, 0 apiServiceContracts | 2 complete storage-included backups, latest 15:13 UTC          | None open; bootstrap intentionally unconsumed                                    | **Not ready** — no production deployment, no production Clerk activation            | D3 execute single-use bootstrap + reconcile synthetic probe; production activation decision                               |
| **API Hub**         | **~80%** — transport implemented + 33/33 unit tests, live probe `AVAILABLE` / `AUTHENTICATION_FAILED`, 5 systems, 2 services, 2 identities, 2 authorizations, 0 public functions | **Operational** (dev `merry-mockingbird-631`)                     | **Fail-closed** — `ARMA_TRUSTED_ISSUER` unset                                | **Partial** — transport proven live; no provisioned Core identity, 0 productOnboardings            | 2 complete storage-included backups, latest 23:20 UTC (Dec 29) | None open; both services `killSwitchEngaged: true` by design                     | **Not ready** — no production deployment                                            | B7 set `ARMA_TRUSTED_ISSUER`; provision Core identity + contract; onboard a product; release kill switch (not authorized) |
| **AI Hub**          | **~85%** — runtimeConfig verified, 0 approved providers, paid execution disabled, `/v1/health` 200, signing key persisted 0600, PR #50 CI green                                  | **Operational** (dev `standing-dotterel-776`)                     | **Service-to-service** ECDSA P-256 signed requests (no Clerk)                | **Partial** — 4 connectors present, credential-reference only, no live base URL                    | 2 complete storage-included backups, latest 23:20 UTC (Dec 29) | None open; paid model execution disabled by policy                               | **Not ready** — no production deployment                                            | Approve a provider + cost policy before any paid execution; production activation decision                                |
| **QUALIVANTA**      | **~85%** — R2 scoped validation PASS (4/4 steps), R2 production-only, staging 0 R2 vars, staging Convex binding corrected, Clerk dev/live split, 2 UptimeRobot monitors up       | **Operational** (dev `optimistic-caiman-593`)                     | **Operational** (dev `premium-alien-8453`, prod `clerk.app.qualivanta.tech`) | **Partial** — service-auth contract mirrored; Assurance Bridge producer present; no live exchange  | 1 complete backup on dev; 2 on prod, latest 15:16 UTC          | QLV-01 open (live bridge exchange never performed); Sentry QA unverifiable (403) | **Blocked** by QLV-01; production Convex `helpful-woodpecker-132` never deployed    | QLV-01 live bridge exchange; Sentry token with read scope; R2 shared-credential cutover (D4/B5, eligible)                 |
| **REGIVANTA**       | **~80%** — R2 scoped validation PASS (4/4 steps), R2 production-only, Clerk dev/live issuers set, Assurance Bridge V1 built with 4 ingress surfaces, 2 UptimeRobot monitors up   | **Operational** (dev `vivid-pony-158`)                            | **Operational, but B6 open** — preview shares the live Clerk key             | **Partial** — bridge built and tested offline; no live exchange; no live hub endpoint              | 1 complete backup on dev; 1 on prod, latest 18:08 UTC (Dec 29) | **B6** preview shares live Clerk key; QLV-01 open; Sentry QA unverifiable (403)  | **Blocked** by B6 and QLV-01; production Convex `perfect-ferret-465` never deployed | D7 provision separate REGIVANTA dev Clerk keys; QLV-01; Sentry token with read scope                                      |

**Portfolio (Chat 2 lane, recorded for completeness):** ARMA System 360 `striped-lemur-561`,
OPERON CRM `nautical-buffalo-821`, PATCHES DEFENCE `combative-peacock-959`, SERVEXA `wooden-eel-922`,
TAYA `clean-marlin-94` and ARMA Cannabis `gregarious-seahorse-139` all have fresh complete backups
after this run. Chat 2's four owner actions remain open (ARMA production Clerk instance, ARMA
Cannabis candidate integration, Cannabis dashboard-only backup refresh, `taya-website` env
confirmation).

---

## Required conclusion

### 1. Are the three core hubs working together?

**Partially — each is operational in development and the contracts between them are proven, but no
governed exchange has completed end-to-end.** Compliance Core's authentication is live and rejects
every unauthorized caller tested; API Hub's governed transport reaches Core live (`health()` →
`AVAILABLE`, contract `1.0.0`) and fails closed for an unprovisioned identity; AI Hub is healthy and
serves its signed-request contract with paid execution disabled. What is missing is a **provisioned
identity**: Core holds 0 `serviceIdentities` and 0 `apiServiceContracts`, API Hub holds 0
`productOnboardings` and has `ARMA_TRUSTED_ISSUER` unset, and both API Hub services have their kill
switch engaged. So the hubs are correctly wired and correctly fail-closed, but they are not yet
transacting.

### 2. Can QUALIVANTA and REGIVANTA use the centralized hubs?

**Not yet in production; in development they are one step away.** Both products have validated
scoped R2 credentials, production-only R2 variable scoping, corrected staging bindings, working
Clerk authentication, and live uptime monitors. Both carry the mirrored service-auth contract and
the Assurance Bridge on their side. What blocks actual use is that neither has a live hub endpoint
configured, neither has a provisioned API Hub service identity on the Core side, and the Assurance
Bridge has never completed a live signed exchange (QLV-01). REGIVANTA additionally has preview
sharing the live Clerk instance (B6).

### 3. What can be completed immediately without owner involvement?

- The backup refresh and renewal work — done in this run (five backups, all complete, no archive
  expiring before 2027-01-05).
- The master registry reconciliation with Chat 2's changes — done in this run.
- Closing the superseded Compliance Core PR #52 (it is superseded by #53) — a housekeeping action
  that needs no owner decision, though merges remain owner-gated.
- Documenting the exact provisioning sequence for a Core service identity and API Hub product
  onboarding, so the owner's approval can be executed in one step.
- Any further read-only verification, including re-running the live transport probe after a
  provisioned identity exists.

### 4. What must the owner approve next?

In priority order:

1. **D3 — execute the single-use Compliance Core bootstrap** on `dusty-kookabura-339` and reconcile
   the suspended synthetic probe tenant. This is the single highest-value unblock: it creates the
   first principal and role assignment.
2. **B7 — set `ARMA_TRUSTED_ISSUER`** on API Hub `merry-mockingbird-631` to the approved dev issuer.
3. **Provision a Core service identity and API service contract** for the API Hub, and onboard one
   product — the precondition for a successful authenticated dev exchange.
4. **Release the API Hub kill switch** on the two DEVELOPMENT services (explicitly not authorized
   today).
5. **D7 — provision separate REGIVANTA development Clerk keys** to close B6.
6. **QLV-01 — authorize the first live QUALIVANTA → REGIVANTA Assurance Bridge exchange.**
7. **D4 / B5 — execute the shared R2 credential cutover and revocation** (now eligible: both scoped
   credentials validated).
8. **D6 — merge the five candidate PRs** (and close #52).
9. **Production activation decisions** for the three core hubs, plus a Sentry token with read scope
   so error-level QA can be verified.

### 5. What remains before foundational configuration is complete?

Four things, in order: **a provisioned identity** (Core bootstrap + Core service identity +
API Hub product onboarding), **a released kill switch** for governed dev operations, **the two
isolation defects** (B6 preview Clerk sharing, QLV-01 live bridge exchange), and **production
activation** for the three core hubs (none has a production deployment; QUALIVANTA and REGIVANTA
production Convex deployments have never been deployed to). Backup coverage is complete for every
core deployment but is not a substitute for a restore drill, which has not been run.

---

## Limitations of this report

- **Sentry error-level QA could not be verified** for QUALIVANTA or REGIVANTA: the available Sentry
  token returns 403 for the issues endpoint. No claim is made about Sentry state.
- **No restore drill** has been performed against a scratch deployment; backup `complete` state and
  archive integrity are not the same as proven disaster recovery.
- **No successful authenticated dev exchange** has been produced because no Core-side service
  identity exists; the live probe demonstrates the transport works and fails closed.
- **Production deployments were not touched.** QUALIVANTA `helpful-woodpecker-132` and REGIVANTA
  `perfect-ferret-465` have never been deployed to.

---

## Files changed in this run

- `docs/operations/FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` — §2 rows, §2.2 PR head, new §2.3, §5 backup
  register, §6 renewal.
- `docs/operations/BATCH-009-ADDENDUM-028-FOUNDATIONAL-CONFIGURATION-CHECKPOINT.md` — this report.
