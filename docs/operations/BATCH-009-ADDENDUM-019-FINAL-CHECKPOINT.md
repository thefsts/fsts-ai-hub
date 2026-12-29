# Batch 009 Addendum 019 — P0 Secure Foundational Activation and Backup Consolidation — Final Checkpoint

**Directive:** FSTS MASTER CONFIGURATION PM — CHAT 1 — Batch 009 Addendum 019
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Date:** 2026-12-29
**Authorization:** FSTS Owner Authorization — P0 Foundational Development (development-only; no new spending; no production activation; no destructive DB actions; no unauthorized PR merges; no Stripe writes).

---

## 1. Executive summary

Addendum 019 corrected the Compliance Core authorization design (P1), implemented the API Hub governed Compliance Core transport adapter (P2), reconciled the AI Hub into one coherent development candidate (P3), preserved the QUALIVANTA/REGIVANTA dev deployments (P4), consolidated portfolio-wide Convex backups (P5), corrected the disaster recovery runbook (P6), and consolidated the owner approval package (P7).

**Blocking dependency:** the hub identity-issuer decision (ADR-0005). Compliance Core's `convex/auth.config.ts` ships `providers: []` (fail-closed), so no caller can authenticate until an approved issuer is configured. This blocks `bootstrap:initialize`, the authenticated API Hub end-to-end tests, and dev service-identity provisioning. It is an owner decision, not a defect.

---

## 2. P1 — Compliance Core authorization correction

**Branch:** `fix/batch009-addendum018-tenant-bootstrap-authorization` (PR #52 — **not merged**)
**Commits:** `08a114d`, `f4dad6b`, `10cb6a7` (all `thefsts <amorebey@gmail.com>`)
**Deployment:** `dusty-kookabura-339` (dev), deployed and verified live.

- Every authorization decision derives from the cryptographically verified caller (`ctx.auth.getUserIdentity()` → `tokenIdentifier` → `principals.by_tokenIdentifier`). Caller-supplied `actorPrincipalId` is no longer trusted anywhere (`grep -rn "args.actorPrincipalId" convex/` → nothing).
- `requirePlatformOwner(ctx)` takes no principal argument; it resolves and independently verifies the platform owner.
- Audit attribution (actor, `grantedBy`, admin ledger, request digest) derived from the verified identity across all 22 modules.
- `convex/api.ts` `govern()` and `adminControlCenter.performAdminAction` authorize the verified caller.
- `setTenantStatus` authorizes **before** the tenant lookup (tenant-existence oracle closed).
- `auth.config.ts` ships `providers: []` — fail-closed, no placeholder issuer, no unapproved IdP.
- Synthetic probe tenant reconciled non-destructively: `classification: SYNTHETIC_PROBE`, `status: SUSPENDED`, audit preserved.

**Security test evidence:**
- `tests/phase10-caller-identity.test.mjs` — 27 tests: structural (no `args.actorPrincipalId`; no `principalId: args/envelope/input` in any guard), live-guard tests (unauthenticated denial, unbound identity, inactive principal, impersonation via supplied principalId, real owner authorized + attributed, cross-tenant denial).
- Full suite: **1355/1355 pass**; `validate.mjs` ALL CHECKS PASSED (206 OK); `typecheck.mjs` exit 0.
- Live probes on `dusty-kookabura-339`: `tenants:createTenant` (unauth) → `caller is not authenticated`; with `actorPrincipalId` → extra-field rejection; `tenants:setTenantStatus` → `caller is not authenticated` (existing and non-existent); `bootstrap:initialize` → `caller is not authenticated`; `identities:assignRole` with `actorPrincipalId` → `caller is not authenticated`; `api:invokeRuntimeOperation` → `{ok:false, error:{code:"UNAUTHORIZED", message:"UNAUTHENTICATED"}}`.

---

## 3. P2 — API Hub development integration

**Branch:** `feat/batch009-addendum019-compliance-core-transport` (PR #24 — **not merged**), commit `85484d8`.

- **Transport adapter implemented:** `packages/compliance-core-client/src/transport.ts` — `createComplianceCoreTransport`, `assertTransportConfig`, `boundedCoreError`, `classifyCoreErrorBody`; re-exported from the package index.
- Fail-closed before any network call: unresolved credential, bad signature, environment mismatch, non-JSON payload. Never re-signs, rewrites or widens a governed envelope. Bounded error classification; retryable set `UNAVAILABLE/RATE_LIMITED/TIMEOUT/TRANSPORT_ERROR`. `health()` fails closed to `UNAVAILABLE`.
- **17 `node --test` cases pass** (config validation, fail-closed ordering, signed forward, error mapping, health, boundary invariants).
- **BLOCKED:** dev service-identity provisioning and authenticated end-to-end tests (authz, replay, rate limit, idempotency, audit) require an authenticated caller → blocked on the identity-issuer decision.

---

## 4. P3 — AI Hub runtime reconciliation

**Branch:** `integration/batch009-addendum019-ai-hub-reconciliation` (PR #50 — **draft, not merged**).

- Merged into the Phase 2 integration candidate (PR #9): `phase2/chat4-hub-integrations` (PR #6), `phase2/chat3-cost-contract-27ac904`, `phase2/chat5-qa-regulatory`, `phase2/chat2-candidate-gate-coverage`.
- Conflict resolution: kept the candidate's Chat 3 cost-enforcement additions in `provider-execution.ts`; kept candidate docs.
- Superseded: PR #23 / `phase2/chat3-dispatch-gate-convex-1acd11c` — the per-attempt dispatch gate is already in the candidate.
- **Test evidence: 666 tests pass** (model-gateway 94, integration-gateway 57, contracts 120, convex 206, qa-certification 52, regulatory-handoff 53, agent-runtime 8, approval-engine 10, audit-service 4, cost-optimization 44, memory-service 8, orchestration 5, policy-engine 5).
- Paid provider execution remains **disabled** (synthetic/mock only; no live inference, no credentials).
- Dev config repairs: rebuilt stale `@fsts/*` dists and restored missing workspace symlinks (local artifacts, gitignored).

---

## 5. P4 — QUALIVANTA / REGIVANTA

- Repaired dev deployments preserved and live: `optimistic-caiman-593` (QUALIVANTA), `vivid-pony-158` (REGIVANTA).
- Assurance Bridge V1 manifest formula already reconciled in code (`computeEvidenceManifestHash`, pinned digest `2ba3056e…`).
- **BLOCKED:** authenticated QA/assurance tests and R2 isolation require owner-provided scoped R2 credentials (`fsts-qualivanta-production-rw`, `fsts-regivanta-production-rw`).
- **BLOCKED:** production candidates (PR #101 / #63) prepared; no activation without owner authorization.

---

## 6. P5 — Portfolio-wide Convex backups

Report: `BATCH-009-ADDENDUM-019-P5-PORTFOLIO-BACKUPS.md` (commit `cdc3eae`).

- 6 systems / 10 deployments inventoried and backed up (all had 0 backups, no schedule): ARMA System 360 (prod), OPERON CRM (dev+prod), TAYA (dev+prod), SERVEXA (dev+prod), PATCHES DEFENCE (dev+prod), ARMA Cannabis System (prod). All complete, `includeStorage: true`, expiring **2027-01-05**.
- Integrity verified: TAYA dev ZIP, 143 entries, `_storage/` present, SHA-256 recorded.
- Law Shield excluded (partner system — needs partner authorization).
- Renewal procedure before 2027-01-05 documented; Convex plan comparison prepared (Professional $25/dev/month enables daily backups; **no upgrade without approval**).

---

## 7. P6 — Disaster recovery corrections

Commit `45dd05f` in `docs/operations/DISASTER-RECOVERY-RUNBOOKS.md`.

- API Hub source repo corrected to **`thefsts/arma-api-hub`**.
- Added single-use bootstrap-token rule (never re-enable a consumed token during recovery).
- Added Section 7 per-system verification matrix (source repo, dev/prod deployment, schema revision source, credential reference, recovery destination).
- No restore executed (no authorized isolated target); rules documented.

---

## 8. P7 — Owner approval package

`BATCH-009-ADDENDUM-019-OWNER-APPROVAL-PACKAGE.md` — 10 decisions with exact effect, cost, risk and rollback.

---

## 9. Unresolved blockers

1. **Hub identity issuer (ADR-0005)** — blocks Compliance Core bootstrap, P2 authenticated tests, dev service identities.
2. **Scoped R2 credentials** — blocks P4 R2 isolation + authenticated QA tests.
3. **Production authorization** — blocks QUALIVANTA/REGIVANTA production deployment and all production activation.
4. **Convex Professional upgrade** — blocks scheduled backups.
5. **Isolated restore target** — blocks DR restore testing.

---

## 10. Exact owner tasks

1. Approve a hub identity issuer (set `FSTS_AUTH_ISSUER_DOMAIN` + `ARMA_TRUSTED_ISSUER`).
2. Approve or decline the Convex Professional upgrade ($25/dev/month).
3. Approve encrypted archival storage (R2 archival buckets).
4. Authorize Law Shield backup (partner system).
5. Provide scoped R2 credentials for QUALIVANTA/REGIVANTA.
6. Authorize QUALIVANTA/REGIVANTA production deployment.
7. Approve candidate merges (AI Hub #50, QUALIVANTA #101, REGIVANTA #63, Compliance Core #52).
8. Close superseded AI Hub dispatch-gate branches (PR #23).
9. Authorize an isolated restore test.
10. Confirm the Convex team seat count / current spend in the dashboard.

---

## 11. Readiness verdicts

| System | Readiness | Verdict |
|---|---|---|
| FSTS Compliance Core (dev) | Authorization corrected, deployed, verified | **Ready for review** (PR #52); bootstrap blocked on issuer |
| FSTS API Hub (dev) | Transport adapter implemented, 17 tests pass | **Partially ready**; authenticated integration blocked on issuer |
| FSTS AI Hub (dev) | Reconciled candidate, 666 tests pass | **Ready for review** (PR #50, draft) |
| QUALIVANTA (dev) | Preserved; provider config verified | **Blocked** on R2 credentials + prod authorization |
| REGIVANTA (dev) | Preserved; bridge formula reconciled | **Blocked** on R2 credentials + prod authorization |
| Portfolio backups | 10/10 baseline backups complete | **Ready**; renewal before 2027-01-05; schedule needs plan upgrade |

---

## 12. Commit / PR index

| Item | Repo | Ref | Status |
|---|---|---|---|
| P1 authorization correction | FSTS-COMPLIANCE-CORE | PR #52 (`08a114d`, `f4dad6b`, `10cb6a7`) | Open, not merged |
| P2 transport adapter | arma-api-hub | PR #24 (`85484d8`) | Open, not merged |
| P3 AI Hub reconciliation | fsts-ai-hub | PR #50 (`50f9f45`) | Draft, not merged |
| P5 portfolio backups | fsts-ai-hub | `cdc3eae` | Pushed |
| P6 DR runbook | fsts-ai-hub | `45dd05f` | Pushed |
| P7 owner package | fsts-ai-hub | this commit | Pushed |

All commits authored `thefsts <amorebey@gmail.com>`.
