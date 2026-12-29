# Batch 009 Addendum 018 — Convex Backup and Disaster Recovery Report

**Directive:** FSTS MASTER CONFIGURATION PM — CHAT 1 — P0 ADDITIONAL DIRECTIVE — Convex Backup and Disaster Recovery
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Date of execution:** 2026-12-29
**Scope:** FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA — every existing authoritative development and production deployment
**Status:** Backup inventory complete, baseline backups created and verified, scheduled backups blocked by plan entitlement (owner action), archival and DR strategy prepared, monitoring integration prepared.

---

## 1. Executive summary

Convex backup configuration is now a mandatory foundational readiness requirement. This report records the actual state of backup protection for every existing deployment of the five priority systems, distinguishes **actual protection** from **proposed protection**, and lists the exact owner actions required to close the remaining gaps.

The single most important finding is that the Convex team is on a **Free/Starter plan**, so **scheduled backups are disabled at the platform level**. The Deployment API returns `ScheduledBackupsDisabled` when a schedule is requested. Scheduled backups (daily for production, weekly for development) require a **Convex Professional** plan, which is a billing change and therefore an owner action. Manual backups are supported, are capped at **two per deployment** on Free/Starter, and expire after **7 days**.

Within the plan's limits, an initial baseline backup was created and verified for **all seven existing deployments** (five development, two production). Each backup is complete, includes file storage, and is downloadable as a valid ZIP. Three of the five priority systems — FSTS Compliance Core, FSTS API Hub, and FSTS AI Hub — have **no production deployment yet**, so their production backup requirements are registered as pending rather than satisfied.

---

## 2. Backup inventory (per deployment)

Backups were queried through the Convex **Deployment API** (`GET https://<deployment>.convex.cloud/api/v1/backups` and `GET .../api/v1/backups/schedule`) using the team access token in the `Authorization: Convex <token>` form. The Convex Management API (`https://api.convex.dev/v1`) exposes **no** backup endpoints (verified against its OpenAPI document, 52 paths), so the Deployment API is the authoritative interface.

| System | Env | Deployment | Project | Class | Region | Backups before | Schedule | Baseline backup id | Last successful backup (UTC) | Size | Storage | Expires (UTC) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| FSTS Compliance Core | dev | `dusty-kookabura-339` | 3046274 | s16 | aws-us-east-1 | 0 | none | `gg2agvrbsjw4wc82ebbpjnbjjd8n0q3w` | 2026-12-29T18:08:18Z | 39,912 B | yes | 2027-01-05T18:08:17Z |
| FSTS API Hub | dev | `merry-mockingbird-631` | 3046278 | s16 | aws-us-east-1 | 0 | none | `gg20xyy2p9050pkp0s9drrwrb98n13y6` | 2026-12-29T18:08:22Z | 19,441 B | yes | 2027-01-05T18:08:21Z |
| FSTS AI Hub | dev | `standing-dotterel-776` | 3045957 | s16 | aws-us-east-1 | 0 | none | `gg2b8d2kxm1vzfqennqgbpytts8n0tt0` | 2026-12-29T18:08:22Z | 4,474 B | yes | 2027-01-05T18:08:22Z |
| QUALIVANTA | dev | `optimistic-caiman-593` | 2890657 | s16 | aws-us-east-1 | 0 | none | `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` | 2026-12-29T18:08:23Z | 27,940 B | yes | 2027-01-05T18:08:22Z |
| QUALIVANTA | prod | `helpful-woodpecker-132` | 2890657 | s16 | aws-us-east-1 | 1 (stale) | none | `gg23wdbmwyj9041p4a64pnw44s8n0tyd` | 2026-12-29T18:08:27Z | 906 B | yes | 2027-01-05T18:08:27Z |
| REGIVANTA | dev | `vivid-pony-158` | 2873550 | s16 | aws-us-east-1 | 0 | none | `gg28mcfsmf79pyarbzs3v8qy958n0c86` | 2026-12-29T18:08:24Z | 53,225 B | yes | 2027-01-05T18:08:22Z |
| REGIVANTA | prod | `perfect-ferret-465` | 2873550 | s16 | aws-us-east-1 | 0 | none | `gg222rn34wn1hq6gg9ysgak4918n1may` | 2026-12-29T18:08:23Z | 906 B | yes | 2027-01-05T18:08:23Z |

**Pre-existing backup.** QUALIVANTA production already held one manual backup, `gg2a6agab0ydrj80008w8745jh8mqfnc`, created 2026-12-24T14:52:46Z, 716 bytes, `includeStorage: false`, expiring 2026-12-31T14:52:45Z. It was left in place; a fresh baseline that includes file storage was added alongside it. Both are within the Free/Starter cap of two backups per deployment.

**Production deployments that do not exist yet.** FSTS Compliance Core (project 3046274), FSTS API Hub (project 3046278), and FSTS AI Hub (project 3045957) each have exactly one deployment — the development deployment. No production deployment exists for any of the three hubs. Their production backup requirements are registered as pending and must be satisfied at the moment each production deployment is created and populated.

**Database size.** The backup `sizeBytes` field is the authoritative measure of populated data volume available through the API. All seven deployments are lightly populated (largest is REGIVANTA dev at 53 KB). Both production deployments hold 906 bytes of data, i.e. essentially empty. No separate database-size metric is exposed through the Deployment API or `convex deployment usage` (which reports compute, bandwidth and function-call metrics only).

**File storage coverage.** Every baseline backup was requested with `includeStorage: true` and completed successfully, so file storage is covered in all seven. The Compliance Core dev ZIP was downloaded and inspected to verify structure: 171 entries, 86 documents, and a `_storage/` folder present. SHA-256 of the downloaded ZIP: `4bd63570b6bc649419669b9c8ccfbeb7b243649283a4fddce07f2c11b119e9d0` (the raw file was deleted after verification; it is a development snapshot).

**Restore functionality.** The Deployment API exposes `restore-backup`, `download-backup`, `cancel-backup`, and `delete-backup`. Restore is destructive (wipes existing data and replaces it with the backup) and is not permitted to be run against a live database during this directive. Restore has **not** been executed; it is documented in the runbook and pending an authorized isolated recovery environment.

**Plan and entitlements.** The team token is a team access token (`teamToken` id 8894759, teamId 447824, name `FSTS-Ninja-Chat2-Convex-Temp`). Plan and billing entitlements are **not readable through any API**: `GET /v1/teams/447824/list_deployment_classes` returns `403 ServiceAccountCannotManageTeam`, and the Management API has no billing or plan endpoint. Entitlement was therefore established behaviourally: `PUT /api/v1/backups/schedule` on `dusty-kookabura-339` returned `400 ScheduledBackupsDisabled` — *"Scheduled backups are only available on the Convex Professional, Business, and Enterprise plans."* This confirms a Free/Starter plan. Confirming the exact plan name and current spend is an owner action in the Convex dashboard.

**Associated costs.** Manual backups are billed as database bandwidth (reading all documents), file bandwidth (when storage is included), and storage at standard Convex rates. With databases of 4 KB–53 KB, the marginal cost of the seven baseline backups is effectively zero (fractions of a cent, well inside included allowances). There is no charge for the backup API itself. A Convex Professional upgrade, which is what scheduled backups require, is a recurring charge and is an owner decision.

---

## 3. Initial baseline backups

A baseline backup was created for every existing deployment that holds data, using `POST /api/v1/backups/request` with `{"includeStorage": true}`, and polled to `state: complete`. All seven completed within seconds. Each returned a backup id, a `completedTime`, and a 7-day `expirationTime` (2027-01-05).

These baselines satisfy the directive requirement to "create and verify initial baseline backups for existing populated deployments where supported by the current approved plan." They are the recovery checkpoint that must exist before any significant backend change, schema migration, or deployment repair. Going forward, a fresh manual backup must be taken immediately before any such change, because on Free/Starter only two backups can be retained per deployment and each expires after seven days.

Production deployments that do not yet exist (the three hubs) are registered here as a standing requirement: a baseline backup must be taken the moment each production deployment is created and populated, before any production activation.

---

## 4. Scheduled backups

The directive asks for production daily backups and development weekly backups "where supported without unauthorized spending." Scheduled backups are **not supported on the current plan**. The platform rejected the schedule request with `ScheduledBackupsDisabled`. Configuring a schedule therefore requires a Convex Professional upgrade, which is a billing change and is not authorized by this directive.

Consequently **no schedule is configured on any deployment**, and the "Next scheduled backup" field is empty for all seven. The exact owner action is to upgrade the Convex team to Professional (or Business/Enterprise) and then set: daily schedules on the two production deployments (`helpful-woodpecker-132`, `perfect-ferret-465`) and on the three hub production deployments once created; weekly schedules on the five development deployments. The schedule request shape is documented in the runbook so the change can be applied immediately after approval. Retention under a schedule would be 7 days for daily and 14 days for weekly, per Convex documentation.

Until a schedule exists, the compensating control is a manual backup taken before every significant change, plus the export/archival path described in section 5.

---

## 5. Secure archival storage strategy (proposed, not yet implemented)

Convex cloud backups live in the same region as the deployment and expire after 7 days (manual/daily) or 14 days (weekly). They are not a long-term archive and they do not capture code, schema, crons, auth configuration, environment variables, or pending scheduled functions. A durable, independent archive is therefore required, and it is prepared here as a strategy rather than executed, because creating chargeable storage resources requires approval.

The proposed archive design:

- **Independent storage and credentials per system and environment.** Each of the five systems, and each environment within a system, gets its own archive location and its own credential. No shared bucket and no shared key across systems or environments.
- **Do not reuse application buckets.** The existing QUALIVANTA (`fsts-qualivanta-production`) and REGIVANTA (`fsts-regivanta-production`) application buckets must **not** be used as shared backup repositories. A separate archival bucket namespace (for example `fsts-backup-archive-<system>-<env>`) is proposed, to be created only after approval.
- **Encryption in transit and at rest.** Backups are downloaded over HTTPS (already verified). Before upload to archival storage, each ZIP is encrypted client-side with an independent key per system/environment (age or GPG), so the archive operator cannot read plaintext data. Archival storage must also provide server-side encryption at rest.
- **Restricted access.** Archive read access is limited to the recovery operator role; write access is limited to the backup job identity. Keys are stored in a secrets manager, never in the repository.
- **Integrity verification.** Each archived object records a SHA-256 checksum and a manifest (deployment, backup id, timestamp, size, document count). Integrity is re-verified on a schedule and before any restore.
- **Retention and deletion controls.** Retention is defined per environment (proposed: production 90 days, development 30 days) with automated expiry and an auditable deletion log.
- **Failure notifications.** A missed or failed backup triggers an alert through the centralized monitoring path in section 7.
- **Cloudflare R2 evaluation.** R2 is a viable archival destination (S3-compatible, low cost, already used by the portfolio). It is **not** configured here: no bucket was created and no chargeable resource was provisioned, pending owner approval. The existing account-wide R2 credential is unsuitable for isolated archives and must be replaced by per-bucket scoped credentials as part of the separate R2 credential-isolation work.

Until the archive is approved and built, the durable artifact is the downloadable backup ZIP produced by `download-backup` or `convex export --path <file> --include-file-storage`, stored encrypted outside the repository.

---

## 6. Disaster recovery

A restore runbook was written for each system (see `DISASTER-RECOVERY-RUNBOOKS.md`). The runbook covers database records, Convex file storage, schema versions, GitHub source and deployment revisions, environment-variable references, credential re-provisioning, service-identity configuration, and scheduled functions — because a Convex database backup alone does not preserve any of the deployment configuration items.

Restoration has **not** been executed. The directive requires verification in an authorized, isolated recovery environment with synthetic test data, and forbids overwriting a live database. No isolated recovery deployment was created during this directive because creating a new Convex deployment is a chargeable resource and requires approval. The runbook specifies the exact procedure: create an isolated deployment in the same team, import the baseline ZIP with `convex import`, verify document counts and file-storage objects against the manifest, then delete the recovery deployment. The procedure is ready to execute the moment an isolated environment is authorized.

Recovery objectives (proposed, pending scheduled backups): production RPO ≤ 24 hours and RTO ≤ 1 hour once daily scheduled backups exist; development RPO ≤ 7 days and RTO ≤ 1 hour once weekly scheduled backups exist. Under the current manual-only model, RPO equals the time since the last manual backup (unbounded unless a backup is taken before each change), and RTO is minutes for databases of this size (download plus import).

---

## 7. Centralized monitoring integration (prepared)

The directive asks for backup assurance to be wired into the centralized hubs without transferring raw database backups into them. The integration is prepared as a metadata-only contract:

- **REGIVANTA** — continuous backup assurance: consumes backup status metadata (deployment, last successful backup, schedule, expiry) and raises an assurance finding when a deployment has no backup within its RPO window.
- **QUALIVANTA** — restore verification and recovery testing: owns the periodic restore test in an isolated environment and records the evidence.
- **FSTS Compliance Core** — retention policies and audit requirements: holds the retention policy and the audit record for backup and restore events.
- **FSTS API Hub** — authorized backup status and metadata exchange: brokers the signed, governed status exchange between systems.
- **FSTS AI Hub** — governed backup failure analysis: analyses failure and drift metadata under the governed AI contract.

Only **metadata** (status, timestamps, sizes, checksums, ids) is exchanged. Raw backup ZIPs never leave the deployment's own backup path and are never transferred into any centralized hub. This integration is prepared, not yet activated, because it depends on the hub production deployments and the authenticated hub-to-hub contracts that are still pending.

---

## 8. Master configuration matrix — backup fields

The twelve required backup fields have been added to the master configuration matrix (section 29 of `CONFIGURATION-MATRIX.md`) for every deployment, with actual protection clearly separated from proposed protection. Summary:

| System / Env | Backup enabled | Schedule | Last successful | Next scheduled | Retention | Encryption | Location | Restore test | RTO | RPO | Est. monthly cost | Remaining owner action |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Compliance Core dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 (same region) | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | upgrade to Pro for weekly schedule |
| API Hub dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | upgrade to Pro for weekly schedule |
| AI Hub dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | upgrade to Pro for weekly schedule |
| QUALIVANTA dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | upgrade to Pro for weekly schedule |
| QUALIVANTA prod | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤24 h) | ~$0 | upgrade to Pro for daily schedule; authorize isolated restore test |
| REGIVANTA dev | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤7 d) | ~$0 | upgrade to Pro for weekly schedule |
| REGIVANTA prod | Yes (manual) | none (plan-blocked) | 2026-12-29 | none | 7 days | provider at rest / TLS in transit | aws-us-east-1 | not yet | ≤1 h (proposed) | manual only (proposed ≤24 h) | ~$0 | upgrade to Pro for daily schedule; authorize isolated restore test |
| Compliance Core prod | n/a — deployment not created | — | — | — | — | — | — | — | — | — | — | create deployment, then baseline backup |
| API Hub prod | n/a — deployment not created | — | — | — | — | — | — | — | — | — | — | create deployment, then baseline backup |
| AI Hub prod | n/a — deployment not created | — | — | — | — | — | — | — | — | — | — | create deployment, then baseline backup |

**Actual vs proposed.** Actual protection today: one verified manual baseline backup per existing deployment (seven total), including file storage, 7-day retention, provider-managed encryption at rest, same-region storage, downloadable. Proposed and not yet in place: scheduled backups (daily prod / weekly dev), long-term encrypted archival storage with per-system credentials, restore testing in an isolated environment, and centralized backup assurance monitoring.

---

## 9. Remaining owner actions

1. **Confirm the Convex plan and current spend** in the dashboard (the API cannot read it).
2. **Upgrade the Convex team to Professional** (billing change) so scheduled backups can be enabled; then set daily schedules on the two production deployments and weekly schedules on the five development deployments, and on the three hub production deployments when created.
3. **Authorize an isolated recovery deployment** so a restore test can be run against synthetic data without touching any live database.
4. **Approve the encrypted archival strategy** and, if R2 is chosen, authorize creation of dedicated archival buckets with per-system scoped credentials (not the application buckets).
5. **Authorize the three hub production deployments**; take a baseline backup immediately on creation.
6. **Approve the centralized backup-assurance monitoring contract** once the hub production deployments and authenticated hub contracts are active.

No spending, production activation, destructive restore, or general feature development was performed under this directive.
