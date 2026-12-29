# Batch 009 Addendum 019 — P5 Portfolio-Wide Convex Backup Consolidation

**Directive:** FSTS MASTER CONFIGURATION PM — CHAT 1 — Batch 009 Addendum 019 P5
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Date of execution:** 2026-12-29
**Scope:** ARMA System 360, OPERON CRM, PATCHES DEFENCE, ARMA Cannabis System, TAYA, SERVEXA (portfolio systems not covered by the Addendum 018 baseline). Law Shield is a **partner system** and is excluded pending partner authorization.
**Status:** Inventory complete; manual baseline backups created and verified for all 10 existing portfolio deployments; renewal procedure and plan comparison prepared. No plan upgrade and no chargeable archival infrastructure created.

---

## 1. Executive summary

Addendum 018 covered the five priority systems (Compliance Core, API Hub, AI Hub, QUALIVANTA, REGIVANTA). Addendum 019 P5 extends backup coverage to the remaining FSTS portfolio systems. Six systems were inventoried across ten existing deployments (two systems — ARMA System 360 and ARMA Cannabis System — have a production deployment only, no development deployment).

Every one of the ten deployments had **zero** backups and **no** backup schedule before this work. A manual baseline backup with `includeStorage: true` was created for each and polled to `state: complete`. All ten completed successfully. All ten expire on **2027-01-05** (7-day manual retention on the current Free/Starter plan). One backup (TAYA dev, the largest at 1.38 MB) was downloaded and verified as a valid ZIP containing a `_storage/` folder.

Law Shield (project 3095920) is a partner system and is **not** backed up here — it requires partner authorization.

---

## 2. Portfolio backup inventory (after baseline creation)

| System | Env | Deployment | Project | Baseline backup id | Completed (UTC) | Size | Storage | Expires (UTC) |
|---|---|---|---|---|---|---|---|---|
| ARMA System 360 | prod | `wry-starling-882` | 1799071 | `gg2b0zszf3t9eqqbdh8969p48d8n0qze` | 2026-12-29T19:29:16Z | 120,651 B | yes | 2027-01-05T19:29:13Z |
| OPERON CRM | dev | `groovy-mouse-304` | 1818848 | `gg2aadyzrcywvby0wnr4sbc4fn8n0vt9` | 2026-12-29T19:29:20Z | 156,393 B | yes | 2027-01-05T19:29:17Z |
| OPERON CRM | prod | `nautical-buffalo-821` | 1818848 | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | 2026-12-29T19:29:23Z | 100,346 B | yes | 2027-01-05T19:29:20Z |
| TAYA | dev | `uncommon-cobra-336` | 2527710 | `gg2229cwsd027e73q8e58s7k0s8n0pwt` | 2026-12-29T19:29:25Z | 1,387,014 B | yes | 2027-01-05T19:29:25Z |
| TAYA | prod | `clean-marlin-94` | 2527710 | `gg28tqpdsrg4yf9cn5gp0p88fd8n1kec` | 2026-12-29T19:29:28Z | 53,428 B | yes | 2027-01-05T19:29:27Z |
| SERVEXA | dev | `whimsical-ibex-864` | 2866614 | `gg283m1t7ezscwmdtkdq0ag00x8n14yw` | 2026-12-29T19:29:30Z | 906 B | yes | 2027-01-05T19:29:30Z |
| SERVEXA | prod | `wooden-eel-922` | 2866614 | `gg2aqpc4q46008hvq1bresrb4n8n1032` | 2026-12-29T19:29:33Z | 906 B | yes | 2027-01-05T19:29:33Z |
| PATCHES DEFENCE | dev | `handsome-gopher-116` | 2888066 | `gg2020zx5vbz57mjmqt4442n5s8n1fsx` | 2026-12-29T19:29:36Z | 11,492 B | yes | 2027-01-05T19:29:35Z |
| PATCHES DEFENCE | prod | `combative-peacock-959` | 2888066 | `gg2873q24jb391pye77ht3z3zh8n1e98` | 2026-12-29T19:29:38Z | 906 B | yes | 2027-01-05T19:29:38Z |
| ARMA Cannabis System | prod | `proficient-marmot-12` | 3096074 | `gg2et70tk2edhp8nwx2nwmxj758n03j6` | 2026-12-29T19:29:41Z | 906 B | yes | 2027-01-05T19:29:41Z |

**Deployments with no development environment:** ARMA System 360 (prod only) and ARMA Cannabis System (prod only). No development deployment exists for either, so no development baseline was required.

**Excluded — partner system:** Law Shield (project 3095920, dev `modest-aardvark-280`, prod `perfect-capybara-241`) is a partner system. It is **not** backed up here and requires partner authorization before any backup is taken.

---

## 3. Verification performed

- **Slots:** Before creation every deployment reported `backups: []` and `schedule: null`. After creation each deployment holds exactly one backup, within the Free/Starter cap of two per deployment.
- **File-storage coverage:** Every backup was requested with `{"includeStorage": true}` and returned `includeStorage: true`, so file storage is covered.
- **Expiry:** All ten expire 2027-01-05 (7-day manual retention). Renewal is required before that date (section 4).
- **Integrity:** TAYA dev (`uncommon-cobra-336`) backup was downloaded and opened: valid ZIP, 143 entries, `_storage/` folder present, SHA-256 `6ea8a63ce6a71a639f3a7e9bbb8efddbfd4fe9d7c23c9c31a607a8d504fd1b8f`. The downloaded file was deleted after verification.
- **Access restrictions:** Backups are reachable only through the Convex Deployment API with the team access token (`Authorization: Convex <token>`) or a deployment key. No public or unauthenticated access exists. The team token is held in the secrets store and never committed or printed.

---

## 4. Renewal procedure (before 2027-01-05)

Manual backups on Free/Starter expire after 7 days and are capped at two per deployment. To keep coverage without a plan upgrade, re-run the baseline before the expiry date:

1. Re-query `GET https://<deployment>.convex.cloud/api/v1/backups` for each of the ten deployments.
2. If a deployment already holds two backups, delete the older one first (`DELETE /api/v1/backups/{id}`) to stay within the cap.
3. `POST /api/v1/backups/request` with `{"includeStorage": true}` and poll to `state: complete`.
4. Record the new backup id, `completedTime`, `sizeBytes`, and `expirationTime` in this document.
5. Re-verify one downloaded ZIP for integrity.

This is a manual procedure until scheduled backups are enabled (section 5). A script (`p5_create_backups.py`) performs steps 1–3 for the ten deployments.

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
