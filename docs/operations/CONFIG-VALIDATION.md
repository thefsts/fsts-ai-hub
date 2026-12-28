# Configuration Validation Runbook

**Script:** `scripts/validate-config.mjs`
**Wired into:** `pnpm config:validate`, and the `verify` script chain
**Standard:** `docs/operations/SHARED-CONFIG-STANDARD.md`

The validator is a dependency-free, read-only Node script. It makes no network
calls, never prints values from `.env` files, and exits `0` when clean or `1`
when any rule fails.

---

## Running it

```bash
node scripts/validate-config.mjs
```

or, through the package script:

```bash
pnpm config:validate
```

`pnpm verify` runs it automatically, so CI enforces the standard on every pull
request once this branch is merged.

### Pending CI step

The `verify` job in `.github/workflows/ci.yml` currently runs each step
individually rather than calling `pnpm verify`. The following step should be
added between **Build** and **Secret scan**:

```yaml
- name: Config validation
  run: pnpm config:validate
```

This edit is pending because the session token does not carry the GitHub App
`workflows` permission required to push a change to a workflow file. It is a
three-line, non-destructive change that the owner can apply directly.

---

## Rule reference

| Rule             | What it checks                                                                                                                                                                    | Severity        |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------- |
| `env-example`    | `.env.example` exists, every non-comment line is `NAME=value`, names are `UPPER_SNAKE_CASE`, no duplicates, secret-named variables are blank, no value matches a credential shape | error           |
| `env-tracking`   | no `.env` or `.env.*` file (other than `.env.example`) is tracked by git                                                                                                          | error           |
| `headless-guard` | a headless service (has `convex/`, no frontend markers) has no `vercel.json` and no Clerk config                                                                                  | error           |
| `convex-binding` | when `convex/` exists, `convex.json` exists and declares a non-empty `functions` path                                                                                             | error           |
| `vercel-config`  | when `vercel.json` exists, it has an `ignoreCommand`                                                                                                                              | warning         |
| `package-json`   | `packageManager` is pinned, `engines.node` targets 24, `scripts.verify` runs `scan:secrets` and `config:validate`                                                                 | error / warning |
| `ci`             | `.github/workflows/ci.yml` exists and declares top-level `permissions: contents: read`                                                                                            | error           |
| `required-files` | `CODEOWNERS`, `SECURITY.md`, `docs/security/SECRET-MANAGEMENT.md`, `docs/operations/PHASE-1-CLEANUP-AUDIT.md`, `docs/operations/SHARED-CONFIG-STANDARD.md` exist                  | error           |
| `json`           | every JSON file the validator parses is valid JSON                                                                                                                                | error           |

---

## Interpreting a failure

Each error prints as `[rule] message`. A failure means the repository does not
match the Shared Configuration Standard. Fix the configuration; do not weaken
the check. If a rule genuinely cannot apply, record a dated exception in the
service's operations documentation and explain it in the pull request.

The most common failure is a secret-named variable that has a value in
`.env.example`. Clear the value — the name stays, the value does not.

---

## Rollout to the other repositories

The validator is designed to be copied unchanged into each service repository.
The rollout order is:

1. `fsts-ai-hub` — this repository (current branch).
2. `arma-api-hub` — expected to pass once `convex.json` (already present) and
   `scripts.verify` wiring are confirmed.
3. `FSTS-COMPLIANCE-CORE` — pending session access.
4. `qualivanta` — pending session access.
5. `regivanta` — pending session access.

For each repository: copy `scripts/validate-config.mjs` and
`docs/operations/SHARED-CONFIG-STANDARD.md`, add the `config:validate` script,
append it to the `verify` chain, run it locally, and fix any findings before
opening the pull request.

Repositories that are frontends rather than headless services will not trip the
headless guard, and their `vercel.json` is validated for `ignoreCommand`
instead.
