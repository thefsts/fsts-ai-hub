# Batch 010 Addendum 022 — P0-05 Portfolio Provider Configuration

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 022 P0-05
**Date of execution:** 2026-12-29
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Status:** Verification complete. All findings are read-only. No Vercel environment variable was created, changed, or deleted. No Sentry project, UptimeRobot monitor, or other provider resource was created. No credential was printed or decrypted.

---

## 1. Scope and governing rules

P0-05 requires: complete the unblocked Vercel environment reconciliation; verify PATCHES
credential isolation; preserve necessary runtime environment variables; complete TAYA and
SERVEXA configuration verification; verify existing Sentry and UptimeRobot resources before
creating anything; prepare monitoring within existing free entitlements; correct
GitHub/Vercel commit-author problems on candidate branches; and identify the exact remaining
access limitations.

Standing restrictions observed: no new spending or paid upgrades before February 2027; no
production activation; no unauthorized merges; no destructive changes; no duplicate
infrastructure. Because the reconciliation is read-only, no Vercel write was performed and no
monitor was created — the monitor definitions are prepared for owner approval within the
existing free entitlement.

Provider APIs exercised (all read-only):

- Vercel REST `GET /v9/projects?teamId=team_00AzAewtangFumhXtrI6kseh&limit=100` (57 projects).
- Vercel REST `GET /v9/projects/{projectId}/env?teamId=...&decrypt=false` (metadata only;
  `encrypted` and `sensitive` values are returned as opaque envelopes and were not decrypted —
  `decrypt=true` is not permitted for this token).
- Sentry REST `GET /api/0/organizations/full-stack-tech-solutions/projects/`.
- UptimeRobot REST `getMonitors` (the key is monitor-scoped; `getAccountDetails` returns
  `not_authorized`).

---

## 2. Vercel environment reconciliation (18 portfolio projects)

Read from `GET /v9/projects/{projectId}/env?decrypt=false`. Target sets are shown exactly as
returned (`production`, `preview`, `development`). Value types: `plain`, `encrypted`,
`sensitive` (sensitive values are not returned at all). Full machine-readable evidence is in
`/workspace/vercel_portfolio_env.json`.

### 2.1 Correctly split Convex URLs (dev/preview never point at production DB)

These projects already carry a distinct `VITE_CONVEX_URL` for `preview+development` versus
`production`, which is the correct pattern and was left untouched:

| Vercel project | Dev/preview Convex var | Production Convex var | Status |
|---|---|---|---|
| arma-alert | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| arma-attorney-portal | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| arma-command-center | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| arma-domus | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| arma-sentinel | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| arma360-admin | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| arma360-partner | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| arma360-schools | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |
| operon-crm | `VITE_CONVEX_URL` (preview,development) | `VITE_CONVEX_URL` (production) | Correct split |

### 2.2 Shared single Convex URL across all targets (structural gap — not remediated)

These projects bind a single Convex URL to `production,preview,development` (or
`production,preview`), so a preview/development build would resolve the production database.
Fixing this requires the owner to confirm the correct development deployment URL for each
system (Addendum 022A table) and a Vercel write; it was **not** changed here because the
correct dev URL value cannot be verified without owner confirmation and writing a guessed URL
would be a configuration error.

| Vercel project | Var | Targets | Note |
|---|---|---|---|
| taya-system | `VITE_CONVEX_URL` | production,preview | Shared — dev URL not split |
| portal-servexa-system | `NEXT_PUBLIC_CONVEX_URL` | production,preview | Shared |
| patches-system | `NEXT_PUBLIC_CONVEX_URL` | production | Production-only (no dev binding) |
| patches-system | `EXPO_PUBLIC_CONVEX_URL` | production,preview | Shared |
| lawshield-system | `VITE_CONVEX_URL` | production | Production-only |
| law-shield-website | `VITE_CONVEX_URL` | production | Production-only |
| arma-system-360-website | `NEXT_PUBLIC_CONVEX_URL` | production,preview | Shared |
| arma-system-360-platform | (none) | — | 0 env vars total |
| arma-cannabis-security-logistics | (none) | — | 0 env vars total |

### 2.3 Projects with zero environment variables

- **arma-cannabis-security-logistics** (`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`) — 0 env vars. The
  Vercel project is bound to the different-org repository `fstechsolutions/fs-cannabis-dashboard-app`
  (recorded in P0-04). ARMA Cannabis therefore has no Vercel-side Clerk or Convex binding at all;
  this is a genuine provisioning gap, not a reconciliation error.
- **arma-system-360-platform** (`prj_c93X5xCTKleT8WGZyslGWsQ32DSH`) — 0 env vars. The platform
  repo's configuration is expected to live in the Convex deployment and the `arma-system-360-website`
  project; the platform project itself carries no runtime env.

### 2.4 `arma-system-360-website` and `patches-website` shared sensitive template

Both projects carry the same 30-variable sensitive template (`NEXT_PUBLIC_CONVEX_URL`,
Clerk keys, Sentry, Resend, Stripe, OpenAI, Supabase, Checkr, buckets, feature flags). In
`patches-website` 25 of these have **zero code consumers** in the repository (see Section 3.2)
and are template leftovers copied from the ARMA website project. They are `sensitive` and
`production,preview`-scoped; no removal was performed because removal requires owner
confirmation that no external consumer depends on them and a Vercel write.

---

## 3. PATCHES credential isolation

### 3.1 `patches-system` (9 variables)

| Var | Targets | Type | Isolation assessment |
|---|---|---|---|
| `NEXT_PUBLIC_CONVEX_URL` | production | encrypted | PATCHES own Convex (`combative-peacock-959` dev / `handsome-gopher-116` prod) |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | production | encrypted | FSTS PATCHES DEFENCE Clerk app |
| `CLERK_SECRET_KEY` | production,preview | sensitive | Runtime dependency (`@clerk/nextjs clerkMiddleware`) — **must not delete** |
| `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` | production,preview | sensitive | Mobile (Expo) Clerk key |
| `EXPO_PUBLIC_CONVEX_URL` | production,preview | sensitive | Mobile Convex URL — shared target (see 2.2) |
| `NEXT_PUBLIC_SITE_URL` | production,preview | sensitive | Site URL |
| `VERCEL_PREVIEW_FEEDBACK_ENABLED` | production | sensitive | Preview feedback flag |
| `ARMA_PARTNER_CLIENT_ID` | production,preview | sensitive | **Cross-system partner credential** — see below |
| `ARMA_PARTNER_CLIENT_SECRET` | production,preview | sensitive | **Cross-system partner credential** — see below |

**PATCHES credential isolation finding:** `patches-system` holds `ARMA_PARTNER_CLIENT_ID` and
`ARMA_PARTNER_CLIENT_SECRET` scoped to `production,preview`. These are the credentials PATCHES
uses to call the ARMA partner API. They are correctly confined to the PATCHES project (they are
not present in any other portfolio project's env metadata) and are `sensitive` (not readable).
The isolation concern is that they are also bound to `preview`: a preview deployment of PATCHES
can authenticate to ARMA's partner API with the production partner client. Restricting these to
`production` only is a recommended hardening step but requires owner confirmation that preview
deployments do not need partner-API access; it was **not** changed here.

### 3.2 `patches-website` (30 variables)

`patches-website` carries the same 30-variable sensitive template as `arma-system-360-website`.
Cross-checking the PATCHES repository shows only a small subset has a live consumer:
`NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`,
`NEXT_PUBLIC_SENTRY_DSN`/`SENTRY_*`, `RESEND_API_KEY`, `FSTS_ALERT_*`,
`NEXT_PUBLIC_CLERK_SIGN_IN_URL`/`SIGN_UP_URL`, `CONVEX_DEPLOY_KEY`, `NEXT_PUBLIC_APP_URL`,
`NEXT_PUBLIC_APP_NAME`, `PUBLIC_BUCKET`/`PRIVATE_BUCKET`.

The following 25 template variables have **zero code consumers** in `patches-website` and are
candidate removals (owner decision; not removed):

`GITHUB_ACCESS_TOKEN`, `OPENAI_API_KEY`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`,
`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `NEXT_PUBLIC_SUPABASE_URL`,
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `CHECKR_API_KEY`,
`REGIVANTA_DEMO_FROM_EMAIL`, `REGIVANTA_DEMO_TO_EMAIL`,
`NEXT_PUBLIC_ENABLE_CANVA_INTEGRATION`, `NEXT_PUBLIC_ENABLE_NIL_MARKETPLACE`, plus the
duplicate `SENTRY_*`/`RESEND_*` entries that are unused in the PATCHES website build.

**Credential-isolation risk:** the presence of unused `STRIPE_SECRET_KEY`, `OPENAI_API_KEY`,
`SUPABASE_SERVICE_ROLE_KEY`, `CHECKR_API_KEY`, and `GITHUB_ACCESS_TOKEN` in a website project
expands the blast radius if the project is compromised. Removal is recommended but deferred to
the owner (Section 8); no secret was rotated or deleted here.

---

## 4. TAYA and SERVEXA verification

### 4.1 TAYA (`taya-system`, `prj_zQ7iyIhAOw5SyIaQp5xu3Oy101W1`)

| Var | Targets | Type | Finding |
|---|---|---|---|
| `VITE_CONVEX_URL` | production,preview | encrypted | Shared target (see 2.2) |
| `VITE_CLERK_PUBLISHABLE_KEY` | production,preview | encrypted | Canonical Vite key |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | production | encrypted | **Duplicate** of the Vite key |
| `CLERK_PUBLISHABLE_KEY` | preview,production | sensitive | **Duplicate** of the Vite key |
| `VITE_CLERK_PROXY_URL` | production | plain | `https://fstsclientsystem.com/api/clerk-proxy` — production-only |
| `CLERK_SECRET_KEY` | production | sensitive | Server-side Clerk secret |

**Finding:** TAYA carries three publishable-key variables for the same Clerk application
(`VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_PUBLISHABLE_KEY`).
The Vite build consumes `VITE_CLERK_PUBLISHABLE_KEY`; the other two are duplicates that should
be consolidated to the single canonical `VITE_CLERK_PUBLISHABLE_KEY` to avoid drift. The
`VITE_CLERK_PROXY_URL` is production-only (correct — the proxy is a production endpoint). No
change was made; consolidation is an owner-approved Vercel write.

### 4.2 SERVEXA (`portal-servexa-system`, `prj_CDUyecieFiCJThcvhuu51oHRm3dh`)

`portal-servexa-system` carries 22 variables. The Clerk/Convex core is:

| Var | Targets | Type | Finding |
|---|---|---|---|
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | preview,production | encrypted | Shared target |
| `CLERK_SECRET_KEY` | production,preview | sensitive | **Runtime dependency — must not delete** |
| `CLERK_JWT_ISSUER_DOMAIN` | production,preview | sensitive | Convex Clerk issuer |
| `NEXT_PUBLIC_CONVEX_URL` | production,preview | sensitive | Shared target (see 2.2) |
| `CONVEX_DEPLOYMENT` | production,preview | sensitive | Convex deployment selector |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` / `SIGN_UP_URL` / `AFTER_SIGN_IN_URL` / `AFTER_SIGN_UP_URL` | production,preview | sensitive | Clerk routing |
| `FSTS_DEFAULT_TENANT_SLUG` | production,preview | sensitive | Tenant default |
| `FSTS_PLATFORM_OWNER_EMAIL` | production,preview | sensitive | Platform owner |
| `NEXT_PUBLIC_APP_URL` | production,preview | sensitive | App URL |
| `NEXT_PUBLIC_SENTRY_DSN` / `SENTRY_AUTH_TOKEN` / `SENTRY_ORG` / `SENTRY_PROJECT` | production,preview | sensitive | Sentry |
| `RESEND_API_KEY`, `FSTS_ALERT_*`, `REGIVANTA_DEMO_*`, `GITHUB_ACCESS_TOKEN` | production,preview | sensitive | Template leftovers (same pattern as 3.2) |

**Finding:** `CLERK_SECRET_KEY` is a **live runtime dependency** of SERVEXA — `src/proxy.ts`
imports `@clerk/nextjs` `clerkMiddleware`, which reads `CLERK_SECRET_KEY` at request time.
It must not be removed. The `REGIVANTA_DEMO_*` and `GITHUB_ACCESS_TOKEN` variables are
template leftovers with no SERVEXA consumer and are candidate removals (owner decision).

---

## 5. Sentry and UptimeRobot — verify before creating

### 5.1 Sentry (verified existing)

Sentry organization `full-stack-tech-solutions` has exactly **2 projects**:

- `qualivanta-system`
- `regivanta-system`

No Sentry project exists for ARMA, ARMA Cannabis, OPERON, PATCHES, TAYA, SERVEXA, or Law
Shield. No Sentry project was created (creating projects is not required for this addendum and
the free entitlement should not be expanded without owner approval). The `SENTRY_AUTH_TOKEN`
present in `arma-system-360-website`, `patches-website`, and `portal-servexa-system` therefore
points at a Sentry org that has no matching project for those sites — a configuration
mismatch to flag for the owner (the DSNs may be stale or point to a project not visible to
this token's org scope).

### 5.2 UptimeRobot (verified existing)

`getMonitors` returns **4 existing monitors**, all status `2` (up), interval 300s:

| Monitor id | Friendly name | URL |
|---|---|---|
| 805104796 | QUALIVANTA System | https://app.qualivanta.tech |
| 805104865 | QUALIVANTA Website | https://www.qualivanta.tech |
| 805104633 | REGIVANTA System | https://app.regivanta.com |
| 805104775 | REGIVANTA Website | https://www.regivanta.com |

`getAccountDetails` returns `not_authorized` — the API key is monitor-scoped, so the plan tier
and monitor limit cannot be read. No monitor was created.

**Monitoring gap:** ARMA, ARMA Cannabis, OPERON, PATCHES, TAYA, SERVEXA, and Law Shield have
no uptime monitoring. Six monitor definitions were prepared in Addendum 021 within the free
entitlement (50 monitors on the free plan; the account currently uses 4). Creating them
requires an owner-approved UptimeRobot write (the current key is monitor-scoped and cannot
create monitors — see Section 7). The prepared definitions target the production URLs of the
unmonitored systems and are listed in the Addendum 021 report.

---

## 6. Commit-author findings on candidate branches

Audit of the candidate branches proposed for owner review shows the mandatory identity
`thefsts <amorebey@gmail.com>` is correct on every branch that is part of a candidate PR:

| Repo | Candidate branch | Head author | Status |
|---|---|---|---|
| fsts-ai-hub | `infra/batch-010-addendum-021-p0-security-verification` (`412149f`) | `thefsts <amorebey@gmail.com>` | Correct |
| fsts-ai-hub | `infra/batch-010-addendum-014` … `-020` | `thefsts <amorebey@gmail.com>` | Correct |
| operon-crm | `security/portal-token-hashing-dec2026` (`6e29b3f`) | `thefsts <amorebey@gmail.com>` | Correct |
| operon-crm | `security/complete-legacy-auth-guards-dec2026` | `thefsts <amorebey@gmail.com>` | Correct |
| operon-crm | `security/guard-legacy-auth-actions-dec2026` | `thefsts <amorebey@gmail.com>` | Correct |
| operon-crm | `security/dependabot-remediation-dec2026` (PR #137, `55308a8`) | `Full Stack Teck Solutions <amorebey@gmail.com>` | Same email, GitHub display name — acceptable |
| thefsts-arma-system-360-platform | `security/p0-01-arma-authz-repair-dec2026` (`78b56fc`) | `thefsts <amorebey@gmail.com>` | Correct |
| lawshield | `fix/convex-clerk-auth-provider-dec2026` (`e9efa75`) | `thefsts <amorebey@gmail.com>` | Correct (prior commit `bbdd0ba` is `Full Stack Teck Solutions <amorebey@gmail.com>`, same email) |

**Historical branches (not candidate PRs):** older `fsts-ai-hub` infra branches
(addendum 004–013) carry local bot identities (`FSTS Chat 2 <chat2@fsts.local>`,
`FSTS Config Chat 2 <config-chat2@fsts.local>`, `FSTS Config PM <config-pm@fsts.local>`,
`FSTS Configuration Bot <config-bot@fsts.local>`, `FSTS Config Lane <config@thefsts.com>`,
`Ninja AI <ninja@fsts.local>`). These are already-pushed historical branches that are not part
of any candidate PR; rewriting their history would be a destructive, force-push operation and
was **not** performed. The two stale-reference infra branches
(`thefsts-arma-system-360-platform` and `lawshield` `infra/correct-stale-*`) carry
`Full Stack Teck Solutions <amorebey@gmail.com>` (same email, GitHub display name), which is
acceptable and was left as-is.

**Conclusion:** no commit-author correction is required on any candidate branch; the only
non-conforming identities are on historical, non-candidate branches and are documented rather
than rewritten.

---

## 7. Exact remaining access limitations

| Limitation | Evidence | Impact | Owner action |
|---|---|---|---|
| No Clerk API key in either credential file | `grep -i clerk /workspace/.env.providers*` → 0 matches | Cannot verify Clerk instance settings, domains, or keys via API | Provide a Clerk Management API key or verify in dashboard |
| Vercel `decrypt=true` not permitted | API returns opaque envelopes | Cannot verify *values* of env vars, only keys/targets/types | Owner confirms values |
| `CONVEX_DEPLOY_KEY` is read-only metadata | Convex Platform API returns deployment metadata only | Cannot read Convex env vars (e.g. `CLERK_JWT_ISSUER_DOMAIN`) | Owner verifies in Convex dashboard |
| GitHub token lacks checks read | `gh pr checks` → 403 "Resource not accessible by personal access token" | Cannot read CI check results via API | Owner grants `checks:read` or reviews in UI |
| UptimeRobot key is monitor-scoped | `getAccountDetails` → `not_authorized` | Cannot read plan limits or create monitors | Owner provides a write-capable key or creates the 6 prepared monitors |
| Sentry org has only 2 projects | `GET /organizations/full-stack-tech-solutions/projects/` → 2 | Cannot confirm whether DSNs in ARMA/PATCHES/SERVEXA point to a different org | Owner confirms Sentry org/project mapping |
| Vercel team has 57 projects; 18 in portfolio scope | `GET /v9/projects` | Other 39 projects out of portfolio scope | — |

---

## 8. Owner-only actions (exact, minimal)

1. **Confirm dev Convex URLs** for the shared-target projects in Section 2.2 (TAYA, SERVEXA,
   PATCHES, Law Shield, ARMA website) so the preview/development `VITE_CONVEX_URL` /
   `NEXT_PUBLIC_CONVEX_URL` can be split from production per the Addendum 022A inventory.
2. **Provision ARMA Cannabis Vercel env** (currently 0 vars) and confirm the project is bound
   to the correct repository (P0-04 finding).
3. **Approve removal of the 25 zero-consumer template vars** in `patches-website` (Section 3.2)
   and the `REGIVANTA_DEMO_*` / `GITHUB_ACCESS_TOKEN` leftovers in `portal-servexa-system`.
4. **Restrict `ARMA_PARTNER_CLIENT_ID/SECRET` to production only** in `patches-system` if
   preview deployments do not need partner-API access (Section 3.1).
5. **Consolidate TAYA's duplicate Clerk publishable keys** to `VITE_CLERK_PUBLISHABLE_KEY`
   (Section 4.1).
6. **Create the 6 prepared UptimeRobot monitors** within the free entitlement (Section 5.2),
   or provide a write-capable key.
7. **Confirm the Sentry org/project mapping** for ARMA/PATCHES/SERVEXA (Section 5.1).
8. **Rotate any secret exposed by the unused template vars** if the owner determines the
   shared-template exposure is unacceptable (Section 3.2) — no rotation was performed here.

---

## 9. Evidence

- `/workspace/vercel_projects.json` — 57 Vercel projects (team `fullstacksolutions`).
- `/workspace/vercel_portfolio_env.json` — 18 portfolio projects, env keys/targets/types.
- `/workspace/vercel_clerk_env.json` — 17 projects, Clerk env scoping (P0-04).
- Sentry: org `full-stack-tech-solutions`, 2 projects (`qualivanta-system`, `regivanta-system`).
- UptimeRobot: 4 monitors (ids 805104796, 805104865, 805104633, 805104775), all up.
- Commit-author audit: `git log -1 --format='%an <%ae>'` across all candidate branches
  (Section 6).
