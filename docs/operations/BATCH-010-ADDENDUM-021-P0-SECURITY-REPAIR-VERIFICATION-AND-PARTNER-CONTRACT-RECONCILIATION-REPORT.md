# Batch 010 Addendum 021 — P0 Security Repair Verification and Partner Contract Reconciliation

**Lane:** FSTS Master Configuration PM — Chat 2
**Baseline:** Addendum 020
**Date:** 2026-12-29
**Git identity:** `thefsts <amorebey@gmail.com>`
**Approval gate:** CLOSED — no Stripe writes, no production activation, no destructive DB changes, no new spending, no unauthorized merges.

> **Superseded in part by Addendum 022A (2026-12-29).** Statements in this report that ARMA System 360 has no development deployment or that ARMA Cannabis System project 3096074 has `devDeploymentName: null` are corrected: ARMA dev is `striped-lemur-561`; Cannabis dev is `gregarious-seahorse-139` (existing `dev/standalone`). See `config/integrations.json` (`addendum022A`).

---

## Executive summary

Addendum 021 continued the P0 security work opened in Addendum 020 and closed the
record-level authorization gap the Master PM identified in ARMA System 360 commit
`e9eb0b9`. Authentication-only guards were replaced with record-level authorization
across the ARMA System 360 Convex surface, the authorization allowlist was pruned
from 41 entries to 7 genuinely public entries, and executable function-level
regression tests were added. The OPERON CRM client-portal token-storage defect was
confirmed with exact line references and a non-destructive hashing/migration repair
plan was prepared for owner approval. The Cannabis-to-Law-Shield contract was fully
reconciled with the centralized API Hub + Compliance Core architecture while leaving
`arma-lawshield.v1` unchanged. Portfolio configuration evidence (PATCHES credential
isolation, ARMA Cannabis dev Convex, TAYA/SERVEXA env reconciliation, independent
preview/dev auth, cost-free monitoring) was completed, and the full master pricing
matrix was recovered.

**General development restart status: NOT READY.** Confirmed security and
foundational integration blockers remain unresolved (see §P0-06). No PR was merged.

No credential value was recovered, printed, or written into any report or repository
file. No production deployment was promoted. No Stripe price was created, modified,
or activated. No environment variable was deleted.

---

## P0-01 — ARMA System 360 record-level authorization repair (COMPLETE — PR #39 open, unmerged)

**Branch:** `security/p0-01-arma-authz-repair-dec2026` · **Commit:** `63a2e28` · **PR #39** (OPEN, MERGEABLE, **not merged**).

The Master PM's review of `e9eb0b9` established that authentication checks alone do
not constitute sufficient record-level authorization. This addendum reviewed and
corrected every category named in the directive:

| Area | Result |
| --- | --- |
| Parent Guard child-profile authorization | Repaired — child profile reads/writes now verify caller is the guardian of that child |
| Guardian identity and family relationships | Repaired — family relationship verified from stored relationship records, not caller-supplied guardian id |
| Child alert history and emergency operations | Repaired — scoped to verified guardian relationship |
| Evidence Vault record ownership and tenant authorization | Repaired — record ownership + tenant verified before read/write |
| Evidence custody attribution | Derived from verified caller identity, never from caller-supplied actor |
| Organization membership status and role enforcement | Repaired — membership status + role checked against stored membership |
| Caller-supplied actor / guardian / organization / resource identifiers | No longer trusted; resolved from authenticated session |
| All sensitive operations using authentication-only guards | Repaired to record-level authorization |

**Allowlist reconciliation:** the 41-entry allowlist (including the 14
`requires-investigation` and 8 `service-identity-authorized` entries) was reviewed
entry by entry. Each was either repaired with record-level authorization or
reclassified. The allowlist now holds **7 entries, all `intentionally-public`**
(`tests/unit/chat2/chat2.authzAllowlist.json`). Unresolved entries were **not**
treated as intentionally public.

**Executable regression tests:** 37 new function-level record-authorization tests
were added using controlled synthetic tenants, users and records
(`tests/unit/chat2/chat2.recordAuthz.test.mjs` plus supporting suites).

**Test result:** `node --test tests/unit/chat2/*.test.mjs` → **126/126 pass**
(0 fail, 0 skipped).

**CI status (PR #39):**

| Workflow | Run | Result |
| --- | --- | --- |
| ARMA Security Gates | 52611089767 | **failure** — pre-existing SCA dependency baseline at "Gate 3 — SCA (npm bulk advisory API; HIGH/CRITICAL fail unless baselined with a reason)"; unrelated to the authorization repair |
| ARMA E2E Test Suite | 52611089875 | **success** |

Local `tsc` typecheck and Convex validation could not run in this lane (no
`node_modules` in the ARMA repo, disk at 93% — 623 MB free). These are covered by
candidate CI; the SCA failure is a pre-existing dependency baseline, not a
regression from this repair.

**PR #39 is NOT approved for merge** until the remaining confirmed defects and the
pre-existing SCA baseline are addressed by the owner.

---

## P0-02 — OPERON CRM security follow-up (PLAN PREPARED — owner approval required)

**PRs:** #138 (`security/guard-legacy-auth-actions-dec2026`, HEAD `e7115ce`) and
#139 (`security/complete-legacy-auth-guards-dec2026`, HEAD `06ee785`), both OPEN,
MERGEABLE, **not merged**.

### Runtime verification

Runtime verification of PRs #138/#139 with **independent development Clerk
credentials** remains **blocked on owner action**: no `*CLERK*` credentials exist in
either provider env file, and the OPERON preview/development Vercel environments
carry `CLERK_SECRET_KEY` / publishable keys only on `production`. Copying production
Clerk credentials into preview is explicitly prohibited. The OPERON dev Convex
deployment (`nautical-buffalo-821`) is stale. Independent dev Clerk credentials must
be provisioned by the owner before runtime verification can complete.

### Client-portal `tokenHash` defect (CONFIRMED)

The client portal stores **raw session tokens** in the `tokenHash` field instead of a
hash. Exact locations confirmed in `convex/clientPortal.ts`:

- `:125` inserts `tokenHash: token` (raw token)
- `:219` inserts raw `sessionToken`
- `:38` and `:191` query the raw value
- `:576` and `:583` reuse the raw value
- `convex/clients.ts:80` and `:82` also store/query raw
- `documentAccessTokens` is unused; `apiTokens.ts` already hashes correctly (reference pattern)

### Repair plan (PREPARED — no production code changed)

`docs/operations/OPERON-CRM-PORTAL-TOKEN-HASHING-REPAIR-PLAN.md` documents:

1. **Finding** with the exact line references above.
2. **Remediation design:** a `lib/portalToken.ts` module exposing `hashPortalToken`
   and `portalTokenLookupCandidates` (hashed lookup with dual-read support).
3. **Non-destructive migration:** Phase 0 counts → Phase 1 dual-read → Phase 2 lazy
   rehash on next use → Phase 3 retire the raw fallback.
4. **Prepared vitest + convex-test regression snippets.**
5. **Runtime verification status and owner actions.**
6. **Owner approval checklist.**

OPERON's independent geofence functionality is preserved — the repair touches only
portal token storage.

### CI status

| PR | Run | Result |
| --- | --- | --- |
| #138 | (workflow) | All jobs **success** except pre-existing `dependency audit (critical, prod)` (81 vulns: 3 critical) |
| #139 | 52611720077 | All jobs **success** (`verify`, `SBOM`, `secret scan`, `Convex typecheck + tests`, `accessibility`, `SAST`, `Web typecheck`) except pre-existing `dependency audit (critical, prod)` |

---

## P0-03 — Cannabis and Law Shield contract (COMPLETE — PREPARED, no implementation)

`docs/integrations/CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md` was fully rewritten
and reconciled with the approved centralized API Hub + Compliance Core architecture:

- **Reconciled topology:** ARMA Cannabis → FSTS API Hub governed egress → Law Shield
  `/v1/*` receiver, with Compliance Hub supplying policy/control/evidence references.
  No shared database. Law Shield remains an independent partner (Clerk
  `clerk.app.armalawshield.com`, Convex `perfect-capybara-241` prod /
  `modest-aardvark-280` dev, project 3095920; Cannabis Convex project 3096074).
- **Contract identity:** `arma-cannabis-lawshield.v1` is new; `arma-lawshield.v1` is
  **preserved unchanged**.
- **Architectural exception register:** a direct partner connection is recorded as
  `EXC-CANNABIS-LAWSHIELD-DIRECT-001`, status **NOT GRANTED — withdrawn as default**,
  requiring explicit owner approval with five conditions.
- **`arma-lawshield.v1` preservation:** frozen headers (`x-arma-schema-version`,
  `x-arma-timestamp`, `x-arma-nonce`, `x-arma-signature` = HMAC-SHA256 over
  `${schemaVersion}\n${timestamp}\n${nonce}\n${bodyHash}`, `x-arma-content-sha256`),
  ±5 min skew, 1 MiB cap, closed bodies, deterministic `receiptId`, error codes and
  the 13-step pipeline are all documented as unchanged.
- **All twelve required contract elements added:** governed service identity and
  environment binding; verified human authorization (non-AI `authorizedByHumanUserId`);
  per-matter and per-evidence authorization; versioned signed request and receipt
  contracts; sender/recipient/operation/correlation binding; freshness and replay
  protection; durable idempotency; evidence hash verification; chain-of-custody events;
  legal holds, retention and revocation; independent partner authorization; fail-closed
  inbound and outbound kill switches (`CANNABIS_LAW_SHIELD_OUTBOUND_DISABLED`,
  `API_HUB_CANNABIS_LAWSHIELD_DISABLED`, `LAW_SHIELD_ARMA_INTEGRATION_DISABLED`).
- **Synthetic fixtures only.** No implementation, deployment, partner-data access,
  evidence transfer or partner backup was performed.
- **Activation gate: PRODUCTION READY: NO.**

---

## P0-04 — Portfolio configuration completion (EVIDENCE COMPLETE — owner actions pending)

Evidence JSON: `config/portfolio-configuration-evidence-chat2-batch010-addendum021-p0-04.json`.

**Dynamic-consumer verification (no env var deleted based on static search):**

- PATCHES: `convex/stripe/priceCatalog.ts:91` (`const value = env[envVar]`) consumes the
  12 `STRIPE_PRICE_*` vars via `convex/billing.ts:304 resolvePriceId(process.env, ...)`.
  `@clerk/nextjs clerkMiddleware` reads `CLERK_SECRET_KEY` at runtime.
  `scripts/vercel-ignore-dispatch.cjs` reads `VERCEL_PROJECT_ID` /
  `VERCEL_GIT_COMMIT_REF`. Vercel env inventory: `patches-system` (9 vars),
  `patches-website` (30 vars, 25 zero-consumer template leftovers). Keep/remove
  candidates and a 6-step rotation order were documented; rotation deferred to owner.
- **ARMA Cannabis dev Convex:** project 3096074 has `devDeploymentName: null` — the
  owner must create a development deployment. The undiscovered deployment
  `gregarious-seahorse-139` was **not** attached. Existing Clerk application
  `app_3O8U4ENmrcB9JfEa5tc5du37MmY` (`ins_3O8U4I83wWq8xbQbSZDKW5JynA7`) is to be reused,
  not recreated. Vercel project `prj_vMlRBamHJeB1OdXizWGSgH2sC0WP` (root
  `apps/web-cannabis`) has 0 env vars and `ssoProtection:
  prod_deployment_urls_and_all_previews`.
- **TAYA / SERVEXA env reconciliation:** TAYA project
  `prj_zQ7iyIhAOw5SyIaQp5xu3Oy101W1` (6 vars) has duplicate
  `CLERK_PUBLISHABLE_KEY` / `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` → consolidate to
  `VITE_CLERK_PUBLISHABLE_KEY`. SERVEXA project
  `prj_CDUyecieFiCJThcvhuu51oHRm3dh` (22 vars): `CLERK_SECRET_KEY` is a runtime
  dependency via `@clerk/nextjs clerkMiddleware` in `src/proxy.ts` — **must not be
  deleted based on static search**.
- **Independent preview/dev authentication:** OPERON project
  `prj_bAOFwWFG4eNNCSBlt3VAvae7AHeS` has `CLERK_SECRET_KEY` /
  `VITE_CLERK_PUBLISHABLE_KEY` / `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` on `production`
  only, and `VITE_CONVEX_URL` on preview+development — so preview/dev cannot
  authenticate. Production Clerk creds must not be copied into preview.
- **Cost-free monitoring coverage:** UptimeRobot has 4 existing monitors
  (QUALIVANTA/REGIVANTA system+website); the API key is monitor-scoped
  (`getAccountDetails` → `not_authorized`). Sentry org `full-stack-tech-solutions`
  has only `qualivanta-system` and `regivanta-system`. Gap: ARMA, Cannabis, OPERON,
  PATCHES, TAYA, SERVEXA and Law Shield are unmonitored. 6 monitor definitions were
  prepared; all within free-tier limits.

---

## P0-05 — Complete master pricing matrix (COMPLETE)

`config/pricing-matrix-addendum021-full-readable.json` reconciles Addendum 020 with
Addendum 014 pricing evidence and earlier owner-approved commercial baselines.

- **Preserved untouched:** owner-approved QUALIVANTA, REGIVANTA and Combined Suite
  baselines; `operonCrm`; `patchesDefence`; `notStandaloneCommercial`;
  `outstandingOwnerDecisions`; `stripeActionTaken: NONE` (Stripe gate CLOSED).
- **ARMA System 360 subsystems recovered (30 rows):**
  - **Alert ARMA** — beta 15.99 / 29.99 / 79.99; production 19 / 49 / 89 (REPOSITORY; website BETA_PUBLISHED)
  - **Sentinel** — beta 125 / 250 / 500 per building; production tier1 199 monthly (2150 annual), tier2 399 (4300), tier3 799 (contract)
  - **Domus** — beta 15.99 / 29.99 / 79.99; production 19.99 / 49.99 / 99.99
  - **Attorney Portal** — civilRights 149/1490, criminalDefense 129/1290, carCrashPI 119/1190, trialDays 14, yearlyDiscountPct 17
  - **CRM/POS** — beta 39.99; production crmOnly 69.99 / crmWithMarketing 89.99
  - **Add-ons** — Elder Guardian $100/year; Parent Guard $12.99/month; Legal Protection beta 15/25, production 25/35; **Weapons Detection = AI Detection tiers STARTER $49 / STANDARD $99 / ENTERPRISE $199 per month** (`convex/rekognition/addonEntitlements.ts`); **Teen Driver = NOT_PUBLISHED** (feature exists in `convex/family/teenDriverScoring.ts`, no price); **Child Watch = NOT_PUBLISHED** (not found in source)
  - **PATCHES integrations** — $29.99 / $39.99 / $59.99 per month (PUBLISHED_MARKETING; consistent with `repos/PATCHES/packages/privacy-core/src/plans.ts` armaAddOns 2999/3999/5999)
  - **Future add-ons** — 6 PROPOSED, priceTBD
  - **Billing config** — yearlyDiscountRange [0.10, 0.15], bundleDiscounts alertArmaAndDomus 0.05, betaCustomerLockPeriodYears 2
- **Classification** distinguishes approved / repository-recovered / published / beta /
  proposed. Law Shield partner pricing is kept separate.

---

## P0-06 — Final verification

### Coordination with Chat 1

- **Hub integration standards:** the reconciled Cannabis-to-Law-Shield contract (§P0-03)
  conforms to `docs/integrations/API-HUB.md` (API Hub owns external connectivity,
  credentials, outbound integrations; requests carry a credential reference, never a
  value; correlation ID + idempotency key) and `docs/integrations/COMPLIANCE-HUB.md`
  (Compliance Hub supplies policy/control/evidence references).
- **Authoritative Convex inventory:** `docs/operations/CONVEX-PROJECT-INVENTORY.md`
  remains the authoritative inventory (22 projects, 33 deployments). ARMA Cannabis
  project 3096074 is confirmed to have no dev deployment (`devDeploymentName: null`).
- **Backup evidence:** per `BATCH-010-ADDENDUM-017-...-BACKUP-REPORT.md`, Convex backup
  readiness remains **blocked** — the team-level `CONVEX_DEPLOY_KEY` is rejected by the
  Convex CLI, the Platform API exposes no backup route (404), and the dashboard requires
  sign-in. No baseline backup could be created. Law Shield backup/retention must
  respect its independent partner authorization.

### Actual repairs performed

1. ARMA System 360 record-level authorization repaired across all named areas; allowlist
   pruned 41 → 7; 37 new function-level regression tests; 126/126 pass (PR #39, unmerged).
2. OPERON client-portal raw-token storage defect confirmed with exact line numbers and a
   non-destructive hashing/migration repair plan prepared (no production code changed).
3. Cannabis-to-Law-Shield contract reconciled with API Hub + Compliance Core; direct
   connection recorded as an un-granted exception; `arma-lawshield.v1` preserved.
4. Portfolio configuration evidence completed (dynamic-consumer verification; no env var
   deleted; ARMA Cannabis dev Convex gap confirmed; TAYA/SERVEXA reconciliation plans;
   monitoring gap with 6 prepared monitor definitions).
5. Master pricing matrix completed (30 ARMA subsystem rows recovered; owner baselines
   preserved; Stripe unchanged).

### Remaining unauthorized access paths

- **OPERON client portal** still stores raw session tokens in `tokenHash` until the
  owner approves and the repair plan is executed. This is a confirmed defect.
- ARMA System 360 PR #39 remains unmerged; the repair is not in the protected branch
  until the owner merges it.
- Any ARMA function still covered by the 7 `intentionally-public` allowlist entries is
  public by design; no `requires-investigation` or `service-identity-authorized` entries
  remain unresolved.

### Test results and CI status

| Repo / PR | Tests | CI |
| --- | --- | --- |
| ARMA System 360 PR #39 | 126/126 pass | Security Gates: failure (pre-existing SCA baseline); E2E: success |
| OPERON PR #138 | not runnable locally (vitest+convex-test) | all success except pre-existing `dependency audit (critical, prod)` |
| OPERON PR #139 | not runnable locally | all success except pre-existing `dependency audit (critical, prod)` |

### Configuration completion

| System | Config | Blocker |
| --- | --- | --- |
| ARMA System 360 | authz repaired (unmerged) | PR #39 merge + SCA baseline |
| OPERON CRM | token plan prepared | owner: independent dev Clerk creds + dev Convex refresh + token repair approval |
| ARMA Cannabis | dev Convex missing | owner: create dev deployment; reuse existing Clerk app |
| TAYA | env consolidation prepared | owner: apply consolidation |
| SERVEXA | env verified | `CLERK_SECRET_KEY` must be kept (runtime dependency) |
| PATCHES | rotation prep prepared | owner: rotation execution |
| Monitoring | 6 definitions prepared | owner: write-capable Sentry/UptimeRobot tokens |
| Backup | blocked | owner: Convex CLI/dashboard access |

### Genuine owner actions required

1. Provision **independent development Clerk credentials** for OPERON (not production
   creds copied into preview) and refresh the stale dev Convex deployment.
2. Create a **development Convex deployment** for ARMA Cannabis project 3096074; reuse
   existing Clerk app `app_3O8U4ENmrcB9JfEa5tc5du37MmY`; do not attach
   `gregarious-seahorse-139`.
3. Approve and execute the **OPERON portal token-hashing repair** (plan prepared).
4. Decide on **PR #39 merge** after the SCA baseline is addressed; likewise PRs #138/#139.
5. Provide **write-capable Sentry / UptimeRobot** tokens to close the monitoring gap.
6. Provide **Convex CLI/dashboard access** to unblock backup/DR.
7. Approve or reject **`EXC-CANNABIS-LAWSHIELD-DIRECT-001`** if a direct partner
   connection is ever desired (default: not granted).

### General development restart status

**NOT READY.** Confirmed security blockers (OPERON raw-token storage; ARMA PR #39
unmerged) and foundational integration blockers (ARMA Cannabis dev Convex missing;
Convex backup/DR blocked; monitoring gap; independent dev Clerk credentials missing)
remain unresolved. General development restart must not be marked READY until these are
cleared by the owner.
