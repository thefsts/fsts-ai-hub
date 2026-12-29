# Convex Disaster Recovery Runbooks

**Directive:** Batch 009 Addendum 018 — Convex Backup and Disaster Recovery
**Date:** 2026-12-29
**Scope:** FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA

A Convex database backup contains **only** table documents and (when requested) file storage. It does **not** contain code, schema, `crons.ts`, `auth.config`, environment variables, pending scheduled functions, or service-identity configuration. A full recovery therefore combines the database restore with source, configuration, and credential restoration. Each runbook below covers all of these.

---

## 0. Common facts and preconditions

- **Backup interface:** Convex Deployment API — `https://<deployment>.convex.cloud/api/v1/backups`. Auth header: `Authorization: Convex <team-token-or-deploy-key>`. The Management API (`api.convex.dev/v1`) has no backup endpoints.
- **Create a manual backup:** `POST /api/v1/backups/request` with `{"includeStorage": true}`. Poll `GET /api/v1/backups/{id}` until `state: complete`. Record `id`, `completedTime`, `expirationTime`, `sizeBytes`.
- **Download:** `GET /api/v1/backups/{id}/download` returns `snapshot_<deployment>_<ts>.zip`.
- **Restore:** `POST /api/v1/backups/{id}/restore` (or the dashboard Backups page). **Destructive** — wipes existing data and replaces it with the backup. Never run against a live database during a test.
- **CLI alternatives:** `convex export --path <file.zip> --include-file-storage` produces a downloadable snapshot; `convex import <file.zip>` restores it into a target deployment.
- **Plan limits (current, Free/Starter):** max 2 backups per deployment, 7-day retention, no scheduled backups. Scheduled backups require Convex Professional.
- **Storage location:** same region as the deployment (`aws-us-east-1` for all seven current deployments).
- **Encryption:** provider-managed at rest; HTTPS in transit. Independent client-side encryption is proposed for archival copies.
- **Bootstrap token is single-use.** A `bootstrap:initialize` token that has already been consumed must **never** be re-enabled or restored to a usable state during recovery. If the initial principal must be re-established, treat it as a new, separately approved bootstrap event (new token, new audit record), never a replay of the consumed one. Never restore a backup over a live database; restore only into an isolated target deployment.

### Standard isolated restore test procedure (never against a live database)

1. Create a **new, isolated Convex deployment** in the same team (this is a chargeable resource — requires owner authorization). Name it clearly, e.g. `restore-test-<system>-<date>`.
2. Download the target backup ZIP (or export from the source) and record its SHA-256.
3. Import into the isolated deployment: `convex import <file.zip> --deployment <restore-test-deployment>` (or `convex import` from the isolated deployment's directory).
4. Verify: compare document counts per table against the ZIP manifest; confirm `_storage` objects are present and checksums match; run read-only queries to confirm referential integrity.
5. Record the result (pass/fail, counts, checksum) as evidence.
6. Delete the isolated recovery deployment when the test is complete.

---

## 1. FSTS Compliance Core

**Deployments:** dev `dusty-kookabura-339` (project 3046274). Production: not yet created.
**Baseline backup:** `gg2agvrbsjw4wc82ebbpjnbjjd8n0q3w` (2026-12-29T18:08:18Z, 39,912 B, storage included, expires 2027-01-05).

### Recovery procedure

1. **Freeze and assess.** Stop any deploy pipeline and note the last known-good commit on `thefsts/FSTS-COMPLIANCE-CORE`. Record the incident timestamp.
2. **Take a safety backup** of the current (bad) state if it is recoverable — restores are destructive.
3. **Restore data.** Restore the most recent good backup via `POST /api/v1/backups/{id}/restore` or the dashboard. For a partial recovery, download the ZIP and import into an isolated deployment first to inspect.
4. **Restore code and schema.** Check out the last known-good commit (author identity `thefsts <amorebey@gmail.com>`), confirm `convex/schema.ts` matches the backup's table shape, then deploy with `CONVEX_DEPLOY_KEY` for `dusty-kookabura-339`.
5. **Restore environment variables.** `convex env list` (pipe through `sed 's/=.*//'` to avoid printing secrets) and re-set any missing values from the secrets manager. The dev deployment currently has **no environment variables set**; the bootstrap path expects `FSTS_BOOTSTRAP_TOKEN` only when a one-time bootstrap is intended.
6. **Restore service identities and contracts.** Re-run contract registration (`registerComplianceServiceContracts`) and verify the `service:invokeComplianceService` contract and the 216-function surface.
7. **Restore scheduled functions.** Confirm no pending `_scheduled_functions` were lost (they are not in the backup) and re-create any required scheduled work.
8. **Verify.** Run `convex function-spec`, confirm module count (28 modules / 216 functions), and run the read-only health checks.

**RTO (proposed):** ≤ 1 hour. **RPO:** manual only today; ≤ 7 days once weekly scheduling is enabled.

---

## 2. FSTS API Hub

**Deployments:** dev `merry-mockingbird-631` (project 3046278). Production: not yet created.
**Baseline backup:** `gg20xyy2p9050pkp0s9drrwrb98n13y6` (2026-12-29T18:08:22Z, 19,441 B, storage included, expires 2027-01-05).

### Recovery procedure

1. **Freeze** the deploy pipeline; note last known-good commit on the **authoritative API Hub repository `thefsts/arma-api-hub`** (not `thefsts/fsts-ai-hub`, which hosts the hub control-plane docs and AI Hub) and the deployment revision.
2. **Safety backup** of current state if recoverable.
3. **Restore data** from the latest good backup (121-function deployment surface).
4. **Restore code/schema** from the last known-good commit; confirm `convex/schema.ts` alignment; deploy with the `merry-mockingbird-631` deploy key.
5. **Restore environment variables** — service registry entries, governed request-signing keys, and the Compliance Core client configuration are held in env/config; re-provision from the secrets manager. Never print secret values.
6. **Restore service identity and governed transport** — re-register the API Hub service identity and confirm the `service:invokeComplianceService` client still points at Compliance Core without direct database access.
7. **Restore scheduled functions** if any were pending.
8. **Verify** — `convex function-spec` (121 functions), health query, and an authenticated synthetic call through the governed transport.

**RTO (proposed):** ≤ 1 hour. **RPO:** manual only today; ≤ 7 days once weekly scheduling is enabled.

---

## 3. FSTS AI Hub

**Deployments:** dev `standing-dotterel-776` (project 3045957). Production: not yet created.
**Baseline backup:** `gg2b8d2kxm1vzfqennqgbpytts8n0tt0` (2026-12-29T18:08:22Z, 4,474 B, storage included, expires 2027-01-05).

### Recovery procedure

1. **Freeze** the deploy pipeline; note last known-good commit on `thefsts/fsts-ai-hub`.
2. **Safety backup** of current state if recoverable.
3. **Restore data** from the latest good backup. Note the deployed dev surface is a two-function health skeleton; the full repository implementation is the recovery target and must be reconciled from source (PR #9 / #23 / #6 lineage), not from the backup.
4. **Restore code/schema** from the reconciled candidate commit; deploy with the `standing-dotterel-776` deploy key.
5. **Restore environment variables** — model gateway configuration, provider authorization references, token/cost governance settings, and independent provider credentials from the secrets manager.
6. **Restore service identity and governed AI access contracts** (API Hub and Compliance Core connectivity).
7. **Restore scheduled functions** (usage metering, cost enforcement jobs) if any were pending.
8. **Verify** — function surface, health query, and a governed synthetic call.

**RTO (proposed):** ≤ 1 hour. **RPO:** manual only today; ≤ 7 days once weekly scheduling is enabled.

---

## 4. QUALIVANTA

**Deployments:** dev `optimistic-caiman-593` (project 2890657, 217 functions / 31 modules); prod `helpful-woodpecker-132` (project 2890657).
**Baseline backups:** dev `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` (27,940 B, storage included); prod `gg23wdbmwyj9041p4a64pnw44s8n0tyd` (906 B, storage included); plus pre-existing prod `gg2a6agab0ydrj80008w8745jh8mqfnc` (716 B, no storage, expires 2026-12-31).

### Recovery procedure

1. **Freeze** the deploy pipeline; note last known-good commit on `thefsts/qualivanta` (main head `a19ba3a`; repaired branch `f42e285`).
2. **Safety backup** of the current production state before any restore.
3. **Restore data** from the latest good production backup (prod is essentially empty at 906 B today).
4. **Restore code/schema** from the last known-good commit; deploy to `helpful-woodpecker-132` with its production deploy key. Confirm the 217-function / 31-module surface.
5. **Restore environment variables** — Clerk, GitHub App installation-token flow, Vercel integration, Sentry DSN, UptimeRobot, scoped Cloudflare R2 storage, QA execution and evidence handling, and API Hub / Compliance Core / AI Hub connection references. Re-provision from the secrets manager.
6. **Restore service identities and hub connections**; re-register the QUALIVANTA service identity and governed contracts.
7. **Restore scheduled functions** (continuous QA execution, evidence retention) if any were pending.
8. **Verify** — `convex function-spec`, health query, and an authenticated QA execution writing evidence to scoped R2.
9. **Protection.** Keep the existing Vercel deployment protection intact throughout.

**RTO (proposed):** ≤ 1 hour. **RPO:** manual only today; ≤ 24 hours once daily scheduling is enabled.

---

## 5. REGIVANTA

**Deployments:** dev `vivid-pony-158` (project 2873550, 423 functions / 77 modules / 8 HTTP actions); prod `perfect-ferret-465` (project 2873550).
**Baseline backups:** dev `gg28mcfsmf79pyarbzs3v8qy958n0c86` (53,225 B, storage included); prod `gg222rn34wn1hq6gg9ysgak4918n1may` (906 B, storage included).

### Recovery procedure

1. **Freeze** the deploy pipeline; note last known-good commit on `thefsts/regivanta` (main head `4134028`; repaired branch `feffd7d`).
2. **Safety backup** of the current production state before any restore.
3. **Restore data** from the latest good production backup (prod is essentially empty at 906 B today).
4. **Restore code/schema** from the last known-good commit; deploy to `perfect-ferret-465` with its production deploy key. Confirm the 423-function / 77-module / 8-HTTP-action surface.
5. **Restore environment variables** — Clerk, GitHub integration, Vercel integration, Sentry DSN, UptimeRobot, scoped R2 storage, continuous assurance, production monitoring, compliance policy consumption, API Hub / AI Hub connectivity, cost and profitability reporting, and the QUALIVANTA Assurance Bridge V1 references. Re-provision from the secrets manager.
6. **Restore service identities and hub connections**; re-register the REGIVANTA service identity and governed contracts.
7. **Restore scheduled functions** (continuous assurance, monitoring, cost reporting) if any were pending.
8. **Verify** — `convex function-spec`, the 8 HTTP actions, health query, and an authenticated assurance cycle.
9. **Pricing.** Do not overwrite existing approved pricing and do not activate Stripe during recovery.

**RTO (proposed):** ≤ 1 hour. **RPO:** manual only today; ≤ 24 hours once daily scheduling is enabled.

---

## 6. Cross-cutting configuration items not captured by a Convex backup

| Item | Where it lives | Recovery source |
|---|---|---|
| Function code, schema, crons, auth.config | GitHub (`thefsts/<repo>`) | last known-good commit, author `thefsts <amorebey@gmail.com>` |
| Deployment revision | Vercel / Convex deploy history | redeploy from the known-good commit |
| Environment variables | Convex env + secrets manager | re-provision from the secrets manager (never print values) |
| Service identities and contracts | Convex tables + contract registration mutations | re-run registration mutations |
| Credentials (deploy keys, provider keys) | secrets manager / Convex dashboard | re-provision; rotate if exposure is suspected |
| Scheduled functions | `_scheduled_functions` system table (not in backup) | re-create from source crons |
| File storage | `_storage` in the backup ZIP (when `includeStorage: true`) | restored with the backup |

---

## 7. Per-system recovery verification matrix (Addendum 019 P6)

Every recovery must confirm the following per system before declaring success. **Recovery destination** is always an isolated target deployment, never the live database.

| System | Authoritative source repo | Dev deployment | Prod deployment | Schema revision source | Credential reference | Recovery destination |
|---|---|---|---|---|---|---|
| FSTS Compliance Core | `thefsts/FSTS-COMPLIANCE-CORE` | `dusty-kookabura-339` (project 3046274) | none | `convex/schema.ts` at last known-good commit | dev deploy key (secrets manager); bootstrap token single-use, never re-enabled | isolated dev clone; prod created only after approval |
| FSTS API Hub | **`thefsts/arma-api-hub`** | `merry-mockingbird-631` (project 3046278) | none | `convex/schema.ts` at last known-good commit (121-function surface) | dev deploy key; governed request-signing keys + Compliance Core client config in env | isolated dev clone |
| FSTS AI Hub | `thefsts/fsts-ai-hub` | `standing-dotterel-776` (project 3045957) | none | `convex/schema.ts` at reconciled candidate commit (PR #9/#23/#6 lineage) | dev deploy key; provider authorization + model gateway config in env | isolated dev clone |
| QUALIVANTA | `thefsts/qualivanta` | `optimistic-caiman-593` (project 2890657, 217 fn / 31 modules) | `helpful-woodpecker-132` | `convex/schema.ts` at last known-good commit | dev + prod deploy keys; Clerk, R2, hub connection refs in secrets manager | isolated clone of the target deployment |
| REGIVANTA | `thefsts/regivanta` | `vivid-pony-158` (project 2873550, 423 fn / 77 modules / 8 HTTP actions) | `perfect-ferret-465` | `convex/schema.ts` at last known-good commit | dev + prod deploy keys; Clerk, R2, hub connection refs in secrets manager | isolated clone of the target deployment |

**Portfolio systems (Addendum 020 — environment labels verified against Convex Management API explicit `prodDeploymentName`/`devDeploymentName` metadata):**

| System | Authoritative source repo | Dev deployment | Prod deployment | Schema revision source | Credential reference | Recovery destination |
|---|---|---|---|---|---|---|
| ARMA System 360 | `thefsts/thefsts-arma-system-360-platform` (`convex/`) | `striped-lemur-561` (project 1799071) | `wry-starling-882` (project 1799071) | `convex/schema.ts` at last known-good commit | dev + prod deploy keys (secrets manager); Clerk issuer `prepared-molly-42.clerk.accounts.dev` in env | isolated clone of the target deployment |
| OPERON CRM | `thefsts/operon-crm` (`crm-platform/apps/convex/convex/`) | `nautical-buffalo-821` (project 1818848) | `groovy-mouse-304` (project 1818848) | `crm-platform/apps/convex/convex/schema.ts` at last known-good commit | dev + prod deploy keys (secrets manager); Clerk, hub connection refs in env | isolated clone of the target deployment |
| TAYA | `thefsts/TAYA` (`convex/`) | `clean-marlin-94` (project 2527710) | `uncommon-cobra-336` (project 2527710) | `convex/schema.ts` at last known-good commit | dev + prod deploy keys (secrets manager) | isolated clone of the target deployment |
| SERVEXA | `thefsts/PortalServexa` (`convex/`) | `wooden-eel-922` (project 2866614) | `whimsical-ibex-864` (project 2866614) | `convex/schema.ts` at last known-good commit | dev + prod deploy keys (secrets manager) | isolated clone of the target deployment |
| PATCHES DEFENCE | `thefsts/PATCHES` (`convex/`) | `combative-peacock-959` (project 2888066) | `handsome-gopher-116` (project 2888066) | `convex/schema.ts` at last known-good commit | dev + prod deploy keys (secrets manager) | isolated clone of the target deployment |
| ARMA Cannabis System | `thefsts/arma-cannabis-security-logistics` (repo currently empty — Convex source not yet committed; **blocked**) | none (project 3096074 has no dev deployment) | `proficient-marmot-12` (project 3096074) | deployed schema until source is restored into the repo (owner action) | prod deploy key (secrets manager) | isolated clone of the target deployment |

**Environment-label correction (Addendum 020):** the Addendum 019 register had reversed the dev/prod labels for OPERON CRM, TAYA, SERVEXA and PATCHES DEFENCE, and omitted the ARMA System 360 development deployment. The rows above are the corrected authoritative mapping; only ARMA Cannabis System is production-only. No deployment was renamed, deleted, recreated, migrated or restored to correct the documentation.

**Never during recovery:** restore over a live database; re-enable a consumed bootstrap token; print or commit secret values; activate Stripe; activate production without owner approval.

---

## 8. Post-restore reconciliation check (Addendum 020 P6)

**Why this section exists.** The Addendum 020 P6 restoration rehearsal found that the Compliance Core development backup taken at 2026-12-29T18:08:17Z predated the P1 reconciliation of the synthetic probe tenant. Restoring that archive would have reverted the tenant from `SUSPENDED` back to `ACTIVE` and dropped the `bootstrap.reconcileSyntheticProbe` audit event — i.e. a restore would have silently undone a security fix. A fresh backup (`gg225xf05g8ft5yq0tx2bfneq98n0mj9`, completed 2026-12-29T20:07:43Z) was taken after reconciliation and verified to contain the corrected state.

**Rule.** A backup is only a valid recovery point if it was taken *after* the most recent security or governance correction. After any security fix, authorization change, tenant suspension, or credential rotation, take a fresh baseline backup before relying on the previous one.

**Mandatory post-restore verification (every system, every restore):**

1. Compare the restore timestamp against the last known security/governance correction. If the backup predates it, do not promote the restored data — apply the correction again on the isolated target and re-verify.
2. For FSTS Compliance Core specifically, confirm on the restored target:
   - the synthetic probe tenant `probe-synthetic-f782270c` is `status: SUSPENDED`, `classification: SYNTHETIC_PROBE`, and carries `metadata.reconciledBy: bootstrap.reconcileSyntheticProbe`;
   - both audit events are present (`tenant.create` and `bootstrap.reconcileSyntheticProbe`);
   - the bootstrap token remains consumed and is **not** re-enabled.
3. Confirm no other record in the archive is older than the last correction that touched it.
4. Record the backup id, restore target, verification result and the correction baseline commit in the recovery log.

**Restoration rehearsal evidence (Addendum 020 P6, 2026-12-29).** Two archives were restored into an isolated local SQLite store — never a live deployment: Compliance Core dev (`gg225xf05g8ft5yq0tx2bfneq98n0mj9`, 173 entries, 86 tables, CRC OK, 3 documents, counts matched, application assertions passed) and AI Hub dev (`gg2b8d2kxm1vzfqennqgbpytts8n0tt0`, 19 entries, 9 tables, CRC OK, empty). Full results are in `docs/operations/BATCH-009-ADDENDUM-020-P6-DR-VALIDATION.md`.
