# FSTS Shared Configuration Standard

**Status:** Active
**Owner:** Full Stack Tech & Solutions LLC
**Applies to:** `fsts-ai-hub`, `arma-api-hub`, `FSTS-COMPLIANCE-CORE`, `qualivanta`, `regivanta`
**Enforced by:** `scripts/validate-config.mjs` (wired into `pnpm verify`)

This standard is the single authoritative reference for how FSTS services
declare configuration. It exists so that every service is configured the same
way, so that no secret is ever committed, and so that headless services are
never given infrastructure they do not need.

It is deliberately conservative. When a rule cannot be satisfied, the correct
response is to fix the configuration or to record an explicit, dated exception
in the service's operations documentation — never to weaken the check.

---

## 1. Environment variables

### 1.1 Names only in the repository

`.env.example` documents **variable names and their purpose only**. It must
never contain a working credential. Every variable that represents a secret is
left blank:

```
CONVEX_DEPLOY_KEY=
API_HUB_CREDENTIAL_REF=
```

The validator enforces this in two ways. First, any variable whose name matches
`SECRET`, `TOKEN`, `PASSWORD`, `PASSWD`, `PRIVATE`, `API_KEY`, `DEPLOY_KEY`, or
`CREDENTIAL` must be blank in `.env.example`. Second, every value is scanned
against known credential shapes (GitHub tokens, Clerk keys, JWTs, Convex deploy
keys, private-key blocks, credentialed database URLs). A match is a hard error.

### 1.2 Naming

Variable names are `UPPER_SNAKE_CASE` and are prefixed by the subsystem that
owns them: `AUTH_*`, `API_HUB_*`, `COMPLIANCE_HUB_*`, `MODEL_GATEWAY_*`,
`CONVEX_*`, `OTEL_*`. A variable is never declared twice. Duplicate names are an
error because the second definition silently shadows the first.

### 1.3 Credential references, never credential values

A service that needs to call another service holds a **credential reference**
(a name that the API Hub resolves), never the credential itself. This is the
same rule that `docs/security/SECRET-MANAGEMENT.md` already states for the AI
Hub, and it applies to every service:

```
API_HUB_CREDENTIAL_REF=          # the reference name
MODEL_GATEWAY_DEFAULT_CREDENTIAL_REF=
```

The API Hub owns external connectivity and the secrets behind it. Consumers
hold references. This keeps secret rotation a single-system operation.

### 1.4 `.env` is never tracked

Only `.env.example` may be committed. `.env`, `.env.local`, and any other
`.env.*` variant are gitignored and must never appear in `git ls-files`. The
validator fails if one is tracked.

---

## 2. Headless services stay headless

`fsts-ai-hub`, `arma-api-hub`, and `FSTS-COMPLIANCE-CORE` are **headless
services**. They expose backend surfaces (Convex functions, HTTP actions, signed
service-to-service endpoints) and no user interface.

A headless service must not contain:

- a `vercel.json` or any Vercel project binding;
- a Next.js, Vite, or other frontend build configuration;
- a Clerk application configuration;
- an `index.html` or `src/App.tsx` entry point.

The validator detects a headless service by the presence of a `convex/`
directory and the absence of frontend markers, and fails if a `vercel.json` or
Clerk config appears. This encodes the owner directive directly: **do not add
unnecessary Vercel frontends or Clerk applications to headless services.**

Product frontends (for example the TAYA system dashboard or a marketing site)
are separate repositories and follow §4.

---

## 3. Convex binding

Every service that uses Convex declares its function directory in `convex.json`:

```json
{
  "functions": "convex/"
}
```

This is the pattern already used by `arma-api-hub`. It makes the binding
explicit and reviewable, and it is semantically identical to Convex's default.
The deployment name and deployment key are **not** committed: the deployment is
linked locally through `.convex/` (gitignored), and CI reads
`vars.CONVEX_DEPLOYMENT` from GitHub Actions variables.

The validator requires `convex.json` whenever a `convex/` directory exists, and
requires that `functions` be a non-empty string.

---

## 4. Vercel configuration (frontends only)

The following patterns are recovered from existing FSTS frontends and are the
approved baseline for any repository that legitimately has a Vercel project.

### 4.1 Ignored build script

Every Vercel project sets an `ignoreCommand` so that unrelated commits do not
trigger a rebuild:

```json
"ignoreCommand": "git diff --quiet HEAD^ HEAD -- ."
```

This is the pattern from `TAYA-Website/vercel.json`. The validator warns if a
`vercel.json` has no `ignoreCommand`.

### 4.2 Install, build, and output

```json
"installCommand": "pnpm install --no-frozen-lockfile",
"buildCommand": "pnpm run build",
"outputDirectory": "dist",
"framework": "vite"
```

`--no-frozen-lockfile` is used on Vercel because the lockfile is validated in
CI, not at deploy time.

### 4.3 Security headers

Every Vercel project sets at least:

- `X-Content-Type-Options: nosniff`
- `Referrer-Policy`
- `X-Frame-Options: SAMEORIGIN`
- `Permissions-Policy`
- `Cross-Origin-Opener-Policy`

Production frontends additionally set
`Strict-Transport-Security: max-age=31536000; includeSubDomains` (the
`operon-marketing` pattern) and cache hashed assets immutably under
`/assets/(.*)`.

Next.js frontends set the same headers in `next.config.ts`, add a strict
self-only Content-Security-Policy, and set `poweredByHeader: false` (the
`young-elevated-sports` pattern).

### 4.4 SPA routing

Single-page applications rewrite non-asset paths to `/index.html`:

```json
"rewrites": [{ "source": "/((?!assets/).*)", "destination": "/index.html" }]
```

---

## 5. Continuous integration baseline

Every service's CI workflow:

- declares top-level `permissions: contents: read` (least privilege);
- runs format check, lint, typecheck, tests, build, and the secret scan;
- runs `config:validate` as part of `pnpm verify`;
- runs dependency audit at `--audit-level=high`;
- skips Convex codegen gracefully when `vars.CONVEX_DEPLOYMENT` is unset.

The validator fails if `ci.yml` is missing or does not declare
`permissions: contents: read`.

---

## 6. Repository governance files

Every service repository contains:

- `CODEOWNERS`
- `SECURITY.md`
- `docs/security/SECRET-MANAGEMENT.md`
- `docs/operations/PHASE-1-CLEANUP-AUDIT.md`
- `docs/operations/SHARED-CONFIG-STANDARD.md` (this file)

The validator fails if any is missing.

---

## 7. Branch protection baseline

`main` is protected on every service repository:

- pull request required before merge;
- required status checks: `verify`, `convex`, `dependency-audit`;
- force pushes and deletions disallowed;
- linear history preferred.

This is an owner-only administrative action because it requires repository
admin rights. It is tracked in the Batch 002 owner action list.

---

## 8. Deployment provider gate

No service is deployed to a production provider until the owner has confirmed
the provider and the production environment. Until then, the
`infrastructure/{development,preview,production}` documents remain placeholders
and CI does not deploy. This standard does not select a provider.

---

## 9. Running the validator

```bash
node scripts/validate-config.mjs
# or
pnpm config:validate
```

Exit code `0` means clean (warnings allowed). Exit code `1` means one or more
errors, each printed with its rule name. The validator is read-only, makes no
network calls, and never prints `.env` values.

See `docs/operations/CONFIG-VALIDATION.md` for the rule-by-rule reference and
the rollout plan for the other four repositories.
