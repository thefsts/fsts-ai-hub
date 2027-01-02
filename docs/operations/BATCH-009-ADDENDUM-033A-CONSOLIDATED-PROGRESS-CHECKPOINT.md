# Batch 009 Addendum 033A — Consolidated Progress Checkpoint (January 1, 2027)

**Owner identity:** `thefsts <amorebey@gmail.com>`
**Executed:** 2027-01-02, 01:15–01:40 UTC (checkpoint delivered for the January 1, 2027 directive)
**Lane:** Chat 1 — FSTS Master Configuration
**Scope:** Consolidated progress report across the five Chat 1 systems (FSTS Compliance Core, FSTS
API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA), the approved development-tenant assignment, the
foundational integration status, provider configuration, the urgent backup checkpoint, Chat 2
handoffs, and the final classification of every item.
**Authority:** the only state-changing actions in this run are the owner-approved Addendum 033A
development-tenant authorization (both product principals and both product services scoped to
`fsts-internal`, development only) and the documentation/registry updates that record it. No
kill switch was released, no production deployment was activated, no backup was created or deleted,
no new spend was incurred, no Stripe setting was touched, no paid AI execution was enabled, and no
PR was merged.

**Evidence basis:** every live value below was read during this run from the Convex Management API,
per-deployment Convex hosts and data, the GitHub API, and the repository CI. Where a value comes
from an earlier verified report it is cited as such; where something could not be verified it is
stated explicitly.

---

## 1. Status of all five systems

### 1.1 Summary table

| System                   | Repo / candidate               | Branch / PR / commit                                                                                                                                          | CI                                          | Dev deployment (last deploy)                   | Config % | Remaining blockers                                                                                                                  |
| ------------------------ | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| **FSTS Compliance Core** | `thefsts/FSTS-COMPLIANCE-CORE` | `fix/batch009-addendum026-core-identity-activation-candidate` · PR **#53** (OPEN) · `a637a63`                                                                 | ✅ success (`Compliance Core Quality`)      | `dusty-kookabura-339` · 2026-12-30 18:23 UTC   | **~90%** | No production deployment; bootstrap intentionally unconsumed (D3); no QUALIVANTA/REGIVANTA Core service identity yet                |
| **FSTS API Hub**         | `thefsts/arma-api-hub`         | `feat/batch009-addendum032-principal-authorization-update` · PR **#25** (DRAFT, base = PR #24 branch) · `d22eda9`; PR **#24** (OPEN, base `main`) · `00c0469` | ✅ success (run `53228763550` on `d22eda9`) | `merry-mockingbird-631` · 2027-01-02 01:22 UTC | **~90%** | Two product kill switches engaged; no production deployment; no Core service identity/contract for products                         |
| **FSTS AI Hub**          | `thefsts/fsts-ai-hub`          | `integration/batch009-addendum019-ai-hub-reconciliation` · PR **#50** (OPEN) · `8a2f3d3`                                                                      | ✅ success                                  | `standing-dotterel-776` · 2026-12-30 18:12 UTC | **~85%** | Outbound delivery disabled; paid model execution disabled; no production deployment                                                 |
| **QUALIVANTA**           | `thefsts/qualivanta`           | `fix/batch009-addendum016-qualivanta-convex-deploy` · PR **#101** (OPEN) · `55b482e`                                                                          | ✅ success (`Chat 4 QA Capabilities`)       | `optimistic-caiman-593` · 2026-12-29 16:58 UTC | **~85%** | QLV-01 (live Assurance Bridge exchange never performed); Sentry QA unverifiable (403); prod `helpful-woodpecker-132` never deployed |
| **REGIVANTA**            | `thefsts/regivanta`            | `fix/batch009-addendum016-convex-module-names` · PR **#63** (OPEN) · `06edf02`                                                                                | ✅ success (`CI`)                           | `vivid-pony-158` · 2026-12-29 16:55 UTC        | **~80%** | B6 (preview shares the live Clerk key); QLV-01; Sentry QA unverifiable (403); prod `perfect-ferret-465` never deployed              |

All five candidate commits are CI-green on their exact head SHA. No candidate PR has been merged.

### 1.2 Per-system detail

**FSTS Compliance Core.** Configuration ~90%. The Addendum 031 repairs are deployed and
live-verified: terminal service-principal authorization (`convex/lib/runtimeAuthorization.ts`),
the onboarding failure-code taxonomy, and governed service-membership provisioning. The dev
deployment `dusty-kookabura-339` was last deployed 2026-12-30 18:23 UTC. Live `serviceIdentities`
holds only `FSTS_AI_HUB` (principal `svc-fsts-ai-hub`, scope `api:invoke`, tenant `fsts-internal`,
ACTIVE) and `ARMA_API_HUB` (principal `svc-arma-api-hub`, ACTIVE); `serviceMemberships` is empty;
there is **no** QUALIVANTA or REGIVANTA Core service identity. Clerk issuer verification is live
and rejects every unauthorized caller tested (7/7 live negative cases in Addendum 028). No
principals or role assignments exist yet (bootstrap not executed). No production deployment.

**FSTS API Hub.** Configuration ~90%. Addendum 032 added the governed
`principalAuthorizations:update` path (PR #25, `4cd7506`, CI green) and Addendum 033A added the
governed `services:setAuthorizedTenantIds` mutation (`d22eda9`, CI green, deployed 2027-01-02
01:22 UTC). Live state: three service identities (`svc-fsts-ai-hub`,
`svc-qualivanta-release-assurance`, `svc-regivanta-production-assurance`) all ACTIVE HMAC-SHA256;
three ACTIVE credential versions; `credentials` table empty. Both product kill switches remain
**engaged** (`engaged: true`, reason "Batch 009 Addendum 003 - fail-closed development default; no
production activation"). No production deployment.

**FSTS AI Hub.** Configuration ~85%. Runtime connector wiring is deployed and
`complianceCore:health` reports `AVAILABLE`. `apiHub:describeRuntime` reports
`apiHubOutboundDeliveryEnabled: false` and `paidModelExecutionEnabled: false`; outbound delivery
fails closed `OUTBOUND_DISABLED`. 4 connectors present, credential-reference only. No production
deployment.

**QUALIVANTA.** Configuration ~85%. Scoped R2 validation passed 4/4; R2 variables are
production-only; staging Convex binding corrected; Clerk dev/live split in place (dev
`premium-alien-8453`, live `clerk.app.qualivanta.tech`); two UptimeRobot monitors report up. The
dev service identity is prepared (credential version ACTIVE) and, as of Addendum 033A, scoped to
`fsts-internal`; its kill switch remains engaged. Production Convex `helpful-woodpecker-132` has
never been deployed to. Blockers: QLV-01, Sentry QA unverifiable.

**REGIVANTA.** Configuration ~80%. Scoped R2 validation passed 4/4; R2 variables production-only;
Clerk dev/live issuers set; Assurance Bridge V1 built with 4 ingress surfaces; two UptimeRobot
monitors report up. The dev service identity is prepared and, as of Addendum 033A, scoped to
`fsts-internal`; its kill switch remains engaged. Production Convex `perfect-ferret-465` has never
been deployed to. Blockers: B6, QLV-01, Sentry QA unverifiable.

---

## 2. Approved development-tenant assignment — applied and verified

The owner approved `fsts-internal` as the internal **development** tenant for QUALIVANTA and
REGIVANTA. The assignment was applied through the governed Addendum 032
`principalAuthorizations:update` path plus the new governed `services:setAuthorizedTenantIds`
mutation (so the policy engine's tenant-isolation rule is actually enforced), and verified live.

| Table                     | Record                               | Before                            | After                                                         |
| ------------------------- | ------------------------------------ | --------------------------------- | ------------------------------------------------------------- |
| `principalAuthorizations` | `svc-qualivanta-release-assurance`   | tenantIds `[]`, environments `[]` | tenantIds `["fsts-internal"]`, environments `["DEVELOPMENT"]` |
| `principalAuthorizations` | `svc-regivanta-production-assurance` | tenantIds `[]`, environments `[]` | tenantIds `["fsts-internal"]`, environments `["DEVELOPMENT"]` |
| `services`                | `svc-qualivanta-release-assurance`   | authorizedTenantIds `[]`          | authorizedTenantIds `["fsts-internal"]`                       |
| `services`                | `svc-regivanta-production-assurance` | authorizedTenantIds `[]`          | authorizedTenantIds `["fsts-internal"]`                       |

**Post-state verified live:** both principals `state: ACTIVE`, `global: false`, `roles:
["service"]`, `serviceIds` preserved, capabilities preserved (QUALIVANTA:
`evidence.metadata.write`, `verification.submit`, `compliance.read`, `telemetry.write`; REGIVANTA:
`evidence.metadata.write`, `compliance.read`, `telemetry.write`); both services `lifecycle:
DEVELOPMENT`, `authorizedTenantIds: ["fsts-internal"]`, kill switches **still engaged**.

**Audit attribution (durable):** four `auditEvents` rows written, all outcome `SUCCESS`, actor
`fsts-owner-addendum-033a` — two `principalAuthorization.update` (metadata `changedFields:
"tenantIds,environments"`) and two `service.setAuthorizedTenantIds` (metadata `tenantId:
"fsts-internal"`), each with the Addendum 033A reason string.

**Tenant isolation / denied operations:** the policy engine only enforces tenant isolation when
`authorizedTenantIds` is non-empty, so this change turns the previously no-op check on. The
`TENANT_MISMATCH` denial for a foreign tenant and the allow for `fsts-internal` are proven by the
new deterministic tests (`tests/security/services-authorized-tenants.test.ts`, 5 tests; full API
Hub suite 248 pass). Live `/v1/validate` only validates envelope signatures — there is no live
policy-evaluation endpoint, and the product kill switches are engaged, so a live product request
fails closed `KILL_SWITCH_ENGAGED`. Independent databases, Clerk instances, credentials and roles
were preserved; no identity was recreated and no audit was repeated.

---

## 3. Foundational integration status — deployed transactions vs local/mocked tests

| Integration                                 | Actual deployed authenticated transaction                                                                                                                           | Local / mocked regression only                            |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **API Hub → Compliance Core**               | ✅ **Live 8/8** (`apihub-core-matrix.mjs`): valid signed `evidence.record` returns a real business result; denials return bounded codes                             | —                                                         |
| **AI Hub → Compliance Core**                | ✅ **Live 8/8** (`aihub-core-matrix.mjs`): valid signed `evidence.record` returns real evidence (`EVID-AIHUB-LIVE-…`)                                               | —                                                         |
| **AI Hub → API Hub**                        | ✅ **Live 6/6** (`tests/aihub-live-validate.test.ts`): signed `/v1/validate` accepted; skew/malformed/no-listener denied                                            | —                                                         |
| **QUALIVANTA → hubs**                       | ❌ **No live authenticated transaction yet** — dev service identity prepared (credential version ACTIVE), now tenant-scoped to `fsts-internal`; kill switch engaged | Contract mirrored; offline tests only                     |
| **REGIVANTA → hubs**                        | ❌ **No live authenticated transaction yet** — dev service identity prepared, now tenant-scoped to `fsts-internal`; kill switch engaged                             | Contract mirrored; offline tests only                     |
| **QUALIVANTA ↔ REGIVANTA Assurance Bridge** | ❌ **No live exchange** — QLV-01 open                                                                                                                               | Bridge built with 4 ingress surfaces; tested offline only |

**Live security matrix (Addendum 031):** 34/34 live checks across the three core-hub integrations
(auth, scope, product isolation, cross-tenant, replay, idempotency, revocation, audit persistence).
These are **actual deployed authenticated transactions**, not mocks. The QUALIVANTA/REGIVANTA and
Assurance Bridge rows remain **offline-only**.

**Remaining activation requirements (owner-gated, none executed):**

1. Provision a Compliance Core service identity + API service contract for each product (not yet
   done; Core has no QUALIVANTA/REGIVANTA identity).
2. Release the QUALIVANTA kill switch (`services:setKillSwitchEngaged` → `false`), then run a
   signed QUALIVANTA → Core request and confirm success + denials.
3. Release the REGIVANTA kill switch the same way.
4. Enable AI Hub outbound delivery (`API_HUB_OUTBOUND_DELIVERY_ENABLED=true`), keeping paid model
   execution disabled.
5. Authorize the first live QUALIVANTA → REGIVANTA Assurance Bridge exchange (QLV-01).

**Kill-switch states (verified live):** API Hub — 2 kill switches, both `engaged: true`
(QUALIVANTA, REGIVANTA). AI Hub — outbound delivery disabled; paid model execution disabled.

---

## 4. Provider configuration status

| Provider          | Status               | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ----------------- | -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Clerk**         | Configured           | Core dev issuer `content-eel-9091.clerk.accounts.dev` live and rejecting unauthorized callers (7/7). QUALIVANTA dev/live split (`premium-alien-8453` / `clerk.app.qualivanta.tech`). REGIVANTA dev/live issuers set (`vast-bluejay-5262` / `clerk.app.regivanta.com`). **REGIVANTA dev Clerk binding: B6 still OPEN** — Vercel preview uses the `pk_live` key and shares `CLERK_SECRET_KEY` with production, so preview authenticates against the live Clerk instance (D7: provision separate dev keys). |
| **Convex**        | Configured           | 22 projects, 35 deployments. Five system dev deployments live; QUALIVANTA prod `helpful-woodpecker-132` and REGIVANTA prod `perfect-ferret-465` never deployed to. Core/API Hub/AI Hub have no production deployment.                                                                                                                                                                                                                                                                                    |
| **Vercel**        | Configured           | 57 projects; Convex/Clerk env bindings reconciled (Addendum 024/026). REGIVANTA preview Clerk sharing (B6) is the open item.                                                                                                                                                                                                                                                                                                                                                                             |
| **GitHub**        | Configured           | All five candidate branches CI-green on their exact head SHA. No candidate PR merged.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| **Cloudflare R2** | Configured, scoped   | Scoped credentials validated 4/4 for both QUALIVANTA and REGIVANTA; R2 variables production-only; Convex deployments hold 0 R2 variables. **Scoped R2 credential transition: scoped credentials validated and in use; the shared R2 credential has NOT been revoked (D4/B5, now eligible).**                                                                                                                                                                                                             |
| **Sentry**        | Partially verifiable | The available Sentry token returns 403 for the issues endpoint, so error-level QA could **not** be verified for QUALIVANTA or REGIVANTA. This is a token-scope limitation, not evidence of a clean project.                                                                                                                                                                                                                                                                                              |
| **UptimeRobot**   | Configured           | QUALIVANTA and REGIVANTA monitors report status 2 (up).                                                                                                                                                                                                                                                                                                                                                                                                                                                  |

No credentials were requested that had already been supplied.

---

## 5. Urgent backup checkpoint (manual renewal due before January 4, 2027)

**Live re-inventory 2027-01-02 01:30 UTC (read-only, all 35 deployments):**

- **Backup count:** **29 backups on 19 deployments**, every one `state: complete` (matches the
  register — no drift).
- **Expiration dates:** earliest **2027-01-05 18:08 UTC**; latest **2027-01-06 15:16 UTC**. No
  archive expires before 2027-01-05 18:08 UTC.
- **Deployments needing immediate renewal:** all 19 backed-up deployments (every archive expires
  2027-01-05 or 2027-01-06). The 6 archives expiring earliest at 2027-01-05 18:08 UTC are on
  `merry-mockingbird-631`, `standing-dotterel-776`, `optimistic-caiman-593`, `vivid-pony-158`,
  `perfect-ferret-465`, `helpful-woodpecker-132`.
- **Available backup capacity:** manual cap is 2 per deployment. **10 deployments are at cap 2**
  (`clean-marlin-94`, `combative-peacock-959`, `dusty-kookabura-339`, `gregarious-seahorse-139`,
  `helpful-woodpecker-132`, `merry-mockingbird-631`, `nautical-buffalo-821`,
  `standing-dotterel-776`, `striped-lemur-561`, `wooden-eel-922`); 9 hold 1 (one free slot each);
  16 deployments hold no backup.
- **Compliance Core post-bootstrap state:** **NOT backed up.** The newest Core backup
  `gg2232fjnfv1z0kbsamq9729h58n3j57` was taken 2026-12-30 15:13 UTC, before the Addendum 031
  repairs and before the 2026-12-30 18:23 UTC deploy. Core is at cap 2, so a fresh backup requires
  retiring an older archive first.
- **Exact older backup IDs requiring retirement authorization (do not delete without owner
  approval):** on Core `dusty-kookabura-339`, **`gg225xf05g8ft5yq0tx2bfneq98n0mj9`** (2026-12-29
  20:07 UTC, expires 2027-01-05 20:07 UTC) is superseded by the newer
  `gg2232fjnfv1z0kbsamq9729h58n3j57` and is the retirement candidate to free a Core slot. For any
  other cap-2 deployment, the retirement candidate is always the older, already-superseded archive
  (never the only/latest recovery point).
- **Zero-cost renewal procedure:** manual backups are free within the cap of 2 per deployment.
  For a deployment with a free slot, `POST https://{deployment}.convex.cloud/api/v1/backups/request`
  with `{"includeStorage": true}` (header `Authorization: Convex <team token>`), then poll
  `GET .../backups/{id}` to `complete`. For a cap-2 deployment, the owner must first authorize
  retiring the older superseded archive, after which the new request succeeds. Complete all
  renewals **before 2027-01-04** so no archive lapses on 2027-01-05.

**No backup was created, deleted or retired in this run.**

---

## 6. Chat 2 coordination handoffs

Chat 1 did not modify any Chat 2 repository. Recorded for coordination:

- Chat 2's four owner actions remain open: ARMA production Clerk instance, ARMA Cannabis candidate
  integration, Cannabis dashboard-only backup refresh, and `taya-website` env confirmation.
- Chat 2 portfolio deployments (ARMA System 360 `striped-lemur-561`, OPERON CRM
  `nautical-buffalo-821`, PATCHES DEFENCE `combative-peacock-959`, SERVEXA `wooden-eel-922`, TAYA
  `clean-marlin-94`, ARMA Cannabis `gregarious-seahorse-139`) all carry fresh complete backups
  after Addendum 028 and appear unchanged in this re-inventory.
- The shared registry (`FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`) remains the single source of truth;
  Chat 2 changes recorded there (Addenda 024/026) were preserved and this run only appended
  §2.6 and the backup re-inventory note.

---

## 7. Final summary — classification of every item

| Item                                                                           | Classification                                                               |
| ------------------------------------------------------------------------------ | ---------------------------------------------------------------------------- |
| Addendum 031 governed foundational integration (Core/API Hub/AI Hub)           | **COMPLETE** (dev, live-verified 34/34)                                      |
| Addendum 032 governed `principalAuthorizations:update` path                    | **COMPLETE** (PR #25, CI green, deployed)                                    |
| Addendum 033A `services:setAuthorizedTenantIds` mutation                       | **COMPLETE** (PR #25 `d22eda9`, CI green, deployed)                          |
| Addendum 033A `fsts-internal` development tenant authorization (both products) | **COMPLETE** (applied + verified + audited)                                  |
| QUALIVANTA / REGIVANTA live authenticated hub transactions                     | **BLOCKED** (kill switches engaged; no Core identity/contract yet)           |
| QUALIVANTA ↔ REGIVANTA Assurance Bridge live exchange (QLV-01)                 | **BLOCKED** (owner authorization)                                            |
| REGIVANTA dev Clerk binding (B6)                                               | **BLOCKED** (owner action D7)                                                |
| Scoped R2 credential cutover / shared-credential revocation (D4/B5)            | **READY FOR OWNER APPROVAL** (scoped credentials validated)                  |
| Sentry error-level QA                                                          | **BLOCKED** (token lacks read scope, 403)                                    |
| Backup renewal before 2027-01-04                                               | **READY FOR OWNER APPROVAL** (retirement candidate identified; no deletion)  |
| Compliance Core post-bootstrap backup                                          | **READY FOR OWNER APPROVAL** (needs retirement of `gg225xf…` to free a slot) |
| Production activation of the three core hubs                                   | **NOT STARTED** (no production deployment; owner decision)                   |
| Candidate PR merges (#53, #24, #25, #50, #101, #63)                            | **READY FOR OWNER APPROVAL** (all CI green; none merged)                     |
| Chat 2 portfolio items                                                         | **IN PROGRESS** (Chat 2 lane; four owner actions open)                       |

**Exact remaining owner actions:**

1. Approve the backup renewal before 2027-01-04 and authorize retirement of the superseded Core
   archive `gg225xf05g8ft5yq0tx2bfneq98n0mj9` (and any older superseded archive on other cap-2
   deployments) so post-bootstrap backups can be taken.
2. Approve the candidate PR merges (#53 Core, #24/#25 API Hub, #50 AI Hub, #101 QUALIVANTA, #63
   REGIVANTA).
3. Authorize the controlled development activation sequence: provision Core service identities +
   contracts for QUALIVANTA/REGIVANTA, release the two product kill switches, enable AI Hub
   outbound delivery (paid model execution stays disabled), and authorize the first live
   Assurance Bridge exchange (QLV-01).
4. Authorize D7 (separate REGIVANTA dev Clerk keys) to close B6.
5. Authorize D4/B5 (shared R2 credential cutover/revocation).
6. Supply a Sentry token with read scope, or accept that error-level QA cannot be verified.
7. Authorize any production activation separately.

**Estimated remaining engineering work:** roughly 1–2 days for the owner-approved activation
sequence (Core service identity + contract provisioning per product, kill-switch release with
signed-request verification, AI Hub outbound enablement, first Assurance Bridge exchange), plus
the small D7 Clerk-key provisioning and D4/B5 R2 cutover. Production activation of the three core
hubs is a separate, larger effort (no production deployments exist yet).
