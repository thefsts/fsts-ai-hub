# BATCH 009 ADDENDUM 016 — P0 Configuration Execution and Production Backend Recovery

**Lane:** Chat 1 — FSTS Master Configuration PM (centralized configuration lane)
**Date:** 2026-12-29
**Scope:** P0 configuration execution and production backend recovery. General feature
development, new spending, destructive actions and unapproved production activation
remained prohibited.
**Result type:** execution report. Every section below states whether the item was
actually applied, independently verified, blocked or left to the owner.

---

## 1. Configuration actually applied

These changes were executed in this addendum. Each is a verified configuration
defect correction or a controlled development-deployment repair.

### 1.1 OPERON CRM — production `CONVEX_DEPLOYMENT` set

`groovy-mouse-304` (project 1818848) was missing `CONVEX_DEPLOYMENT`, which its own
`envValidation.ts` marks `required: true`. The variable was set. `GET /http/health`
now returns `{"ok":true,"missingRequired":[],"warnings":[]}` (previously `ok:false`
with `missingRequired: ["CONVEX_DEPLOYMENT"]`).

### 1.2 OPERON CRM — development backend recovered from a verified candidate

The development deployment `nautical-buffalo-821` was empty. The verified candidate
`harden/go-live-certification` (`aad926b`) was deployed: **2,163 functions**. The
Dispatch authorization repair (`requireOrgMember → requireUserIdentity →
requireMatchingIdentity`) is present in the deployed source. All five modules
(Geofence, Campaigns, Workforce, Social Media Marketing, Dispatch) now reject
unauthenticated calls with `Not authenticated`.

### 1.3 OPERON CRM — GitHub Actions secret installed

`CONVEX_DEPLOY_KEY` was installed into `thefsts/operon-crm` Actions secrets via the
GitHub sealed-box API (`PUT /repos/thefsts/operon-crm/actions/secrets/CONVEX_DEPLOY_KEY`,
HTTP 204, `updated_at 2026-12-29T16:48:05Z`). The value was never printed.

### 1.4 ARMA — production deploy-key rotation (credential containment)

ARMA had exactly two deploy keys in its history: production id `2046797` and preview
id `1171612`. Two live consumers were found, both Vercel `CONVEX_DEPLOY_KEY`
(production target only): `arma-sentinel` and `arma-command-center`.

A new production key `arma-vercel-prod-2026-12-29` (id `8902344`) was created,
installed into both Vercel projects, and verified working **before** the old
production key and the preview key were revoked. `https://sentinel.arma360systems.com`
still returns 200 after the rotation.

### 1.5 REGIVANTA — development backend repaired (`vivid-pony-158`)

The empty development backend was repaired from the verified integration candidate
`integration/batch-2` (`aee8007`). A blocking defect was found and fixed:

- Convex rejects module paths containing hyphens:
  `InvalidConfig: Invalid module path 'renewals-logic.js'`.
- Six internal logic modules were renamed to underscore names
  (`costGuard_logic.ts`, `costGuard_scan_logic.ts`, `finance_logic.ts`,
  `finance_query_bounds.ts`, `finance_scheduled_logic.ts`, `renewals_logic.ts`) and
  57 referencing files were updated. None of the six exports a Convex function
  (confirmed post-deploy as internal-only), so no API path changed.

Fix branch: `fix/batch009-addendum016-convex-module-names`, PR **#63** (base
`integration/batch-2`). Deployed result: **423 functions, 77 modules, 8 HTTP
actions** (previously 0). Schema validation passed (102 `defineTable` calls).

### 1.6 QUALIVANTA — staging backend repaired (`optimistic-caiman-593`)

The Batch 12 staging candidate `chat5/batch12-staging-candidate` (`e92f6e4`, code
head `95da799`) could not bundle. Two defects were found and fixed:

- `convex/tests/support/*.ts` import `vitest` and `node:crypto`. Convex skips
  `*.test.ts` but bundles support files. `support/` was moved to
  `apps/platform/tests/support/` and the 8 test imports were updated.
- `convex/lib/run-worker-auth.ts` has a hyphen in its module path. Renamed to
  `run_worker_auth.ts`; 12 code and 4 documentation references were updated. The
  module exports no Convex function (internal helper only).

Fix branch: `fix/batch009-addendum016-qualivanta-convex-deploy`, PR **#101** (base
`chat5/batch12-staging-candidate`). Deployed result: **217 functions, 31 modules**
(was 107 functions, 17 modules). The additive schema (36 additive, 0 incompatible,
30 → 60 tables) validated.

### 1.7 Mandatory GitHub commit identity correction

Per the P0 mandatory identity directive, `git config --local user.name thefsts` and
`user.email amorebey@gmail.com` were set in all eight FSTS repositories in the
workspace (`FSTS-COMPLIANCE-CORE`, `TAYA`, `arma-api-hub`,
`arma-partner-api-sandbox`, `fsts-ai-hub`, `operon-crm`, `qualivanta`, `regivanta`)
plus the newly cloned `lawshield`. `git var GIT_AUTHOR_IDENT` and
`GIT_COMMITTER_IDENT` were verified in every repository.

Two commits from this lane carried the unauthorized `FSTS Chat1 Config
<chat1@fsts.local>` identity:

- REGIVANTA `36d2485` — the Master PM had already placed corrective commit
  `feffd7d` on top. The local branch was fast-forwarded to it; nothing was
  reverted or force-pushed.
- QUALIVANTA `ebb97d8` — no corrective commit existed. A no-content commit
  `f42e285` (`chore: retrigger preview with authorized FSTS GitHub identity (no
  content changes)`) was added with the authorized identity and pushed
  fast-forward.

### 1.8 Temporary verification credentials (created and removed)

Least-privilege read-only deploy keys were created to inspect the Law Shield
deployments and were deleted immediately after verification. Law Shield production
`perfect-capybara-241` is back to its single pre-existing key (`law shield`,
id `4539675`); development `modest-aardvark-280` has none.

### 1.9 Documents added

- `docs/operations/HUB-TRANSPORT-CONTRACT-RECONCILIATION.md` (P4 deliverable).
- This report.
- `batch009Addendum016` registry block in `config/integrations.json`.
- Configuration matrix §28.

---

## 2. Configuration independently verified

### 2.1 Production backends — no backend defect (P1)

| Deployment | Records examined | Errors | Error source | Cron health |
| --- | --- | --- | --- | --- |
| ARMA `wry-starling-882` (prod) | 500 | 29 | all `HttpApi` synthetic probes | 466 Cron calls, 0 errors |
| ARMA `striped-lemur-561` (dev) | 166 | — | — | healthy |
| OPERON `groovy-mouse-304` (prod) | 507 | 12 | all synthetic probes | healthy |
| OPERON `nautical-buffalo-821` (dev) | 36 | — | — | healthy |

Every production error was an unauthenticated HTTP probe with synthetic arguments or
a nonexistent function — i.e. correct authorization/validation rejections, not a
backend fault. The single verified configuration defect was OPERON's missing
`CONVEX_DEPLOYMENT` (§1.1). No speculative production redeployment was performed.

### 2.2 Deny-by-default verified live on both repaired development backends

- REGIVANTA `vivid-pony-158`: `accessGrants:list`, `aiInvestigation:list`,
  `certification:platformAudit` all return
  `Uncaught Error: UNAUTHENTICATED at requireIdentity (convex/authz.ts:62:9)`.
- QUALIVANTA `optimistic-caiman-593`: `users:me` and `projects:listMine` return
  `ConvexError {code: "UNAUTHENTICATED", message: "Authentication is required."}`;
  `notifications:unreadCount` fails argument validation before auth (expected).

### 2.3 Independent provider configuration (QUALIVANTA vs REGIVANTA)

| Provider | QUALIVANTA | REGIVANTA | Independent? |
| --- | --- | --- | --- |
| Clerk issuer | `https://premium-alien-8453.clerk.accounts.dev` | `https://vast-bluejay-5262.clerk.accounts.dev` | YES — distinct instances |
| Sentry project | `qualivanta-system` (4512636499001344) | `regivanta-system` (4511976284946432) | YES |
| R2 bucket | `fsts-qualivanta-production` | `fsts-regivanta-production` | YES — distinct buckets |
| UptimeRobot monitors | 805104796 (system), 805104865 (website) | 805104633 (system), 805104775 (website) | YES |
| Vercel projects | `qualivanta-system` prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP, `qualivanta-system-staging` prj_mCKDY9UuskaHa91dClaKhRoOgwXY, `qualivanta-site` prj_RSN65ZJwhto58T3w8umWVNbPjzJn | `regivanta-system` prj_IwRO2mNfehpcFxqzGYTvdqbS0an8, `regivanta-website` prj_CmzlvOZZoGnFnFJjfzAiltKKt2VK | YES |

Vercel production env var names verified present on both system projects:
`CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL`,
`NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`,
`CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`,
`CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME`, plus the product
specific `QUALIVANTA_*` / `UPTIMEROBOT_API_KEY` variables. Sensitive values are
write-only via the Vercel API, so placement is verified by variable presence only.

### 2.4 QUALIVANTA deployment protection preserved

`qualivanta-system` still carries `ssoProtection.deploymentType: "all"`. It was not
changed or removed; removal remains an owner decision.

### 2.5 Law Shield — independent partner project (P6)

- Convex project **3095920** "Law Shield (Partner System)", slug `law-shield`,
  team 447824, region `aws-us-east-1`.
- Production `perfect-capybara-241`: **54 functions, 10 modules** (26 Mutation,
  24 Query, 4 HttpAction), `/version` 200. Modules: `admin/e2eSeed`,
  `arma/ingest`, `arma_receiver/receiverMutations`, `destruction/destruction`,
  `disclosures/index`, `evidence/evidence`, `exports/index`,
  `frontend/readModels`, `holds/legalHolds`, `retention/retentionPolicies`.
- Development `modest-aardvark-280`: **0 functions, 0 env vars** (empty).
- Production env var names: `ARMA_TO_LAW_SHIELD_HMAC_SECRET`,
  `LAW_SHIELD_ARMA_INTEGRATION_DISABLED`, `LAW_SHIELD_E2E_SEED_TOKEN`,
  `LAW_SHIELD_INTEGRATION_PROCESSOR_TOKEN`, `LAW_SHIELD_TO_ARMA_HMAC_SECRET`.
- Vercel: `lawshield-system` prj_KxtUIBywtzeSOMtJt10FbLQnhA67 and
  `law-shield-website` prj_EV9SdRaifUx8kHABZRxApemGnWcI, both
  `ssoProtection: all_except_custom_domains`. `lawshield-system` production env
  carries `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`,
  `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_CONVEX_URL` and the integration secrets.
- Anonymous access is fail-closed: `frontend/readModels:getCallerContext` returns
  `null`; `frontend/readModels:listMattersForFirm` returns a server error via
  `requireCallerFirm`.
- The Master PM's corrective branch `infra/correct-stale-convex-deployment-references`
  (`bbdd0ba`) deployed READY; the prior `5cb8df4` was BLOCKED.
- **Finding:** production `perfect-capybara-241` has **no auth provider configured**
  (`NoAuthProvider` when a token is presented). No `convex/auth.config.ts` is tracked
  and no `CLERK_JWT_ISSUER_DOMAIN` env var exists, yet the code calls
  `ctx.auth.getUserId()` / `getUserIdentity()` (Clerk). Authenticated Clerk users
  cannot resolve. See §6.

### 2.6 Vercel deployment acceptance after the identity correction

| Project | Blocked deployment | Corrected deployment | Result |
| --- | --- | --- | --- |
| `regivanta-system` | dpl_HxMndzaT (36d2485) BLOCKED | dpl_5kY37JWg (feffd7d) | **READY** |
| `qualivanta-system-staging` | dpl_8k5eMrFP (ebb97d8) BLOCKED | dpl_6nU8wNR2 (f42e285) | **READY** |

The blocked error text confirms the root cause: *"The deployment was blocked because
Vercel couldn't find a Git account for the commit author."* GitHub attribution for
both branch heads is `thefsts`.

### 2.7 Master registry and PR reconciliation (P7)

| PR | Base | Head | Files | State |
| --- | --- | --- | --- | --- |
| #41 | `main` | `infra/batch-009-addendum-014-arma-repair` | 21 | open, unstable |
| #43 | `infra/batch-009-addendum-014-arma-repair` (PR #41 branch) | `infra/batch-009-addendum-015-core-hub-closeout` | 4 | open, clean — stacked on #41 |
| #42 | `infra/batch-010-addendum-010-portfolio-configuration-execution` | `infra/batch-010-addendum-013-arma-verification-operon-recovery` | 4 | open, clean — **divergent lineage** |

- #41 and #43 do not conflict: #43 is stacked directly on #41 and only modifies
  `config/integrations.json`, `docs/operations/CONFIGURATION-MATRIX.md` and the
  addendum 014/015 reports.
- #42 is on a divergent lineage. `main` has no `config/integrations.json`; #41 adds
  it at 527,500 bytes (sha `643f8bbc`) while #42's base carries a 327,816-byte
  version (sha `a3d78528`). #41's branch and #42's head diverged at merge base
  `bfa0482` (10 ahead / 7 behind). #42's delta is a single appended
  `batch010Addendum013` block at the end of the file plus 26 lines in
  `CONVEX-PROJECT-INVENTORY.md`.
- Recommendation: merge #41, then #43, then rebase #42 onto the result and re-append
  the `batch010Addendum013` block (and its `CONVEX-PROJECT-INVENTORY.md` delta).
  Do not merge #42 as-is.

### 2.8 Pricing gate and retirement evidence

- `config/pricing-approval-gate.json` (`fsts.pricing-approval-gate.v4`) remains
  **CLOSED**: `approvalGate.status = "READ-ONLY / AWAITING OWNER + MASTER PM
  APPROVAL"`, Stripe test catalog 0 products, 0 prices, 0 coupons, 0 payment links,
  0 webhook endpoints. No Stripe write was made.
- ARMA Geofence (project 1824179, dev `precise-roadrunner-520`) and ARMA Core Secure
  (project 1824171, dev `robust-jaguar-701`) were re-verified: both exist, both dev
  deployments return `/version` 200, `lastDeployTime: null` (never deployed),
  0 functions, no production deployment. **Neither was deleted.**

---

## 3. Security issues contained

1. **ARMA historical preview deploy-key exposure** — the preview key (id 1171612)
   and the old production key (id 2046797) were revoked after a verified replacement
   (id 8902344) was installed in both consuming Vercel projects. The eight completed
   ARMA environment-binding corrections were preserved.
2. **Shared R2 credential** — the credential available to this lane is account-wide:
   `ListObjectsV2` succeeded on **both** `fsts-qualivanta-production` and
   `fsts-regivanta-production`. This is a containment gap. Two bucket-scoped tokens
   already exist (`fsts-qualivanta-production-rw` → `fsts-qualivanta-production`;
   `fsts-regivanta-production-rw` → `fsts-regivanta-production`, each with a
   single-bucket resource policy), but both show `last_used_on: never`, which
   indicates they are not the credentials in use. The live cross-bucket denial test
   could not be executed because the scoped token secrets are shown only at creation
   and were not provided to this lane, and Vercel R2 values are write-only.
3. **Unauthorized commit identity** — two commits carried `FSTS Chat1 Config`; both
   branches now resolve to the authorized identity and both previously blocked Vercel
   deployments are READY (§1.7, §2.6).
4. **Law Shield production has no auth provider** — `NoAuthProvider` confirmed live.
   Anonymous access is still fail-closed, but Clerk-authenticated users cannot
   resolve, so the authenticated surface is unusable. Not corrected here because the
   Clerk issuer domain is not available in plaintext to this lane (Vercel values are
   encrypted) and this is a partner project with an independent auth boundary.
5. **Temporary verification credentials** — the read-only Law Shield keys created for
   verification were deleted; the deployment is back to its original key state.
6. **QUALIVANTA deployment protection** — `ssoProtection: all` preserved unchanged.

---

## 4. Functional tests passed or failed

| Test | Result | Evidence |
| --- | --- | --- |
| OPERON prod health after `CONVEX_DEPLOYMENT` set | **PASS** | `{"ok":true,"missingRequired":[],"warnings":[]}` |
| OPERON dev — 5 modules reject unauthenticated | **PASS** | `Not authenticated` on Geofence, Campaigns, Workforce, Social Media Marketing, Dispatch |
| OPERON dev — dispatch auth repair present | **PASS** | `requireOrgMember → requireUserIdentity → requireMatchingIdentity` in deployed source |
| REGIVANTA dev — deploy | **PASS** | 423 functions / 77 modules / 8 HTTP actions |
| REGIVANTA dev — deny-by-default | **PASS** | `UNAUTHENTICATED at requireIdentity` on 3 probed queries |
| QUALIVANTA staging — deploy | **PASS** | 217 functions / 31 modules (was 107 / 17) |
| QUALIVANTA staging — deny-by-default | **PASS** | `UNAUTHENTICATED` on `users:me`, `projects:listMine` |
| ARMA prod after key rotation | **PASS** | `https://sentinel.arma360systems.com` 200 |
| Vercel deployment acceptance after identity fix | **PASS** | regivanta-system READY, qualivanta-system-staging READY |
| Law Shield prod — anonymous denial | **PASS** | `getCallerContext` → null; `listMattersForFirm` → server error (fail-closed) |
| Law Shield prod — auth provider present | **FAIL** | `NoAuthProvider` |
| R2 cross-bucket denial with scoped credentials | **FAIL / NOT EXECUTABLE** | provided credential is account-wide (lists both buckets); scoped token secrets not available |
| Live authenticated E2E (all products) | **NOT EXECUTABLE** | requires Clerk test JWT / bootstrap principal / outbound transport |
| Hub live E2E (API Hub → Compliance Core) | **NOT EXECUTABLE** | 3 prerequisites: `FSTS_API_REFERENCE_SECRET` on `dusty-kookabura-339`, bootstrap principal, outbound transport wiring |

---

## 5. Remaining software blockers

1. **Compliance Core `dusty-kookabura-339` has 0 env vars** — all governed calls fail
   closed with `CREDENTIAL_INVALID` until `FSTS_API_REFERENCE_SECRET` is provisioned.
2. **Bootstrap gap** — `createPrincipal` requires an existing authorized principal;
   `tenants.createTenant` is the only unauthenticated write. No identity issuer was
   invented and no bootstrap authentication interface was created.
3. **API Hub outbound transport not wired** — the signing library exists; the wire
   call (`POST /api/mutation service:invokeComplianceService`) is not yet called.
   No new HTTP gateway is required.
4. **AI Hub is a 2-function health skeleton** — runtime configuration deferred.
5. **Rate limiter** — wired in Compliance Core (tenant-scoped), unwired in API Hub
   pending HTTP transport.
6. **Law Shield `convex/auth.config.ts` absent** and `CLERK_JWT_ISSUER_DOMAIN`
   unset on `perfect-capybara-241`.
7. **Law Shield dev `modest-aardvark-280` empty** — 0 functions, 0 env vars.
8. **PR #42 divergent lineage** — needs rebase onto the #41/#43 result.
9. **QUALIVANTA production backend** `helpful-woodpecker-132` — 0 functions; plan
   prepared, not deployed (owner approval required).
10. **REGIVANTA production backend** `perfect-ferret-465` — 0 functions; plan
    prepared, not deployed (owner approval required).

---

## 6. Genuine owner-only actions

1. **Provide the two scoped R2 token secrets** (`fsts-qualivanta-production-rw`,
   `fsts-regivanta-production-rw`) — or authorise their rotation — so the live
   cross-bucket denial test can run and the scoped credentials can be placed in each
   Vercel project. Do not send the account-wide credential.
2. **Law Shield Clerk issuer domain** — supply `CLERK_JWT_ISSUER_DOMAIN` for the
   Law Shield Clerk instance (or confirm it) so `convex/auth.config.ts` can be added
   and deployed to `perfect-capybara-241`.
3. **Production backend activation approval** — QUALIVANTA `helpful-woodpecker-132`
   and REGIVANTA `perfect-ferret-465` deployment plans are prepared; activation
   requires explicit written approval.
4. **QUALIVANTA deployment protection removal** — `ssoProtection: all` remains in
   place; removal is an owner decision.
5. **Compliance Core `FSTS_API_REFERENCE_SECRET`** — provision the secret on
   `dusty-kookabura-339` (and the matching reference in API Hub).
6. **Merge order for the hub PRs** — merge #41, then #43, then rebase and merge #42.
7. **Stripe pricing approval** — gate stays CLOSED until owner + master PM approve
   the matrix.
8. **ARMA Geofence / ARMA Core Secure deletion** — retirement evidence recorded;
   deletion is left to the owner (not performed).
9. **Law Shield and ARMA System 360 corrective branches** — Law Shield
   `infra/correct-stale-convex-deployment-references` is verified READY. ARMA
   repositories in this workspace were already compliant; the Law Shield corrective
   branch was verified via its Vercel deployment.

---

## 7. Production and development readiness

| System | Development | Production |
| --- | --- | --- |
| ARMA System 360 | `striped-lemur-561` healthy | `wry-starling-882` healthy, no backend defect; key rotated; 200 on sentinel |
| OPERON CRM | `nautical-buffalo-821` 2,163 functions, dispatch repair deployed, deny-by-default verified | `groovy-mouse-304` health `ok:true`, 22 geofence functions present |
| REGIVANTA | `vivid-pony-158` 423 functions / 77 modules, deny-by-default verified | `perfect-ferret-465` 0 functions — plan prepared, not activated |
| QUALIVANTA | `optimistic-caiman-593` 217 functions / 31 modules, deny-by-default verified | `helpful-woodpecker-132` 0 functions — plan prepared, not activated; `ssoProtection: all` preserved |
| Law Shield | `modest-aardvark-280` 0 functions, 0 env vars | `perfect-capybara-241` 54 functions, anonymous denial verified, **no auth provider** |
| Compliance Core | `dusty-kookabura-339` 0 env vars — governed calls fail closed | not activated |
| API Hub | `merry-mockingbird-631` — outbound transport unwired | not activated |
| AI Hub | `standing-dotterel-776` — 2-function health skeleton | not activated |

**Development readiness:** ARMA, OPERON, REGIVANTA and QUALIVANTA development
backends are functional and deny-by-default. Law Shield development is empty.
**Production readiness:** no production activation was performed. ARMA and OPERON
production backends are healthy. REGIVANTA, QUALIVANTA, the three hubs and Law
Shield production remain blocked by the items in §5 and §6.
