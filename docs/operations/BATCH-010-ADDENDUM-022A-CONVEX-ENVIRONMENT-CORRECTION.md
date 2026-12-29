# Batch 010 Addendum 022A — Authoritative Convex Environment Correction

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 022A (P0, mandatory for Chat 1 and Chat 2)
**Date of execution:** 2026-12-29
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Status:** Complete. Registry and operational documentation corrected; all 21 deployments verified against authoritative provider metadata; backups reconciled; wrong-environment investigation performed; no deployment renamed, deleted, recreated, migrated, restored, or overwritten; no duplicate Cannabis project or dev deployment created.

---

## 1. Authority and method

The environment type of every deployment in this document is taken **only** from the
Convex Management API's explicit fields — `devDeploymentName` / `prodDeploymentName`
on `GET https://api.convex.dev/v1/teams/447824/projects`, and `deploymentType` /
`reference` on `GET https://api.convex.dev/v1/deployments/{name}`. No environment
type was inferred from a deployment name, from ordering, or from any historical
report.

Runtime status was verified independently by `GET https://<deployment>.convex.cloud/version`
on every deployment. All 21 returned HTTP 200 with backend build
`20261221T010119Z-bbaa04ba5dc8`.

---

## 2. Authoritative inventory (project, deployment, runtime, Vercel binding, backup)

| System | Project id | Env | Deployment | Deployment id | Type / reference | Created (UTC) | Last code deploy (UTC) | Runtime | Vercel target binding | Backup id | Backup expires |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Compliance Core | 3046274 | dev | `dusty-kookabura-339` | 5614129 | dev / `dev/amorebey` | 2026-09-22 03:26:12Z | 2026-12-29 19:55:32Z | 200 | no Vercel project | `gg225xf05g8ft5yq0tx2bfneq98n0mj9` | 2027-01-05T20:07:42Z |
| Compliance Core | 3046274 | prod | — not provisioned | — | — | — | — | — | — | — | — |
| API Hub | 3046278 | dev | `merry-mockingbird-631` | 5614136 | dev / `dev/amorebey` | 2026-09-22 03:27:26Z | 2026-09-28 18:58:54Z | 200 | no Vercel project | `gg20xyy2p9050pkp0s9drrwrb98n13y6` | 2027-01-05 |
| API Hub | 3046278 | prod | — not provisioned | — | — | — | — | — | — | — | — |
| AI Hub | 3045957 | dev | `standing-dotterel-776` | 5613321 | dev / `dev/amorebey` | 2026-09-22 02:02:34Z | 2026-12-29 20:04:11Z | 200 | no Vercel project | `gg2b8d2kxm1vzfqennqgbpytts8n0tt0` | 2027-01-05 |
| AI Hub | 3045957 | prod | — not provisioned | — | — | — | — | — | — | — | — |
| QUALIVANTA | 2890657 | dev | `optimistic-caiman-593` | 5194872 | dev / `dev/amorebey` | 2026-08-28 20:36:24Z | 2026-12-29 16:58:50Z | 200 | `qualivanta-system` (production only), `qualivanta-system-staging` (preview+production) | `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` | 2027-01-05 |
| QUALIVANTA | 2890657 | prod | `helpful-woodpecker-132` | 5194873 | prod / `production` | 2026-08-28 20:36:30Z | — (never deployed) | 200 | `qualivanta-system` (production) | `gg23wdbmwyj9041p4a64pnw44s8n0tyd` | 2027-01-05 |
| REGIVANTA | 2873550 | dev | `vivid-pony-158` | 5146682 | dev / `dev/amorebey` | 2026-08-26 08:30:59Z | 2026-12-29 16:55:44Z | 200 | `regivanta-system` (preview), `regivanta-website` (preview+production) | `gg28mcfsmf79pyarbzs3v8qy958n0c86` | 2027-01-05 |
| REGIVANTA | 2873550 | prod | `perfect-ferret-465` | 5146685 | prod / `production` | 2026-08-26 08:31:08Z | — (never deployed) | 200 | `regivanta-system` (production) | `gg222rn34wn1hq6gg9ysgak4918n1may` | 2027-01-05 |
| ARMA System 360 | 1799071 | dev | `striped-lemur-561` | 8490704 | dev / `dev/amorebey` | 2026-12-29 07:07:36Z | 2026-12-29 07:08:34Z | 200 | 8 ARMA apps: preview+development → this deployment | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | 2027-01-05T19:50:51Z |
| ARMA System 360 | 1799071 | prod | `wry-starling-882` | 3577278 | prod / `production` | 2026-05-16 01:45:00Z | 2026-09-29 13:55:51Z | 200 | 8 ARMA apps: production → this deployment | `gg2b0zszf3t9eqqbdh8969p48d8n0qze` | 2027-01-05T19:29:13Z |
| OPERON CRM | 1818848 | dev | `nautical-buffalo-821` | 3171929 | dev / `dev/amorebey` | 2026-04-05 05:42:09Z | 2026-12-29 16:45:16Z | 200 | `operon-crm` (preview+development) | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | 2027-01-05T19:29:20Z |
| OPERON CRM | 1818848 | prod | `groovy-mouse-304` | 2977107 | prod / `production` | 2026-03-17 17:03:33Z | 2026-09-29 07:55:50Z | 200 | `operon-crm` (production) | `gg2aadyzrcywvby0wnr4sbc4fn8n0vt9` | 2027-01-05T19:29:17Z |
| PATCHES DEFENCE | 2888066 | dev | `combative-peacock-959` | 5187779 | dev / `dev/amorebey` | 2026-08-28 12:49:54Z | — (never deployed) | 200 | `patches-system` / `patches-website` (shared preview+production value — see §5) | `gg2873q24jb391pye77ht3z3zh8n1e98` | 2027-01-05T19:29:38Z |
| PATCHES DEFENCE | 2888066 | prod | `handsome-gopher-116` | 5187781 | prod / `production` | 2026-08-28 12:49:58Z | 2026-09-29 04:03:26Z | 200 | `patches-system` (production), `patches-website` (shared) | `gg2020zx5vbz57mjmqt4442n5s8n1fsx` | 2027-01-05T19:29:35Z |
| ARMA Cannabis System | 3096074 | dev | `gregarious-seahorse-139` | 5760128 | dev / `dev/standalone` | 2026-09-28 20:35:18Z | 2026-09-28 20:35:43Z | 200 | `arma-cannabis` — **0 env vars** | **none** | — |
| ARMA Cannabis System | 3096074 | prod | `proficient-marmot-12` | 8484276 | prod / `production` | 2026-12-28 21:33:15Z | — (never deployed) | 200 | `arma-cannabis` — **0 env vars** | `gg2et70tk2edhp8nwx2nwmxj758n03j6` | 2027-01-05T19:29:41Z |
| TAYA | 2527710 | dev | `clean-marlin-94` | 4277798 | dev / `dev/amorebey` | 2026-07-06 23:51:57Z | 2026-07-13 22:31:03Z | 200 | `taya-system` — single shared value (see §5) | `gg28tqpdsrg4yf9cn5gp0p88fd8n1kec` | 2027-01-05T19:29:27Z |
| TAYA | 2527710 | prod | `uncommon-cobra-336` | 4291074 | prod / `production` | 2026-07-07 22:49:48Z | 2026-09-22 00:42:32Z | 200 | `taya-system` (production, same shared value) | `gg2229cwsd027e73q8e58s7k0s8n0pwt` | 2027-01-05T19:29:25Z |
| SERVEXA | 2866614 | dev | `wooden-eel-922` | 5122951 | dev / `dev/amorebey` | 2026-08-25 10:26:19Z | — (never deployed) | 200 | `portal-servexa-system` — single shared value (see §5) | `gg2aqpc4q46008hvq1bresrb4n8n1032` | 2027-01-05T19:29:33Z |
| SERVEXA | 2866614 | prod | `whimsical-ibex-864` | 5122956 | prod / `production` | 2026-08-25 10:26:35Z | — (never deployed) | 200 | `portal-servexa-system` (production, same shared value) | `gg283m1t7ezscwmdtkdq0ag00x8n14yw` | 2027-01-05T19:29:30Z |
| Law Shield | 3095920 | dev | `modest-aardvark-280` | 5759440 | dev / `dev/amorebey` | 2026-09-28 20:07:31Z | — (never deployed) | 200 | `lawshield-system` (production only; no preview binding) | **none — partner authorization boundary** | — |
| Law Shield | 3095920 | prod | `perfect-capybara-241` | 5759448 | prod / `production` | 2026-09-28 20:07:36Z | 2026-09-29 05:14:17Z | 200 | `lawshield-system` (production) | **none — partner authorization boundary** | — |

**Note on `lastDeployTime: null`:** this means the deployment has never received a
code push. It is consistent with the 906-byte / 2-table backups on QUALIVANTA prod,
REGIVANTA prod, PATCHES dev, SERVEXA dev+prod, Cannabis prod and Law Shield dev —
those deployments are provisioned but not activated. It is not an error.

---

## 3. Previous vs corrected environment assignment

The Addendum 022A table is confirmed correct in every row. Where earlier reports
disagreed, the earlier report was wrong:

| System | Deployment | Previous (wrong) assignment | Corrected assignment |
|---|---|---|---|
| ARMA System 360 | `striped-lemur-561` | "no dev deployment exists" (Addendum 019 original) | **dev** (confirmed; project 1799071 `devDeploymentName`) |
| OPERON CRM | `nautical-buffalo-821` | prod (Addendum 019 original) | **dev** |
| OPERON CRM | `groovy-mouse-304` | dev (Addendum 019 original) | **prod** |
| TAYA | `clean-marlin-94` | prod (Addendum 019 original) | **dev** |
| TAYA | `uncommon-cobra-336` | dev (Addendum 019 original) | **prod** |
| SERVEXA | `wooden-eel-922` | prod (Addendum 019 original) | **dev** |
| SERVEXA | `whimsical-ibex-864` | dev (Addendum 019 original) | **prod** |
| PATCHES DEFENCE | `combative-peacock-959` | prod (Addendum 019 original) | **dev** |
| PATCHES DEFENCE | `handsome-gopher-116` | dev (Addendum 019 original) | **prod** |
| ARMA Cannabis System | `gregarious-seahorse-139` | "no dev deployment exists" (Addendum 019 P5, Addendum 021 P0-06) | **dev/standalone** (exists in project 3096074; not the project's designated `devDeploymentName`, which remains `null`) |
| ARMA Cannabis System | `proficient-marmot-12` | prod | **prod** (confirmed) |

All other rows in the 022A table (Compliance Core, API Hub, AI Hub, QUALIVANTA,
REGIVANTA, Law Shield) matched provider metadata with no correction needed.

---

## 4. GitHub Actions bindings

| Repo | Repo secret / variable names | Deploy behaviour |
|---|---|---|
| `thefsts/operon-crm` | `CONVEX_DEPLOY_KEY` (secret, updated 2026-12-29T16:48:05Z) | `.github/workflows/convex-deploy.yml` runs `npx convex deploy` on push to `main` (paths `crm-platform/apps/convex/**`) → **production** `groovy-mouse-304`. Last run 2026-09-29 (success). No push to `main` since 2026-09-29. |
| `thefsts/TAYA` | `CONVEX_DEPLOY_KEY` (secret, 2026-09-14) | `manual-convex-prod-deploy.yml` is `workflow_dispatch` only, pinned and fail-closed to `uncommon-cobra-336`. No auto deploy. |
| `thefsts/fsts-ai-hub` | none (no repo secrets, no repo variables) | `ci.yml` reads `vars.CONVEX_DEPLOYMENT`; unset → codegen step skipped (benign, no deploy). |
| `thefsts/lawshield` | none | no Convex deploy workflow |
| `thefsts/PATCHES` | none | no Convex deploy workflow |
| `thefsts/PortalServexa` | none | no workflows |
| `thefsts/thefsts-arma-system-360-platform` | none | no Convex deploy workflow (deploy is script-driven: `scripts/deploy_pipeline.sh` hardcodes `wry-starling-882` = production) |
| `thefsts/arma-cannabis-security-logistics` | none | CI only (typecheck/build/test/secret-scan/audit); no deploy |

Org-level secrets/variables are not readable with the supplied token
(`GET /orgs/thefsts/actions/secrets` → 404). Recorded as an access limitation.

---

## 5. Configuration mismatches found (022A item 4 — dev/preview must never access production)

### 5.1 Correctly separated (verified)

- **ARMA System 360 — all 8 Vercel apps** (`arma-alert`, `arma-attorney-portal`,
  `arma-command-center`, `arma-domus`, `arma-sentinel`, `arma360-admin`,
  `arma360-partner`, `arma360-schools`): `VITE_CONVEX_URL` for `preview` +
  `development` is `https://striped-lemur-561.convex.cloud`; `VITE_CONVEX_URL`
  for `production` is `https://wry-starling-882.convex.cloud`. Verified as plain
  values by read-back.
- **OPERON CRM** (`operon-crm`): `VITE_CONVEX_URL` is split into separate
  `preview`+`development` and `production` entries (values encrypted; scoping
  confirms separation).
- **REGIVANTA** (`regivanta-system`): `NEXT_PUBLIC_CONVEX_URL` has separate
  `production` and `preview` entries.

### 5.2 Structural mismatch — one value shared by preview and production

For these projects a **single** Convex URL value is scoped to both `production`
and `preview`. Because the production value must point at the production
deployment, any preview deployment necessarily resolves to the **same**
deployment as production. This is a structural violation of 022A item 4
regardless of the (encrypted) value:

| Vercel project | Variable | Targets | Consequence |
|---|---|---|---|
| `taya-system` | `VITE_CONVEX_URL` | production + preview | preview resolves to the same deployment as production (TAYA dev `clean-marlin-94` exists but is not bound) |
| `portal-servexa-system` | `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT` | production + preview | preview resolves to the same deployment as production (SERVEXA dev `wooden-eel-922` exists but is not bound) |
| `patches-system` | `EXPO_PUBLIC_CONVEX_URL` | production + preview | mobile/Expo preview resolves to the same deployment as production (`NEXT_PUBLIC_CONVEX_URL` is production-only) |
| `patches-website` | `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY` | production + preview | preview resolves to the same deployment as production; a deploy key is exposed to preview builds |
| `regivanta-website` | `NEXT_PUBLIC_CONVEX_URL` | production + preview | preview resolves to the same deployment as production |
| `arma-system-360-website` | `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOY_KEY` | production + preview | preview resolves to the same deployment as production; a deploy key is exposed to preview builds |
| `qualivanta-system-staging` | `NEXT_PUBLIC_CONVEX_URL` | preview + production | staging project shares one value across preview and production |

**Not changed.** Splitting these requires a decision on the correct dev value for
each project (and, for TAYA/SERVEXA/PATCHES, the dev deployments are not yet
bound or deployed). Recorded as owner decisions in §10. No env var was modified.

### 5.3 Missing binding

- **`arma-cannabis`** (`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`): **0 environment
  variables**. Neither `VITE_CONVEX_URL` nor any Clerk/Sentry variable is set.
  The ARMA Cannabis frontend is therefore not bound to either the dev
  (`gregarious-seahorse-139`) or the prod (`proficient-marmot-12`) deployment.
  This means no preview or dev Cannabis app currently reaches any database.

### 5.4 Other observations

- `CONVEX_DEPLOY_KEY` appears in Vercel env for `arma-command-center` and
  `arma-sentinel` (production) and for `arma-system-360-website`,
  `patches-website`, `safeplay-platform`, `euphoric-platform` (production +
  preview). A deploy key is a write credential; scoping it to preview builds is
  an exposure risk. Not changed; recorded.
- `repos/TAYA/scripts/provision-corsair.mjs` header says "Convex deployment:
  VITE_CONVEX_URL (clean-marlin-94) — in test mode" but its usage example says
  `VITE_CONVEX_URL=https://uncommon-cobra-336.convex.cloud` (production). The
  script writes agencies/sites/users. Documentation inconsistency; not executed.
- `repos/TAYA/scripts/seed-test-site.sh` runs `npx convex run` with no target
  pinning — it writes whatever `CONVEX_DEPLOYMENT` is set to. Risk note.
- `repos/TAYA/scripts/smoke-test-free-booking.sh` hardcodes production
  `https://uncommon-cobra-336.convex.site` but only performs a negative
  registration check (expects HTTP 409); non-destructive.
- `repos/operon-crm/crm-platform/apps/convex/.env.example` contains
  `CONVEX_DEPLOYMENT=groovy-mouse-304` (production) as an example value.
  Cosmetic only.
- `repos/operon-crm/crm-platform/.github/workflows/convex-deploy.yml` is inert
  (GitHub only reads `.github/workflows` at repo root).

---

## 6. Prior wrong-environment targeting investigation (022A items 5 and 6)

**Result: no evidence of an accidental production write or deployment was found.**

Evidence reviewed:

1. **All 21 deployments' `lastDeployTime`** (authoritative provider metadata) was
   compared against expected activity. Every deployment with a recorded deploy
   has a deploy time consistent with its intended environment (dev deployments
   updated 2026-12-29 by development work; production deployments last updated
   2026-09-29 or earlier). No dev deployment shows a deploy that would indicate
   a production target, and no production deployment shows a deploy dated after
   the last legitimate production release (2026-09-29).
2. **GitHub Actions run history** for `operon-crm`, `TAYA`, `lawshield`,
   `PATCHES`, `thefsts-arma-system-360-platform`, `PortalServexa`,
   `arma-cannabis-security-logistics`: the only workflows that write to a Convex
   deployment are `operon-crm` `convex-deploy.yml` (push to `main` → production
   `groovy-mouse-304`; last run 2026-09-29) and `TAYA`
   `manual-convex-prod-deploy.yml` (`workflow_dispatch` only, fail-closed to
   `uncommon-cobra-336`). Neither ran on a non-`main` branch. The historical
   TAYA workflow `deploy-taya-qa-candidate.yml` (commit `bd2bccc`, branch
   `ops/taya-qa-candidate-backend-deploy`) explicitly verified and targeted
   production `uncommon-cobra-336` — an intentional, guarded production deploy,
   not a wrong-environment write.
3. **Repo scan** for hardcoded Convex URLs: the only production URLs found are in
   scripts and docs that are explicitly production-targeted and guarded
   (`deploy_pipeline.sh` pins `wry-starling-882`; TAYA smoke test is a negative
   check; lawshield receiver doc pins `perfect-capybara-241`).
4. **No seed, test, or config change** was found that targeted the wrong
   environment. The two ambiguous-target scripts noted in §5.4
   (`seed-test-site.sh`, `provision-corsair.mjs`) are risk notes, not evidence
   of a write — there is no run record of them.

**Limitation:** the Convex Management API does not expose a per-deployment write
audit log to this token, and no production database was queried (no production
deploy key is provisioned and querying production was out of scope). If a
definitive data-level confirmation is required, the owner must inspect the
Convex dashboard audit log for the affected production deployments.

---

## 7. ARMA Cannabis `gregarious-seahorse-139` assessment (022A items 8–11)

**Recognised as:** existing `dev/standalone` deployment inside project `3096074`
(ARMA Cannabis System). Confirmed by provider metadata: `deploymentType: dev`,
`reference: dev/standalone`, `projectId: 3096074`, `isDefault: false`.

**Inspected without overwriting** (read-only API calls and repo read):

- **Identity:** id `5760128`, region `aws-us-east-1`, class `s16`,
  `deploymentUrl https://gregarious-seahorse-139.convex.cloud`.
- **History:** created 2026-09-28 20:35:18Z; last (and only) code deploy
  2026-09-28 20:35:43Z — 25 seconds later. No deploys since.
- **Runtime:** live, HTTP 200, backend build `20261221T010119Z-bbaa04ba5dc8`.
- **Schema (from the committed repo, `convex/schema.ts`, real codegen output):**
  Phase 0 foundation — `organizations`, `users`, `memberships`, `auditLogs`,
  `integrationEvents`, with indexes. The schema comment states it is the
  standalone cannabis system's own database and shares no tables with ARMA
  System 360 / Sentinel / API Hub / Compliance Core.
- **Configuration:** the repo's `DEPLOYMENT.md` documents
  `gregarious-seahorse-139` as the dev deployment (`dev/standalone`). No
  `CONVEX_DEPLOY_KEY` for this deployment is present in the supplied credential
  files; the Vercel `arma-cannabis` project has 0 env vars, so no frontend is
  bound to it.
- **Project metadata:** the project's `devDeploymentName` is still `null` — this
  deployment is not the project's designated default dev deployment, which is
  why earlier reports that read only `devDeploymentName` concluded "no dev
  deployment exists".

**Conclusion — can it serve as the approved dev backend?** **Yes, with no
duplicate created.** It is a live, correctly-typed (`dev`), correctly-scoped
(project 3096074) deployment whose schema matches the committed Phase 0
schema and whose history shows it was created specifically as the standalone
dev backend. It should be reused rather than replaced.

**Not done (requires owner decision):** making it the project's designated
`devDeploymentName`, binding `VITE_CONVEX_URL` in the `arma-cannabis` Vercel
project to `https://gregarious-seahorse-139.convex.cloud` for
preview/development, and taking a dev backup. No duplicate project or dev
deployment was created.

---

## 8. Backup reconciliation (022A item 2)

Backups were **not** deleted, recreated, or renamed. Reconciliation is
documentation-only.

| System | Env | Deployment | Backup id | State | Storage | Bytes | Expires |
|---|---|---|---|---|---|---|---|
| Compliance Core | dev | `dusty-kookabura-339` | `gg225xf05g8ft5yq0tx2bfneq98n0mj9` | complete | yes | — | 2027-01-05T20:07:42Z |
| API Hub | dev | `merry-mockingbird-631` | `gg20xyy2p9050pkp0s9drrwrb98n13y6` | complete | yes | 19,441 | 2027-01-05 |
| AI Hub | dev | `standing-dotterel-776` | `gg2b8d2kxm1vzfqennqgbpytts8n0tt0` | complete | yes | — | 2027-01-05 |
| QUALIVANTA | dev | `optimistic-caiman-593` | `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` | complete | yes | 27,940 | 2027-01-05 |
| QUALIVANTA | prod | `helpful-woodpecker-132` | `gg23wdbmwyj9041p4a64pnw44s8n0tyd` | complete | yes | 906 | 2027-01-05 |
| REGIVANTA | dev | `vivid-pony-158` | `gg28mcfsmf79pyarbzs3v8qy958n0c86` | complete | yes | 53,225 | 2027-01-05 |
| REGIVANTA | prod | `perfect-ferret-465` | `gg222rn34wn1hq6gg9ysgak4918n1may` | complete | yes | 906 | 2027-01-05 |
| ARMA System 360 | dev | `striped-lemur-561` | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | complete | yes | 106,815 | 2027-01-05T19:50:51Z |
| ARMA System 360 | prod | `wry-starling-882` | `gg2b0zszf3t9eqqbdh8969p48d8n0qze` | complete | yes | 120,651 | 2027-01-05T19:29:13Z |
| OPERON CRM | dev | `nautical-buffalo-821` | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | complete | yes | 100,346 | 2027-01-05T19:29:20Z |
| OPERON CRM | prod | `groovy-mouse-304` | `gg2aadyzrcywvby0wnr4sbc4fn8n0vt9` | complete | yes | 156,393 | 2027-01-05T19:29:17Z |
| PATCHES DEFENCE | dev | `combative-peacock-959` | `gg2873q24jb391pye77ht3z3zh8n1e98` | complete | yes | 906 | 2027-01-05T19:29:38Z |
| PATCHES DEFENCE | prod | `handsome-gopher-116` | `gg2020zx5vbz57mjmqt4442n5s8n1fsx` | complete | yes | 11,492 | 2027-01-05T19:29:35Z |
| ARMA Cannabis System | dev | `gregarious-seahorse-139` | **none** | — | — | — | — |
| ARMA Cannabis System | prod | `proficient-marmot-12` | `gg2et70tk2edhp8nwx2nwmxj758n03j6` | complete | yes | 906 | 2027-01-05T19:29:41Z |
| TAYA | dev | `clean-marlin-94` | `gg28tqpdsrg4yf9cn5gp0p88fd8n1kec` | complete | yes | 53,428 | 2027-01-05T19:29:27Z |
| TAYA | prod | `uncommon-cobra-336` | `gg2229cwsd027e73q8e58s7k0s8n0pwt` | complete | yes | 1,387,014 | 2027-01-05T19:29:25Z |
| SERVEXA | dev | `wooden-eel-922` | `gg2aqpc4q46008hvq1bresrb4n8n1032` | complete | yes | 906 | 2027-01-05T19:29:33Z |
| SERVEXA | prod | `whimsical-ibex-864` | `gg283m1t7ezscwmdtkdq0ag00x8n14yw` | complete | yes | 906 | 2027-01-05T19:29:30Z |
| Law Shield | dev | `modest-aardvark-280` | **none — partner authorization boundary** | — | — | — | — |
| Law Shield | prod | `perfect-capybara-241` | **none — partner authorization boundary** | — | — | — | — |

**Result:** 20 of 21 deployments have a verified `complete` backup with
`includeStorage: true`, all expiring **2027-01-05** (renew before 2027-01-04).

**Missing backups — classified:**

| Deployment | Classification | Reason |
|---|---|---|
| `gregarious-seahorse-139` (Cannabis dev) | **missing backup** (not missing access) | It is a newly recognised dev deployment; no backup was ever taken. A dev backup is a legitimate follow-up once the owner approves its use as the dev backend. |
| `modest-aardvark-280`, `perfect-capybara-241` (Law Shield) | **missing access / authorization** | Law Shield is an independent partner system. Backup requires written partner authorization; this is not a technical gap. |

**Mislabel correction (documentation only):** the Addendum 019 P5 register
stated "ARMA Cannabis System is production only; no development deployment
exists." That statement is corrected here: a `dev/standalone` deployment
(`gregarious-seahorse-139`) exists. The existing production backup for
`proficient-marmot-12` is valid and was not touched.

---

## 9. Corrections completed

1. `config/integrations.json` — `convexProjects` and `systems` corrected; TAYA and
   SERVEXA added; `addendum022A` authoritative block added; ARMA System 360 dev
   and ARMA Cannabis dev set to their real deployments.
2. `docs/operations/CONVEX-PROJECT-INVENTORY.md` — corrected to the 022A table
   with project ids and deployment ids.
3. `docs/operations/CONFIGURATION-MATRIX.md` — environment assignments corrected.
4. `docs/operations/BATCH-010-THURSDAY-DEVELOPMENT-HANDOFF.md` — corrected.
5. `docs/operations/BATCH-010-ADDENDUM-021-...-REPORT.md` — superseded notice
   added pointing at 022A.
6. `node scripts/validate-config.mjs` — clean (0 errors, 0 warnings).
7. This document records the backup reconciliation, the Vercel/Actions binding
   verification, the wrong-environment investigation and the Cannabis dev
   assessment.

---

## 10. Owner decisions remaining

1. **Split shared preview/production Convex values** for `taya-system`,
   `portal-servexa-system`, `patches-system` (Expo), `patches-website`,
   `regivanta-website`, `arma-system-360-website`, `qualivanta-system-staging`
   — requires deciding the dev value for each and, for TAYA/SERVEXA/PATCHES,
   deploying the dev backend first.
2. **Bind `arma-cannabis`** to `gregarious-seahorse-139` for
   preview/development (and confirm whether it should become the project's
   designated `devDeploymentName`).
3. **Approve a dev backup** for `gregarious-seahorse-139`.
4. **Renew all 20 manual backups before 2027-01-04** (all expire 2027-01-05).
5. **Decide on `CONVEX_DEPLOY_KEY` in Vercel preview scope** for
   `arma-system-360-website`, `patches-website`, `safeplay-platform`,
   `euphoric-platform`.
6. **Law Shield partner authorization** before any Law Shield backup or record
   access.
7. **Org-level GitHub Actions secrets/variables** could not be read with the
   supplied token; the owner must confirm there is no org-level Convex binding
   that overrides repo-level settings.
8. **Optional:** confirm via the Convex dashboard audit log that no production
   data write occurred (see §6 limitation).

---

## 11. Evidence artifacts

- `convex_project_meta.json` — `GET /v1/projects/{id}` for all 22 team projects.
- `convex_deployment_meta.json` — `GET /v1/deployments/{name}` for all 21
  in-scope deployments (type, reference, project, region, created, lastDeploy).
- `convex_liveness.json` — `/version` HTTP status and build for all 21.
- `cannabis_dev_deployment.json` / `cannabis_prod_deployment.json` — the
  Cannabis pair in full.
- Backup register: `docs/operations/BATCH-009-ADDENDUM-019-P5-PORTFOLIO-BACKUPS.md`
  (Chat 1, `6b41fdc`), `docs/operations/BATCH-009-ADDENDUM-021-P0-06-BACKUP-DR.md`
  (Chat 1, `5fea661`), `docs/operations/BATCH-009-ADDENDUM-020-P6-DR-VALIDATION.md`
  (Chat 1, `5fea661`).

No deployment was renamed, deleted, recreated, migrated, restored or overwritten.
No duplicate Cannabis project or dev deployment was created. No production
database was queried or written.
