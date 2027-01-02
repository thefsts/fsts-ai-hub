# Batch 011 — Chat 1 Final Configuration Report & Consolidated Owner Approval Package

**Date:** 2027-01-02
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Chat 1 scope:** FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA, centralized
service contracts, shared provider configuration, authoritative environment/integration registries,
authorized Convex backup management.
**Status:** Development configuration complete where evidence supports it; all separately gated items
remain un-executed and are consolidated in §12. No production activation, no kill-switch release, no
paid AI execution, no outbound activation, no unauthorized merge, no unauthorized backup deletion.

---

## 0. Executive summary

Batch 011 consolidated Batch 009 Addenda 031–033B and Batch 010 Addenda 028–029A. This report covers
Chat 1 assignments **C1-P0-01 … C1-P0-10**. Completed work since the Addendum 033A checkpoint:

| Assignment                             | Outcome                                     | Evidence                                                                                                                                                                                                                                              |
| -------------------------------------- | ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| C1-P0-01 Core bootstrap reconciliation | **Resolved** (read-only; no state change)   | `bootstrap:status` initialized=true, consumedAt 2026-12-30 16:58:52 UTC; 3 principals, 3 roleAssignments, 2 tenants, 2 serviceIdentities, 3 memberships; 207 audit rows. Stale `auth.config.ts` comment corrected (Core `a5df9ef`, PR #53 candidate). |
| C1-P0-02 Backup management             | **Complete** (authorized rotation executed) | Retired `gg225xf…`; preserved Dec 30 `gg2232…`; fresh post-bootstrap backup `gg2fgtfm…` verified; 9 free-slot FSTS deployments backed up; retirement package for 9 capped deployments prepared (not executed).                                        |
| C1-P0-03 API Hub preparation           | **Verified + gap scoped**                   | Preserved state intact; actor-attribution + deployable-ingress gaps documented and scoped (§5). Stacked PRs #24/#25 reconciled, no merge.                                                                                                             |
| C1-P0-04 AI Hub runtime                | **Reconciled**                              | 6/6 was local signature/contract validation, not deployed exchange; deployed `/v1/validate` returns 404; bounded dev activation procedure prepared.                                                                                                   |
| C1-P0-05 QUALIVANTA                    | **Verified + prep listed**                  | Dev Clerk issuer `premium-alien-8453`; service identity scoped `fsts-internal`; kill switch engaged; Core service identity/contract prep listed.                                                                                                      |
| C1-P0-06 REGIVANTA                     | **B6 partially resolved**                   | Dev Convex bound to `vast-bluejay-5262` (pk_test_); Vercel preview shares production publishable key (residual B6); Core identity/contract prep listed.                                                                                               |
| C1-P0-07 Assurance Bridge              | **Verified + QLV-01 prepared**              | Bridge V1 + 4 ingress surfaces preserved; live exchange owner-gated.                                                                                                                                                                                  |
| C1-P0-08 Shared providers              | **Verified**                                | Cloudflare temp token valid to 2027-02-01; R2 buckets listed; Sentry issues read still 403 (needs read scope); UptimeRobot 4/4 up.                                                                                                                    |
| C1-P0-09 Registry                      | **Incorporated**                            | Chat 2 Addendum 029 (`962e2d7`) handoff + corrected inventory folded into registry §2.7.                                                                                                                                                              |
| C1-P0-10 Integration handoff           | **Delivered**                               | Per-product handoff in `BATCH-011-INTEGRATION-ARCHITECTURE-HANDOFF.md`.                                                                                                                                                                               |

**Development configuration readiness (evidence-backed):** Core ~95%, API Hub ~88% (blocked on
authenticated ingress + actor attribution), AI Hub ~88% (blocked on deployable API Hub ingress),
QUALIVANTA ~88%, REGIVANTA ~85% (B6 residual), Assurance Bridge ~85% (QLV-01 owner-gated). These are
**standalone dev** figures; **integration readiness** is materially lower (§11) and **production
readiness is 0%** (no production deployment activated anywhere).

---

## 1. C1-P0-01 — Compliance Core bootstrap discrepancy (read-only reconciliation)

**System / chat:** FSTS Compliance Core — Chat 1.
**Repo / branch / PR:** `thefsts/FSTS-COMPLIANCE-CORE`, `fix/batch009-addendum026-core-identity-activation-candidate`, PR **#53** (open, base `main`).
**Commit:** `a5df9ef` (comment correction only; no functional change).

**Live runtime reconciliation (`dusty-kookabura-339`, projectId 3046274, dev):**

- `bootstrap:status` → `initialized: true`, `consumedAt: 1798649932559` (**2026-12-30 16:58:52 UTC**),
  `tenantCount: 2`, `syntheticProbeTenantCount: 1`, `blockingTenantCount: 1`,
  `authIssuerConfigured: true`, `bootstrapConfigured: true`, `ownerIdentityConfigured: true`.
- `principals` (3): `fsts-owner-curtis-weems` (HUMAN, ACTIVE, tenant `fsts-internal`,
  `c.weems@fstacktsolutions.com`, tokenIdentifier `https://content-eel-9091.clerk.accounts.dev|user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`),
  `svc-arma-api-hub` (SERVICE, ACTIVE), `svc-fsts-ai-hub` (SERVICE, ACTIVE).
- `roleAssignments` (3): `fsts-owner-curtis-weems` → `FSTS_OWNER_ADMIN` (scope TENANT `fsts-internal`,
  grantedBy `bootstrap:initialize`); `svc-arma-api-hub` → `SERVICE_IDENTITY`; `svc-fsts-ai-hub` → `SERVICE_IDENTITY`.
- `tenants` (2): `fsts-internal` (ACTIVE, `FSTS_INTERNAL`), `probe-synthetic-f782270c` (SUSPENDED,
  `SYNTHETIC_PROBE`, preserved — not deleted).
- `serviceIdentities` (2): `FSTS_AI_HUB` (principalId `svc-fsts-ai-hub`, scope `api:invoke`, tenant
  `fsts-internal`), `ARMA_API_HUB` (principalId `svc-arma-api-hub`, scope `api:invoke`).
- `memberships` (3): `svc-fsts-ai-hub`, `svc-arma-api-hub`, `fsts-owner-curtis-weems` — all ACTIVE,
  tenant `fsts-internal`. (The membership table is **`memberships`**, not `serviceMemberships`.)
- `auditEvents` (207 total): includes `bootstrap.initialize` (actor `fsts-owner-curtis-weems`,
  ts 1798649932559, `authMethod: jwt+bootstrap-token`), `bootstrap.reconcileSyntheticProbe`,
  `serviceMembership.provision`/`reconcile`, plus `api.invoke`/`api.invoke.denied`/`evidence.record` etc.
- `convex/auth.config.ts`: static provider `domain: https://content-eel-9091.clerk.accounts.dev`,
  `applicationID: convex`.
- Env: `FSTS_AUTH_ISSUER_DOMAIN`, `FSTS_BOOTSTRAP_OWNER_IDENTITY`, `FSTS_BOOTSTRAP_TOKEN` set.

**Root cause of the reported discrepancy:** the Addendum 033A report repeated the **pre-bootstrap**
Addendum 028 snapshot (taken ~15:20 UTC, before the 16:58:52 UTC bootstrap) and looked up the wrong
table name (`serviceMemberships` instead of `memberships`), producing a false "no memberships / not
bootstrapped" statement. **There is no state drift or damage.** Bootstrap completed once and is
consumed; the synthetic probe tenant is preserved (SUSPENDED).

**Production `precious-impala-394`:** projectId 3046274, `deploymentType: prod`, reference
`production`, `createTime: 1798854282006` (**2027-01-02 01:44:42 UTC**), **`lastDeployTime: null`**
(never deployed). No production activation.

**Action taken:** corrected the stale header comment in `convex/auth.config.ts` (previously
"Owner bootstrap has NOT been executed") to record the completed bootstrap and the never-deployed
production deployment. No re-bootstrap, no re-create, no DB import, no state change.

**Remaining owner approvals:** none for C1-P0-01.

---

## 2. C1-P0-02 — Urgent backup management (before 2027-01-04)

**System / chat:** FSTS portfolio Convex backups — Chat 1.

### 2.1 Authorized Compliance Core rotation (Addendum 033B) — EXECUTED

Prerequisites satisfied in order:

1. **Identities/state confirmed:** `dusty-kookabura-339` held two complete, storage-included backups:
   - `gg2232fjnfv1z0kbsamq9729h58n3j57` — completed 2026-12-30 15:13 UTC, expires 2027-01-06 15:13 UTC, 40,719 B (preserve).
   - `gg225xf05g8ft5yq0tx2bfneq98n0mj9` — completed 2026-12-29 20:07 UTC, expires 2027-01-05 20:07 UTC, 40,719 B (approved for retirement).
2. **Preserved backup complete & recoverable:** downloaded, zip CRC verified, 173 entries / 87 tables,
   sha256 `ff87b8e54ef867fcd3fc71555cba0c72a2732addcf17e7020d90b1de76ae6453`; contents inspected.
3. **Older archive preserved securely:** both archives saved to `/workspace/backup_archive_2027-01-02/`
   with `integrity.json`. (Both pre-bootstrap archives are byte-identical — confirming neither held
   post-bootstrap governance state.)
4. **Retired only the approved archive:** `DELETE …/backups/gg225xf05g8ft5yq0tx2bfneq98n0mj9` → HTTP 200.
5. **Fresh storage-included backup requested immediately:** `gg2fgtfm1mhqc5q8c0bprzjhks8n8xn1`.
6. **Verified:** state `complete`, 77,235 B, CRC ok, sha256 `e0af310c621541ae8574a9bb11cdbad4281299bd55a3db61bde32df870a0e901`,
   expires 2027-01-09 01:56 UTC. **Post-bootstrap governance state confirmed in archive:** 3 principals,
   2 tenants (`fsts-internal` ACTIVE + synthetic probe SUSPENDED), 3 roleAssignments
   (`FSTS_OWNER_ADMIN` + 2 `SERVICE_IDENTITY`), 2 serviceIdentities, 3 memberships.
7. **Preserved Dec 30 backup** `gg2232…` (still present, expires 2027-01-06 15:13 UTC).

### 2.2 Portfolio reconciliation (live, 2027-01-02)

- **36 deployments, 29 backups.** `precious-impala-394` (Core prod) never deployed → 0 backups.
- **9 free-slot FSTS deployments backed up** (all `complete`):
  `proficient-marmot-12` (ARMA Cannabis prod), `wry-starling-882` (ARMA 360 prod),
  `optimistic-caiman-593` (QUALIVANTA dev), `vivid-pony-158` (REGIVANTA dev),
  `groovy-mouse-304` (OPERON prod), `handsome-gopher-116` (PATCHES prod),
  `perfect-ferret-465` (REGIVANTA prod), `uncommon-cobra-336` (TAYA prod),
  `whimsical-ibex-864` (SERVEXA prod).
- **Partner/client systems excluded** (Law Shield, Be Secure Services, Goodie Box, Civic Stone Tax,
  SafePlay Network, LoanExis Website, Euphoric LS): no backups created, no deletions.

### 2.3 Consolidated retirement approval package — 9 capped FSTS deployments (NOT executed)

Each capped deployment holds 2 backups. Proposed: retire the **older** pre-change recovery point,
retain the newer one, then request a fresh storage-included backup. Exact IDs in §12.1.

---

## 3. C1-P0-03 — API Hub preparation

**System / chat:** FSTS API Hub — Chat 1.
**Repo / branch / PR:** `thefsts/arma-api-hub`, `feat/batch009-addendum032-principal-authorization-update`
(PR **#25**, base = PR #24 branch) stacked on `feat/batch009-addendum019-compliance-core-transport`
(PR **#24**, base `main`). Commits `00c0469` (#24), `4cd7506` + `d22eda9` (#25). CI green on both.

**Preserved state verified live (`merry-mockingbird-631`, last deploy 2027-01-02 01:22 UTC):**

- `principalAuthorizations` (3 ACTIVE, non-global): `svc-fsts-ai-hub`, `svc-qualivanta-release-assurance`,
  `svc-regivanta-production-assurance` — all `tenantIds: ["fsts-internal"]`, `environments: ["DEVELOPMENT"]`,
  `roles: ["service"]`.
- Four Addendum 033A `auditEvents` intact (2 `principalAuthorization.update` + 2
  `service.setAuthorizedTenantIds`, actor `fsts-owner-addendum-033a`), plus 3 `principalAuthorization.create`.
- `services.authorizedTenantIds` set to `["fsts-internal"]`; both product kill switches still engaged.
- Env: `ARMA_TRUSTED_ISSUER=https://content-eel-9091.clerk.accounts.dev`, `API_HUB_ENV=development`,
  `API_HUB_SIGNING_ALGORITHM=HMAC-SHA256`.
- No tenant assignments repeated.

**Gap 1 — audit actor attribution (verified NOT met).** The governed admin mutations
(`principalAuthorizations:update`, `services:setAuthorizedTenantIds`) are `internalMutation`s taking a
caller-supplied `actor: v.optional(v.string())` defaulting to `'provisioning'`/`'bootstrap'`. The audit
`actor` is therefore a caller-supplied label (`fsts-owner-addendum-033a`), **not attributable to a
verified identity**. `convex/lib/authz.ts` provides `getVerifiedSubject`/`requireAuthorizationContext`,
but they are not wired into these mutations and `ctx.auth.getUserIdentity()` cannot verify anything
because **`convex/auth.config.ts` is intentionally not committed** (ADR-0005: all control-plane
functions are internal until a management-console IdP is approved).

**Gap 2 — no deployable HTTP ingress (verified).** The Fastify app (`apps/api/src/app.ts`, routes
`/healthz`, `/readyz`, `/v1/validate`) is **local-only**; the Convex deployment has **no HTTP actions**
(no `convex/http.ts`). `POST https://merry-mockingbird-631.convex.cloud/v1/validate` → **HTTP 404**.

**Minimal integration-only implementation scope (owner approval required — §12.2):**

1. Commit `convex/auth.config.ts` for the approved FSTS Core Identity issuer (mirrors Core) — the
   deliberate ADR-0005 gate.
2. Add an authenticated admin HTTP action (`convex/http.ts`) that verifies a Clerk JWT
   (`ctx.auth.getUserIdentity()`), requires a durable global-admin `principalAuthorizations` binding,
   derives `actor` from the verified subject, and calls the internal mutation with that actor.
3. Establish a deployable ingress for `/v1/validate` (deploy the Fastify app, or expose it as a Convex
   HTTP action) so the AI Hub's configured `apiHubBaseUrl` resolves.

No duplicate gateway/shadow implementation; no merge to `main`.

**Remaining owner approvals:** §12.2 (ingress + actor attribution), §12.8 (PR disposition).

---

## 4. C1-P0-04 — AI Hub runtime integration

**System / chat:** FSTS AI Hub — Chat 1.
**Repo / branch / PR:** `thefsts/fsts-ai-hub`, `integration/batch009-addendum019-ai-hub-reconciliation`,
PR **#50** (`8a2f3d3`). Runtime `standing-dotterel-776` (last deploy 2026-12-30 18:12 UTC).

**Live runtime (verified):**

- `apiHub:describeRuntime`: `apiHubBaseUrl: https://merry-mockingbird-631.convex.cloud`,
  `apiHubOutboundDeliveryEnabled: false`, `paidModelExecutionEnabled: false`,
  `keyId: local-dev-key-fsts-ai-hub-0001`, `serviceId: svc-fsts-ai-hub`, `destination: fsts-api-hub`.
- `complianceCore:describeRuntime`: `complianceHubBaseUrl: https://dusty-kookabura-339.convex.cloud`,
  `environment: development`, `serviceIdentityId: FSTS_AI_HUB`, outbound false, paid false.
- `runtimeConfig:summary`: `approvedProviders: []`, `paidModelExecutionEnabled: false`.
- `connectedSystems`: 1 (`FSTS Core`, active, development). `serviceIdentities`: 1
  (`ecdsa-p256-sha256`, `dev-live-aihub-key-0001`).

**Reconciliation of the reported "6/6 AI Hub → API Hub tests":**

- `tests/aihub-live-validate.test.ts` is a **self-contained CI test** using a test-local synthetic
  secret (`test-only-synthetic-aihub-apihub-secret-…`) — it exercises `@arma/contracts` schema +
  `@arma/crypto` HMAC verification only. **Local signature/contract validation, not deployed
  service-to-service verification.**
- The "live 6/6" from Addendum 031 ran against a **locally-started Fastify server** in the sandbox,
  not the deployed runtime.
- **Deployed runtime:** the AI Hub points at `https://merry-mockingbird-631.convex.cloud`, whose
  `/v1/validate` returns **404** (no HTTP action). There is **no deployed authenticated exchange**.

**Bounded dev activation procedure (prepared, not executed — owner-gated §12.5):** enable
`API_HUB_OUTBOUND_DELIVERY_ENABLED=true` only after the API Hub ingress exists; require signed envelope
with `keyId`/nonce/timestamp/idempotencyKey; enforce replay rejection (nonce table), rate limit,
tenant authorization (`authorizedTenantIds`), and audit attribution; rollback = set flag back to
`false`; keep `MODEL_GATEWAY_PAID_EXECUTION_ENABLED=false` and `approvedProviders: []` fail-closed.

**Remaining:** §12.2 (API Hub ingress) is a prerequisite to any outbound activation; §12.5 (outbound
activation) owner-gated.

---

## 5. C1-P0-05 — QUALIVANTA configuration

**System / chat:** QUALIVANTA — Chat 1.
**Repo / branch / PR:** `thefsts/qualivanta`, `fix/batch009-addendum016-qualivanta-convex-deploy`,
PR **#101** (`55b482e`). Dev `optimistic-caiman-593`; prod `helpful-woodpecker-132` (never deployed).

**Verified live:**

- Dev Clerk issuer `CLERK_JWT_ISSUER_DOMAIN=https://premium-alien-8453.clerk.accounts.dev` (dev
  instance); `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `QUALIVANTA_OWNER_EMAILS` set.
- Dev service identity `svc-qualivanta-release-assurance` prepared (credential version ACTIVE), scoped
  `fsts-internal`/`DEVELOPMENT` (Addendum 033A), capabilities preserved
  (`evidence.metadata.write`, `verification.submit`, `compliance.read`, `telemetry.write`); kill switch
  engaged.
- Staging isolation preserved; R2 variables production-only (scoped R2 validation 4/4 previously).
- Authorization, tenant isolation, evidence integrity, audit attribution covered by the existing CI
  suite (green on `55b482e`).

**Remaining prep (owner-gated §12.3):** governed Compliance Core **service identity + product contract**
via the existing provisioning mechanism (do not create a duplicate identity); confirm which service
provisioning changes remain owner-gated. **Cannabis dev candidate verification with Chat 2** (H-029-04)
is pending — scheduled once the Core service contract exists.

---

## 6. C1-P0-06 — REGIVANTA Phase 1

**System / chat:** REGIVANTA — Chat 1.
**Repo / branch / PR:** `thefsts/regivanta`, `fix/batch009-addendum016-convex-module-names`,
PR **#63** (`06edf02`). Dev `vivid-pony-158`; prod `perfect-ferret-465` (never deployed).

**B6 (dev/preview Clerk binding) — status:**

- **Dev Convex (correct):** `CLERK_JWT_ISSUER_DOMAIN=https://vast-bluejay-5262.clerk.accounts.dev`
  (expected dev issuer), `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_…` for `vast-bluejay-5262`,
  `ASSURANCE_SYNTHETIC_TEST_MODE=true`, `FSTS_ALLOWED_EMAIL_DOMAINS`/`FSTS_REQUIRE_VERIFIED_EMAIL` set.
- **Vercel `regivanta-system` (residual B6):** a single `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` is scoped to
  `['production','preview']` together — **no isolated dev/preview binding**; the preview environment
  shares the production-scoped publishable key. Resolution: split a **preview-only** override bound to
  the dev instance (`vast-bluejay-5262`) using the already-supplied dev credentials from authorized
  secret storage; leave production untouched. This is a dev-config correction, not a production change.
- Production issuer/settings preserved; Phase 1 functionality preserved; no Phase 2 started.
- Authorization/tenant isolation/evidence/audit covered by CI (green on `06edf02`).

**Remaining prep (owner-gated §12.3):** Core service identity + product contract; Cannabis assessment
with Chat 2 (H-029-04).

---

## 7. C1-P0-07 — Assurance Bridge

**System / chat:** QUALIVANTA ↔ REGIVANTA Assurance Bridge — Chat 1.
**Existing bridge reused** (no second bridge invented): 4 ingress surfaces, reconciled manifest digest
preserved. Deterministic tests cover tenant isolation, independent service identity, evidence
integrity, authorization, idempotency, replay rejection, audit attribution, failure handling.

**QLV-01 first controlled live synthetic dev exchange:** **prepared, owner-gated (§12.6).** Not executed.

---

## 8. C1-P0-08 — Shared providers

**Cloudflare:** temp token `FSTS-Ninja-Cloudflare-Temp` **valid** — account-scoped verify HTTP 200,
`status: active`, `expires_on: 2027-02-01T05:59:59Z` (~30 days). Lists R2 buckets
`fsts-qualivanta-production`, `fsts-regivanta-production`. Not regenerated.

**R2 scoped credentials:** QUALIVANTA and REGIVANTA each retain an independent scoped R2 credential set
(`r2_products.env`: `QUALIVANTA_R2_*`, `REGIVANTA_R2_*`). R2 S3 credentials do not verify at the CF API
(401 expected). **Inconsistency to reconcile:** whether **both** scoped credential sets are in actual
production use; remaining shared-key consumers of `CF_API_TOKEN`/`CF_R2_ACCESS_KEY_ID` to be
identified; cutover + verification evidence prepared. **No shared credential revoked, no production
binding changed (owner-gated §12.7).**

**Sentry:** org/projects read works (HTTP 200, org `full-stack-tech-solutions`), but **issues read is
still HTTP 403** ("You do not have permission to perform this action"). Existing token lacks issue/event
read scope. **Minimum additional permission requested:** Sentry token scope `event:read` (issues read)
on the `full-stack-tech-solutions` org. **Sentry QA is NOT clean / not verifiable** — reported as such.

**UptimeRobot:** 4 monitors preserved and **all up** (`status: 2`): QUALIVANTA System, QUALIVANTA
Website, REGIVANTA System, REGIVANTA Website. Free capacity available; no new monitors created.

**GitHub / Vercel / Convex / Clerk:** existing resources reused; only confirmed dev config errors
corrected; no upgrades, no unnecessary rotation.

---

## 9. C1-P0-09 — Authoritative registry + Chat 2 handoff

Chat 2's Addendum 029 delivery (`thefsts/fsts-ai-hub` @ `962e2d7`) and handoff H-029-01…H-029-07 are
incorporated into the authoritative registry (§2.7) and corrected here:

- **Cannabis standalone integration** `thefsts/arma-cannabis-security-logistics` @ `4030831`
  (`integrate/cannabis-phase2-standalone`), dev `gregarious-seahorse-139`, Clerk dev `firm-muskox-5407`.
- **Cannabis declared/missing statuses (confirmed):** to API Hub `declared`; to Compliance Core
  `declared`; to AI Hub `missing-software-functionality`; to QUALIVANTA `missing-software-functionality`;
  to REGIVANTA `missing-software-functionality`; `cannabis-to-lawshield` `owner-approval-required`
  (preserved). Only `declared` is true — no connection is applied/verified/operational.
- **ARMA authorization repair candidate** `thefsts/thefsts-arma-system-360-platform` @ `7a244c4`
  (`security/p0-01-arma-authz-repair-dec2026`).
- **OPERON** `thefsts/operon-crm` @ `6e29b3f`; dev Clerk JWT template `convex`
  (`jtmp_3OJEgcd7Hw0WBe6W7A6fKPVvnjh`, aud `convex`, 60s, RS256) on `possible-tadpole-35`.
- **Ephemeral verification keys:** 6 dev deploy keys created and **deleted** (HTTP 200); preexisting
  keys `operoncrm`, `operon-gha-dev-2026-12-29` untouched. Closed.
- **Synthetic dev artifacts:** OPERON dev Clerk users `user_3OJEg7V1ojy0sHNVf4h4TqiPEzI` /
  `user_3OJEsZp1DCzgNyCVhSHR2UYBZmk` (inactive); OPERON dev orgs/clients/audit rows; ARMA dev user
  `user_3I5lupLHpHpRoRAzHrY0Syun…`; Cannabis dev synthetic rows. Informational.
- **Corrected Convex production inventory:** `precious-impala-394` (Core prod, never deployed) recorded.
- **Owner-approved tenant mappings:** QUALIVANTA/REGIVANTA → `fsts-internal` (dev).
- **Backup states:** §2. **Provider/activation states:** §8; all kill switches engaged; outbound and
  paid execution disabled.
- **Corrections:** bootstrap conflict resolved (C1-P0-01); stale "no memberships / not bootstrapped"
  statements removed; unsupported integration-readiness claims downgraded to `declared`/`missing`.

---

## 10. C1-P0-10 — Centralized integration architecture handoff

Delivered as `docs/operations/BATCH-011-INTEGRATION-ARCHITECTURE-HANDOFF.md`. Summary: **5 of 6 Chat 2
products have no hub adapter** (ARMA 360, OPERON, PATCHES, TAYA, SERVEXA); Cannabis has declared
API Hub + Compliance Core contract surfaces only; **no product has an AI Hub surface**. No requirement
to connect every product to every hub. Where software is genuinely missing, one minimal
integration-only scope is proposed (§12.2 / handoff doc) for owner approval.

---

## 11. Readiness classification (separate, evidence-based)

| Dimension                 | Status                                                                                                                                                                                                                                                       |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Standalone dev config** | Core ~95%, API Hub ~88%, AI Hub ~88%, QUALIVANTA ~88%, REGIVANTA ~85%, Assurance Bridge ~85%. Dev auth works (Core Clerk issuer; QUALIVANTA `premium-alien-8453`; REGIVANTA `vast-bluejay-5262`), env isolation verified, backups addressed.                 |
| **Integration readiness** | **Low.** No deployed hub ingress (API Hub `/v1/validate` 404). Cannabis→API Hub/Core `declared` only; 5/6 products no adapter; no AI Hub surface. No live cross-system exchange.                                                                             |
| **Production readiness**  | **0%.** No production deployment activated (Core `precious-impala-394`, QUALIVANTA `helpful-woodpecker-132`, REGIVANTA `perfect-ferret-465` never deployed). ARMA production targets still bind a `pk_test_` Clerk key (Chat 2 defect, owner dashboard fix). |

---

## 12. Consolidated owner approval package (ONE)

Nothing below has been executed. Each item lists the exact decision required.

### 12.1 Backup rotations — 9 capped FSTS deployments

Retire the older archive, retain the newer, then request a fresh storage-included backup:

| Deployment                | System                         | Retire (older)                     | Retain (newer)                     |
| ------------------------- | ------------------------------ | ---------------------------------- | ---------------------------------- |
| `clean-marlin-94`         | TAYA dev                       | `gg28tqpdsrg4yf9cn5gp0p88fd8n1kec` | `gg25n4xs7s4awmzwsapdphbb7n8n146n` |
| `combative-peacock-959`   | PATCHES dev                    | `gg2873q24jb391pye77ht3z3zh8n1e98` | `gg23252zbe83qp4p9xjdtn23618n3e9d` |
| `helpful-woodpecker-132`  | QUALIVANTA prod                | `gg23wdbmwyj9041p4a64pnw44s8n0tyd` | `gg2ar1f2cb8abzbgqnae7vvgbs8n3cmm` |
| `merry-mockingbird-631`   | API Hub dev                    | `gg20xyy2p9050pkp0s9drrwrb98n13y6` | `gg2epej0nzfk6s6w5b9x0w6cks8n0dkf` |
| `nautical-buffalo-821`    | OPERON dev                     | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | `gg21n8pyje0dq0bedbcmm9v4j58n0jc9` |
| `standing-dotterel-776`   | AI Hub dev                     | `gg2b8d2kxm1vzfqennqgbpytts8n0tt0` | `gg22cvwzr5rhqbgbs8x4d37fy98n06jt` |
| `striped-lemur-561`       | ARMA 360 dev                   | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | `gg2drrg0xfbhtr3djsf6nnqh1d8n2h55` |
| `wooden-eel-922`          | SERVEXA dev                    | `gg2aqpc4q46008hvq1bresrb4n8n1032` | `gg2ejbcsz0wwb6qfxa1455dqms8n3y2q` |
| `gregarious-seahorse-139` | ARMA Cannabis dev (standalone) | `gg23pgwyt5dbka7f0hw4t5pwfd8n1xg3` | `gg22rt5pvrsmvkbr616nr6bapn8n09w4` |

Reason: each is at the 2-backup cap; retire the older pre-change point to free a slot for a fresh
storage-included backup after recent ARMA/Cannabis/API Hub changes.

### 12.2 Missing integration-only software scope (ONE minimal scope)

1. API Hub: commit `convex/auth.config.ts` (approved issuer) + authenticated admin HTTP action
   (JWT-verified actor attribution, global-admin authorization) + deployable `/v1/validate` ingress.
2. Product hub adapters where genuinely missing (5/6 Chat 2 products; Cannabis AI Hub surface).

### 12.3 QUALIVANTA / REGIVANTA service provisioning

Governed Compliance Core service identity + product contract via the existing provisioning mechanism
(no duplicate identity). Confirm which provisioning changes remain owner-gated.

### 12.4 Controlled dev kill-switch releases

QUALIVANTA, REGIVANTA, and the two API Hub product kill switches (all currently `engaged: true`).

### 12.5 AI Hub outbound activation

`API_HUB_OUTBOUND_DELIVERY_ENABLED=false → true` (only after §12.2 ingress exists). Keep paid execution
disabled and providers fail-closed.

### 12.6 Assurance Bridge live testing

First controlled live synthetic dev exchange under QLV-01.

### 12.7 R2 credential retirement

Shared-key cutover to independent scoped R2 credentials; revoke shared credential only after cutover
evidence. Reconcile whether both scoped sets are in production use.

### 12.8 Candidate PR disposition (no merge without approval)

Core #53 (`a5df9ef`), API Hub #24 (`00c0469`) / #25 (`d22eda9`), AI Hub #50 (`8a2f3d3`),
QUALIVANTA #101 (`55b482e`), REGIVANTA #63 (`06edf02`).

### 12.9 Production preparation requirements

Deploy production Convex deployments (currently never deployed); fix ARMA production `pk_test_` Clerk
binding (owner dashboard); production Clerk keys; production activation plan.

---

## 13. Outstanding blockers, new development, owner decisions, estimate

- **Blockers:** API Hub deployable ingress + verified-identity actor attribution; Sentry issues read
  scope (`event:read`); Vercel preview Clerk isolation (REGIVANTA B6); Core service identity/contract
  for QUALIVANTA/REGIVANTA; QLV-01; production deployments.
- **New development required:** §12.2 only (minimal integration-only scope).
- **Owner-only decisions:** §12.1–§12.9.
- **Estimated remaining engineering:** API Hub ingress + actor attribution ≈ 1–2 days; product hub
  adapters (5 products) ≈ 2–4 days each; Core service contracts for QUALIVANTA/REGIVANTA ≈ 1 day;
  production preparation ≈ 2–3 days.
- **Development restart recommendation:** **Proceed** — standalone development configuration is
  complete where evidence supports it. Resume product development on dev; hold all §12 gated items
  until owner approval. Do **not** claim integration or production readiness.

---

## 14. Standing restrictions honored

No duplicate audits/implementation; no unauthorized merges; no production activation; no new spending
or paid upgrades; no unauthorized backup deletion (only the owner-authorized `gg225xf…` rotation);
no destructive DB actions; no live DB restore; no Stripe changes; no partner infrastructure changes;
no kill-switch release; no paid AI execution; no unrelated product development; Universal
Communication Engine not started.
