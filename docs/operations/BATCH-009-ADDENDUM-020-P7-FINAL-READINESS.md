# Batch 009 Addendum 020 — P7: Final Core System Readiness

**Date:** 2026-12-29 (status snapshot ~20:15 UTC)
**Owner lane:** Chat 1 (FSTS Master Configuration PM)
**Systems in scope:** FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA
**Standing restrictions honoured:** no new spending or paid upgrades (deferred to February 2027), no production activation, no unauthorized PR merges, no destructive database operations, no Stripe writes, no Resend changes, general product development remains paused.

---

## 1. Executive verdict

| System               | Configuration | Software                                     | Production    | One-line verdict                                                                           |
| -------------------- | ------------- | -------------------------------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| FSTS Compliance Core | 83 %          | Green (1364 tests, CI success)               | **Not ready** | Security correction complete and deployed to dev; blocked on an approved identity provider |
| FSTS API Hub         | 72 %          | Green (33 tests, CI now passing)             | **Not ready** | Transport corrected; blocked on service identities and an approved identity provider       |
| FSTS AI Hub          | 78 %          | Green (955 tests, typecheck clean)           | **Not ready** | Candidate complete with shared config wired; paid execution disabled; blocked on IdP       |
| QUALIVANTA           | 65 %          | **Red** (4 failing provider-lifecycle tests) | **Not ready** | Dev + prod deployments live, but CI red and the shared R2 credential crosses products      |
| REGIVANTA            | 70 %          | Amber (32 R2 tests pass, no CI on PR branch) | **Not ready** | Deployments live and R2 tests green; same shared-credential blocker                        |

**No system is production-ready.** Three of five have no production deployment at all. Two have production deployments that are not activatable (CI red, credential isolation incomplete, owner activation withheld).

---

## 2. How the configuration percentage is computed

The percentage is a **configuration-artifact completion score**, not a software-quality or readiness score. It is the fraction of a fixed 10-item configuration checklist that is verified complete for that system. Each item is scored pass = 1, partial = 0.5, fail = 0; items that do not apply are removed from the denominator. The checklist and per-system scoring are in §3 so the number is auditable.

| #   | Configuration item                             | Pass criterion                                                 |
| --- | ---------------------------------------------- | -------------------------------------------------------------- |
| C1  | Repository accessible, commit identity correct | Repo readable; commits authored `thefsts <amorebey@gmail.com>` |
| C2  | CI verification green on the active branch     | Latest workflow run on the PR branch succeeded                 |
| C3  | Convex development deployment live             | `GET https://<dep>.convex.cloud/version` → 200                 |
| C4  | Convex production deployment present           | Prod deployment exists (N/A where the system has none)         |
| C5  | Backup baseline complete                       | ≥1 backup `state: complete`, `includeStorage: true`            |
| C6  | Backup integrity verified                      | Archive downloaded and CRC-checked (or logically restored)     |
| C7  | Identity provider configured and approved      | Approved issuer under ADR-0005                                 |
| C8  | Shared config package wired and validated      | `@fsts/config` (or equivalent validated config) in the runtime |
| C9  | Environment scoping verified                   | No dev/preview binding to production storage or secrets        |
| C10 | Per-system credential isolation                | No shared credential reaching more than one product            |

---

## 3. Configuration checklist scoring

Legend: ✅ pass · ◐ partial · ❌ fail · — N/A (excluded from denominator)

| Item                          | Compliance Core    | API Hub            | AI Hub           | QUALIVANTA          | REGIVANTA         |
| ----------------------------- | ------------------ | ------------------ | ---------------- | ------------------- | ----------------- |
| C1 Repository / identity      | ✅                 | ✅                 | ✅               | ✅                  | ✅                |
| C2 CI green                   | ✅                 | ✅                 | ◐                | ❌                  | ◐                 |
| C3 Convex dev live            | ✅                 | ✅                 | ✅               | ✅                  | ✅                |
| C4 Convex prod present        | —                  | —                  | —                | ✅                  | ✅                |
| C5 Backup baseline            | ✅                 | ✅                 | ✅               | ✅                  | ✅                |
| C6 Backup integrity verified  | ✅                 | ◐                  | ✅               | ◐                   | ◐                 |
| C7 Identity provider approved | ❌                 | ❌                 | ❌               | ◐                   | ◐                 |
| C8 Shared config wired        | ◐                  | ◐                  | ✅               | ◐                   | ◐                 |
| C9 Environment scoping        | ✅                 | ✅                 | ✅               | ✅                  | ✅                |
| C10 Credential isolation      | ✅                 | ◐                  | ◐                | ❌                  | ❌                |
| **Score**                     | **7.5 / 9 = 83 %** | **6.5 / 9 = 72 %** | **7 / 9 = 78 %** | **6.5 / 10 = 65 %** | **7 / 10 = 70 %** |

Notes on the partials and fails:

- **C2** — API Hub's CI was failing on Prettier and then on TypeScript errors; both were fixed this addendum and the check now **passes** (run 52604365195). AI Hub's CI only triggers on PRs to `main`; PR #50 targets `phase2/integration-candidate`, so no checks run on the candidate branch (local typecheck and 955 tests pass). QUALIVANTA's CI fails 4 provider-lifecycle tests (§7). REGIVANTA has no CI run on the PR #63 branch.
- **C6** — Compliance Core and AI Hub archives were downloaded and CRC-verified (and logically restored). API Hub, QUALIVANTA and REGIVANTA backups are `complete` but their archives have not been downloaded and CRC-checked.
- **C7** — ADR-0005 approves no human identity provider for the hub control plane. QUALIVANTA and REGIVANTA use Clerk for their own product users, which is not an approved hub IdP.
- **C8** — `@fsts/config` is wired into the AI Hub Convex runtime only. The other systems use their own validated config.
- **C10** — the shared Cloudflare R2 credential can list **both** product buckets (confirmed by probe); API Hub and AI Hub service-identity/provider secrets are not provisioned.

---

## 4. FSTS Compliance Core

**Repository:** `thefsts/FSTS-COMPLIANCE-CORE` · **Branch:** `fix/batch009-addendum018-tenant-bootstrap-authorization` · **PR #52** (OPEN, MERGEABLE, base `main`) · **Head:** `06d2ffb` · **Dev deployment:** `dusty-kookabura-339` (project 3046274) · **Prod:** none.

**Actual corrections this addendum (P1, complete).** Bootstrap is bound to a specifically approved verified identity in addition to the single-use token and rejects every other authenticated identity; the synthetic probe reconciliation function is secured; bootstrap cannot be replayed after recovery; `auth.config.ts` ships fail-closed (`providers: []`) and was reconciled against the proposed issuer; the suspended synthetic probe tenant and its audit evidence are preserved; security, impersonation, replay and cross-tenant tests were re-run. A dedicated FSTS Core Clerk IdP configuration was prepared under ADR-0005 (commit `6c94431`).

**Verified results.** 1364 tests pass; `scripts/validate.mjs` and `scripts/typecheck.mjs` clean; CI `Compliance Core Quality` **success** on the PR branch. Live on `dusty-kookabura-339`: `/version` 200; unauthenticated mutation rejected; impersonation rejected; bootstrap fail-closed. Backup `gg225xf05g8ft5yq0tx2bfneq98n0mj9` complete (40,719 B, 20:07:43Z, expires 2027-01-05), CRC-verified and logically restored; the restored tenant is `SUSPENDED` with `classification: SYNTHETIC_PROBE` and both audit events.

**Errors.** GitHub: none on the PR branch (CI success). Vercel: N/A (no project). Convex: none (`/version` 200; no deployment errors observed).

**Authentication readiness.** Fail-closed; **no approved issuer**, so platform-owner bootstrap cannot run. This is the single blocker.

**Authenticated live integration readiness.** Not ready — no verified caller identity can be provisioned until an IdP is approved.

**Backup status.** 2 backups present; latest complete and integrity-verified; renewal due before 2027-01-04.

---

## 5. FSTS API Hub

**Repository:** `thefsts/arma-api-hub` · **Branch:** `feat/batch009-addendum019-compliance-core-transport` · **PR #24** (OPEN, MERGEABLE, base `main`) · **Head:** `b94fcc1` · **Dev deployment:** `merry-mockingbird-631` (project 3046278) · **Prod:** none.

**Actual corrections this addendum (P2, complete).** The transport now treats a Convex success containing a Compliance Core business-level rejection as a rejection; maps the real Core envelope with bounded error classification; binds destination deployment/environment and the service identity; verifies the payload hash before transmission; validates redirects and destinations; handles malformed/unexpected responses and the real Core health response; covers replay, idempotency and retry; uses real Core response-contract fixtures. The governed Convex invocation path is preserved (no duplicate gateway, no auth bypass). A gated live-development integration harness is prepared (skipped until service identities exist).

**Additional correction this addendum (P7).** The PR's `Verify` CI check was failing. Two real defects were fixed: Prettier formatting on 3 files (`0446ae4`) and TypeScript errors in `compliance-core-client` — `TS5097` (`.ts` import extensions, fixed with `allowImportingTsExtensions` + `rewriteRelativeImportExtensions`), `TS4111` (index-signature access) and `TS2345` (possibly-undefined match group) (`8e8221c`, `b94fcc1`). **CI now passes** (run 52604365195, 52 s).

**Verified results.** 33/33 transport tests pass; `prettier --check .` clean; CI green; `/version` 200 on `merry-mockingbird-631`. Backup `gg20xyy2p9050pkp0s9drrwrb98n13y6` complete (19,441 B, expires 2027-01-05).

**Errors.** GitHub: **resolved** (CI now passing). Vercel: N/A. Convex: none.

**Authentication readiness.** `ARMA_TRUSTED_ISSUER` is unset; no approved IdP; service identities cannot be created without an authenticated caller.

**Authenticated live integration readiness.** Not ready — blocked on the same IdP decision and on provisioning development service identities.

**Backup status.** 1 backup, complete; archive not yet CRC-verified; renewal due before 2027-01-04.

---

## 6. FSTS AI Hub

**Repository:** `thefsts/fsts-ai-hub` · **Branch:** `integration/batch009-addendum019-ai-hub-reconciliation` · **PR #50** (OPEN, MERGEABLE, base `phase2/integration-candidate`) · **Head:** `bfa04c8` · **Dev deployment:** `standing-dotterel-776` (project 3045957) · **Prod:** none.

**Actual corrections this addendum (P3, complete).** The 666-test figure from Addendum 019 was reconciled against the earlier 466/34 counts — no suites were lost; the candidate is 955 tests across 65 files (13 core suites plus 16 `packages/connectors` suites). The shared `@fsts/config` package was wired into the Convex runtime with a fail-closed paid-execution guard: `MODEL_GATEWAY_PAID_EXECUTION_ENABLED` defaults to `false`, and provider execution returns `blocked / live_providers_disabled` unless paid execution is explicitly enabled and at least one provider is approved. 11 new Convex tests and 3 new config tests were added.

**Verified results.** `packages/config` 16 tests pass; Convex suite 217 tests pass (was 206); `tsc --noEmit` clean; deployed to `standing-dotterel-776`; `GET /v1/health` returns `{"status":"ok","service":"fsts-ai-hub","architecture":"headless-convex"}`; `runtimeConfig:summary` returns `paidModelExecutionEnabled: false`, `approvedProviders: []`, `nodeEnv: "development"`.

**Errors.** GitHub: CI does not run on the candidate branch (workflow triggers on PRs to `main` only); three unrelated `infra/batch-010-*` branches show failing CI at the format-check step. The three Addendum 020 reports were Prettier-formatted this addendum (`bfa04c8`) so the candidate will not fail format-check when it reaches `main`. Vercel: N/A. Convex: none.

**Authentication readiness.** No approved IdP; hub control-plane auth not provisioned.

**Authenticated live integration readiness.** Not ready — blocked on IdP; paid model execution stays disabled; providers are synthetic/mocked.

**Backup status.** 1 backup, complete (4,474 B), CRC-verified and logically restored; renewal due before 2027-01-04.

---

## 7. QUALIVANTA

**Repository:** `thefsts/qualivanta` · **Branch:** `fix/batch009-addendum016-qualivanta-convex-deploy` · **PR #101** (OPEN, MERGEABLE, base `chat5/batch12-staging-candidate`) · **Head:** `f42e285` · **Dev deployment:** `optimistic-caiman-593` (project 2890657) · **Prod deployment:** `helpful-woodpecker-132` · **Vercel:** `qualivanta-system`, `qualivanta-system-staging`, `qualivanta-site`.

**Actual corrections this addendum (P4).** Storage isolation investigated: both R2 buckets exist (`fsts-qualivanta-production`, `fsts-regivanta-production`); the shared `CF_R2_*` credential can list **both** (cross-product access confirmed); the product-scoped token secrets are **not** available in the sandbox and cannot be read back from Cloudflare or Vercel. Vercel bindings verified: R2 variables exist on `qualivanta-system` for the `production` target only, and `qualivanta-system-staging` has none — dev/preview is **not** bound to production storage. `assertR2EnvironmentIsolation` provides a fail-closed code-level guard. Replacement procedure and probe script prepared; the shared key was **not** revoked.

**Verified results.** `/version` 200 on `optimistic-caiman-593` and `helpful-woodpecker-132`. Backups complete on both (dev 27,940 B; prod 906 B; expire 2027-01-05). Vercel latest production deployment `READY` (2026-12-29T17:37:32Z).

**Errors.**

- **GitHub CI: failing.** `Chat 4 QA Capabilities` → job `qa-capabilities` → step `Run provider and orchestration suite`: **948 passed, 4 failed**, all in `tests/providers/provider-lifecycle.spec.ts` ("durable lifecycle evidence is authoritative"). Expected `production_verified` / `connectivity_verified`, received `configured` — durable evidence is not promoting provider state. This is a real software defect, not a credentials problem.
- **Vercel: BLOCKED deployments** on all three projects — `"The deployment was blocked because Vercel couldn't find a Git account for the commit author."` (owner-only fix: link the commit-author identity to a Vercel account).
- **Convex:** none (`/version` 200 on both deployments).

**Authentication readiness.** Clerk is configured for QUALIVANTA's own product users; it is **not** an approved hub control-plane IdP.

**Authenticated live integration readiness.** Not ready — R2 credential isolation incomplete; provider lifecycle promotion broken; no owner activation.

**Backup status.** Dev and prod backups complete; not yet CRC-verified; renewal due before 2027-01-04.

---

## 8. REGIVANTA

**Repository:** `thefsts/regivanta` · **Branch:** `fix/batch009-addendum016-convex-module-names` · **PR #63** (OPEN, MERGEABLE, base `integration/batch-2`) · **Head:** `feffd7d` · **Dev deployment:** `vivid-pony-158` (project 2873550) · **Prod deployment:** `perfect-ferret-465` · **Vercel:** `regivanta-system`, `regivanta-website`.

**Actual corrections this addendum (P4).** Same R2 isolation investigation as QUALIVANTA: shared credential reaches `fsts-regivanta-production` and `fsts-qualivanta-production`; product-scoped token `fsts-regivanta-production-rw` (id `673c6308d1534975864f07c42be5853d`) exists but its secret is unavailable; `regivanta-system` R2 variables are scoped to the `production` target only. R2 storage and SigV4 tests: **32 pass**.

**Verified results.** `/version` 200 on `vivid-pony-158` and `perfect-ferret-465`. Backups complete on both (dev 53,225 B; prod 906 B; expire 2027-01-05). Vercel latest production deployment `READY` (2026-12-29T16:59:27Z). CI workflow passes on `config/ci-workflow`.

**Errors.**

- **GitHub:** no CI run on the PR #63 branch (no checks reported).
- **Vercel: BLOCKED deployments** — same commit-author Git account error as QUALIVANTA.
- **Convex:** none.

**Authentication readiness.** Clerk configured for product users; not an approved hub IdP.

**Authenticated live integration readiness.** Not ready — shared R2 credential; no owner activation.

**Backup status.** Dev and prod backups complete; not yet CRC-verified; renewal due before 2027-01-04.

---

## 9. Owner-only decisions outstanding

1. **Approve an identity provider for the hub control plane (ADR-0005).** Blocks Compliance Core bootstrap, API Hub service identities, and authenticated integration tests for all three hubs. A dedicated FSTS Core Clerk configuration is prepared and priced (Clerk Hobby is free; Pro is $25/mo — deferred to February 2027).
2. **Supply the two product-scoped R2 access key pairs** (`fsts-qualivanta-production-rw`, `fsts-regivanta-production-rw`) or rotate them and supply the new pairs. Blocks R2 isolation replacement.
3. **Fix the Vercel commit-author Git account linkage** (owner account setting) so BLOCKED deployments can build.
4. **Authorize a throwaway Convex deployment** (or an isolated self-hosted target) for a Convex-native restore rehearsal.
5. **Authorize non-production R2 buckets** if environment-level storage isolation is required before February.
6. **Authorize production activation** for QUALIVANTA and REGIVANTA (both have production deployments but are not activatable).
7. **Decide the disposition of PR #50** (base `phase2/integration-candidate`) and whether to merge the five open candidate PRs (#52, #24, #50, #101, #63).
8. **Restore the ARMA Cannabis System Convex source** into `thefsts/arma-cannabis-security-logistics` (repo is empty).
9. **Renew all manual backups before 2027-01-04** (owner or delegated action; all expire 2027-01-05).

---

## 10. Free-plan limitations deferred to February 2027

- **Convex scheduled backups** — `PUT /api/v1/backups/schedule` returns `400 ScheduledBackupsDisabled` on the current plan; manual backups are capped at two per deployment with 7-day retention. Professional is $25/dev/month.
- **Convex archival bucket / extended retention** — not provisioned; no chargeable resource created.
- **Clerk Pro features** — MFA, custom session lifetime, SSO, longer log retention ($25/mo).
- **Vercel branch protection / advanced deployment controls** — 5 branch-protection items unavailable on the current plan.
- **Sentry / UptimeRobot paid tiers** — not upgraded.

---

## 11. Exact remaining tasks before general development can restart

**Blocking (must be resolved first):**

1. Owner approves an identity provider under ADR-0005 (or explicitly authorizes the prepared FSTS Core Clerk configuration).
2. Provision the approved issuer and deploy the matching `auth.config.ts` + `CLERK_JWT_ISSUER_DOMAIN` to the three hub dev deployments.
3. Run the Compliance Core platform-owner bootstrap with the approved verified identity; confirm the bootstrap token is consumed and cannot be replayed.
4. Provision API Hub development service identities with independently scoped credential references; un-skip and run the gated live-development integration harness.
5. Fix the 4 failing QUALIVANTA provider-lifecycle tests so CI is green.
6. Supply the two product-scoped R2 key pairs; run both scope probes; replace the shared runtime credential on the two production Vercel projects; verify; then revoke the shared key.
7. Fix the Vercel commit-author Git account linkage so BLOCKED deployments build.
8. Renew all manual Convex backups before 2027-01-04.
9. Decide PR disposition: #52 (Compliance Core), #24 (API Hub), #50 (AI Hub), #101 (QUALIVANTA), #63 (REGIVANTA).

**Non-blocking (can proceed in parallel):**

10. CRC-verify the API Hub, QUALIVANTA and REGIVANTA backup archives (procedure exists; two archives already verified).
11. Complete the Convex-native restore rehearsal once an isolated target is authorized.
12. Restore the ARMA Cannabis System source into its empty repository.

---

## 12. Addendum 020 correction ledger

| Priority | Correction                                                                                                                       | Commit / evidence                          |
| -------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| P0/P5    | Authoritative Convex inventory from Management API; reversed env labels corrected; ARMA dev baseline backup created              | `6b41fdc`                                  |
| P1       | Compliance Core bootstrap identity binding, probe reconciliation, replay prevention, fail-closed auth config, Clerk IdP proposal | `06d2ffb`, `6c94431`                       |
| P2       | API Hub transport correction with real Core contract fixtures (33/33)                                                            | `0c86f10`                                  |
| P3       | AI Hub test-count reconciliation; `@fsts/config` wired into Convex runtime; paid execution disabled; deployed and live-verified  | `6167ca2`, `b90cf62`                       |
| P4       | R2 isolation findings, probes, replacement procedure, Vercel binding verification                                                | `caeca8b`                                  |
| P6       | Isolated restoration rehearsal; stale-backup finding; fresh backup `gg225xf05…`; DR runbook §8                                   | `4223233`, `aaf2022`                       |
| P7       | API Hub CI fixed (Prettier + TypeScript); Addendum 020 docs Prettier-formatted                                                   | `0446ae4`, `8e8221c`, `b94fcc1`, `bfa04c8` |

---

## 13. Final statement

Configuration work for Addendum 020 is complete for every unblocked task. The five systems are **not** production-ready and general development should not restart until the nine blocking items in §11 are cleared. The two hard blockers are the identity-provider decision (ADR-0005) and the product-scoped R2 credentials; everything else is either an owner account setting, a backup renewal, or a small CI repair.
