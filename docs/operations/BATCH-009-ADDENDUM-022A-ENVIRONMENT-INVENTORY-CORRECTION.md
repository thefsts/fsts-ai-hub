# Batch 009 — Addendum 022A — Authoritative Convex Environment Correction

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Scope:** Chat 1 (master inventory, core systems, backup register, DR documentation). Chat 2 owns
portfolio application bindings and authorized portfolio security repairs; both must use this same
corrected inventory.
**Status:** Inventory verified against the live Convex Management API; centralized registry
corrected; backup register reconciled; Vercel/GitHub Actions bindings audited; no corrective data
migration or restoration performed; no production deployment or write found.

---

## 1. Previous environment assignment (superseded)

The assignment recorded in Addendum 021 (`BATCH-009-ADDENDUM-021-P0-06-BACKUP-DR.md` §1 and
`BATCH-009-ADDENDUM-021-P0-08-CHAT2-HANDOFF.md`) differed from the live state in three ways:

| System               | Previous (Addendum 021) dev                   | Previous prod          | Corrected dev                                    | Corrected prod         |
| -------------------- | --------------------------------------------- | ---------------------- | ------------------------------------------------ | ---------------------- |
| ARMA System 360      | `striped-lemur-561` (labeled "arma-platform") | `wry-starling-882`     | `striped-lemur-561`                              | `wry-starling-882`     |
| OPERON CRM           | `nautical-buffalo-821`                        | `groovy-mouse-304`     | `nautical-buffalo-821`                           | `groovy-mouse-304`     |
| PATCHES DEFENCE      | `combative-peacock-959`                       | `handsome-gopher-116`  | `combative-peacock-959`                          | `handsome-gopher-116`  |
| TAYA                 | `clean-marlin-94`                             | `uncommon-cobra-336`   | `clean-marlin-94`                                | `uncommon-cobra-336`   |
| Law Shield           | `modest-aardvark-280`                         | `perfect-capybara-241` | `modest-aardvark-280`                            | `perfect-capybara-241` |
| ARMA Cannabis System | **— (recorded as not provisioned)**           | `proficient-marmot-12` | **`gregarious-seahorse-139`** (`dev/standalone`) | `proficient-marmot-12` |

The material error was the Cannabis development deployment: Addendum 021 recorded the project as
having no dev deployment because the project's `devDeploymentName` is `null`. A real development
deployment exists outside the default dev reference (`reference: "dev/standalone"`,
`isDefault: false`). It was found by enumerating deployments by name rather than trusting the
project's default-reference fields.

All other rows matched the live API. The corrected inventory also fixes display names
(`arma-platform` → ARMA System 360, `patches` → PATCHES DEFENCE, `operon-crm` → OPERON CRM,
`law-shield` → Law Shield) without renaming any project, slug, deployment or ID.

## 2. Corrected environment assignment (authoritative)

Verified 2026-12-29 from `GET https://api.convex.dev/v1/teams/447824/projects` (22 projects) and
`GET https://api.convex.dev/v1/deployments/{name}` (35 deployments). The full registry, including
the 10 remaining team projects, is `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`.

| #   | System               | Project slug           | projectId | Dev deployment            | Dev ref                        | Prod deployment          | Prod ref     |
| --- | -------------------- | ---------------------- | --------- | ------------------------- | ------------------------------ | ------------------------ | ------------ |
| 1   | Compliance Core      | `fsts-compliance-core` | 3046274   | `dusty-kookabura-339`     | `dev/amorebey`                 | not provisioned          | —            |
| 2   | API Hub              | `FSTS_API_Hub`         | 3046278   | `merry-mockingbird-631`   | `dev/amorebey`                 | not provisioned          | —            |
| 3   | AI Hub               | `fsts-ai-hub`          | 3045957   | `standing-dotterel-776`   | `dev/amorebey`                 | not provisioned          | —            |
| 4   | QUALIVANTA           | `qualivanta`           | 2890657   | `optimistic-caiman-593`   | `dev/amorebey`                 | `helpful-woodpecker-132` | `production` |
| 5   | REGIVANTA            | `fsts-REGIVANTA`       | 2873550   | `vivid-pony-158`          | `dev/amorebey`                 | `perfect-ferret-465`     | `production` |
| 6   | ARMA System 360      | `arma-platform`        | 1799071   | `striped-lemur-561`       | `dev/amorebey`                 | `wry-starling-882`       | `production` |
| 7   | OPERON CRM           | `operon-crm`           | 1818848   | `nautical-buffalo-821`    | `dev/amorebey`                 | `groovy-mouse-304`       | `production` |
| 8   | PATCHES DEFENCE      | `patches`              | 2888066   | `combative-peacock-959`   | `dev/amorebey`                 | `handsome-gopher-116`    | `production` |
| 9   | ARMA Cannabis System | `ARMA_Cannabis_System` | 3096074   | `gregarious-seahorse-139` | `dev/standalone` (non-default) | `proficient-marmot-12`   | `production` |
| 10  | TAYA                 | `Taya`                 | 2527710   | `clean-marlin-94`         | `dev/amorebey`                 | `uncommon-cobra-336`     | `production` |
| 11  | SERVEXA              | `SERVEXA`              | 2866614   | `wooden-eel-922`          | `dev/amorebey`                 | `whimsical-ibex-864`     | `production` |
| 12  | Law Shield           | `law-shield`           | 3095920   | `modest-aardvark-280`     | `dev/amorebey`                 | `perfect-capybara-241`   | `production` |

Every deployment's `deploymentType` matches its column: dev deployments are `deploymentType: "dev"`,
production deployments are `deploymentType: "prod"`. All dev deployments are `isDefault: true` and
`reference: "dev/amorebey"` except `gregarious-seahorse-139` (`dev/standalone`, `isDefault: false`).
No project name, slug, project ID, deployment name or deployment ID was changed.

## 3. Project and deployment identifiers (core systems)

| Deployment                | deployment id | projectId | type | reference        | isDefault | created    | lastDeployTime       | region        | class |
| ------------------------- | ------------- | --------- | ---- | ---------------- | --------- | ---------- | -------------------- | ------------- | ----- |
| `dusty-kookabura-339`     | 3229552       | 3046274   | dev  | `dev/amorebey`   | true      | 2026-09-28 | 2026-12-29 19:55 UTC | aws-us-east-1 | s16   |
| `merry-mockingbird-631`   | 3229561       | 3046278   | dev  | `dev/amorebey`   | true      | 2026-09-28 | 2026-09-28 18:58 UTC | aws-us-east-1 | s16   |
| `standing-dotterel-776`   | 3229524       | 3045957   | dev  | `dev/amorebey`   | true      | 2026-09-28 | 2026-12-29 20:04 UTC | aws-us-east-1 | s16   |
| `optimistic-caiman-593`   | 3109095       | 2890657   | dev  | `dev/amorebey`   | true      | 2026-09-22 | 2026-12-29 16:58 UTC | aws-us-east-1 | s16   |
| `helpful-woodpecker-132`  | 3109096       | 2890657   | prod | `production`     | true      | 2026-09-22 | never                | aws-us-east-1 | s16   |
| `vivid-pony-158`          | 3102048       | 2873550   | dev  | `dev/amorebey`   | true      | 2026-09-22 | 2026-12-29 16:55 UTC | aws-us-east-1 | s16   |
| `perfect-ferret-465`      | 3102049       | 2873550   | prod | `production`     | true      | 2026-09-22 | never                | aws-us-east-1 | s16   |
| `striped-lemur-561`       | 2177789       | 1799071   | dev  | `dev/amorebey`   | true      | 2026-06-26 | 2026-12-29 07:08 UTC | aws-us-east-1 | s16   |
| `wry-starling-882`        | 2177790       | 1799071   | prod | `production`     | true      | 2026-06-26 | 2026-09-29 13:55 UTC | aws-us-east-1 | s16   |
| `nautical-buffalo-821`    | 2200421       | 1818848   | dev  | `dev/amorebey`   | true      | 2026-06-29 | 2026-12-29 16:45 UTC | aws-us-east-1 | s16   |
| `groovy-mouse-304`        | 2200422       | 1818848   | prod | `production`     | true      | 2026-06-29 | 2026-09-29 07:55 UTC | aws-us-east-1 | s16   |
| `combative-peacock-959`   | 3112491       | 2888066   | dev  | `dev/amorebey`   | true      | 2026-09-22 | never                | aws-us-east-1 | s16   |
| `handsome-gopher-116`     | 3112492       | 2888066   | prod | `production`     | true      | 2026-09-22 | 2026-09-29 04:03 UTC | aws-us-east-1 | s16   |
| `gregarious-seahorse-139` | 5760128       | 3096074   | dev  | `dev/standalone` | false     | 2026-09-28 | 2026-09-28 20:35 UTC | aws-us-east-1 | s16   |
| `proficient-marmot-12`    | 5760129       | 3096074   | prod | `production`     | true      | 2026-09-28 | never                | aws-us-east-1 | s16   |
| `clean-marlin-94`         | 2481627       | 2527710   | dev  | `dev/amorebey`   | true      | 2026-07-13 | 2026-07-13 22:31 UTC | aws-us-east-1 | s16   |
| `uncommon-cobra-336`      | 2481628       | 2527710   | prod | `production`     | true      | 2026-07-13 | 2026-09-22 00:42 UTC | aws-us-east-1 | s16   |
| `wooden-eel-922`          | 3106923       | 2866614   | dev  | `dev/amorebey`   | true      | 2026-09-22 | never                | aws-us-east-1 | s16   |
| `whimsical-ibex-864`      | 3106924       | 2866614   | prod | `production`     | true      | 2026-09-22 | never                | aws-us-east-1 | s16   |
| `modest-aardvark-280`     | 5760109       | 3095920   | dev  | `dev/amorebey`   | true      | 2026-09-28 | never                | aws-us-east-1 | s16   |
| `perfect-capybara-241`    | 5760110       | 3095920   | prod | `production`     | true      | 2026-09-28 | 2026-09-29 05:14 UTC | aws-us-east-1 | s16   |

## 4. Associated Vercel environment targets

Vercel stores Convex/Clerk variables as `encrypted` (opaque ciphertext) or `sensitive` (empty on
read); the API cannot decrypt them. Plain-text bindings are verified verbatim; encrypted/sensitive
bindings are recorded as unverified. Full matrix in `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` §4.

| System                       | Vercel project(s)                                                                                                                 | Variable                                            | Production target                                                     | Preview / development target           | Verdict                                                         |
| ---------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------- | -------------------------------------- | --------------------------------------------------------------- |
| ARMA System 360              | arma-attorney-portal, arma-command-center, arma-sentinel, arma-domus, arma-alert, arma360-admin, arma360-partner, arma360-schools | `VITE_CONVEX_URL`                                   | `wry-starling-882`                                                    | `striped-lemur-561`                    | **correct** (prod→prod, dev→dev)                                |
| QUALIVANTA                   | qualivanta-system                                                                                                                 | `NEXT_PUBLIC_CONVEX_URL`                            | encrypted                                                             | **absent**                             | fails closed; no preview DB binding                             |
| QUALIVANTA staging           | qualivanta-system-staging                                                                                                         | `NEXT_PUBLIC_CONVEX_URL`                            | encrypted                                                             | same entry (preview + production)      | **shared — separation unverifiable**                            |
| REGIVANTA                    | regivanta-system                                                                                                                  | `NEXT_PUBLIC_CONVEX_URL`                            | encrypted                                                             | separate encrypted entry               | separated; `CONVEX_DEPLOY_KEY` production only                  |
| OPERON CRM                   | operon-crm                                                                                                                        | `VITE_CONVEX_URL`                                   | encrypted                                                             | separate encrypted entry               | separated                                                       |
| TAYA                         | taya-system                                                                                                                       | `VITE_CONVEX_URL`                                   | encrypted                                                             | same entry (preview + production)      | **shared — separation unverifiable**                            |
| PATCHES DEFENCE              | patches-system                                                                                                                    | `NEXT_PUBLIC_CONVEX_URL` / `EXPO_PUBLIC_CONVEX_URL` | encrypted / sensitive                                                 | `EXPO_PUBLIC_CONVEX_URL` shared        | partially shared                                                |
| Law Shield                   | lawshield-system                                                                                                                  | `VITE_CONVEX_URL`                                   | encrypted                                                             | none                                   | no preview binding                                              |
| SERVEXA                      | portal-servexa-system                                                                                                             | `NEXT_PUBLIC_CONVEX_URL`                            | sensitive                                                             | same entry (preview + production)      | **shared — separation unverifiable**                            |
| Civic Stone Tax              | civic-stone-tax-website                                                                                                           | `NEXT_PUBLIC_CONVEX_URL`                            | `cautious-peacock-467` (prod)                                         | **same value: `cautious-peacock-467`** | **MISMATCH — preview/dev read a production DB**                 |
| FSTS Corporate Website Leads | fsts-nextjs                                                                                                                       | `NEXT_PUBLIC_CONVEX_URL`                            | `vivid-toad-57` (prod)                                                | **same value: `vivid-toad-57`**        | **MISMATCH — preview/dev read a production DB**                 |
| Be Secure Services           | be-secure-services                                                                                                                | `VITE_CONVEX_URL`                                   | `doting-puffin-606` (dev)                                             | `doting-puffin-606` (dev)              | **reverse mismatch — production reads a dev DB**                |
| (not in team 447824)         | web, web-admin, web-attorney, web-school, web-security-company, thefsts-mark-weems-rih-api-server                                 | `VITE_CONVEX_URL`                                   | `joyous-jellyfish-974` / `greedy-jellyfish-196` / `glad-jellyfish-51` | same                                   | deployments outside this team's inventory — not assessable here |

`build.env` evidence from live READY deployments confirms which variables are actually wired into
each build: `qualivanta-system` preview has **no** `NEXT_PUBLIC_CONVEX_URL` (only Clerk keys),
`qualivanta-system-staging` preview and `regivanta-system` preview both have
`NEXT_PUBLIC_CONVEX_URL`, and `civic-stone-tax-website` production has `NEXT_PUBLIC_CONVEX_URL` +
`CONVEX_DEPLOYMENT`. Neither QUALIVANTA nor REGIVANTA has a hardcoded Convex URL fallback
(`app/_lib/data/convex.ts` and `app/providers.tsx` read the env var only), so an absent variable
fails closed rather than defaulting to production.

## 5. ARMA Cannabis System — `gregarious-seahorse-139` inspection

Inspected read-only with the team token (`convex data`, `convex function-spec`); nothing was
written, deployed or overwritten.

- **Identity:** deployment id 5760128, projectId 3096074, `deploymentType: "dev"`,
  `reference: "dev/standalone"`, `isDefault: false`, region aws-us-east-1, class s16,
  `deploymentUrl: https://gregarious-seahorse-139.convex.cloud`.
- **Created:** 2026-09-28. **Last deployed:** 2026-09-28 20:35 UTC. **Version:** identical to
  `proficient-marmot-12` (`20261221T010119Z-bbaa04ba5dc8`) — no code deployed since creation.
- **Schema:** 5 tables — `auditLogs`, `integrationEvents`, `memberships`, `organizations`, `users`.
  **All five tables are empty (0 documents).**
- **Function surface:** 2 functions only — `HttpAction GET /healthz`, and public query
  `organizations.js:getOrganization({ orgId })`. This is a skeleton, not a working backend.
- **Backups:** none (0). The 2-backup manual cap is unused.
- **Configuration:** no `convex/auth.config.ts` in the deployment (no Clerk providers); no
  environment variables are referenced by the two deployed functions beyond `orgId`.
- **Production sibling:** `proficient-marmot-12` has **no functions and no tables** — it is
  completely empty, and its only backup (`gg2et70tk2edhp8nwx2nwmxj758n03j6`, 906 bytes) is an
  empty archive.
- **Assessment:** `gregarious-seahorse-139` is the existing, approved development candidate for
  ARMA Cannabis. It is empty and harmless, can serve as the development backend once real schema
  and functions are deployed to it, and **must not be duplicated**. Its only defect is that the
  project's `devDeploymentName`/`devDeploymentReference` are `null`, so the Convex CLI cannot
  resolve it as the default dev deployment — it must be addressed by name or by
  `project-slug:reference`. No project or deployment was created, renamed or deleted.

## 6. Actual deployment and runtime status

- **No production deployment has been written since 2026-09-29.** The most recent production
  deployment is ARMA System 360 `wry-starling-882` (2026-09-29 13:55 UTC). All other production
  deployments are older or have never been deployed to. **No accidental production deployment
  occurred.**
- **Development deployments written on 2026-12-29:** AI Hub `standing-dotterel-776` (20:04 UTC),
  Compliance Core `dusty-kookabura-339` (19:55 UTC), QUALIVANTA `optimistic-caiman-593`
  (16:58 UTC), REGIVANTA `vivid-pony-158` (16:55 UTC), OPERON CRM `nautical-buffalo-821`
  (16:45 UTC), ARMA System 360 `striped-lemur-561` (07:08 UTC). The first four are Chat 1's
  authorized development work (commits `06d2ffb`, `4f717c1`, `d3632ca` and the AI Hub candidate).
  OPERON CRM and ARMA System 360 dev deployments were not performed by Chat 1 and are flagged for
  Chat 2 confirmation.
- **Vercel:** the latest deployments of the five QUALIVANTA/REGIVANTA Vercel projects are all
  `preview` targets — `qualivanta-system` (`dpl_7a2gCRyd5V294UHBWyqFXadAn4nn`, READY),
  `qualivanta-system-staging` (`dpl_FPwWNXGczdc9daiZno3Rt7QrxADy`, READY), `regivanta-system`
  (`dpl_9WnamF8D45WjbytTWy9PeMgFMrec`, READY), `qualivanta-site` (CANCELED),
  `regivanta-website` (CANCELED). No production Vercel deployment appears in the last 30
  deployments of any of the five projects.
- **Convex runtime:** all 35 deployments are reachable (`GET /version` returns 200). Scheduled
  backups are disabled (`400 ScheduledBackupsDisabled`); manual backups are capped at 2 per
  deployment with 7-day retention.

## 7. Backup identity and expiration

All 20 backups across 18 deployments were downloaded, SHA-256 hashed and CRC-checked
(`zipfile.testzip()` → OK for every archive). Full table in `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`
§5.

- 19 backups expire **2027-01-05**.
- 1 backup expires **2026-12-31 14:52 UTC**: `gg2a6agab0ydrj80008w8745jh8mqfnc` on QUALIVANTA prod
  `helpful-woodpecker-132` (716 bytes, `includeStorage: false`, 2 entries, 1 table). It is the
  older of two backups on that deployment and is not storage-inclusive.
- 17 deployments have no backup at all (listed in the registry §5), including the ARMA Cannabis
  dev candidate `gregarious-seahorse-139`.
- **Reconciliation:** every backup sits on a deployment whose verified `deploymentType` matches the
  register (8 dev, 12 prod). No backup is mislabeled. **No backup was deleted or recreated.**
- **Verified backup ≠ successful restoration ≠ operational DR.** Archive integrity (SHA-256 + CRC)
  is verified for all 20. A restore into a live Convex deployment has not been performed and is
  not authorized here. Native local restore rehearsal remains infeasible in this sandbox (no
  Docker). The SQLite restoration rehearsal was validated in Addendum 020 P6. Operational DR
  remains dependent on manual backup renewal before 2027-01-04.

## 8. Evidence of configuration mismatch

| #   | Mismatch                                                                                                                                                                                                                                                                                                                        | Evidence                                                                                                                                             | Severity                                 | Action                                                                     |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------- | -------------------------------------------------------------------------- |
| 1   | Cannabis dev deployment missing from the Addendum 021 inventory                                                                                                                                                                                                                                                                 | `ARMA_Cannabis_System.devDeploymentName = null` but `gregarious-seahorse-139` is `deploymentType: dev`, `reference: dev/standalone`                  | documentation error                      | corrected in this report and the registry                                  |
| 2   | `civic-stone-tax-website` preview/development read the production DB `cautious-peacock-467`                                                                                                                                                                                                                                     | Vercel env: `NEXT_PUBLIC_CONVEX_URL` plain value identical for production, preview and development; `CONVEX_DEPLOYMENT` also shared across all three | **dev/preview → prod data access**       | report to owner; corrective change is a Vercel env edit (owner-authorized) |
| 3   | `fsts-nextjs` preview/development read the production DB `vivid-toad-57`                                                                                                                                                                                                                                                        | Vercel env: `NEXT_PUBLIC_CONVEX_URL` plain value identical for all three targets                                                                     | **dev/preview → prod data access**       | report to owner                                                            |
| 4   | `be-secure-services` production reads the dev DB `doting-puffin-606`                                                                                                                                                                                                                                                            | Vercel env: `VITE_CONVEX_URL` identical for production, preview and development                                                                      | production → dev data                    | report to owner                                                            |
| 5   | Shared preview/production Convex URL in `qualivanta-system-staging`, `taya-system`, `patches-system` (Expo), `portal-servexa-system`, `safeplay-platform`, `patches-website`, `arma-system-360-website`, `euphoric-platform`, `euphoric-ls`, `apex-tributum-crm`, `apex-site`, `loanexis-website`, `corsair-tactical-solutions` | one encrypted/sensitive entry targeting both preview and production                                                                                  | separation unverifiable                  | owner must split the values or confirm they are dev-only                   |
| 6   | ARMA projects use the ARMA **development** Clerk instance (`prepared-molly-42`, `pk_test_…`) for production as well                                                                                                                                                                                                             | plain `VITE_CLERK_PUBLISHABLE_KEY` and `CLERK_JWT_ISSUER_DOMAIN` target production+preview+development                                               | production auth on a dev IdP             | report to owner (portfolio binding, Chat 2 scope)                          |
| 7   | OPERON CRM `convex-deploy.yml` deploys with `secrets.CONVEX_DEPLOY_KEY` in a `Production` environment that has **no protection rules and no branch policy**; `workflow_dispatch` can run from any branch                                                                                                                        | `gh api repos/thefsts/operon-crm/environments/Production` → `protection_rules: 0`, `deployment_branch_policy: null`                                  | wrong-environment risk (manual dispatch) | report to owner; recommend branch restriction                              |
| 8   | `qualivanta-system` preview build has no `NEXT_PUBLIC_CONVEX_URL`                                                                                                                                                                                                                                                               | `build.env` of `dpl_7a2gCRyd5V294UHBWyqFXadAn4nn`                                                                                                    | none (fails closed)                      | no action                                                                  |
| 9   | `web`, `web-admin`, `web-attorney`, `web-school`, `web-security-company`, `thefsts-mark-weems-rih-api-server` point at Convex deployments outside team 447824 (`joyous-jellyfish-974`, `greedy-jellyfish-196`, `glad-jellyfish-51`)                                                                                             | Vercel env plain values; none appear in the team project list                                                                                        | out-of-inventory                         | report to owner; not part of the 12-system inventory                       |

**Confirmed accidental production writes or deployments: none found.** No production deployment
has been written since 2026-09-29, and no corrective data migration or restoration was performed.

## 9. Corrections completed

1. Corrected the centralized registry — new `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` with all 22
   projects, 35 deployments, deployment types, references, IDs, timestamps, Vercel bindings and
   the full backup register.
2. Corrected the two Addendum 021 documents that carried the superseded inventory
   (`P0-06-BACKUP-DR.md`, `P0-08-CHAT2-HANDOFF.md`) with a supersession notice pointing at the
   registry.
3. Reconciled all 20 backups against verified deployment types; verified all 20 archives
   (SHA-256 + CRC); no backup deleted or recreated.
4. Verified every Vercel binding for the 12 systems and the Convex/Clerk variables across all 57
   Vercel projects; recorded plain-text bindings and flagged unverifiable encrypted/sensitive ones.
5. Verified GitHub Actions bindings: TAYA `manual-convex-prod-deploy.yml` pins
   `https://uncommon-cobra-336.convex.cloud` (production, correct); OPERON CRM `health-monitor.yml`
   probes `https://groovy-mouse-304.convex.cloud` (production, correct); `fsts-ai-hub` CI reads
   `vars.CONVEX_DEPLOYMENT` only for codegen and skips when unset; no other workflow binds a
   Convex deployment.
6. Inspected the ARMA Cannabis dev deployment read-only; confirmed it is an empty skeleton that
   can serve as the approved development backend; created no duplicate project or deployment.
7. Confirmed no production deployment or write occurred; no corrective migration or restoration
   performed.

## 10. Remaining owner decisions

1. **`civic-stone-tax-website` and `fsts-nextjs`** — authorize separating preview/development
   Convex URLs from the production value (Vercel env edit). Until then, previews read production
   data.
2. **`be-secure-services`** — authorize pointing production at a production Convex deployment (or
   confirm the current dev binding is intended).
3. **Shared preview/production Convex URLs** (13 Vercel projects listed in §8 row 5) — authorize
   splitting the values, or confirm the shared deployment is non-production.
4. **ARMA production Clerk instance** — decide whether production should keep using the ARMA dev
   Clerk instance (`prepared-molly-42`).
5. **OPERON CRM `Production` environment protection** — authorize adding a branch policy /
   required reviewers so `workflow_dispatch` cannot deploy from an arbitrary branch.
6. **ARMA Cannabis development backend** — authorize deploying the real schema/functions to
   `gregarious-seahorse-139` (it is empty today). No duplicate project or deployment will be
   created.
7. **Backup renewal** — renew manual backups before 2027-01-04; renew or accept the expiry of
   `gg2a6agab0ydrj80008w8745jh8mqfnc` on 2026-12-31.
8. **Out-of-inventory Convex deployments** (`joyous-jellyfish-974`, `greedy-jellyfish-196`,
   `glad-jellyfish-51`) — confirm ownership/team, since they are referenced by six Vercel projects
   but are not in team 447824.
9. **OPERON CRM and ARMA System 360 dev deployments on 2026-12-29** — confirm these were Chat 2's
   authorized development deployments.

## 11. Coordination with Chat 2

Chat 1 owns the master inventory, core systems, backup register and DR documentation; Chat 2 owns
portfolio application bindings and authorized portfolio security repairs. The `CHAT2_TOKEN` in
`/root/.fsts-temp/other.env` returns `401 Invalid`, so this inventory cannot be pushed to Chat 2
directly. It is published in `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` and this report; the owner must
relay it or reissue a valid Chat 2 token. Both lanes must use the corrected inventory above.
