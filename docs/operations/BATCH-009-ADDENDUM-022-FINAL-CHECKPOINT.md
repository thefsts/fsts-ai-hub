# Batch 009 — Addendum 022 — Final Checkpoint

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** All approved narrow repairs executed and verified. Two CI gates remain red for
pre-existing reasons that are owner decisions, not defects in the repairs. No production
activation, no merge, no destructive database operation, no new spending.

---

## 1. Approved narrow repairs — what was executed

### 1.1 QUALIVANTA PR #101 — test-clock repair

Branch `fix/batch009-addendum016-qualivanta-convex-deploy`, commit `4f717c1`, pushed to
`thefsts/qualivanta`. PR #101 (base `chat5/batch12-staging-candidate`) is open and mergeable.

`tests/providers/provider-lifecycle.spec.ts` received 63 insertions: `PROVIDER_EVIDENCE_MAX_AGE_MS`
was added to the import, the four failing tests received an explicit
`now: Date.parse("2026-12-22T00:00:00.000Z")`, and three regression tests were appended — an
inclusive boundary at exactly the maximum evidence age (expects `production_verified` and
`authoritative: true`), one millisecond past the boundary (expects `configured`,
`authoritative: false`, `evidenceSource: "durable"` and a detail containing `stale`), and an
injected-clock determinism guard. **Production code was not modified**, no assertion was weakened,
and no provider-verification success was manufactured.

**CI result:** the provider suite now reports **955 passed (25.8 s)**. Before this change the same
step failed with 948 passed and 4 failed. The job advances past the provider step to a later,
unrelated step that fails on a pre-existing environment gap (see §4.1).

### 1.2 AI Hub PR #50 — CI trigger correction

Branch `integration/batch009-addendum019-ai-hub-reconciliation`, commits `41aa657` and `5fea661`.

`41aa657` added `phase2/integration-candidate` to the `pull_request` branches in
`.github/workflows/ci.yml` so the integration candidate receives its full verification workflow;
no deployment or production activation job was added and `permissions` is `contents: read`.
`5fea661` recorded the missing root `@fsts/config` and `@fsts/contracts` workspace dependencies in
`pnpm-lock.yaml` — a lockfile drift that would otherwise fail `pnpm install --frozen-lockfile`.

**CI result:** run `52616712630` on `5fea661` is **SUCCESS**.

### 1.3 REGIVANTA PR #63 — candidate-branch verification

Branch `fix/batch009-addendum016-convex-module-names`, commits `31d2c22` and `d3632ca`. PR #63
(base `integration/batch-2`) is open and mergeable.

`31d2c22` added the reviewed CI workflow to the candidate branch: `pull_request` branches widened
to `["main", "integration/batch-2"]`, the secret-scan allowlist extended for the two documented
fixture patterns, `fetch-depth: 0`, and the reviewed "Git identity enforcement" step from
`docs/CI-WORKFLOW-READY.yml` added. No deployment or production activation job was added.
`d3632ca` is the identity-gate commit.

**CI result:** run `52616537804` on `31d2c22` is **SUCCESS**. Run `52617313691` on `31d2c22`
with the identity gate fails at the gate for pre-existing reasons (see §4.2).

### 1.4 FSTS Core Clerk runbook correction

`docs/operations/BATCH-009-ADDENDUM-021-P0-01-CLERK-CORE-IDENTITY.md` was rewritten as
**Revision 2 — corrected under Batch 009 Addendum 022** and committed as `f790eeb`. It reconciles
the runbook with the actual implementation: `bootstrap:initialize` and its full argument list, the
three Compliance Core environment variables, `ARMA_TRUSTED_ISSUER` on API Hub, the corrected Clerk
JWT template claims (only `aud`, `email` and `fsts_role` — no `iss` or `sub` override), the
preserved governed HMAC machine-service authentication, the decision not to introduce Clerk M2M,
and the requirement to wait for the actual Clerk application issuer and the approved owner
identity before enabling hub authentication.

### 1.5 Addendum 022A — authoritative environment correction

Two new documents were published and the two Addendum 021 documents that still carried the
superseded inventory were marked superseded:

- [`FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`](./FSTS-CONVEX-ENVIRONMENT-REGISTRY.md) — the corrected
  centralized registry (22 projects, 35 deployments, 20 backups, Vercel bindings).
- [`BATCH-009-ADDENDUM-022A-ENVIRONMENT-INVENTORY-CORRECTION.md`](./BATCH-009-ADDENDUM-022A-ENVIRONMENT-INVENTORY-CORRECTION.md)
  — the reconciliation record.
- `BATCH-009-ADDENDUM-021-P0-06-BACKUP-DR.md` §1 and
  `BATCH-009-ADDENDUM-021-P0-08-CHAT2-HANDOFF.md` §2 received supersession notices pointing at
  the registry; their backup identities, expirations and integrity results remain valid.

Committed as `4cd973d`.

### 1.6 Core Identity Architecture Reconciliation

[`BATCH-009-ADDENDUM-022-P0-CORE-IDENTITY-ARCHITECTURE-RECONCILIATION.md`](./BATCH-009-ADDENDUM-022-P0-CORE-IDENTITY-ARCHITECTURE-RECONCILIATION.md)
is the P0 analysis deliverable: the verified authentication architecture of all five foundational
systems, the finding that QUALIVANTA and REGIVANTA can administer and verify the three hubs over
the existing governed service contracts, the finding that FSTS Core Identity is required **only**
for privileged bootstrap, emergency administration and recovery, the ADR-0005 reconciliation, the
verification of owner binding, single-use bootstrap, least-privilege authorization, independent
audit attribution and cross-system isolation, the recommendation, and the exact owner actions that
remain.

---

## 2. Unblocked testing results

All tests that do not require the Clerk identity provider were run.

| System          | Command                               | Result                                             |
| --------------- | ------------------------------------- | -------------------------------------------------- |
| Compliance Core | `node --test tests/*.test.mjs`        | **1364 / 1364 pass**                               |
| Compliance Core | `node scripts/validate.mjs`           | pass                                               |
| Compliance Core | `node scripts/typecheck.mjs`          | pass                                               |
| API Hub         | `node --test tests/integration/*.mjs` | **33 pass, 2 skipped, 0 fail**                     |
| AI Hub          | convex vitest                         | **217 / 217 pass (19 files)**                      |
| AI Hub          | all 27 packages                       | **all pass**                                       |
| QUALIVANTA      | provider-lifecycle spec               | **48 / 48 pass**                                   |
| REGIVANTA       | `node --test tests/*.test.ts`         | **5205 pass / 4 fail** after dependency resolution |

### 2.1 REGIVANTA dependency blocker resolved

The initial REGIVANTA run reported 5052 pass and 17 fail. Every one of those failures was a
dependency blocker, not a defect: `node_modules` was empty in the checkout, so the Convex test
loader could not import `typescript`, the version-safety test could not read
`convex/package.json`, and the Next.js config tests could not import `@sentry/nextjs`. Symlinking
the existing `typescript` and `convex` packages from the AI Hub monorepo (no new download, no
spending, gitignored path) reduced the suite to **5205 pass / 4 fail**.

The four remaining failures are all pre-existing or environmental:

1. `generated Convex artifacts are separated from maintained source` — expects a `convex/_generated`
   directory, which is generated at build time and not committed.
2. `the effective Next.js config disables X-Powered-By and enables React strict mode` — cannot
   import `@sentry/nextjs` (not installed in the sandbox).
3. `the effective Next.js config applies all four security response headers` — same cause.
4. `every remote development branch is listed in LANES or explicitly allow-listed` — the unlisted
   branch is `lane/security-batch13-aegis`, a pre-existing remote branch, not one created here.

---

## 3. Backup verification

All 20 authorized portfolio backups were downloaded, SHA-256 hashed and CRC-checked with
`zipfile.testzip()`. All 20 are `state: complete` and all 20 archives are intact. Backup identities,
sizes, entry counts, table counts, SHA-256 prefixes and expirations are recorded in
[`FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`](./FSTS-CONVEX-ENVIRONMENT-REGISTRY.md) §5.

Nineteen backups expire 2027-01-05. One backup,
`gg2a6agab0ydrj80008w8745jh8mqfnc` on `helpful-woodpecker-132` (716 bytes, `includeStorage: false`,
2 entries, 1 table), expires **2026-12-31 14:52 UTC**. Manual renewal is due before **2027-01-04**;
scheduled backups are disabled (`400 ScheduledBackupsDisabled`) and the manual cap is two backups
per deployment with seven-day retention.

**A verified backup is not a successful restoration, and a successful restoration is not operational
disaster recovery.** The archive integrity checks prove the archives are readable and complete;
they do not prove that a restore into a live deployment succeeds, and they do not prove that the
recovery time or recovery point objectives are met. A native Convex local restore rehearsal is
infeasible in this sandbox because there is no Docker, and no restore has been attempted against
any deployment. The SQLite restoration rehearsal was validated separately in Addendum 020 P6.

---

## 4. Unresolved errors, reported separately

### 4.1 QUALIVANTA CI — pre-existing environment gap

After the provider step passes, the `Run canonical backend integration suite` step fails for
reasons unrelated to this change: `Cannot find module '../../_generated/api' imported from
tests/support/bridgeFixture.ts` (3 tests) and an assertion in
`convex/tests/live-execution-e2e.test.ts:638` that receives
`"Network isolation is required but unavailable: unshare -n could not create a network namespace:
unshare: unshare failed: Operation not permitted"`. Both are environment limitations of the CI
runner (no generated API in the checkout; `unshare -n` not permitted). The same step failed on the
earlier runs `52576704223` and `52569603855`, before the test-clock repair, so this is not a
regression.

### 4.2 REGIVANTA CI — pre-existing unauthorized commit identities

The identity gate added in `d3632ca` reports that **3 of 5 outgoing commits** over
`origin/integration/batch-2..HEAD` carry an unauthorized identity:

- `36d2485` — `FSTS Chat1 Config <chat1@fsts.local>` (forbidden identity)
- `feffd7d` — `Full Stack Teck Solutions <amorebey@gmail.com>` (author name is not `thefsts`)
- the PR merge commit `5f87a61` — authored `Full Stack Teck Solutions <amorebey@gmail.com>`,
  committed by `GitHub <noreply@github.com>`

Only `31d2c22` and `d3632ca` carry the mandatory identity. Shared history must not be rewritten, so
the correction is forward-only and is an owner decision.

### 4.3 No accidental production write or deployment found

No production deployment has been written since **2026-09-29** (the most recent is
`wry-starling-882` at 2026-09-29 13:55 UTC). The dev deployments written on 2026-12-29 are
`standing-dotterel-776` (20:04), `dusty-kookabura-339` (19:55), `optimistic-caiman-593` (16:58),
`vivid-pony-158` (16:55), `nautical-buffalo-821` (16:45) and `striped-lemur-561` (07:08). No
accidental production write or deployment was found. Eight production deployments have never been
deployed to at all.

---

## 5. Remaining owner decisions

1. Supply the approved owner identity (`<issuer>|<user_…>`) for `FSTS_BOOTSTRAP_OWNER_IDENTITY`
   and confirm the Clerk JWT template claims.
2. Decide whether to enable hub authentication now or defer.
3. Decide the forward-only correction of the two historical REGIVANTA commit identities.
4. Decide the three Vercel environment mismatches (`fsts-nextjs`, `civic-stone-tax-website`,
   `be-secure-services`) — Chat 2 owns portfolio bindings.
5. Decide the `ARMA_Cannabis_System` default-dev pointer (`devDeploymentName: null` for the
   existing `dev/standalone` deployment `gregarious-seahorse-139`); do not create a duplicate
   project.
6. Authorize the manual backup renewal before 2027-01-04, noting the 2026-12-31 14:52 UTC
   expiration of `gg2a6agab0ydrj80008w8745jh8mqfnc`.
7. Decide whether to add `lane/security-batch13-aegis` to `LANES` in REGIVANTA.
8. Decide whether to authorize a Docker-capable environment for a native Convex restore rehearsal,
   and whether to authorize a restore test against a non-production deployment.
9. Decide the disposition of the pre-existing QUALIVANTA CI environment gap (generated API in the
   checkout; `unshare -n` in the runner).
