# Batch 010 Addendum 024 — Remaining Development Configuration Closeout

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 024 (P0, "Execute remaining work")
**Date of execution:** 2026-12-29 (UTC)
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Scope:** existing approved development-only configuration. No production activation, no unauthorized merge, no new spending, no destructive operation, no partner-data access, no Stripe change, no general feature development.
**Status:** Executed. Three development backends were actually deployed and verified; two development deploys are blocked on a single missing development Clerk issuer value; one candidate is confirmed to be a skeleton; the ARMA PR #39 review is complete and surfaces a concrete typecheck blocker.

This report records **only remaining blockers and meaningful execution results**. Completed Addendum 023 investigations are not repeated.

---

## 1. Executive summary

| # | System | Development deployment | Action taken | Result |
|---|---|---|---|---|
| 1 | ARMA System 360 (PR #39) | `striped-lemur-561` | Full review of policy exceptions, advisory waivers and dependency changes; policy gate, lockfile verifier and 363 dependency-free tests executed; authoritative `convex/tsconfig.json` typecheck run | **Review complete. PR #39 is NOT mergeable as-is — 6 typecheck errors introduced by the branch.** Full build/runtime verification blocked (no `node_modules`, disk-constrained). |
| 2 | OPERON CRM (PR #140) | `nautical-buffalo-821` | **Deployed** from `security/portal-token-hashing-dec2026` @ `6e29b3f` using a dev-scoped deploy key | **Deployed and verified.** `lastDeployTime` 2026-12-29T22:42:51Z, 2,164 functions / 248 modules. PR #140 **not** merged to main. |
| 3 | PATCHES DEFENCE | `combative-peacock-959` | Deploy attempted | **Blocked:** `CLERK_JWT_ISSUER_DOMAIN` unset on the dev deployment; `convex/auth.config.ts` fails closed. Deployment has never been deployed (`lastDeployTime: null`). |
| 4 | TAYA | `clean-marlin-94` | **Deployed** from `main` @ `9f86e01` | **Deployed and verified.** `lastDeployTime` 2026-12-29T22:45:22Z, 664 functions (was 408). No index deleted; existing dev data preserved. |
| 5 | SERVEXA | `wooden-eel-922` | Deploy attempted | **Blocked:** same missing `CLERK_JWT_ISSUER_DOMAIN`. Deployment has never been deployed (`lastDeployTime: null`) and has **zero** environment variables. |
| 6 | ARMA Cannabis | `gregarious-seahorse-139` | **Deployed** the only existing candidate (`scaffold/standalone-cannabis-foundation` @ `f08d121`) | **Deployed and verified — and confirmed to be a skeleton: 2 functions total.** It must not be described as the complete Cannabis system. |
| 7 | Clerk | — | Existing applications enumerated; consumer/target matrix produced | **Matrix complete.** No new Clerk application created; no production credential copied. |
| 8 | Cannabis backup / expiration records | `gregarious-seahorse-139` | Backup metadata re-checked against the provider | **Blocked on provider surface:** the Convex Platform API has no backup read route, the CLI has no backup command, and audit logs are disabled on the current plan. Dashboard-only → owner action. |
| 9 | Deployment IDs | — | Reconciled against the authoritative Convex registry | **Complete.** All 21 register rows match the registry exactly on deployment id and project id; 14 further registry deployments are outside the register. |
| 10 | Law Shield | `modest-aardvark-280`, `perfect-capybara-241` | Boundary verified | **Intact.** No deploy, no env change, no new deploy key, repository clean. |

**Temporary credentials:** the five dev-scoped deploy keys minted for this addendum were **deleted** at the end of the session (HTTP 200 each). Only pre-existing keys remain on those deployments (`operoncrm` and `operon-gha-dev-2026-12-29` on `nautical-buffalo-821`; `FSTS dashboard setup` on `clean-marlin-94`; none on the other three).

---

## 2. ARMA System 360 — PR #39 review

Branch `security/p0-01-arma-authz-repair-dec2026`, HEAD `c1b6e47`, four commits ahead of `origin/main` (`7368a90`). Diff: **117 files, +3,458 / −1,535**.

### 2.1 Security-policy exceptions

`scripts/security/policy-gate.json` adds a new `protectedPathExceptions` list of **11** entries, each carrying a `path` and a `reason`. The gate now prints a `POLICY-2 REVIEWED EXCEPTION` line and does not fail for those paths. The 11 exceptions are:

| Path | Stated reason |
|---|---|
| `convex/auth/config.ts` | P0-01: remove hard-coded test Clerk issuer fallback; fail-closed on missing `CLERK_JWT_ISSUER_DOMAIN` |
| `convex/auth/helpers.ts` | P0-01: type-only import change (no runtime behaviour change) |
| `convex/auth/roles.ts` | P0-01: `requireAuth` + `requireOrgMembership` + `requireRole(ADMIN)` on role read/assign; actor from verified caller |
| `convex/rbac/helpers.ts` | P0-01: type-only import change + fail-closed `isMembershipActive` check for revoked/suspended memberships |
| `convex/evidence/blackBox.ts` | P0-01: authorization guards on public evidence functions |
| `convex/evidence/evidenceHashing.ts` | same |
| `convex/evidence/evidenceVault.ts` | same |
| `convex/evidence/unifiedIncidentEvidence.ts` | same |
| `convex/lawshield/evidenceReceipt.ts` | P0-01: convert public actions to `internalAction`; receiver processor `evidenceReceiptHandler.ts` remains byte-identical to its pin |
| `convex/engines/fireAlarmEngine.ts` | P0-01: `requireOrgMembership` guards on public fire-alarm engine functions |
| `convex/weaponDetection/weaponDetection.ts` | P0-01: authorization-guard-only change; detection logic, thresholds, retention and `WEAPON_DETECTION_POLICY` unchanged; hash re-pinned |

`protectedPaths` remains 18 prefixes; `protectedHashes` remains two pins (`convex/weaponDetection/weaponDetection.ts`, `convex/lawshield/evidenceReceiptHandler.ts`); `allowedPaths` is 398 entries.

**Review assessment.** The two highest-risk edits were inspected line-by-line:

- `convex/auth/config.ts` replaces `process.env.CLERK_JWT_ISSUER_DOMAIN ?? "https://prepared-molly-42.clerk.accounts.dev"` with a module-level `if (!issuerDomain) throw new Error(...)`. This removes a hard-coded **test** Clerk issuer fallback and makes the auth boundary fail closed. It is a genuine security improvement. It also means any deployment without `CLERK_JWT_ISSUER_DOMAIN` set now refuses to deploy — which is exactly the failure mode observed on PATCHES and SERVEXA (§4, §6).
- `convex/lawshield/evidenceReceipt.ts` converts `recordEvidenceReceipt`, `reconcileEvidenceTransfer` and `enforceEvidenceSendBoundary` from `action({...})` to `internalAction({...})`, removing an unauthenticated public surface. The pinned receiver processor is untouched and still matches its hash.

**Finding — the exception list is broader than the code change.** The three files that actually break the typecheck (§2.5) are *not* in the exception list: `convex/attorney/networkConfig.ts`, `convex/attorney/onboarding.ts` and `convex/civilSafeguard/crossVerticalConfig.ts`. They fall inside `allowedPaths`, so the gate passes them silently. That is the gap that let the typecheck errors through.

### 2.2 Inherited advisory waivers

`scripts/security/sca-baseline.json`:

| | `origin/main` | PR #39 HEAD |
|---|---|---|
| `lockfilePackages` | 1,354 | 1,349 |
| Accepted entries | 91 | 106 |
| high | 79 | 54 |
| critical | 12 | 11 |
| moderate | 0 | 38 |
| low | 0 | 3 |

**No new high or critical waiver was added.** Every high/critical entry carries a non-empty reason (verified programmatically). 26 high/critical waivers were **removed** because the underlying package was upgraded: `nodemailer@6.10.1` (3), `multer@2.2.0` (3), `tar@6.2.1` / `tar@7.5.20` (9), `brace-expansion` (8), `@clerk/clerk-react@5.61.3` (1), `linkify-it@5.0.1` (1), `shell-quote@1.8.4` (1). The 41 added entries are all below the gate threshold (moderate/low) and are recorded for tracking only, each with the standard "Below gate threshold" reason.

This is a net reduction in accepted risk: high+critical waivers fall from 91 to 65 while the lockfile shrinks slightly.

### 2.3 Dependency changes

- `react-router-dom` `^6.26.0` → `^7.18.8` in 8 apps (`web-admin`, `web-alert-arma`, `web-attorney`, `web-command-center`, `web-domus`, `web-school`, `web-security-company`, `web-sentinel`). This is a **major** version bump and is the largest behavioural risk in the branch; it is what makes the `@clerk/clerk-react` waiver removable.
- `artifacts/api-server`: `nodemailer` `^6.10.1` → `^11.4.1` (major).
- `artifacts/domus`: `zod-validation-error` `^3.4.0` → `^5.0.1` (major).
- `packages/shared/src/schemas.ts`: three `z.record(z.any())` → `z.record(z.string(), z.any())` (zod 4 API).
- `pnpm-workspace.yaml` catalog: `vite` `^7.3.2` → `^7.3.8`.
- Root `package.json` `pnpm.overrides` expands from 2 entries to **26**, pinning `@clerk/clerk-react 5.61.6`, `body-parser@2 2.4.0`, `brace-expansion@1/2/5`, `compression@1 1.8.2`, `cross-spawn@6/7`, `decode-uri-component@0 0.5.1`, `http-cache-semantics@4 4.3.0`, `markdown-it@14 14.3.3`, `multer@2 2.5.0`, `node-forge@1 1.5.0`, `proxy-addr@2 2.0.8`, `source-map-js@1 1.2.2`, `undici@6 6.29.1`, `vite@6 6.4.6`, `vite@7 7.3.8`, `ws@6/7/8`, `convex 1.52.0`, `tar 8.2.3`, `domutils 4.1.2`, `css-select 7.0.0`, `zod 4.6.7`, `shell-quote 1.11.0`.
- New scripts: `test:chat2-authz`, `test:chat2-record-authz`, `test:chat2-p0-authz`.

### 2.4 Gate and verifier changes

`scripts/security/policy-gate.mjs` gains two relaxations that should be read as part of the exception review:

1. **POLICY-2** now consults `protectedPathExceptions` and downgrades a protected-area hit to a printed notice.
2. **POLICY-3** (additive-only shared wiring files) now treats a removed line as acceptable when the same JSON key is still present in the added lines — i.e. an in-place value change (dependency version bump) or a trailing-comma edit no longer fails. Only genuine key removals fail.

`scripts/security/verify-lockfile.mjs` gains `pnpm.overrides` awareness: when an override applies, the lockfile legitimately records the override value instead of the manifest specifier, so that specifier drift is no longer reported.

Both relaxations are narrow and reason-justified, but they do widen what can pass without a human reading the diff.

### 2.5 Verification results (executed)

| Check | Command | Result |
|---|---|---|
| Policy gate | `node scripts/security/policy-gate.mjs --base origin/main` | **PASS** — 2 hash pins checked, 117 changed paths, 0 outside boundary, 11 reviewed exceptions, 3 additive-only wiring files, 8 workflows matched, 1 workflow rule set enforced |
| Lockfile verifier | `node scripts/security/verify-lockfile.mjs` | **PASS** — lockfileVersion 9.0, 39 importers, 750 dependency entries, 130 catalog refs |
| Chat 2 unit suites | `node --test tests/unit/chat2/*.test.mjs` | **128 / 128 pass** |
| Law Shield unit suites | `node --test tests/unit/lawshield/*.test.mjs` | **235 / 235 pass** |
| Authoritative Convex typecheck | `tsc -p convex/tsconfig.json --noEmit` (TypeScript 5.9.3, matching the repo's `~5.9.3`) | **8 errors — 6 introduced by PR #39** |

The 6 errors introduced by PR #39:

```
convex/attorney/networkConfig.ts(110,37): error TS2345: Argument of type 'string' is not assignable to parameter of type 'Id<"orgs">'.
convex/attorney/networkConfig.ts(142,37): error TS2345: Argument of type 'string' is not assignable to parameter of type 'Id<"orgs">'.
convex/attorney/onboarding.ts(13,10): error TS2440: Import declaration conflicts with local declaration of 'requireOrgMembership'.
convex/attorney/onboarding.ts(206,56): error TS2554: Expected 2 arguments, but got 3.
convex/civilSafeguard/crossVerticalConfig.ts(67,37): error TS2345: Argument of type 'string' is not assignable to parameter of type 'Id<"orgs">'.
convex/civilSafeguard/crossVerticalConfig.ts(79,37): error TS2345: Argument of type 'string' is not assignable to parameter of type 'Id<"orgs">'.
```

The other 2 errors are pre-existing/environmental and are **not** caused by PR #39: `convex/alert/cannabisSecretVault.ts(91,12)` (`CryptoKey` used as a type — a `lib` configuration issue) and `convex/billing/stripeWebhook.ts(13,20)` (`Cannot find module 'stripe'` — the package is simply not installed in this environment). Neither file is touched by the branch.

**Why these matter.** `requireOrgMembership(ctx, orgId: Id<"orgs">, userId: Id<"users">)` takes typed ids, but the new guards pass `args.orgId`, which the function validators declare as `v.string()`. In `onboarding.ts` the situation is worse: the file already had a **local** `requireOrgMembership(ctx, requestedOrgId)` helper, so the new import is shadowed and the new call at line 206 passes three arguments to a two-argument local function. At runtime JavaScript ignores the extra argument and Convex ids are strings, so behaviour is probably still correct — but the branch fails the repository's own workflow `.github/workflows/parallel-production-audit.yml`, which runs `pnpm exec tsc -p convex/tsconfig.json --noEmit`. **PR #39 cannot pass full typecheck as it stands.**

### 2.6 Remaining blocker for item 1

A **full build** (`pnpm run build` = `typecheck` + `pnpm -r run build`) and an **authenticated development runtime verification** were not possible in this session:

- The ARMA repository has no `node_modules`; `pnpm` is not installed (`pnpm -v` → exit 127); the local pnpm store is empty (8 KB); and the sandbox had ~135 MB free against a workspace whose lockfile declares 1,349 packages. A full `pnpm install` is not feasible here.
- Authenticated runtime verification additionally requires an ARMA development Clerk session for the TEST instance `prepared-molly-42.clerk.accounts.dev` and a deploy key for `striped-lemur-561`, neither of which exists in this lane.

What *was* achieved is a real, authoritative partial typecheck (the same command CI runs, with the matching TypeScript version) plus 363 passing dependency-free tests and a passing policy gate and lockfile verifier.

---

## 3. OPERON CRM — PR #140 deployed to `nautical-buffalo-821`

**Deployed.** Source `security/portal-token-hashing-dec2026` @ `6e29b3f` (PR #140, base `security/complete-legacy-auth-guards-dec2026`). The branch was **not** merged to main; `origin/main` remains `f1ecfeb`.

Deploy output: `[Development] ARMA:operon-crm:dev/amorebey (dev)` → `✔ Deployed Convex functions to https://nautical-buffalo-821.convex.cloud`.

Verified against the authoritative registry: `lastDeployTime` = 1798584171583 = **2026-12-29T22:42:51.583Z** (previously 16:45:16Z, which predated PR #140's commit at 21:33:21Z). `function-spec` returns **2,164 functions across 248 modules** (previously reported 2,163). The PR #140-specific export `clientPortal.js:reconcileLegacyPortalSessions` is present in the deployed spec, along with the full 25-function `clientPortal.js` module (`getBranding`, `verifyToken`, `validateSession`, `requestMagicLink`, `verifyMagicLink`, `tokenPortalData`, …). The portal token-hashing repair is therefore live on the development backend.

Staging required `bcryptjs` and `zod` in addition to `convex` and `stripe`; the first deploy attempt failed with `Could not resolve "bcryptjs"` from `convex/lib/password.ts:39`.

---

## 4. PATCHES DEFENCE — deploy to `combative-peacock-959` blocked

**Blocked.** The deploy fails with:

```
✖ Environment variable CLERK_JWT_ISSUER_DOMAIN is used in auth config file but its value was not set.
```

`repos/PATCHES/convex/auth.config.ts` reads `process.env.CLERK_JWT_ISSUER_DOMAIN` and throws when it is unset. The development deployment currently holds only `CLERK_SECRET_KEY` (`sk_live…`), `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (`pk_live…`) and `PATCHES_WEB_URL` = `https://app.patchesdefense.com`. There is no issuer value.

The authoritative registry confirms `combative-peacock-959` has **`lastDeployTime: null`** — this development deployment has never received a code push. Its backup is 906 bytes (schema only), consistent with that.

The production issuer was read from the live frontend (`https://app.patchesdefense.com`, HTTP 200): publishable key `pk_live_Y2xlcmsuYXBwLnBhdGNoZXNkZWZlbnNlLmNvbSQ` → issuer `clerk.app.patchesdefense.com`. That is a **production** instance and must not be copied onto a development deployment. The required value is the **development** instance issuer of the existing PATCHES Clerk application (see §8).

---

## 5. TAYA — `clean-marlin-94` reconciled with the approved candidate

**Deployed.** Source `main` @ `9f86e01` (the approved candidate; the draft PR #63 was not used and not merged).

Deploy output: `[Development] ARMA:clean-marlin-94 (dev)` → `✔ Deployed Convex functions to https://clean-marlin-94.convex.cloud`.

Verified: `lastDeployTime` = 1798584322920 = **2026-12-29T22:45:22.920Z** (previously 2026-07-13T22:31:03Z). `function-spec` returns **664 functions** — matching the production deployment `uncommon-cobra-336` and up from the previous 408, closing the 256-function parity gap.

**Data preservation:** the push reported `✔ No indexes are deleted by this push` and only added indexes (`[+]` lines). No table was dropped and no data was deleted. The existing development environment variables were left untouched: `AI_INTEGRATIONS_OPENAI_API_KEY`, `AI_INTEGRATIONS_OPENAI_BASE_URL`, `CLERK_JWT_ISSUER_DOMAIN` = `https://musical-shiner-39.clerk.accounts.dev`, `CONVEX_TEST_MODE=true`.

---

## 6. SERVEXA — deploy to `wooden-eel-922` blocked

**Blocked** with the same error as PATCHES: `CLERK_JWT_ISSUER_DOMAIN` is used in `repos/PortalServexa/convex/auth.config.ts` but is not set. The development deployment reports **"No environment variables set (on dev deployment wooden-eel-922)"** and the registry confirms `lastDeployTime: null` — it has never been deployed.

The production issuer was read from the live site (`https://app.portalservexa.com`, HTML contains `pk_live_Y2xlcmsuYXBwLnBvcnRhbHNlcnZleGEuY29tJA`) → issuer `clerk.app.portalservexa.com`. Again this is the **production** instance; the development deployment needs the development instance issuer of the existing SERVEXA Clerk application.

---

## 7. ARMA Cannabis — `gregarious-seahorse-139` reconciled, and confirmed to be a skeleton

**Deployed** the only existing candidate: `scaffold/standalone-cannabis-foundation` @ `f08d121` (PR #1, "Phase 0 — Standalone Cannabis Foundation (DO NOT MERGE)").

Deploy output: `[Development] ARMA:ARMA_Cannabis_System:dev/standalone (dev)` → `✔ Deployed Convex functions to https://gregarious-seahorse-139.convex.cloud`. `lastDeployTime` = 1798584355983 = **2026-12-29T22:45:55.983Z**.

**This is not the complete Cannabis system, and must not be described as such.** The deployed `function-spec` contains exactly **2 functions**:

- one `HttpAction` with no identifier (`/healthz`, from `convex/http.ts`);
- `organizations.js:getOrganization` (public query).

The candidate's `convex/` directory contains 13 files, of which only `organizations.ts` exports a function; `audit/helpers.ts`, `rbac/helpers.ts`, `integrations/contracts.ts`, `_shared/builders.ts` and `schema.ts` are scaffolding. `origin/main` contains **no** `convex/` directory at all, so no more complete source candidate exists in this repository. The development deployment therefore now runs the same two-function skeleton it ran before (it previously had the same two functions), and the project's `devDeploymentName` in the project record is still `null` while the deployment itself is a non-default `dev/standalone` deployment — the reconciliation recorded in Addendum 022A stands.

---

## 8. Clerk — existing applications reused; consumer and target matrix

No new Clerk application was created. No production credential was copied to a development target. Existing applications identified across the portfolio:

| System | Clerk application / instance | Notes |
|---|---|---|
| ARMA System 360 | TEST instance `prepared-molly-42.clerk.accounts.dev` | Bound on all 8 ARMA apps on all targets; unresolved owner decision from Addendum 023 (a TEST instance is used for production). |
| OPERON CRM | `clerk.operoncrm.com` | Set as `CLERK_JWT_ISSUER_DOMAIN` on dev `nautical-buffalo-821`. |
| TAYA | `musical-shiner-39.clerk.accounts.dev` | Set as `CLERK_JWT_ISSUER_DOMAIN` on dev `clean-marlin-94`. |
| PATCHES DEFENCE | production instance `clerk.app.patchesdefense.com` | Development instance issuer not available in this lane. |
| SERVEXA | production instance `clerk.app.portalservexa.com` | Development instance issuer not available in this lane. |
| ARMA Cannabis | application `app_3O8U4ENmrcB9JfEa5tc5du37MmY`, instance `ins_3O8U4I83wWq8xbQbSZDKW5JynA7` | No Clerk value is configured on either the Convex deployment or the Vercel project. |
| Law Shield | partner-owned | Out of scope — partner boundary. |

### 8.1 Exact missing development credentials (consumer → target)

**A. Convex deployment environment variables (blocking two deploys)**

| Variable | Consumer (file) | Target deployment | Current state | Required value |
|---|---|---|---|---|
| `CLERK_JWT_ISSUER_DOMAIN` | `repos/PATCHES/convex/auth.config.ts` | `combative-peacock-959` (dev) | **unset** → deploy fails closed | Development instance issuer of the existing PATCHES Clerk application (not `clerk.app.patchesdefense.com`) |
| `CLERK_JWT_ISSUER_DOMAIN` | `repos/PortalServexa/convex/auth.config.ts` | `wooden-eel-922` (dev) | **unset** (deployment has zero env vars) | Development instance issuer of the existing SERVEXA Clerk application (not `clerk.app.portalservexa.com`) |
| `CLERK_JWT_ISSUER_DOMAIN` | `repos/arma-cannabis-security-logistics/apps/web-cannabis/src/lib/env.ts` (client) + Convex auth config | `gregarious-seahorse-139` (dev) | **unset** (zero env vars) | Development instance issuer of `app_3O8U4ENmrcB9JfEa5tc5du37MmY` |
| `CLERK_JWT_ISSUER_DOMAIN` | `convex/auth/config.ts` (fail-closed since PR #39) | `striped-lemur-561` (ARMA dev) | **unverified** — no deploy key for this deployment in this lane | Must be present or the next ARMA deploy will fail closed |

**B. Vercel project environment variables — Clerk values exist on `production` only and are missing on `preview` and `development`**

| Vercel project | Variables missing on `preview` + `development` | Consumer |
|---|---|---|
| `operon-crm` | `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | `crm-platform/apps/convex/convex/{auth.config.ts,lib/auth.ts,lib/identity.ts,workforce/authz.ts,authActions.ts,emailService.ts,adminReset.ts,lib/envValidation.ts,lib/password.ts}`; web apps |
| `taya-system` | `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `VITE_CLERK_PROXY_URL` | `convex/{users.ts,clerkInvitations.ts,lib/getCurrentUser.ts,auth.config.ts,selfServiceOnboarding.ts}`, `scripts/check-clerk-key.ts` |
| `patches-system` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` (plus `NEXT_PUBLIC_CONVEX_URL`, `EXPO_PUBLIC_CONVEX_URL`) | `apps/web/app/{sign-in,app/layout,providers}.tsx`, `lib/auth-state.ts`, `convex/auth.config.ts` |
| `patches-website` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` (plus `NEXT_PUBLIC_CONVEX_URL`) | same web app |
| `portal-servexa-system` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `CLERK_JWT_ISSUER_DOMAIN`, `NEXT_PUBLIC_CLERK_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_SIGN_UP_URL`, `NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL`, `NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL` | `src/app/providers.tsx`, `src/proxy.ts`, `convex/auth.config.ts` |
| `arma-system-360-website` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` are on `production,preview` but **not `development`** | Next.js app |
| `arma-cannabis-security-logistics` | `VITE_CLERK_PUBLISHABLE_KEY` on `preview`, `development` **and** `production` (project has only `VITE_CONVEX_URL`) | `apps/web-cannabis/src/lib/env.ts`, `src/vite-env.d.ts` |
| `arma-system-360-platform` | project has **0** environment variables | — |

**C. Vercel projects that are already complete on all three targets** (no action): `arma-alert`, `arma-attorney-portal`, `arma-command-center`, `arma-domus`, `arma-sentinel`, `arma360-admin`, `arma360-partner`, `arma360-schools` all carry `VITE_CLERK_PUBLISHABLE_KEY` on `production,preview,development`.

**D. Out of scope by boundary:** `lawshield-system` and `law-shield-website` (production-only Clerk values; partner system — not touched).

---

## 9. Cannabis development backup and backup-expiration records

**Backup status is unchanged and cannot be re-verified through the provider API in this lane.**

- `gregarious-seahorse-139` still has **no backup**. This is a genuine missing backup, not a missing-access problem: the deployment is a `dev/standalone` deployment that has never been backed up. It needs to be coordinated with Chat 1 (a dev backup is a legitimate follow-up once the owner confirms the deployment is the approved dev backend).
- The two Law Shield deployments remain without backups by **partner authorization boundary** — not a technical gap.

**Why the expiration records could not be corrected from actual provider metadata.** All three possible provider surfaces were checked and all are closed:

1. **Convex Platform API** — the full OpenAPI document (`https://api.convex.dev/v1/openapi.json`, saved locally as `convex_openapi.json`) contains **no backup route**. `GET /v1/deployments/{name}/backups` and `.../list_backups` both return `404 RouteNotFound`. Backup operations exist only as *allowed actions* on tokens (`deployment:backups:view`, `:create`, `:download`, …), not as HTTP routes.
2. **Convex CLI 1.52.0** — `convex --help` lists no backup command (backups are dashboard-only).
3. **Team audit log** — `GET /v1/teams/447824/list_audit_log_events?action=deployment:backups:create` returns `403 AuditLogsDisabled`: *"Audit logs are only available on the Convex Professional plan."*

The expiration dates in the Addendum 022A register (all **2027-01-05**, with per-deployment timestamps) were captured from the Convex dashboard in an earlier session and are therefore dashboard-sourced, not API-reproducible. **They have not been changed**, because changing them without a provider source would be fabrication.

**Two factual corrections that the authoritative registry does support:**

- The three deployments that received a new code deploy in this session (`nautical-buffalo-821`, `clean-marlin-94`, `gregarious-seahorse-139`) now have `lastDeployTime` later than their recorded backup. The existing backups are still valid snapshots of the pre-deploy state, but they no longer represent the current backend. A fresh backup should be taken for those three.
- `gregarious-seahorse-139` remains the only portfolio development deployment with no backup.

**Owner action required:** open the Convex dashboard for the 21 deployments in the 022A register, read the backup list and expiration timestamps directly, and either confirm the 2027-01-05 dates or supply corrected values. This is the only remaining way to satisfy "correct backup expiration records using actual provider metadata".

---

## 10. Deployment-ID reconciliation against the authoritative Convex registry

Authoritative source: `GET https://api.convex.dev/v1/teams/447824/list_deployments` (team token from `.env.providers2`). It returns **35 deployments across 22 projects**.

**Register check.** All 21 rows of the Addendum 022A inventory table were parsed and compared field-by-field with the registry:

- deployment **id** — 21 / 21 match;
- **projectId** — 21 / 21 match;
- environment type / reference — consistent.

No deployment-ID discrepancy remains between the Chat 1 / Chat 2 records and the registry for the 21 registered deployments.

**Coverage gap.** The registry contains **14 further deployments across 10 projects** that the 022A register does not cover:

| Deployment | Type | Project | Reference | lastDeployTime |
|---|---|---|---|---|
| `cautious-peacock-467` | prod | 1924841 | production | null |
| `ceaseless-hummingbird-357` | prod | 1809949 | production | null |
| `chatty-octopus-520` | prod | 1825700 | production | 1775607038595 |
| `cheery-jaguar-311` | dev | 1809949 | dev/amorebey | null |
| `doting-puffin-606` | dev | 2484756 | dev/amorebey | 1782703886510 |
| `elated-chameleon-623` | dev | 1818887 | dev/amorebey | null |
| `gregarious-stoat-477` | dev | 1825700 | dev/amorebey | null |
| `handsome-ox-126` | dev | 1897771 | dev/amorebey | 1775042984479 |
| `laudable-parakeet-367` | prod | 2069538 | production | null |
| `lovable-mastiff-231` | prod | 1897771 | production | null |
| `precise-roadrunner-520` | dev | 1824179 | dev/amorebey | null |
| `robust-jaguar-701` | dev | 1824171 | dev/amorebey | null |
| `tidy-dachshund-729` | dev | 1818837 | dev/amorebey | null |
| `vivid-toad-57` | prod | 1818837 | production | 1778877179927 |

**17 deployments in the registry have `lastDeployTime: null`** (never received a code push): `cautious-peacock-467`, `ceaseless-hummingbird-357`, `cheery-jaguar-311`, `combative-peacock-959`, `elated-chameleon-623`, `gregarious-stoat-477`, `helpful-woodpecker-132`, `laudable-parakeet-367`, `lovable-mastiff-231`, `modest-aardvark-280`, `perfect-ferret-465`, `precise-roadrunner-520`, `proficient-marmot-12`, `robust-jaguar-701`, `tidy-dachshund-729`, `whimsical-ibex-864`, `wooden-eel-922`. This confirms that PATCHES dev, SERVEXA dev+prod, Law Shield dev, Cannabis prod, QUALIVANTA prod, REGIVANTA prod and several others are provisioned but not activated — which is why the 906-byte backups appear for them.

**Post-deploy registry values** (verified after this session's deploys):

| Deployment | lastDeployTime (epoch ms) | UTC |
|---|---|---|
| `nautical-buffalo-821` | 1798584171583 | 2026-12-29T22:42:51.583Z |
| `clean-marlin-94` | 1798584322920 | 2026-12-29T22:45:22.920Z |
| `gregarious-seahorse-139` | 1798584355983 | 2026-12-29T22:45:55.983Z |
| `combative-peacock-959` | null | — (blocked) |
| `wooden-eel-922` | null | — (blocked) |

---

## 11. Law Shield partner boundary

Boundary verified intact:

- `repos/lawshield` working tree clean at `e9efa75` (`thefsts <amorebey@gmail.com>`, 2026-12-29 19:37:24 +0000, "fix(convex): add missing Clerk auth provider config (fail-closed) for Law Shield") — no commit made by this addendum.
- No deploy was performed: `modest-aardvark-280` `lastDeployTime` is still `null`; `perfect-capybara-241` is still 1790658857098 (2026-09-29T05:14:17Z).
- No deploy key was created: `modest-aardvark-280` has **no** deploy keys; `perfect-capybara-241` holds only the pre-existing `law shield` key (created 1790626176710, 2026-09-28), which predates this session.
- No environment variable was read or written on either Law Shield deployment.
- No partner data was accessed. Law Shield remains excluded from the Clerk, backup and env matrices above.

---

## 12. Remaining owner actions (exact credentials)

1. **PATCHES development Clerk issuer** — provide the development instance issuer domain of the existing PATCHES Clerk application; set it as `CLERK_JWT_ISSUER_DOMAIN` on Convex deployment `combative-peacock-959`. Unblocks the PATCHES deploy.
2. **SERVEXA development Clerk issuer** — same, for Convex deployment `wooden-eel-922`. Unblocks the SERVEXA deploy.
3. **Cannabis development Clerk issuer** — development instance issuer of `app_3O8U4ENmrcB9JfEa5tc5du37MmY` for Convex deployment `gregarious-seahorse-139`, plus `VITE_CLERK_PUBLISHABLE_KEY` on `arma-cannabis-security-logistics` (preview, development, production).
4. **ARMA development Clerk issuer check** — confirm `CLERK_JWT_ISSUER_DOMAIN` is set on `striped-lemur-561` before the next ARMA deploy, because PR #39 makes the auth config fail closed.
5. **ARMA PR #39 typecheck repair** — fix the 6 errors in `convex/attorney/networkConfig.ts` (lines 110, 142), `convex/attorney/onboarding.ts` (line 13 import conflict, line 206 arity) and `convex/civilSafeguard/crossVerticalConfig.ts` (lines 67, 79) before merge; then run the full `pnpm install && pnpm run build` on a machine with adequate disk.
6. **Vercel development/preview Clerk targets** — populate the `preview` and `development` targets for `operon-crm`, `taya-system`, `patches-system`, `patches-website`, `portal-servexa-system` and `arma-cannabis-security-logistics`, and the `development` target for `arma-system-360-website` (see §8.1 B).
7. **Backup metadata** — read the backup list and expiration timestamps from the Convex dashboard for the 21 registered deployments and correct the Addendum 022A register; take a fresh backup for `nautical-buffalo-821`, `clean-marlin-94` and `gregarious-seahorse-139` (deployed after their recorded backups); coordinate the first Cannabis dev backup with Chat 1.
8. **ARMA TEST Clerk instance** — the unresolved Addendum 023 decision: the TEST instance `prepared-molly-42.clerk.accounts.dev` is bound on all 8 ARMA apps across all targets including production.

---

## 13. Evidence

- `config/final-evidence-chat2-batch010-addendum024.json` — machine-readable evidence for every claim in this report (deploy timestamps, function counts, test totals, typecheck errors, waiver counts, registry reconciliation, Clerk matrix, key deletions).
- `config/convex-registry-addendum024.json` — the authoritative 35-deployment / 22-project registry snapshot used for §10.
- `config/vercel-env-addendum024.json` — the Vercel environment snapshot used for §8.

No production deployment was modified. No merge to main was performed. No new Clerk application was created. No Stripe change was made. No partner data was accessed.
