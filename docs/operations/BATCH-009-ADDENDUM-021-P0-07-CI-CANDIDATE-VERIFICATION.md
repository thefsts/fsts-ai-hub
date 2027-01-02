# Batch 009 — Addendum 021 — P0-07: CI and Candidate Verification

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Reviewed all five PRs. Passing / failing / unexecuted reported separately. No merge or
close performed. Branch-scoped CI corrections prepared (not applied) where CI does not trigger.

---

## 1. Candidate PR review

| PR   | Repo                 | Branch → base                                                                             | Head      | State | Mergeable |
| ---- | -------------------- | ----------------------------------------------------------------------------------------- | --------- | ----- | --------- |
| #52  | FSTS-COMPLIANCE-CORE | `fix/batch009-addendum018-tenant-bootstrap-authorization` → `main`                        | `06d2ffb` | OPEN  | MERGEABLE |
| #24  | arma-api-hub         | `feat/batch009-addendum019-compliance-core-transport` → `main`                            | `b94fcc1` | OPEN  | MERGEABLE |
| #50  | fsts-ai-hub          | `integration/batch009-addendum019-ai-hub-reconciliation` → `phase2/integration-candidate` | `fff4f00` | OPEN  | MERGEABLE |
| #101 | qualivanta           | `fix/batch009-addendum016-qualivanta-convex-deploy` → `chat5/batch12-staging-candidate`   | `f42e285` | OPEN  | MERGEABLE |
| #63  | regivanta            | `fix/batch009-addendum016-convex-module-names` → `integration/batch-2`                    | `feffd7d` | OPEN  | MERGEABLE |

No PR was merged or closed.

## 2. Verification status (passing / failing / unexecuted)

### Passing

- **Compliance Core PR #52** — `Compliance Core Quality` **success** on `06d2ffb`
  (run 2026-12-29T19:55:31Z). Latest 5 runs all success.
- **API Hub PR #24** — `CI` **success** on `b94fcc1` (run 2026-12-29T20:12:32Z, ~52 s).
  (Earlier failures were Prettier + TypeScript issues, fixed in `0446ae4`/`8e8221c`/`b94fcc1`.)

### Failing

- **QUALIVANTA PR #101** — `Chat 4 QA Capabilities` **failure** on `f42e285`
  (run 2026-12-29T17:37:34Z). 948 passed, **4 failed** in
  `apps/platform/tests/providers/provider-lifecycle.spec.ts`. Root cause and repair scope in
  `BATCH-009-ADDENDUM-021-P0-03-QUALIVANTA-PROVIDER-LIFECYCLE.md` (wall-clock time-bomb tests;
  production code correct).

### Unexecuted (CI does not trigger)

- **AI Hub PR #50** — **no runs**. `.github/workflows/ci.yml` triggers only on push to
  `main`/`foundation/**` and on pull requests **to `main`**. PR #50 targets
  `phase2/integration-candidate`, so no CI runs on the candidate branch.
- **REGIVANTA PR #63** — **no runs**. The CI workflow exists only on the `config/ci-workflow`
  branch (not on the PR head) and triggers on pull requests **to `main`** only. PR #63 targets
  `integration/batch-2`.

## 3. Branch-scoped CI corrections (prepared, not applied)

Both corrections are **branch-scoped**, add **no deploy job**, and open **no production
deployment path**.

### 3.1 AI Hub (`fsts-ai-hub`) — add the integration-candidate base

```diff
 on:
   push:
     branches: ["main", "foundation/**"]
   pull_request:
-    branches: ["main"]
+    branches: ["main", "phase2/integration-candidate"]
```

This runs the existing read-only `verify` job (format, lint, typecheck, test, build, scan) on
PRs to the integration candidate. No deployment step exists in the workflow.

### 3.2 REGIVANTA (`regivanta`) — bring the workflow onto the candidate branch and widen the base

1. Add `.github/workflows/ci.yml` to the candidate branch (content from `config/ci-workflow`,
   which already passes CI).
2. Widen the trigger:

```diff
 on:
   pull_request:
-    branches: ["main"]
+    branches: ["main", "integration/batch-2"]
   workflow_dispatch:
```

The workflow runs only `validate` and `typecheck` (read-only, `permissions: contents: read`). No
deploy job.

> Applying either correction is a code change requiring owner authorization. Neither has been
> committed. No merge performed.

## 4. Notes

- The PAT lacks `checks:read`, so `gh pr checks` statusCheckRollup returns 403; run status was
  read via `gh run list --branch` and `gh run view --log-failed`, which is sufficient.
- Three unrelated `infra/batch-010-*` branches fail at Format check; they are out of scope for
  these five PRs.

## 5. Owner-only actions

- Authorize the QUALIVANTA P0-03 test-clock fix (turns PR #101 green).
- Authorize applying the two branch-scoped CI corrections (AI Hub, REGIVANTA).
- No merge without explicit approval.
