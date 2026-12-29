# Batch 009 Addendum 019 — P5 Portfolio-Wide Convex Backup Consolidation

**Directive:** FSTS MASTER CONFIGURATION PM — CHAT 1 — Batch 009 Addendum 019 P5
**Corrected under:** Batch 009 Addendum 020 — P0 Master Convex Inventory Correction
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Date of execution:** 2026-12-29 (environment labels corrected and ARMA dev baseline added 2026-12-29 under Addendum 020)
**Scope:** ARMA System 360, OPERON CRM, PATCHES DEFENCE, ARMA Cannabis System, TAYA, SERVEXA (portfolio systems not covered by the Addendum 018 baseline). Law Shield is a **partner system** and is excluded pending partner authorization.
**Status:** Inventory complete and **environment-corrected**; manual baseline backups created and verified for all 11 existing portfolio deployments (6 systems); renewal procedure and plan comparison prepared. No plan upgrade and no chargeable archival infrastructure created. No database was renamed, deleted, recreated, migrated or restored.

---

## 0. Addendum 020 correction notice

The Addendum 019 version of this register assigned the **wrong environment label** to several deployments. That version inferred production/development from the order in which deployments were returned and from their names. Under Addendum 020 the authoritative mapping was re-retrieved directly from the Convex Management API (`GET https://api.convex.dev/v1/teams/447824/projects`), which returns **explicit deployment-type metadata** — the fields `prodDeploymentName` / `prodDeploymentReference` and `devDeploymentName` / `devDeploymentReference`. Environment is now taken **only** from those explicit fields.

Corrections applied:

| System | Deployment | Addendum 019 label (wrong) | Corrected label (authoritative) |
|---|---|---|---|
| OPERON CRM | `nautical-buffalo-821` | prod | **dev** |
| OPERON CRM | `groovy-mouse-304` | dev | **prod** |
| TAYA | `clean-marlin-94` | prod | **dev** |
| TAYA | `uncommon-cobra-336` | dev | **prod** |
| SERVEXA | `wooden-eel-922` | prod | **dev** |
| SERVEXA | `whimsical-ibex-864` | dev | **prod** |
| PATCHES DEFENCE | `combative-peacock-959` | prod | **dev** |
| PATCHES DEFENCE | `handsome-gopher-116` | dev | **prod** |
| ARMA System 360 | `striped-lemur-561` | (omitted — assumed no dev deployment) | **dev** (exists; baseline now taken) |

ARMA System 360 **does** have both a production and a development deployment (`wry-starling-882` prod, `striped-lemur-561` dev). Only ARMA Cannabis System has production only. The correction was documentation-only: no deployment was renamed, deleted, recreated, migrated or restored. The backup IDs, sizes and expiry times are unchanged — only the environment labels and the previously omitted ARMA dev row were corrected.

---

## 1. Executive summary

Addendum 018 covered the five priority systems (Compliance Core, API Hub, AI Hub, QUALIVANTA, REGIVANTA). Addendum 019 P5 extends backup coverage to the remaining FSTS portfolio systems. Six systems were inventoried across **eleven** existing deployments. Five of the six have both a development and a production deployment; ARMA Cannabis System has production only.

Every one of the eleven deployments had **zero** backups and **no** backup schedule before this work. A manual baseline backup with `includeStorage: true` was created for each and polled to `state: complete`. All eleven completed successfully. All eleven expire on **2027-01-05** (7-day manual retention on the current Free/Starter plan). Two backups were downloaded and verified as valid ZIP archives containing a `_storage/` folder: TAYA prod (`uncommon-cobra-336`, the largest at 1.38 MB) and ARMA dev (`striped-lemur-561`, the previously omitted deployment).

Law Shield (project 3095920) is a partner system and is **not** backed up here — it requires partner authorization.

---

## 2. Portfolio backup inventory (authoritative, environment-corrected)

Environment derived exclusively from Convex Management API explicit metadata (`prodDeploymentName` / `devDeploymentName`).

| System | Env | Deployment | Project | Baseline backup id | Completed (UTC) | Size | Storage | Expires (UTC) |
|---|---|---|---|---|---|---|---|---|
| ARMA System 360 | dev | `striped-lemur-561` | 1799071 | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | 2026-12-29T19:50:54Z | 106,815 B | yes | 2027-01-05T19:50:51Z |
| ARMA System 360 | prod | `wry-starling-882` | 1799071 | `gg2b0zszf3t9eqqbdh8969p48d8n0qze` | 2026-12-29T19:29:16Z | 120,651 B | yes | 2027-01-05T19:29:13Z |
| OPERON CRM | dev | `nautical-buffalo-821` | 1818848 | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | 2026-12-29T19:29:23Z | 100,346 B | yes | 2027-01-05T19:29:20Z |
| OPERON CRM | prod | `groovy-mouse-304` | 1818848 | `gg2aadyzrcywvby0wnr4sbc4fn8n0vt9` | 2026-12-29T19:29:20Z | 156,393 B | yes | 2027-01-05T19:29:17Z |
| TAYA | dev | `clean-marlin-94` | 2527710 | `gg28tqpdsrg4yf9cn5gp0p88fd8n1kec` | 2026-12-29T19:29:28Z | 53,428 B | yes | 2027-01-05T19:29:27Z |
| TAYA | prod | `uncommon-cobra-336` | 2527710 | `gg2229cwsd027e73q8e58s7k0s8n0pwt` | 2026-12-29T19:29:25Z | 1,387,014 B | yes | 2027-01-05T19:29:25Z |
| SERVEXA | dev | `wooden-eel-922` | 2866614 | `gg2aqpc4q46008hvq1bresrb4n8n1032` | 2026-12-29T19:29:33Z | 906 B | yes | 2027-01-05T19:29:33Z |
| SERVEXA | prod | `whimsical-ibex-864` | 2866614 | `gg283m1t7ezscwmdtkdq0ag00x8n14yw` | 2026-12-29T19:29:30Z | 906 B | yes | 2027-01-05T19:29:30Z |
| PATCHES DEFENCE | dev | `combative-peacock-959` | 2888066 | `gg2873q24jb391pye77ht3z3zh8n1e98` | 2026-12-29T19:29:38Z | 906 B | yes | 2027-01-05T19:29:38Z |
| PATCHES DEFENCE | prod | `handsome-gopher-116` | 2888066 | `gg2020zx5vbz57mjmqt4442n5s8n1fsx` | 2026-12-29T19:29:36Z | 11,492 B | yes | 2027-01-05T19:29:35Z |
| ARMA Cannabis System | prod | `proficient-marmot-12` | 3096074 | `gg2et70tk2edhp8nwx2nwmxj758n03j6` | 2026-12-29T19:29:41Z | 906 B | yes | 2027-01-05T19:29:41Z |

**Deployments with no development environment:** ARMA Cannabis System (project 3096074) is production only (`devDeploymentName: null`). No development deployment exists, so no development baseline was required.

**Excluded — partner system:** Law Shield (project 3095920, dev `modest-aardvark-280`, prod `perfect-capybara-241`) is a partner system. It is **not** backed up here and requires partner authorization before any backup is taken.

---

## 3. Verification performed

- **Authoritative environment metadata:** `GET https://api.convex.dev/v1/teams/447824/projects` returns `prodDeploymentName` / `prodDeploymentReference` and `devDeploymentName` / `devDeploymentReference` per project. Environment was taken only from these fields. The `prodDeploymentReference` is `production` and the `devDeploymentReference` is `dev/amorebey` for every dual-environment project.
- **Slots:** Before creation every deployment reported `backups: []` and `schedule: null`. After creation each deployment holds exactly one backup, within the Free/Starter cap of two per deployment.
- **File-storage coverage:** Every backup was requested with `{"includeStorage": true}` and returned `includeStorage: true`, so file storage is covered.
- **Expiry:** All eleven expire 2027-01-05 (7-day manual retention). Renewal is required before that date (section 4).
- **Integrity (TAYA prod `uncommon-cobra-336`):** downloaded and opened — valid ZIP, 143 entries, `_storage/` folder present, SHA-256 `6ea8a63ce6a71a639f3a7e9bbb8efddbfd4fe9d7c23c9c31a607a8d504fd1b8f`.
- **Integrity (ARMA dev `striped-lemur-561`, previously omitted):** downloaded and opened — valid ZIP, 461 entries, `_storage/` folder present, SHA-256 `f0cd7dd5dbded3aaae244109f48b3b0ea89ff545a76c9b637c3a479fb0e9928a`.
- **Access restrictions:** Backups are reachable only through the Convex Deployment API with the team access token (`Authorization: Convex <token>`) or a deployment key. No public or unauthenticated access exists. The team token is held in the secrets store and never committed or printed.

---

## 4. Renewal procedure (before 2027-01-05; manual renewal target 2027-01-04)

Manual backups on Free/Starter expire after 7 days and are capped at two per deployment. To keep coverage without a plan upgrade, re-run the baseline before the expiry date. **Maintain the most recent verified backup throughout renewal — never delete the only recoverable backup.** Because the cap is two per deployment, create the replacement first, verify it, and only then delete the superseded backup:

1. Re-query `GET https://<deployment>.convex.cloud/api/v1/backups` for each of the eleven deployments.
2. `POST /api/v1/backups/request` with `{"includeStorage": true}` and poll `GET /api/v1/backups/{id}` to `state: complete` (each deployment now holds two: old + new).
3. Verify the new backup's `state: complete`, `includeStorage: true`, `sizeBytes` and `expirationTime`; download and open one ZIP for integrity.
4. **Only after the new backup is verified**, delete the superseded older backup (`DELETE /api/v1/backups/{id}`) to return to one slot.
5. Record the new backup id, `completedTime`, `sizeBytes`, and `expirationTime` in this document.

This is a manual procedure until scheduled backups are enabled (section 5). A script (`p5_create_backups.py`) performs steps 1–2 for the deployments.

---

## 5. Convex plan pricing and entitlement comparison (no upgrade without approval)

Source: `https://www.convex.dev/pricing` (retrieved 2026-12-29).

| Capability | Free & Starter (current) | Professional | Business & Enterprise |
|---|---|---|---|
| Price | $0/month, pay-as-you-go | **$25 per developer/month** | $2,500/month minimum |
| Daily backups | **No** | **Yes** | Yes |
| Fast backup/restore | No | No | Yes |
| Function calls included | 1M ($2.20 / extra 1M) | 25M ($2 / extra 1M) | Custom |
| Database storage included | 0.5 GB ($0.22 / extra GB) | 50 GB ($0.20 / extra GB) | Custom |
| File storage included | 1 GB ($0.033 / extra GB) | 100 GB ($0.03 / extra GB) | Custom |
| Action compute included | 20 GB-hours ($0.33 / extra) | 250 GB-hours ($0.30 / extra) | Custom |
| Deployment class | S16 | S256 | Custom |
| Management API | No | Yes | Yes |
| Audit log | No | Standard built-in | Custom SIEM-integrated |
| Developers | 1–6 | 1–20 | 50+ |

**Entitlement evidence:** `PUT /api/v1/backups/schedule` on a hub dev deployment returned `400 ScheduledBackupsDisabled` — scheduled backups require Professional or above. The team is therefore on Free/Starter.

**Cost of the upgrade:** Professional is **$25 per developer per month**. The team currently has one developer seat visible; the exact seat count and current spend are only visible in the Convex dashboard (billing is not readable through any API). At one seat the upgrade is $25/month (≈ $300/year). This is a recurring charge and is **not authorized** by this directive.

**Recommendation:** Approve a Convex Professional upgrade for the FSTS team, then enable daily schedules on all production deployments and weekly on all development deployments. Until then, the compensating control is the manual renewal procedure in section 4.

---

## 6. Owner tasks

1. **Approve or decline** the Convex Professional upgrade ($25/developer/month) to enable scheduled backups.
2. **Authorize** Law Shield backup (partner system) once partner authorization is obtained.
3. **Confirm** the Convex team seat count and current spend in the dashboard (not API-readable).
4. **Renew** the eleven manual backups by 2027-01-04 (or approve the Professional upgrade before then).
