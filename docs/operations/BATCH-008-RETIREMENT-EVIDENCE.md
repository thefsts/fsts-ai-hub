# Batch 008 — Duplicate Infrastructure Retirement Evidence

**Status: the four Convex candidates have been deleted by the owner through the Convex dashboard and verified in Batch 008 Addendum 005. The Vercel candidates remain evidence only — nothing has been deleted, archived or modified on Vercel.**

This pack records, for every duplicate infrastructure candidate named in Batch 008, the project identity, data counts, function counts, storage, dependencies, recent activity, backup requirements and recovery options. Each candidate requires explicit owner approval before any deletion. The owner has stated that approved Convex project deletions will be performed directly through the Convex dashboard, so no Convex deletion is proposed for AI execution.

**Batch 008 Addendum 005 verification.** After the owner's deletions, `GET /v1/teams/447824/projects` returns **22 projects** (down from 25 at Batch 008 and 26 at Batch 007). The diff against the Batch 008 inventory shows exactly three projects removed — `2533419`, `3046371`, `3734235` — and nothing added. Every removed deployment returns HTTP 404 on `/version`: `tough-seahorse-444`, `fearless-porcupine-132`, `abundant-hummingbird-953`, its dev deployment `greedy-heron-832`, and the earlier `shiny-pony-764`. All authoritative replacements remain live. No data was lost: the three deleted projects held zero documents.

Evidence was collected through the Convex Platform API (`GET /v1/teams/447824/projects`), `convex function-spec`, `convex data`, `convex env list`, HTTP liveness probes, and the Vercel REST API across both teams.

## Summary

| Candidate                              | Platform                | Data                  | Functions      | Env vars | Recent activity        | Backup required | Recommendation                      |
| -------------------------------------- | ----------------------- | --------------------- | -------------- | -------- | ---------------------- | --------------- | ----------------------------------- |
| `tough-seahorse-444`                   | Convex (3046371)        | 0 tables              | 0              | 0        | none                   | no              | Deleted by owner (verified 008-005) |
| `fearless-porcupine-132`               | Convex (3734235)        | 0 tables              | 0              | 0        | created 2026-12-28     | no              | Deleted by owner (verified 008-005) |
| `abundant-hummingbird-953`             | Convex (2533419)        | 4 tables, 0 documents | 1 (HttpAction) | 0        | none                   | no              | Deleted by owner (verified 008-005) |
| `shiny-pony-764`                       | Convex (1824186)        | —                     | —              | —        | —                      | already done    | Deleted by owner (verified 008)     |
| Vercel `web`                           | Vercel                  | —                     | —              | 1        | last deploy 2026-03-17 | no              | Safe to delete                      |
| `arma-web-attorney`                    | Vercel (secondary team) | —                     | —              | 3        | last READY 2026-07-20  | no              | Safe to delete                      |
| `arma-api-server`                      | Vercel (secondary team) | —                     | —              | 7        | last READY 2026-07-20  | no              | Safe to delete                      |
| `arma-school`                          | Vercel (secondary team) | —                     | —              | 3        | last READY 2026-07-20  | no              | Safe to delete                      |
| `arma-sentinel` (secondary team)       | Vercel                  | —                     | —              | 3        | last READY 2026-07-20  | no              | Safe to delete                      |
| `arma-command-center` (secondary team) | Vercel                  | —                     | —              | 3        | last READY 2026-07-20  | no              | Safe to delete                      |

## Convex retirement candidates

### `tough-seahorse-444` — FSTS Compliance Hub (project 3046371)

Project identity: display name `FSTS Compliance Hub`, slug `fsts-complaince-hub` (misspelled), team `ARMA` (447824), dev deployment none, prod deployment `tough-seahorse-444`. Data: zero tables. Functions: zero. Environment variables: zero. Storage: none. Dependencies: no repository, no Vercel project and no manifest connection references this deployment. Recent activity: none. Backup required: no, there is nothing to back up. Recovery options: not applicable. This is an orphan with a misspelled slug. The authoritative Compliance Core database is `dusty-kookabura-339` (project 3046274).

### `fearless-porcupine-132` — arma 360 command-center (project 3734235) — **DELETED BY OWNER, VERIFIED 008-005**

Project identity: display name `arma 360 command-center`, slug `arma-360-command-center`, team `ARMA` (447824), prod deployment `fearless-porcupine-132`. Data: zero tables. Functions: zero. Environment variables: zero. Storage: none. Dependencies: none. Recent activity: created 2026-12-28, after the shared ARMA System 360 backend was already confirmed. Backup required: no. Recovery options: not applicable. This project duplicates the confirmed shared backend `wry-starling-882` (project 1799071) rather than extending it.

### `abundant-hummingbird-953` — ARMA Law Shield, partner-system legacy duplicate (project 2533419) — **DELETED BY OWNER, VERIFIED 008-005**

Project identity: display name `ARMA Law Shield (Partner System - legacy duplicate)`, slug `ARMA_Law_Shield`, team `ARMA` (447824), dev deployment `greedy-heron-832`, prod deployment `abundant-hummingbird-953`. Data: four tables — `attorney_onboarding_records`, `attorney_routing_requests`, `audit_logs`, `users` — each with zero documents. Functions: one, a single HttpAction. Environment variables: zero. Storage: none beyond the four empty tables. Dependencies: no repository and no Vercel project references it. Recent activity: none. Backup required: no, all tables are empty; a schema-only export is optional. Recovery options: the authoritative Law Shield backend is `perfect-capybara-241` (project 3095920, 54 functions), which the Vercel project `lawshield-system` is bound to.

### `shiny-pony-764` — FSTS Corporate Website (project 1824186)

Already deleted by the owner through the Convex dashboard. Verified in Batch 008: the project no longer appears in `GET /v1/teams/447824/projects` and `https://shiny-pony-764.convex.cloud/version` returns HTTP 404. The authoritative corporate website lead database is `vivid-toad-57` (project 1818837), which holds 134 lead records and has a verified backup. No data was lost.

## Vercel retirement candidates

### Legacy `web` project

Project identity: `web`, id `prj_cjF8HeBxsS57Vo4r41dyI7njhbJo`, team `fullstacksolutions` (Pro). Framework: vite. Repository link: none (sourceless). Root directory: none. Domains: `web-kappa-woad-88.vercel.app` only. Environment variables: one. Recent activity: every deployment dates from 2026-03-17 — two READY production deployments, one READY, two ERROR. No deployment since. Dependencies: none identified; no repository link means nothing can redeploy it. Backup required: no; it is a static build with no data store. Recovery options: the project can be recreated from its repository if one is later identified, and the deployment history is preserved in the Vercel audit trail. It is also one of the nine projects bound to the dead Convex endpoint `greedy-jellyfish-196`.

### Five superseded ARMA Vercel projects (secondary team)

All five belong to team `fstacktsolution-3026s-projects` (`team_arPgAWwLmlAEPnBUp5O7ATRA`), all are bound to repository `arma-platform-workspace` with roots under `artifacts/`, all have their latest deployment in ERROR state on 2026-12-28, their previous production deployments in ERROR on 2026-08-25, and their last READY deployment on 2026-07-20. They are superseded by the primary-team projects `arma-sentinel` and `arma-command-center`, which bind the real monorepo roots `apps/web-sentinel` and `apps/web-command-center` of `thefsts-arma-system-360-platform`.

| Project               | Id                                 | Root                       | Env vars | Domain                                 |
| --------------------- | ---------------------------------- | -------------------------- | -------- | -------------------------------------- |
| `arma-web-attorney`   | `prj_S00P6xXHoeQDYcQYzq9vu3iEZwnj` | `artifacts/web-attorney`   | 3        | `arma-web-attorney.vercel.app`         |
| `arma-api-server`     | `prj_Oh7g2bPx7lGuhUNv1x9fPpPidUlg` | `artifacts/api-server`     | 7        | `arma-api-server.vercel.app`           |
| `arma-school`         | `prj_QQUVlhVSxl5Go0k1zNToaeMHWQGU` | `artifacts/school`         | 3        | `arma-school.vercel.app`               |
| `arma-sentinel`       | `prj_Pede1eGU1nTYIEWfc7mNRMP8rToh` | `artifacts/sentinel`       | 3        | `arma-sentinel.vercel.app`             |
| `arma-command-center` | `prj_HUrABQZ1shUa4a7yQv98xeNoku7b` | `artifacts/command-center` | 3        | `arma-command-center-peach.vercel.app` |

Data: none — these are front-end and API deployments with no attached data store. Backup required: no; the source is in `arma-platform-workspace` and the last READY deployments remain retrievable until the project is deleted. Recovery options: redeploy from the repository. Dependencies: the `arma-api-server` project carries 7 environment variables and should be reviewed before deletion so that no unique credential is lost.

## Additional duplicate identified in Batch 008

`arma-system-360-platform` (`prj_c93X5xCTKleT8WGZyslGWsQ32DSH`, primary team) is bound to repository `thefsts-arma-system-360-website` and builds the same commit as `arma-system-360-website` (`prj_O7QeUlvDuhDvWFINSrMBPYBoImWl`). It has zero environment variables and holds only the automatic `arma360systems.vercel.app` aliases. It is a duplicate of the website project, not a platform binding, and is a retirement candidate once the owner confirms that the `arma360systems.vercel.app` alias is no longer needed.

## Law Shield ownership correction

Law Shield is a partner system, not an FSTS-owned commercial product. Two Convex display names were corrected in Batch 008 so the inventory no longer presents it as an FSTS product line: project 3095920 became `Law Shield (Partner System)` and project 2533419 became `ARMA Law Shield (Partner System - legacy duplicate)`. Both renames left slugs, project ids and deployments unchanged.

## What was not done

No project was deleted, archived, paused, renamed at the slug level, or had its domains, environment variables or protections changed. Every deletion in this pack requires explicit owner approval.
