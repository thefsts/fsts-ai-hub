# Batch 009 Addendum 020 — P6: Disaster Recovery Validation

**Date:** 2026-12-29
**Owner lane:** Chat 1 (FSTS Master Configuration PM)
**Cost:** zero — no new resource, no plan upgrade, no chargeable storage
**Live deployments touched:** none (read-only backup download only)
**Status:** isolated restoration rehearsal **passed** on two archives; DR **not** declared fully operational (see §7)

---

## 1. Directive requirements

| Requirement                                                                                                                  | State                                                                                   |
| ---------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| Prepare a no-cost isolated restoration test using synthetic data or an authorized isolated local environment                 | **Done** — restored into a local SQLite store that is never connected to any deployment |
| Never restore over a live deployment                                                                                         | **Honoured** — no restore endpoint was called; only `GET .../backups/{id}/download`     |
| Distinguish backup creation / archive integrity / successful restoration / application-level recovery / achieved RTO and RPO | **Done** — §3–§6                                                                        |
| Do not claim DR is fully operational until appropriate restoration testing passes                                            | **Honoured** — verdict in §7                                                            |

---

## 2. Method

`/workspace/p6_restore_rehearsal.py` performs, for one backup:

1. `GET https://<deployment>.convex.cloud/api/v1/backups/{id}/download` (read-only, team token, never printed).
2. `zipfile.testzip()` CRC check of the whole archive, then extraction to an isolated directory under `/workspace/p6_restore/`.
3. Restore of every `<table>/documents.jsonl` into a **local SQLite database** — the isolated target. Each document is stored verbatim and keyed by `_id`, so duplicate ids and malformed JSON are caught.
4. Count reconciliation (documents in archive vs. rows in SQLite), JSON validation, and referential-integrity checks.
5. Application-level assertions against the restored data.

Nothing in this procedure writes to, restores into, or mutates any Convex deployment.

---

## 3. Finding — the previous backup was stale relative to the P1 security fix

The Compliance Core development backup taken at **2026-12-29T18:08:17Z** (`gg2agvrbsjw4wc82ebbpjnbjjd8n0q3w`) was restored in rehearsal and contained:

- synthetic probe tenant `probe-synthetic-f782270c` with `status: ACTIVE`, no `classification`, no `reconciledAt`;
- **one** audit event (`tenant.create`).

The live deployment was reconciled later: `bootstrap.reconcileSyntheticProbe` ran at **2026-12-29T19:12:43Z** (`reconciledAt: 1798571563458`), setting `status: SUSPENDED`, `classification: SYNTHETIC_PROBE` and appending a second audit event.

**Consequence:** restoring the 18:08 backup would have reverted the tenant to `ACTIVE` and dropped the reconciliation audit event — a restore would have silently undone a security correction. A backup is only a valid recovery point if it postdates the most recent security/governance correction.

**Action taken:** a fresh baseline backup was requested for `dusty-kookabura-339` with `includeStorage: true`:

| Field             | Value                              |
| ----------------- | ---------------------------------- |
| Backup id         | `gg225xf05g8ft5yq0tx2bfneq98n0mj9` |
| State             | `complete`                         |
| Size              | 40,719 bytes                       |
| Completed         | 2026-12-29T20:07:43Z               |
| Expires           | 2027-01-05T20:07:42Z               |
| Storage included  | yes                                |
| Source deployment | `dusty-kookabura-339`              |

The DR runbooks were amended with a mandatory **post-restore reconciliation check** (`DISASTER-RECOVERY-RUNBOOKS.md` §8, committed `aaf2022` on `infra/batch-009-addendum-018-backup-dr`).

---

## 4. Restoration rehearsal results

### 4.1 FSTS Compliance Core dev — fresh post-reconciliation backup

`gg225xf05g8ft5yq0tx2bfneq98n0mj9` / `dusty-kookabura-339`

| Check                       | Result                                                 |
| --------------------------- | ------------------------------------------------------ |
| Archive entries             | 173                                                    |
| CRC (all entries)           | **OK**                                                 |
| Tables in archive           | 86                                                     |
| Tables with documents       | `tenants` (1), `auditEvents` (2)                       |
| Restored rows               | `tenants` 1, `auditEvents` 2                           |
| Count mismatch              | **none**                                               |
| Parse / duplicate-id errors | **none**                                               |
| `all_tables_readable`       | **true**                                               |
| Tenant restored             | `probe-synthetic-f782270c` — **true**                  |
| Tenant status               | **SUSPENDED**                                          |
| `metadata.reconciledAt`     | 1798571563458 (2026-12-29T19:12:43Z)                   |
| `classification`            | `SYNTHETIC_PROBE` (present on the restored document)   |
| Audit events restored       | `tenant.create` + `bootstrap.reconcileSyntheticProbe`  |
| Audit → tenant FK resolves  | **true**                                               |
| Rehearsal wall clock        | 0.43 s (download 0.42 s, extract 0.01 s, load <0.01 s) |

### 4.2 FSTS AI Hub dev

`gg2b8d2kxm1vzfqennqgbpytts8n0tt0` / `standing-dotterel-776`

| Check                 | Result                           |
| --------------------- | -------------------------------- |
| Archive entries       | 19                               |
| CRC                   | **OK**                           |
| Tables in archive     | 9                                |
| Documents             | 0 (empty development deployment) |
| Errors                | none                             |
| `all_tables_readable` | true                             |
| Rehearsal wall clock  | 0.26 s                           |

### 4.3 Before/after comparison (Compliance Core dev)

|                 | 18:08 backup (`gg2agvrb…`)    | 20:07 backup (`gg225xf0…`) |
| --------------- | ----------------------------- | -------------------------- |
| Tenant status   | ACTIVE                        | **SUSPENDED**              |
| Classification  | absent                        | **SYNTHETIC_PROBE**        |
| reconciledAt    | absent                        | **present**                |
| Audit events    | 1                             | **2**                      |
| Restorable      | yes                           | yes                        |
| Safe to restore | **no** (reverts security fix) | **yes**                    |

---

## 5. Five-level distinction

**Level 1 — Backup creation: VERIFIED.**
Fresh baseline backups exist for every inventoried deployment (Addendum 019/020 register), all `state: complete`, all `includeStorage: true`, all expiring 2027-01-05. The fresh Compliance Core backup was created and confirmed complete at 20:07:43Z.

**Level 2 — Archive integrity: VERIFIED.**
Two archives downloaded and CRC-checked end to end; every JSONL line parsed; document counts reconciled against restored rows with zero mismatches; no duplicate ids; no malformed JSON.

**Level 3 — Successful restoration: PARTIAL.**
A **logical restore** into an isolated local SQLite store succeeded completely for both archives. A **Convex-native restore** (restoring an archive into an isolated Convex deployment, which also restores indexes, schema binding and file storage) was **not** performed: it requires a target deployment that does not exist, and creating one is an owner decision under the standing no-new-spending restriction. File storage could not be exercised because both rehearsed deployments have empty `_storage`.

**Level 4 — Application-level recovery: PARTIAL.**
Restored documents satisfy the application's own invariants (tenant identity, status, classification, reconciliation metadata, both audit events, foreign-key resolution). The application code was **not** run against a restored Convex backend, so "the app serves correct results from recovered data" is not yet demonstrated.

**Level 5 — Achieved RTO and RPO: NOT ESTABLISHED for production.**

| Metric             | What was actually measured                                                                           | Why it is not a production figure                                                             |
| ------------------ | ---------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------- |
| RTO                | 0.43 s for a 40 KB archive with 3 documents                                                          | production data volumes are orders of magnitude larger; Convex-native restore time is unknown |
| RPO (fresh backup) | last mutation 19:12:43Z → backup 20:07:43Z = **55 minutes**                                          | that is the gap for this one backup, not a guaranteed bound                                   |
| RPO (policy)       | manual backups only; scheduled backups disabled on the current plan (`400 ScheduledBackupsDisabled`) | worst case is **24 h** if renewed daily, and up to **7 days** if renewal slips past expiry    |

---

## 6. What the rehearsal does prove

- The backup archives are complete, uncorrupted and internally consistent.
- The restore procedure is documented, repeatable and costs nothing.
- A restore can be rehearsed without touching a live deployment.
- The pre-reconciliation archive would have reverted a security fix — caught before any real recovery.
- The fresh post-reconciliation archive restores to the correct state.

## 7. Verdict

**DR is NOT fully operational.** What is verified: backup creation, archive integrity, and a logical restore with application-level assertions on two development archives. What is missing before DR can be called operational:

1. A Convex-native restore into an **isolated** deployment (owner decision: authorize a throwaway deployment, or approve an isolated self-hosted Convex target).
2. A restore rehearsal at realistic data volume, to produce a credible RTO.
3. File-storage restoration exercised against a deployment that actually has `_storage` objects.
4. Scheduled backups — currently disabled on the Free/Starter plan; deferred to February 2027 per the standing restriction.
5. Renewal of every manual backup before **2027-01-04** (all current backups expire 2027-01-05).

---

## 8. Artifacts

- Rehearsal script: `/workspace/p6_restore_rehearsal.py`
- Isolated restore targets: `/workspace/p6_restore/restored_<backup-id>.sqlite`
- DR runbook update: `docs/operations/DISASTER-RECOVERY-RUNBOOKS.md` §8 (branch `infra/batch-009-addendum-018-backup-dr`, commit `aaf2022`)
- Fresh Compliance Core backup id: `gg225xf05g8ft5yq0tx2bfneq98n0mj9` (expires 2027-01-05T20:07:42Z)
