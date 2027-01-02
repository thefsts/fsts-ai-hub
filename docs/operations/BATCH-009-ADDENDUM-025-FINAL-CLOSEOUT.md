# Batch 009 Addendum 025 — Final Foundational Configuration Closeout

**Owner identity:** `thefsts <amorebey@gmail.com>`
**Prepared by:** Chat 1 — FSTS Master Configuration lane
**Date:** 2026-12-29 (all live reads performed 2026-12-29 18:00–23:05 UTC)
**Scope:** FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA
**Authoritative registry:** `docs/operations/FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`
**Status:** all configuration that does not require owner-held secrets or owner activation
decisions is complete and verified. Four owner decisions and one credential re-delivery remain
(§4, §8). No production activation, no authentication activation, no bootstrap execution, no
credential revocation, no backup deletion and no PR merge was performed.

---

## 1. Configuration completed and verified

| #   | Item                                                                        | Result   | Evidence (live, 2026-12-29)                                                                                                                                                                                                                                                                                                                                                                           |
| --- | --------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | CI green on all five core candidate PRs at their exact head commits         | PASS     | Compliance Core #52 `06d2ffb` run `52601379600`; API Hub #24 `9935f62` run `52626215163`; AI Hub #50 `53cc771` run `52626813848`; QUALIVANTA #101 `55b482e` run `52623134380`; REGIVANTA #63 `06edf02` run `52622748853` — all `completed/success` (§3.1)                                                                                                                                             |
| 2   | R2 bucket inventory — no duplicate buckets created                          | PASS     | Cloudflare API lists exactly two buckets: `fsts-qualivanta-production` (created 2026-12-21T00:58Z) and `fsts-regivanta-production` (created 2026-12-21T00:57Z)                                                                                                                                                                                                                                        |
| 3   | R2 token inventory — no duplicate tokens created                            | PASS     | Three account tokens only: `FSTS-Ninja-Cloudflare-Temp` (`f688ab7b…`, temp, expires 2027-01-05), `fsts-qualivanta-production-rw` (`215fa24b…`, active, issued 2026-12-21T01:17Z), `fsts-regivanta-production-rw` (`673c6308…`, active, issued 2026-12-21T01:14Z)                                                                                                                                      |
| 4   | R2 product tokens are scoped to their own bucket only                       | PASS     | Both tokens: policy `effect: allow`, resource `com.cloudflare.edge.r2.bucket.e795d72e1d78e7db7be43141e19a5c47_default_<own-bucket>` (single resource, no wildcard), permission group `Workers R2 Storage Bucket Item Write`                                                                                                                                                                           |
| 5   | R2 credential values still retrievable from authorised local secure storage | **FAIL** | Secret access keys are not present in any authorised local store and the Cloudflare API cannot return a token secret. Genuine blocker **B1** (§4). No workaround attempted, no token recreated                                                                                                                                                                                                        |
| 6   | Vercel R2 bindings — production only, correct variable contract             | PASS     | `qualivanta-system` (`prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP`) and `regivanta-system` (`prj_IwRO2mNfehpcFxqzGYTvdqbS0an8`) each carry exactly `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME`, all `target: ["production"]`, `type: sensitive` (values unreadable — expected)                                                       |
| 7   | R2 isolation — no development or preview access to production storage       | PASS     | `qualivanta-system-staging` (`prj_mCKDY9UuskaHa91dClaKhRoOgwXY`) carries **zero** `CLOUDFLARE_R2_*` variables; no preview/development target on either production project carries an R2 variable; no Convex deployment (`optimistic-caiman-593`, `helpful-woodpecker-132`, `vivid-pony-158`, `perfect-ferret-465`) carries any R2/storage variable — R2 is consumed only by the Vercel server runtime |
| 8   | Shared R2 credential retained, not revoked                                  | PASS     | `FSTS-Ninja-Cloudflare-Temp` remains active with `last_used 2026-12-29T20:05Z`; no revocation performed (revocation is gated on separately authorised cutover, §8 D4)                                                                                                                                                                                                                                 |
| 9   | FSTS Core Identity Clerk issuer live and resolvable                         | PASS     | Issuer `https://content-eel-9091.clerk.accounts.dev`; OIDC discovery and JWKS resolve; signing key `kid ins_3OAGHfNZ8ldBJDye5zu6OiQ1rVp`, `RS256`; JWT template `convex`, audience `convex`; owner subject `user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`                                                                                                                                                         |
| 10  | Core Identity configuration prepared against the real implementation        | PASS     | Validated against `convex/lib/bootstrap.ts` (`assertApprovedBootstrapIdentity` exact `<issuer>                                                                                                                                                                                                                                                                                                        | <subject>`equality,`parseTokenIdentifier`split on first` | `), `convex/auth.config.ts` (`providers: []` fail-closed), and the two structural tests that must change in the activation commit (§5.1) |
| 11  | Compliance Core bootstrap preconditions read live                           | PASS     | `bootstrap:status` → `{authIssuerConfigured:false, bootstrapConfigured:true, consumedAt:null, initialized:false, ownerIdentityConfigured:false, blockingTenantCount:0, tenantCount:1, syntheticProbeTenantCount:1}` — bootstrap is unconsumed and no blocking tenant exists                                                                                                                           |
| 12  | Live human authentication remains disabled everywhere                       | PASS     | Compliance Core `convex/auth.config.ts` still `providers: []`; API Hub has no `convex/auth.config.ts` and `ARMA_TRUSTED_ISSUER` is unset on `merry-mockingbird-631`; no deploy of an enabled provider; no bootstrap mutation executed; bootstrap token not consumed                                                                                                                                   |
| 13  | API Hub governed machine identities active (development)                    | PASS     | `merry-mockingbird-631`: `local-dev-key-qualivanta-0001` and `local-dev-key-regivanta-0001` both `state: ACTIVE`, HMAC-SHA256; two `principalAuthorizations` `ACTIVE`, `principalType: SERVICE`, `global: false`, `environments: ["DEVELOPMENT"]`, scoped to `sys_189d4076…` and `sys_58064551…`; 5 systems registered; 0 product onboardings; 2 audit events                                         |
| 14  | AI Hub signed-request contract exercised live (real, not mocked)            | PASS     | `POST https://standing-dotterel-776.convex.site/v1/executions/authorize` — allow plus replay, scope, tamper, unknown-key, tenant, system and environment denials all behave as designed (§3.2)                                                                                                                                                                                                        |
| 15  | Convex environment variables verified per core deployment                   | PASS     | Compliance Core dev: `FSTS_BOOTSTRAP_TOKEN` only. API Hub dev: `API_HUB_ENV`, `API_HUB_SIGNING_ALGORITHM`, `DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY`. AI Hub dev: `SERVICE_NAME`. QUALIVANTA dev/prod and REGIVANTA dev/prod: Clerk issuer + secret + publishable key per environment, no cross-environment reuse                                                                       |
| 16  | Sentry and UptimeRobot configured for the customer-facing systems           | PASS     | Sentry org `full-stack-tech-solutions` with projects `qualivanta-system` and `regivanta-system`; DSN/auth/org/project variables present in the production Vercel targets. UptimeRobot: 4 monitors (`805104796`, `805104865`, `805104633`, `805104775`) all status 2 (up)                                                                                                                              |
| 17  | Backup inventory re-verified live and register reconciled                   | PASS     | 21 backups on 19 deployments, every one `state: complete`; 16 deployments carry no backup (never-deployed / empty systems). All 21 were downloaded, SHA-256'd and CRC-checked in Addendum 023. No backup deleted or recreated                                                                                                                                                                         |
| 18  | Authorised no-cost renewals executed; last valid recovery point preserved   | PASS     | Renewal batch 2026-12-29 18:08 / 19:29 / 19:50 / 20:07 / 22:15 UTC now covers every deployment that previously held a backup; all expire 2027-01-05. The one archive expiring 2026-12-31 14:52 UTC (`gg2a6agab0ydrj80008w8745jh8mqfnc`) is superseded by a newer storage-included backup on the same deployment and is being allowed to lapse, not deleted (§5.4)                                     |
| 19  | Registry corrected from live reads                                          | PASS     | `merry-mockingbird-631` last deploy corrected to 2026-12-29 22:09 UTC; Addendum 025 re-verification note added (§5 of the registry)                                                                                                                                                                                                                                                                   |
| 20  | Verified-backup vs operational-DR distinction preserved                     | PASS     | Archive integrity is proven; a logical restore drill has **not** been run, so operational disaster recovery is not claimed (risk R6)                                                                                                                                                                                                                                                                  |

---

## 2. Remaining configuration

Only four configuration items remain, and every one of them is gated on an owner action rather
than on engineering work:

1. **R2 product-scoped secret values** — the two access-key secrets must be re-delivered once
   (B1). Once received, four `sensitive` Vercel values per project are written and the own-bucket
   allow / cross-bucket deny test is executed (§5.3).
2. **Core Identity activation** — a one-file diff plus two test updates plus two environment
   variables, held ready for approval (§5.1).
3. **API Hub trusted issuer** — one environment variable on `merry-mockingbird-631`, held ready
   (§5.2).
4. **Bootstrap execution** — two owner-gated mutations, held ready with a rollback that changes
   no data (§5.1).

Nothing else in the five foundational systems is unconfigured. Backup renewal is on a calendar
cadence, not a configuration gap: the next window opens 2027-01-04 (§5.4).

---

## 3. Actual runtime and CI results

### 3.1 CI — verified at the exact head commit of each candidate PR

| System          | Repo                           | PR   | Head      | Workflow                | Run id        | Result  |
| --------------- | ------------------------------ | ---- | --------- | ----------------------- | ------------- | ------- |
| Compliance Core | `thefsts/FSTS-COMPLIANCE-CORE` | #52  | `06d2ffb` | Compliance Core Quality | `52601379600` | success |
| API Hub         | `thefsts/arma-api-hub`         | #24  | `9935f62` | CI                      | `52626215163` | success |
| AI Hub          | `thefsts/fsts-ai-hub`          | #50  | `53cc771` | CI                      | `52626813848` | success |
| QUALIVANTA      | `thefsts/qualivanta`           | #101 | `55b482e` | Chat 4 QA Capabilities  | `52623134380` | success |
| REGIVANTA       | `thefsts/regivanta`            | #63  | `06edf02` | CI                      | `52622748853` | success |

All five PRs are open, `MERGEABLE` and `CLEAN`. No PR was merged (merge is an owner decision,
§8 D6).

### 3.2 AI Hub — real authenticated runtime test against live development

Deployment `standing-dotterel-776`, endpoint
`https://standing-dotterel-776.convex.site/v1/executions/authorize`, ECDSA P-256/SHA-256
signature over the 17-field canonical string, key `dev-live-aihub-key-0001`.

| Case                                     | Expected | Actual                                                                                       |
| ---------------------------------------- | -------- | -------------------------------------------------------------------------------------------- |
| Valid signed request                     | 200      | 200 `decision: allow`, `reasonCode: authorized`, `authorizedScopes: ["execution:authorize"]` |
| Replay of the same nonce/idempotency key | 401      | 401 `replay_detected`                                                                        |
| Capability `execution:admin`             | 403      | 403 `authorization_denied`                                                                   |
| Tampered payload (digest mismatch)       | 401      | 401 `authentication_failed`                                                                  |
| Unknown `keyId`                          | 401      | 401 `authentication_failed`                                                                  |
| Foreign tenant                           | 403      | 403 `authorization_denied`                                                                   |
| Foreign connected system                 | 403      | 403 `authorization_denied`                                                                   |
| Foreign environment (`production`)       | 403      | 403 `authorization_denied`                                                                   |

Persistence confirmed after the allow: `auditEvents` row `execution.authorize.allowed`
(actorKey `dev-live-aihub-key-0001`, actorType `service`, previousHash `GENESIS`,
integrityHash `5411166a…`), `ingressIdempotencyRecords`, `serviceRequestNonces`, and
`ingressRateLimits` (global 10000, service_identity 600, tenant 3000 per 60 s window).

### 3.3 Compliance Core — live bootstrap state

`bootstrap:status` on `dusty-kookabura-339` returns `initialized: false`, `consumedAt: null`,
`bootstrapConfigured: true`, `authIssuerConfigured: false`, `ownerIdentityConfigured: false`,
`blockingTenantCount: 0`, `tenantCount: 1`, `syntheticProbeTenantCount: 1`. The bootstrap token
is present but unconsumed; the single existing tenant is the synthetic probe tenant.

### 3.4 API Hub — live development state

Two scoped service identities `ACTIVE`; two matching `principalAuthorizations` `ACTIVE`
(`DEVELOPMENT`, non-global); both services still carry `killSwitchEngaged: true`, so no live
service traffic is possible until the kill switch is released under separate authorisation.
Five systems registered (API Hub, Compliance Core, AI Hub, QUALIVANTA, REGIVANTA); zero
product onboardings; two audit events from the Addendum 023 authorisation grant.

### 3.5 Backups — live re-verification

21 backups across 19 deployments, all `complete`; earliest expiration 2026-12-31 14:52 UTC on
the superseded non-storage archive; every other archive expires 2027-01-05.

---

## 4. Exact credential or access blockers

| Id  | Blocker                                                                                                                                                                                                                                                                                                                                     | Exact action required by owner                                                                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| B1  | **R2 product-scoped secret access keys are not in any authorised local store** and cannot be retrieved through the Cloudflare API.                                                                                                                                                                                                          | Deliver the secret access key for `fsts-qualivanta-production-rw` and for `fsts-regivanta-production-rw` once, through the secure channel. This request is made once; it will not be repeated. |
| B2  | **Core Identity activation is not authorised** (Addendum 024B: prepare only).                                                                                                                                                                                                                                                               | Authorise the activation commit described in §5.1. Until then `providers: []` stays and all authenticated paths fail closed.                                                                   |
| B3  | **Bootstrap execution is not authorised**; `convex run` has no `--identity` option, so the mutation must be called by a client holding a real Clerk JWT.                                                                                                                                                                                    | Authorise execution and present the owner's Clerk session JWT to the invocation in §5.1.3.                                                                                                     |
| B4  | **Partner/client deployments need separate authorisation** for backup renewal and any configuration change (PATCHES DEFENCE, FSTS TAYA, FSTS SERVEXA, ARMA System 360, ARMA Cannabis System, OPERON CRM, Law Shield, APEX TRIBUTUM AI, Civic Stone Tax, Euphoric LS, FSTS Corporate Website Leads, Goodie Box, LoanExis, SafePlay Network). | Separate written authorisation per system before any further action on those deployments.                                                                                                      |
| B5  | **Shared R2 credential cutover not authorised**; `FSTS-Ninja-Cloudflare-Temp` is retained by design.                                                                                                                                                                                                                                        | Authorise cutover only after B1 validation passes. Revocation is a separate, later authorisation.                                                                                              |

---

## 5. Changes prepared for activation

### 5.1 FSTS Core Identity — Compliance Core (ready, not applied)

**5.1.1 `convex/auth.config.ts`** — replace the default export with:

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

The surrounding explanatory comment block stays; only the default export changes.

**5.1.2 Test updates required in the same commit** (both currently assert the fail-closed state
and would fail otherwise):

- `tests/phase10-caller-identity.test.mjs` — test `"auth config: ships with no identity
provider (fail closed)"` asserts `providers: []` and that no `domain: "` or
  `.clerk.accounts.dev` appears in executable code. Replace with a test asserting exactly one
  provider, `domain: "https://content-eel-9091.clerk.accounts.dev"`, `applicationID: "convex"`.
- `tests/phase10-bootstrap-identity-binding.test.mjs` — test `"structural: auth.config.ts stays
fail-closed (empty providers)"` asserts `providers:\s*\[\s*\]`. Replace with an assertion that
  the approved issuer and `applicationID` are present and that the file still documents
  `FSTS_BOOTSTRAP_OWNER_IDENTITY` and `FSTS_AUTH_ISSUER_DOMAIN`.

**5.1.3 Environment variables (set before the activation deploy):**

```bash
node node_modules/convex/bin/main.js env set \
  FSTS_AUTH_ISSUER_DOMAIN https://content-eel-9091.clerk.accounts.dev \
  --deployment dusty-kookabura-339
node node_modules/convex/bin/main.js env set \
  FSTS_BOOTSTRAP_OWNER_IDENTITY \
  "https://content-eel-9091.clerk.accounts.dev|user_3OAR4bVznxZjAYs3v2JFQUFjZ9N" \
  --deployment dusty-kookabura-339
```

**5.1.4 Deploy** the activation commit to `dusty-kookabura-339` with the Compliance Core deploy
key. `auth.config.ts` is static, so the deploy itself is the activation event; the env
variables are read by `convex/lib/bootstrap.ts`, not by `auth.config.ts`, and can be set
before or after.

**5.1.5 Bootstrap invocation (owner JWT required):** `convex run` cannot supply a caller
identity, and there is no `convex/http.ts`. The mutation must be called by a Convex client
carrying the owner's Clerk JWT:

```ts
import { ConvexHttpClient } from "convex/browser";
import { api } from "../convex/_generated/api";

const client = new ConvexHttpClient("https://dusty-kookabura-339.convex.cloud");
client.setAuth(ownerClerkJwt); // JWT template `convex`, audience `convex`
await client.mutation(api.bootstrap.initialize, {
  bootstrapToken: process.env.FSTS_BOOTSTRAP_TOKEN,
  tenantId,
  name,
  slug,
  principalId,
  displayName,
  email,
});
```

The mutation enforces, in order: `ctx.auth.getUserIdentity()` non-null; exact
`<issuer>|<subject>` equality with `FSTS_BOOTSTRAP_OWNER_IDENTITY`; issuer equality with
`FSTS_AUTH_ISSUER_DOMAIN`; `bootstrapToken` length ≥ 32 and equality with `FSTS_BOOTSTRAP_TOKEN`;
and `assertBootstrapNotConsumed` (no `systemState` bootstrap record, zero blocking tenants, zero
existing principals). It writes the `bootstrap` system-state record and a
`bootstrap.initialize` audit event, and fixes the principal role to `FSTS_OWNER_ADMIN`.

**5.1.6 Preconditions verified:** `bootstrap:status` shows `consumedAt: null`,
`initialized: false`, `blockingTenantCount: 0`, `tenantCount: 1` (the synthetic probe tenant).

**5.1.7 Single-use enforcement:** the `bootstrap` record in `systemState` is written in the same
mutation; `assertBootstrapNotConsumed` blocks a second call on the presence of that record, on
any blocking tenant, or on any existing principal. The second bootstrap mutation
(`bootstrap.reconcileSyntheticProbe`) re-checks the same identity binding and only reclassifies
the existing probe tenant (`classification: SYNTHETIC_PROBE`, `status: SUSPENDED`) — it is
non-destructive and does not grant privileges.

**5.1.8 Rollback:** revert `convex/auth.config.ts` to `providers: []`, redeploy, and unset the
two environment variables. No data change is required because the rollback only closes the
authentication path; the bootstrap record, if written, stays as the single-use marker.

### 5.2 API Hub — trusted issuer (ready, not applied)

```bash
node node_modules/convex/bin/main.js env set \
  ARMA_TRUSTED_ISSUER https://content-eel-9091.clerk.accounts.dev \
  --deployment merry-mockingbird-631
```

`convex/lib/authz.ts` reads `ARMA_TRUSTED_ISSUER`; when unset, `trustedIssuer()` returns null
and `getVerifiedSubject` fails closed. API Hub has no `convex/auth.config.ts` by design
(ADR-0005 §Decision 2) and all 177 functions are internal (90 internalMutation, 87
internalQuery, 0 public, no `convex/http.ts`), so this variable alone creates no public
authenticated surface. Setting it is only meaningful together with an owner-approved issuer and
a principal authorisation for the human owner, neither of which exists yet.

### 5.3 R2 credential bindings (ready once B1 is resolved)

| Consumer (Vercel project) | Target     | Variable                          | Value                                                                   |
| ------------------------- | ---------- | --------------------------------- | ----------------------------------------------------------------------- |
| `qualivanta-system`       | production | `CLOUDFLARE_R2_ENDPOINT`          | `https://e795d72e1d78e7db7be43141e19a5c47.r2.cloudflarestorage.com`     |
| `qualivanta-system`       | production | `CLOUDFLARE_R2_BUCKET_NAME`       | `fsts-qualivanta-production`                                            |
| `qualivanta-system`       | production | `CLOUDFLARE_R2_ACCESS_KEY_ID`     | access key id of token `fsts-qualivanta-production-rw` (owner delivery) |
| `qualivanta-system`       | production | `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | secret of token `fsts-qualivanta-production-rw` (owner delivery)        |
| `regivanta-system`        | production | `CLOUDFLARE_R2_ENDPOINT`          | `https://e795d72e1d78e7db7be43141e19a5c47.r2.cloudflarestorage.com`     |
| `regivanta-system`        | production | `CLOUDFLARE_R2_BUCKET_NAME`       | `fsts-regivanta-production`                                             |
| `regivanta-system`        | production | `CLOUDFLARE_R2_ACCESS_KEY_ID`     | access key id of token `fsts-regivanta-production-rw` (owner delivery)  |
| `regivanta-system`        | production | `CLOUDFLARE_R2_SECRET_ACCESS_KEY` | secret of token `fsts-regivanta-production-rw` (owner delivery)         |

`CLOUDFLARE_R2_STORAGE_LIMIT_BYTES` is in the REGIVANTA `.env.example` contract but is a policy
value, not a credential; it is not set and is not a blocker.

**Validation sequence after B1 (all four steps required, in order):** (1) list the bucket with
the scoped key; (2) put, get and delete one synthetic object under a `fsts-selftest/` prefix;
(3) attempt the same list on the other product's bucket and confirm denial; (4) confirm no
development or preview credential can reach either production bucket. Only after all four pass
is the shared-credential cutover (B5) eligible for authorisation.

### 5.4 Backup renewal procedure (executed, no cost, no deletion)

Renewal is a single call per deployment, and the manual cap is two backups per deployment with
seven-day retention:

```bash
curl -s -X POST "https://<deployment>.convex.cloud/api/v1/backups/request" \
  -H "Authorization: Convex <team-token>" \
  -H "Content-Type: application/json" \
  -d '{"includeStorage":true}'
```

The renewal batch run on 2026-12-29 (18:08 / 19:29 / 19:50 / 20:07 / 22:15 UTC) covers every
deployment that held a backup; every archive now expires 2027-01-05. The single archive expiring
2026-12-31 14:52 UTC (`gg2a6agab0ydrj80008w8745jh8mqfnc`, non-storage, 716 bytes) is **not** the
last valid recovery point — the same deployment already holds the storage-included
`gg23wdbmwyj9041p4a64pnw44s8n0tyd` expiring 2027-01-05 18:08 UTC — so it is allowed to lapse
rather than deleted. Next renewal window: **2027-01-04**. Renewal of partner/client deployments
requires B4 authorisation.

---

## 6. Remaining security risks

| Id  | Risk                                                                                                                                                                                                                                | Severity | Mitigation / status                                                                                                           |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| R1  | Compliance Core has **no human owner principal**: authentication is closed and bootstrap has not run, so no authenticated operator path exists.                                                                                     | Medium   | Deliberate fail-closed state; ready-to-execute activation package in §5.1.                                                    |
| R2  | API Hub has **no human authentication path** at all: no `auth.config.ts`, `ARMA_TRUSTED_ISSUER` unset, all 177 functions internal.                                                                                                  | Medium   | Fail-closed by design (ADR-0005); no public surface to attack.                                                                |
| R3  | Both API Hub development services carry `killSwitchEngaged: true`, so the activated service identities cannot serve traffic.                                                                                                        | Low      | Intentional safety hold; releasing the kill switch is a separate authorisation.                                               |
| R4  | The R2 product-scoped credentials have **never been used** (`last_used: None`), so own-bucket allow and cross-bucket deny are unproven, and the existing `sensitive` Vercel values cannot be confirmed to match the current tokens. | Medium   | B1; validation sequence in §5.3 must pass before any production upload is relied on.                                          |
| R5  | The shared R2 credential `FSTS-Ninja-Cloudflare-Temp` remains active alongside the two product-scoped tokens.                                                                                                                       | Medium   | Retained by design until B1 validation; cutover and revocation are separately authorised (B5, §8 D4).                         |
| R6  | **Operational disaster recovery is not proven.** Archive integrity (SHA-256 + CRC) is verified, but no logical restore drill has been run against a scratch deployment.                                                             | Medium   | Explicitly not claimed as DR; a restore drill needs a scratch deployment and is out of scope of this directive.               |
| R7  | Backup retention is 7 days with a manual cap of 2 per deployment and scheduled backups disabled, so recovery depends on a manual weekly renewal.                                                                                    | Medium   | Documented cadence (§5.4); next window 2027-01-04; 16 deployments have no backup at all (mostly never-deployed systems).      |
| R8  | The AI Hub development service-identity private key exists only as ephemeral sandbox state, not in a durable secret store.                                                                                                          | Medium   | The key is development-only and scoped to `execution:authorize`; it must be rotated or stored before any non-development use. |
| R9  | QUALIVANTA staging (`qualivanta-system-staging`) shares one `NEXT_PUBLIC_CONVEX_URL` value between preview and production, so environment separation is unverifiable there.                                                         | Low      | Pre-existing, recorded in the registry §4.2; no production deployment has occurred.                                           |
| R10 | Five candidate PRs remain unmerged, so the verified CI state is not yet the state of any protected branch.                                                                                                                          | Low      | Owner merge decision (§8 D6); CI is green at each exact head.                                                                 |

---

## 7. Candidate PR recommendations

| PR   | Repo                           | Head      | CI      | Recommendation                                                                                                                                                                                                                                           |
| ---- | ------------------------------ | --------- | ------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| #52  | `thefsts/FSTS-COMPLIANCE-CORE` | `06d2ffb` | success | **Merge after the Core Identity activation decision.** The branch is the tenant-bootstrap/authorization candidate; merging before activation is safe because `providers: []` keeps auth closed, but the activation commit (§5.1) must land on top of it. |
| #24  | `thefsts/arma-api-hub`         | `9935f62` | success | **Merge.** Compliance Core transport candidate; CI green after the prettier repair.                                                                                                                                                                      |
| #50  | `thefsts/fsts-ai-hub`          | `53cc771` | success | **Merge.** Integration reconciliation candidate; carries the registry and this closeout.                                                                                                                                                                 |
| #101 | `thefsts/qualivanta`           | `55b482e` | success | **Merge after owner review of the staging Convex/Clerk binding correction.**                                                                                                                                                                             |
| #63  | `thefsts/regivanta`            | `06edf02` | success | **Merge.** Convex module-name repair; CI green.                                                                                                                                                                                                          |

No merge was performed by this lane.

---

## 8. Genuine owner decisions still required

| Id  | Decision                                                                                                                                                               |
| --- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | **Re-deliver the two R2 product-scoped secret access keys once** (B1). Without them the isolation test cannot be executed and the shared credential cannot be retired. |
| D2  | **Authorise Core Identity activation** — the `auth.config.ts` provider change, the two test updates, and the two environment variables on `dusty-kookabura-339` (B2).  |
| D3  | **Authorise bootstrap execution** with a real owner Clerk JWT, and separately the synthetic-probe reconciliation (B3).                                                 |
| D4  | **Authorise the R2 shared-credential cutover and later revocation** — only after the §5.3 validation passes (B5).                                                      |
| D5  | **Authorise any action on partner/client deployments** — backup renewal and configuration changes require separate written authorisation per system (B4).              |
| D6  | **Merge the five candidate PRs** (§7).                                                                                                                                 |

---

## 9. Explicitly not done

No production activation; no production credential cutover; no core authentication activation;
no bootstrap execution; no shared-credential revocation; no PR merge; no destructive database
operation; no Stripe change; no new spending or paid upgrade; no duplicate R2 token or bucket;
no backup deleted or recreated; no secret value written to a log, report, commit or chat.
