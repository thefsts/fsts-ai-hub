# Batch 009 — Addendum 021 — P0-06: Backup and Disaster Recovery

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Archive integrity verified for all authorized portfolio backups; native Convex local
restoration rehearsal **infeasible in this sandbox** (no Docker); SQLite restoration rehearsal
already validated in Addendum 020 P6. Manual backup renewal due **before 2027-01-04**.

---

## 1. Corrected master Convex inventory (authoritative, Management API)

> **SUPERSEDED — Batch 009 Addendum 022A.** The inventory table below is retained for
> historical traceability only and must **not** be used as a reference. It recorded
> `ARMA_Cannabis_System` as having no development deployment (`—`), which the owner verified
> against the live Convex dashboard to be incorrect: the project contains the existing
> `dev/standalone` deployment `gregarious-seahorse-139`. The authoritative inventory is
> [`FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`](./FSTS-CONVEX-ENVIRONMENT-REGISTRY.md); the
> reconciliation record is
> [`BATCH-009-ADDENDUM-022A-ENVIRONMENT-INVENTORY-CORRECTION.md`](./BATCH-009-ADDENDUM-022A-ENVIRONMENT-INVENTORY-CORRECTION.md).
> Backup identities, expirations and integrity results in the sections below remain valid;
> only the deployment-type labelling is corrected.

Retrieved from `GET https://api.convex.dev/v1/teams/447824/projects` (team 447824):

| Project slug         | Dev deployment         | Prod deployment           |
| -------------------- | ---------------------- | ------------------------- |
| fsts-compliance-core | dusty-kookabura-339    | —                         |
| FSTS_API_Hub         | merry-mockingbird-631  | —                         |
| fsts-ai-hub          | standing-dotterel-776  | —                         |
| qualivanta           | optimistic-caiman-593  | helpful-woodpecker-132    |
| fsts-REGIVANTA       | vivid-pony-158         | perfect-ferret-465        |
| arma-platform        | striped-lemur-561      | wry-starling-882          |
| ARMA_Cannabis_System | —                      | proficient-marmot-12      |
| law-shield           | modest-aardvark-280    | perfect-capybara-241      |
| patches              | combative-peacock-959  | handsome-gopher-116       |
| SERVEXA              | wooden-eel-922         | whimsical-ibex-864        |
| Taya                 | clean-marlin-94        | uncommon-cobra-336        |
| operon-crm           | nautical-buffalo-821   | groovy-mouse-304          |
| be-secure-services   | doting-puffin-606      | —                         |
| goodie-box           | —                      | laudable-parakeet-367     |
| civiv-stone-tax-site | —                      | cautious-peacock-467      |
| safeplay-network     | handsome-ox-126        | lovable-mastiff-231       |
| loanexis-website     | gregarious-stoat-477   | chatty-octopus-520        |
| arma-geofence        | precise-roadrunner-520 | —                         |
| arma-core-secure     | robust-jaguar-701      | —                         |
| euphoric-ls          | elated-chameleon-623   | —                         |
| fsts-with-crm        | tidy-dachshund-729     | vivid-toad-57             |
| apex-tributum-ai     | cheery-jaguar-311      | ceaseless-hummingbird-357 |

**Sharing with Chat 2:** the Chat 2 API token (`CHAT2_TOKEN`) returns **401 Invalid** — Chat 1
cannot push this inventory directly to Chat 2. The inventory is published here and in the P0-08
handoff document; the owner must relay it (or reissue a valid Chat 2 token). This is recorded as
an owner-only action in P0-08.

## 2. ARMA development backup — verified

- Deployment: `striped-lemur-561` (arma-platform dev)
- Backup id: `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8`
- State: `complete`, `includeStorage: true`
- Size: 106,815 bytes; entries: 461; tables: 231
- SHA-256: `f0cd7dd5dbded3aaae244109f48b3b0ea89ff545a76c9b637c3a479fb0e9928a`
- CRC: **OK** (`zipfile.testzip()` returned no bad member)
- Expires: 2027-01-05 (7-day retention)

## 3. Archive integrity checks (all authorized portfolio backups)

Downloaded via `GET /api/v1/backups/{id}/download`; verified with SHA-256 + `zipfile.testzip()`:

| System            | Deployment             | Backup id                          | State    | Storage | Bytes   | Entries | Tables | CRC | SHA-256     |
| ----------------- | ---------------------- | ---------------------------------- | -------- | ------- | ------- | ------- | ------ | --- | ----------- |
| API Hub dev       | merry-mockingbird-631  | `gg20xyy2p9050pkp0s9drrwrb98n13y6` | complete | yes     | 19,441  | 77      | 39     | OK  | `649ecd5b…` |
| QUALIVANTA dev    | optimistic-caiman-593  | `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` | complete | yes     | 27,940  | 123     | 62     | OK  | `b07a9164…` |
| QUALIVANTA prod   | helpful-woodpecker-132 | `gg23wdbmwyj9041p4a64pnw44s8n0tyd` | complete | yes     | 906     | 3       | 2      | OK  | `2cae9b86…` |
| REGIVANTA dev     | vivid-pony-158         | `gg28mcfsmf79pyarbzs3v8qy958n0c86` | complete | yes     | 53,225  | 205     | 103    | OK  | `d7b18478…` |
| REGIVANTA prod    | perfect-ferret-465     | `gg222rn34wn1hq6gg9ysgak4918n1may` | complete | yes     | 906     | 3       | 2      | OK  | `2cae9b86…` |
| ARMA platform dev | striped-lemur-561      | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | complete | yes     | 106,815 | 461     | 231    | OK  | `f0cd7dd5…` |

All six archives pass CRC. **Note:** both production backups (QUALIVANTA prod, REGIVANTA prod) are
essentially empty (906 bytes, 3 entries, 2 tables, identical SHA-256) — consistent with
production not being activated. This is expected, not a failure.

(Compliance Core dev `gg225xf05g8ft5yq0tx2bfneq98n0mj9` and AI Hub dev
`gg2b8d2kxm1vzfqennqgbpytts8n0tt0` were verified in Addendum 020 P6.)

## 4. Native restoration rehearsal feasibility

- **Infeasible in this sandbox:** the Convex local backend requires Docker (or the
  `convex-local-backend` binary); neither is present (`which docker` empty; no backend binary).
- **No-cost substitute already executed (Addendum 020 P6):** isolated **SQLite** restoration
  rehearsal — downloaded each backup, CRC-checked, restored every `<table>/documents.jsonl` into
  local SQLite, reconciled document counts, and ran application-level checks (Compliance Core
  tenant `probe-synthetic-f782270c` = `SUSPENDED`/`SYNTHETIC_PROBE`, both audit events present,
  FK resolution, 0.43 s RTO). AI Hub dev also restored (19 entries, 9 tables, CRC OK).
- **Realistic data volumes / file-storage recovery:** the SQLite rehearsal exercises the full
  document set of each backup; `includeStorage: true` confirms file storage is included in the
  archive. A true native Convex restore (including storage blob re-materialisation) requires
  Docker and is deferred to an owner-run environment.
- **No live deployment was touched.**

## 5. Retention and RPO — important caveat

- Manual backups have a **7-day retention** and a cap of **2 per deployment**.
- **Retention duration is NOT a guaranteed RPO.** A 7-day retention window means a backup taken
  today is _available_ for 7 days; it does not guarantee recovery to any specific point in time.
  Scheduled backups are disabled (`400 ScheduledBackupsDisabled`). Recovery point depends on when
  the last manual backup was taken.
- **Manual renewal due before 2027-01-04** (all current backups expire 2027-01-05).

## 6. Owner-only actions

- Relay the corrected master Convex inventory to Chat 2 (Chat 2 token is invalid).
- Renew all manual backups before 2027-01-04.
- If a native Convex restore rehearsal is required, run it in an environment with Docker.
