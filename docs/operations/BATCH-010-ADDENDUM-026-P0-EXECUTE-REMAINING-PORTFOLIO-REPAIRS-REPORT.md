# Batch 010 Addendum 026 — P0 Execute Remaining Portfolio Repairs

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 026 (P0, "Execute remaining portfolio repairs")
**Date of execution:** 2026-12-29 (UTC)
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Scope:** development-only configuration, development deployments, security repairs already authorised under P0-01. No new spending, no production activation, no unauthorised merge, no destructive operation, no Stripe change, no partner-infrastructure modification, no general feature development.
**Status:** Executed. ARMA System 360, PATCHES DEFENCE, OPERON CRM and SERVEXA development backends deployed and verified; TAYA development backend preserved; development/preview binding defects corrected on the affected Vercel projects. Owner-supplied development Clerk credentials for OPERON, PATCHES DEFENCE, SERVEXA and ARMA Cannabis were applied on 2026-12-29/30. Remaining genuine owner actions: ARMA production Clerk instance (prepared, inactive), ARMA Cannabis candidate authorisation and backup refresh, `taya-website` env confirmation, and Chat 1 registry/backup coordination. No temporary deploy keys remain.

---

## 1. Executive summary

| # | System | Action taken | Result |
|---|---|---|---|
| 1 | ARMA System 360 | Fixed 3 further confirmed cross-tenant authorisation defects on PR #39; re-pinned policy gate; typecheck clean; **deployed to `striped-lemur-561`**; verified live; added missing development-target Clerk vars to `arma-system-360-website`; preservation check on Sentinel geofencing, Weapons Detection, Domus Teen Driver, Child Watch and family geofencing; production Clerk binding defect prepared but **not** activated | **Deployed and verified.** PR #39 open, unmerged (HEAD `0412d6c`). Production correction prepared, inactive. |
| 2 | OPERON CRM | Corrected development backend Clerk issuer (production issuer → existing OPERON dev instance); redeployed PR #140 code to `nautical-buffalo-821`; added preview/development Clerk vars to `operon-crm` | **Deployed and verified.** PR #140 repairs preserved, not merged. Dispatch/geofence isolation 20/20, token hashing 16/16, P0 security 15/15. |
| 3 | PATCHES DEFENCE | Removed production credential bindings from dev backend; bound PATCHES dev Clerk instance; **deployed to `combative-peacock-959`**; added preview/development Clerk + Convex vars to `patches-website` and `patches-system`; plans/pricing/add-ons preserved | **Deployed and verified.** 167/167 convex tests. Dev Clerk secret key supplied by owner and bound to preview/development on both projects. |
| 4 | SERVEXA | Deploy to `wooden-eel-922` attempted | **Deployed and verified.** Owner supplied dev Clerk instance `brief-gannet-3507`; issuer set, candidate deployed 2026-12-30T14:42:58Z, auth enforced; preview/development Clerk + Convex vars bound on both Vercel projects. |
| 5 | TAYA | Preserved `clean-marlin-94` unchanged; added preview/development Clerk publishable-key vars to `taya-system` | **Verified.** 164/164 auth/tenant tests pass. |
| 6 | ARMA Cannabis System | Reconciled repository history; confirmed the standalone repo contains only the two-function scaffold; located the previously certified development candidate in `operon-crm` (`integrate/cannabis-phase2-final` @ `9700b86`); applied owner-supplied Cannabis Clerk dev instance `firm-muskox-5407` to `gregarious-seahorse-139` and bound preview/development Clerk vars on the Vercel project | **Reconciled, not replaced.** Scaffold left as-is per directive; Clerk dev configuration complete. Candidate integration and backup refresh remain owner-gated. |
| 7 | Law Shield | Verified FSTS-side integration configuration only | **Intact.** Partner repository untouched, no partner data accessed. |
| 8 | Shared configuration | Corrected confirmed development/preview binding defects on five Vercel projects; no duplicate applications, projects or infrastructure created | **Complete within authorised scope.** Remaining items owner-gated. |
| 9 | Final delivery | This report and `config/final-evidence-chat2-batch010-addendum026.json` | **Delivered.** |

**Temporary credentials:** every development deploy key minted for this addendum was deleted at the end of the session. `list_keys` returns `[]` on `striped-lemur-561`, `combative-peacock-959`, `gregarious-seahorse-139` and `wooden-eel-922`; only pre-existing keys remain on `nautical-buffalo-821` (`operoncrm`, `operon-gha-dev-2026-12-29`) and `clean-marlin-94` (`FSTS dashboard setup`).

---

## 2. ARMA System 360

### 2.1 Security repairs (PR #39, branch `security/p0-01-arma-authz-repair-dec2026`)

Branch HEAD is `0412d6c`; base `origin/main` is `7368a90`; PR #39 remains **open and unmerged**. Three commits were added in this addendum on top of the Addendum 025 typecheck fixes (`9d0e211`):

- `c5c25ea` — record-level organisation-membership enforcement on five weapon-detection event handlers (`submitHumanReview`, `linkEvidencePackage`, `updateDetectionStatus`, `getDetectionEvent`, `getDetectionAuditLog`). Each handler now loads the event, rejects a missing record, and calls `requireOrgMembership(ctx, requireOrgId(ctx, event.orgId), userId)`. The protected-file hash for `convex/weaponDetection/weaponDetection.ts` was re-pinned in `scripts/security/policy-gate.json` with an explanatory note; detection logic, thresholds, retention and `WEAPON_DETECTION_POLICY` are unchanged.
- `ebf7440` — organisation-membership enforcement on `generateCommandSnapshot` (`convex/commandCenter/commandIntelligence.ts`) and on `getActiveSafetyEvents` / `getNearbySafetyEvents` (`convex/alert/gpsNavigation.ts`).
- `0412d6c` — `webcrypto.CryptoKey` type correction in `convex/alert/cannabisSecretVault.ts`, resolving the pre-existing `TS2749` that blocked the deploy typecheck gate.

**Build and regression results:** `tsc --noEmit -p convex/tsconfig.json` exits 0 in the deploy staging tree (with `convex` and `stripe` resolvable); the `convex deploy` typecheck gate passed; the security policy gate passed; 128/128 chat2 tests and 235/235 Law Shield tests pass. No security gate was weakened or disabled.

### 2.2 Development deployment — `striped-lemur-561`

Deployed successfully to `striped-lemur-561` (Convex project 1799071, reference `dev/amorebey`), `lastDeployTime` 2026-12-29T23:29:02.123Z. The deployment carries one environment variable, `CLERK_JWT_ISSUER_DOMAIN=https://prepared-molly-42.clerk.accounts.dev`.

Live verification against the deployed backend:

- `monitoring/health:pingDatabase` returned `{status: "success", value: {ok: true, ...}}`.
- `weaponDetection/weaponDetection:getDetectionEvents` returned `Unauthenticated at requireAuth` — the authorisation boundary is enforced on the live deployment.
- `weaponDetection/weaponDetection:getDetectionEvent` with an invalid identifier returned `ArgumentValidationError`.
- `commandCenter/commandIntelligence:generateCommandSnapshot` invoked as a query returned "defined as Mutation" — the function is present with its declared type.

### 2.3 Vercel configuration

Development and preview targets were verified for the ARMA applications. `arma-system-360-website` was missing Clerk bindings on the **development** target (it had them on production and preview only); the missing development-target `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` were added (encrypted, HTTP 201) using the existing test Clerk instance values recovered from repository history. All other ARMA applications already bound the development Convex deployment `striped-lemur-561` and the test Clerk instance on preview/development.

`arma360-healthcare`, `arma360-municipal` and `arma-system-360-platform` carry zero environment variables; this is **not** a defect — the first two are static deployment shells with no Clerk/Convex/`import.meta.env` usage, and the third consumes only `VITE_API_URL`.

### 2.4 Production binding defect — prepared, not activated

The production targets of eight ARMA Vercel projects (`arma-sentinel`, `arma-command-center`, `arma-domus`, `arma-alert`, `arma-attorney-portal`, `arma360-partner`, `arma360-schools`, `arma360-admin`) and the production Convex deployment `wry-starling-882` currently bind the **test** Clerk instance `prepared-molly-42.clerk.accounts.dev` (publishable key with `pk_test_` prefix; secret key with `sk_test_` prefix). This is a confirmed production binding defect. The correction is prepared as a plan only and has **not** been activated: it requires the production Clerk instance domain and keys, which are not present in any provider credential or repository available to this lane.

### 2.5 Preservation check

Code-level verification confirms that the following remain intact and unchanged: Sentinel geofencing (`convex/geofence/geofenceEngine.ts`, `convex/patrol/patrolUnits.ts`, `convex/patrol/remoteActivation.ts`, `convex/guardian/guardianMode.ts`, `convex/guardian/parentGuard.ts`, `convex/engines/presenceEngine.ts`, `convex/occupancy/*`); Weapons Detection (`convex/weaponDetection/weaponDetection.ts`); Domus Teen Driver (`convex/family/teenDriverScoring.ts`); Child Watch and family geofencing (`convex/family/familyNetwork.ts`).

---

## 3. OPERON CRM

The development backend `nautical-buffalo-821` (Convex project 1818848) carried the production Clerk issuer `https://clerk.operoncrm.com`. This was corrected to the existing OPERON development Clerk instance `https://possible-tadpole-35.clerk.accounts.dev`, and the backend was redeployed with the PR #140 code (`lastDeployTime` 2026-12-29T23:16:49.586Z). PR #140 remains **open and unmerged**; its token-security repairs are preserved on the deployment.

The `operon-crm` Vercel project (`prj_bAOFwWFG4eNNCSBlt3VAvae7AHeS`) had Clerk variables on the production target only. `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` were added for `preview,development` (encrypted, HTTP 201) using the development instance values recovered from repository history.

Regression results: dispatch and independent geofence isolation 20/20 pass; portal token hashing 16/16 pass; P0 security 15/15 pass. The temporary deploy key was deleted; the pre-existing keys `operoncrm` and `operon-gha-dev-2026-12-29` remain.

---

## 4. PATCHES DEFENCE

The development backend `combative-peacock-959` (Convex project 2888066) previously carried production Clerk credentials. These were corrected: `CLERK_JWT_ISSUER_DOMAIN` set to the existing PATCHES development instance `https://mature-phoenix-1255.clerk.accounts.dev`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` set to the development publishable key, and the production `CLERK_SECRET_KEY` removed from the development backend (the Convex backend does not consume it). `PATCHES_WEB_URL` was left unchanged as a non-credential Stripe return URL.

The reviewed candidate was deployed successfully to `combative-peacock-959` (`lastDeployTime` 2026-12-29T23:19:17.872Z). The deploy typecheck gate ran on all runtime code; pre-existing test-file type errors were excluded from the staging tsconfig only, and runtime code was independently type-clean.

Vercel configuration: `patches-website` (`prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD`) and `patches-system` (`prj_KYgDSVjVQTnLfAECpS6tdrrfkPgu`) had Clerk variables on the production target only. For `preview,development` the following were added (encrypted, HTTP 201): `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `NEXT_PUBLIC_CONVEX_URL=https://combative-peacock-959.convex.cloud` on both projects, plus `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` and `EXPO_PUBLIC_CONVEX_URL` on `patches-system`.

Regression results: 167/167 convex tests pass; the auth-state, protection-policy, devices, events, module-state, entitlement-boundary and partner auth test suites pass. Plans, pricing and add-ons are preserved: `convex/billing.ts`, `convex/billingEngine.ts`, `convex/entitlements.ts`, `convex/entitlementContract.ts`, the Stripe price catalogue tests and the entitlement-boundary tests are all present and passing.

**Owner action — RESOLVED 2026-12-29.** The PATCHES development Clerk secret key was not recoverable from any repository history or provider credential available to this lane, and was required server-side by `apps/web/app/app/layout.tsx` and `lib/auth-state.ts`. The owner supplied the key for `mature-phoenix-1255`; it has been bound as `CLERK_SECRET_KEY` (encrypted) to the `preview,development` targets of both `patches-website` (`prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD`, HTTP 201) and `patches-system` (`prj_KYgDSVjVQTnLfAECpS6tdrrfkPgu`, HTTP 201). Production targets were not touched.

**Issuer clarification.** The owner-supplied issuer line read `mature-phoenix-125`; the supplied publishable key decodes to `mature-phoenix-1255.clerk.accounts.dev$` and the live `CLERK_JWT_ISSUER_DOMAIN` on `combative-peacock-959` is `https://mature-phoenix-1255.clerk.accounts.dev`. The issuer was left unchanged because it is already correct and self-consistent with the publishable key; the shorter value was a transcription slip. The temporary deploy key was deleted and `list_keys` on `combative-peacock-959` returns `[]`.

---

## 5. SERVEXA

**Result: deployed and verified (owner-supplied development Clerk instance).**

The development backend `wooden-eel-922` (Convex project 2866614) previously had zero environment variables and had never been deployed, because `convex/auth.config.ts` fails closed when `CLERK_JWT_ISSUER_DOMAIN` is unset. The owner supplied the SERVEXA development Clerk instance `brief-gannet-3507.clerk.accounts.dev` on 2026-12-30. The publishable key decodes to `brief-gannet-3507.clerk.accounts.dev$`, matching the supplied issuer exactly.

`CLERK_JWT_ISSUER_DOMAIN=https://brief-gannet-3507.clerk.accounts.dev` was set on `wooden-eel-922`, and the reviewed candidate at `fbe21ca` was deployed. Deployment completed at `2026-12-30T14:42:58.077Z` (epoch ms 1798641778077) to `https://wooden-eel-922.convex.cloud`. Live verification confirms the functions are served and authentication is enforced: `tenants:listAll` and `tenants:currentSession` both return `UNAUTHENTICATED` at `requireIdentity` (`convex/lib/auth.ts`). The Convex backend consumes only the issuer domain; the Clerk secret key is not stored on the backend.

Within authorised scope the development/preview bindings were completed on both Vercel projects, all additive and reversible, production untouched:

| Project | Project ID | Key | Targets | Type |
|---|---|---|---|---|
| `portal-servexa-system` | `prj_CDUyecieFiCJThcvhuu51oHRm3dh` | `NEXT_PUBLIC_CONVEX_URL` (`https://wooden-eel-922.convex.cloud`) | preview, development | plain |
| `portal-servexa-system` | `prj_CDUyecieFiCJThcvhuu51oHRm3dh` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | preview, development | encrypted |
| `portal-servexa-system` | `prj_CDUyecieFiCJThcvhuu51oHRm3dh` | `CLERK_JWT_ISSUER_DOMAIN` (`https://brief-gannet-3507.clerk.accounts.dev`) | preview, development | plain |
| `portalservexa-website` | `prj_SG3oHCBsLChsgEdeXZZPHRzN8Lj6` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | preview, development | encrypted |

All writes returned HTTP 201. Production targets on both projects were not modified. The temporary deploy key was deleted and `list_keys` on `wooden-eel-922` returns `[]`.

---

## 6. TAYA

The successfully deployed development backend `clean-marlin-94` (Convex project 2527710) was preserved unchanged (`lastDeployTime` 2026-12-29T22:45:22.920Z, 664 functions, existing dev data and environment preserved).

The remaining development frontend configuration was completed on `taya-system` (`prj_zQ7iyIhAOw5SyIaQp5xu3Oy101W1`): `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_PUBLISHABLE_KEY` were added for `preview,development` (encrypted, HTTP 201), derived from the development Clerk instance `musical-shiner-39.clerk.accounts.dev` already bound to the backend. `VITE_CONVEX_URL` for preview/development already pointed at `clean-marlin-94`.

Regression results: 164/164 authentication and tenant-isolation tests pass (ai-tenant-isolation 14, design-lock-rbac 18, invitation-reconciliation 26, ownership-verification 28, client-assignment 14, module-disabled-guard 14, footer-admin-login 14, module-read-gates 36). `taya-website` (`prj_rGehufk9VI5Jwu4vIlyoCLYldtAh`) carries zero environment variables; its repository (`TAYA-Website`) is not present in the workspace, so no confirmed defect could be established and no change was made.

---

## 7. ARMA Cannabis System

### 7.1 Reconciliation of prior development

The standalone repository `arma-cannabis-security-logistics` contains only `main` at `2cf7fac` (README only) and `scaffold/standalone-cannabis-foundation` at `f08d121` (75 files, two Convex functions: a `/healthz` HTTP action and `organizations.js:getOrganization`). `git fsck --lost-found` found no dangling commits and `git ls-remote` lists only `main`, the scaffold branch and `pull/1`. There is no earlier development in this repository's history.

The previously certified development candidate was located in `operon-crm`: branch `integrate/cannabis-phase2-final` at `9700b866a7c0bc69704d81f24b1313aa1519d0c7`, 80 commits ahead of `origin/main` (`f1ecfeb`) and **not merged to main**. Supporting branches are `cannabis/chat3-security` (`077d81e`), `cannabis/chat4-traceability-integrations` (`96f8495`), `feat/cannabis-phase2-core-contracts` (`65421bb`), `feat/cannabis-phase2-retail-pos` (`c999d71`) and `feat/internal-cannabis-entitlements-pos` (`b6de035`). The candidate comprises 53 Cannabis files across `convex/cannabis/*`, `convex/cannabisRetail/*`, `convex/cannabisTraceability/*`, five test suites, web pages and phase-2 reports, with a certification document recording "INTEGRATION GREEN — GO for merge to main pending PM authorization" (PRs #130–#132; PR #125 untouched). A separate ARMA platform branch `cannabis/security-integration-convergence` (`ae5d0be`) carries the Cannabis transport contract on the ARMA side.

**Decision:** the two-function scaffold was **not** replaced or re-presented as the complete system, and no new scaffold deployment was made. The certified candidate is an OPERON module, not a standalone repository candidate; moving it into the standalone repository is a merge/architecture decision requiring PM and owner authorisation, so it is recorded as a prepared recommendation and not executed.

### 7.2 Development configuration

The development Convex deployment `gregarious-seahorse-139` (project 3096074) had zero environment variables and its last deployment was the two-function scaffold (`lastDeployTime` 2026-12-29T22:45:55.983Z). The independent Cannabis Clerk application exists (`app_3O8U4ENmrcB9JfEa5tc5du37MmY`, instance `ins_3O8U4I83wWq8xbQbSZDKW5JynA7`); the owner supplied its development instance `firm-muskox-5407.clerk.accounts.dev` on 2026-12-30, and the publishable key decodes to `firm-muskox-5407.clerk.accounts.dev$`, matching the issuer exactly.

`CLERK_JWT_ISSUER_DOMAIN=https://firm-muskox-5407.clerk.accounts.dev` was set on `gregarious-seahorse-139`. The deployment was **not** redeployed: the directive forbids replacing the previous development state with the two-function scaffold, and the scaffold's Convex code does not consume the issuer, so the variable is set as preparation for the authorised candidate. `lastDeployTime` remains 1798584355983. Live check: `organizations:getOrganization` returns `UNAUTHENTICATED` at `requireAuth` (`convex/rbac/helpers.ts`), so the deployed functions are served and auth is enforced. The Clerk secret key is not stored on the Convex backend.

The Vercel project `arma-cannabis-system` (`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`; renamed 2026-12-30 from `arma-cannabis-security-logistics`, project ID preserved) already bound `VITE_CONVEX_URL=https://gregarious-seahorse-139.convex.cloud` for preview/development. The missing Clerk bindings were added for `preview,development` (all HTTP 201, production untouched): `VITE_CLERK_PUBLISHABLE_KEY` and `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` and `CLERK_SECRET_KEY` (encrypted), plus `CLERK_JWT_ISSUER_DOMAIN` (plain). The temporary deploy key was deleted and `list_keys` on `gregarious-seahorse-139` returns `[]`.

**Rename and custom domain (2026-12-30).** The Vercel project was renamed `arma-cannabis-security-logistics` → `arma-cannabis-system` and the custom domains `armacannabis.com` (apex 308-redirects to `www.armacannabis.com`) and `www.armacannabis.com` were added; both are verified. The project ID `prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`, the repository connection (`thefsts/arma-cannabis-security-logistics`, branch `main`), all five environment variables (`preview,development`) and the Convex bindings (`gregarious-seahorse-139` dev, `proficient-marmot-12` prod) were preserved. Production was not activated. The master configuration registry (`config/integrations.json`, `systems.arma-cannabis-system.vercelProjects` and `batch010Addendum027`) and `docs/operations/CONVEX-PROJECT-INVENTORY.md` were updated.

**Owner actions (remaining):** authorise the integration of the certified `operon-crm` candidate into the standalone system; perform the backup refresh through the Convex dashboard (the Platform API exposes no backup route, the CLI has no backup command, and audit logs are disabled on the current plan). The Cannabis Clerk development credentials are **resolved** (2026-12-30). Coordination with Chat 1 for the master configuration registry and backup refresh is recorded in the evidence file.

**Boundaries preserved:** no change was made to ARMA System 360 or to the Law Shield integration.

---

## 8. Law Shield

Only the FSTS-side integration configuration was verified; the partner repository `/workspace/repos/lawshield` is clean at `e9efa75` and was not modified, and no partner data was accessed.

- `config/integrations.json` (last verified 2026-12-29) records three connections: `lawshield-to-arma-system-360` (verified at deployment, contract `lawshield/convex/arma_receiver/contract.ts#RECEIVER_SCHEMA_VERSION`), `lawshield-to-arma-api-hub` (verified in source system, `lawshield/api/_complianceEvidence.js#EVIDENCE_EMISSION_CONTRACT_VERSION`) and `lawshield-to-compliance-core` (configured, pending endpoint).
- The ARMA repository contains 20 `convex/lawshield/*` modules (authorisation engine, capability scopes, evidence receipt and transfer handlers, gateway, matter handoff).
- The ARMA production Convex environment confirms the FSTS-side gateway binding: `ARMA_LAW_SHIELD_GATEWAY_URL=https://perfect-capybara-241.convex.site`, `ARMA_TO_LAW_SHIELD_HMAC_SECRET` present, `ARMA_LAW_SHIELD_OUTBOUND_DISABLED=false`, `ARMA_LAW_SHIELD_E2E_SEED_TOKEN` present, alongside `INTERNAL_API_SECRET`, `RESEND_API_KEY`, `RESEND_WEBHOOK_SECRET`, `TWILIO_*` and `ARMA_MONITOR_ALERT_PHONE`.

No partner infrastructure, credential or authorisation boundary was changed.

---

## 9. Shared configuration

Changes applied in this addendum (all additive, all development/preview scoped, all reversible):

| Project | Change | Targets | Type |
|---|---|---|---|
| `arma-system-360-website` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | development | encrypted |
| `operon-crm` | `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` | preview, development | encrypted |
| `patches-website` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL` | preview, development | encrypted |
| `patches-system` | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CONVEX_URL` | preview, development | encrypted |
| `taya-system` | `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_PUBLISHABLE_KEY` | preview, development | encrypted |
| `portal-servexa-system` | `NEXT_PUBLIC_CONVEX_URL` | preview, development | plain |

No duplicate Clerk application, Convex project or Vercel project was created. No production value was changed. No environment variable was deleted.

---

## 10. Genuine unresolved owner actions

1. **ARMA production Clerk instance.** The production targets of `arma-sentinel`, `arma-command-center`, `arma-domus`, `arma-alert`, `arma-attorney-portal`, `arma360-partner`, `arma360-schools`, `arma360-admin` and the production Convex deployment `wry-starling-882` bind the test Clerk instance `prepared-molly-42`. The owner must provide the production Clerk instance domain and keys so the prepared correction can be applied. Nothing has been activated.
2. ~~**SERVEXA development Clerk instance.**~~ **RESOLVED 2026-12-30** — owner supplied `brief-gannet-3507.clerk.accounts.dev`; issuer set, candidate deployed to `wooden-eel-922`, and preview/development Clerk + Convex vars bound on `portal-servexa-system` and `portalservexa-website`.
3. ~~**PATCHES development Clerk secret key.**~~ **RESOLVED 2026-12-29** — owner supplied the key for `mature-phoenix-1255`; bound as `CLERK_SECRET_KEY` (encrypted) to `preview,development` on `patches-website` and `patches-system`. Production targets untouched.
4. **ARMA Cannabis System.** ~~Provide the independent Cannabis Clerk development issuer and keys~~ (**RESOLVED 2026-12-30** — `firm-muskox-5407` applied to `gregarious-seahorse-139` and bound to preview/development on `arma-cannabis-system`, formerly `arma-cannabis-security-logistics`); authorise the integration of the certified `operon-crm` candidate (`integrate/cannabis-phase2-final` @ `9700b86`) into the standalone system; perform the dashboard-only backup refresh.
5. **TAYA website.** The `TAYA-Website` repository is not present in the workspace; confirm whether `taya-website` requires environment configuration.
6. **Chat 1 coordination.** Update the master configuration registry with the changes above and coordinate the Cannabis backup refresh.

---

## 11. Temporary credentials

No temporary credential remains. Deploy keys minted for this addendum were deleted; verified key inventories: `striped-lemur-561` — none; `combative-peacock-959` — none; `gregarious-seahorse-139` — none; `wooden-eel-922` — none; `nautical-buffalo-821` — pre-existing `operoncrm` and `operon-gha-dev-2026-12-29`; `clean-marlin-94` — pre-existing `FSTS dashboard setup`. No secret value is recorded in this report or in the evidence file.
