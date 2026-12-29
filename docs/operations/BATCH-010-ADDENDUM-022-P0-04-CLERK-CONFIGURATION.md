# Batch 010 Addendum 022 — P0-04 Clerk Configuration Verification

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 022 P0-04
**Date of execution:** 2026-12-29
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Status:** Verification complete. No Clerk application was created, deleted, renamed, or reconfigured. No Clerk credential was copied into any development environment. No hub-auth change was made (Chat 1 owns the FSTS Core Identity application).

---

## 1. Scope and governing rules

P0-04 requires that the seven existing Clerk applications be reused — **ARMA System 360,
ARMA Cannabis System, FSTS OPERON CRM, FSTS PATCHES DEFENCE, FSTS TAYA, FSTS SERVEXA,
LawShield Partner System** — and that development/production instance separation plus the
Vercel and Convex bindings be verified, without copying production credentials into
development. Chat 1 owns the new FSTS Core Identity application; no competing hub-auth
change was made in this workstream.

All findings below are read-only. The only provider API exercised was the Vercel REST API
`GET /v9/projects/{projectId}/env?teamId=team_00AzAewtangFumhXtrI6kseh&decrypt=false`
(metadata only; encrypted values are returned as opaque envelopes and were not decrypted).
No Clerk Management API call was possible: **no Clerk API key exists in either credential
file** (`/workspace/.env.providers`, `/workspace/.env.providers2` contain no `*CLERK*`
variable), so instance-level verification inside the Clerk dashboard is an owner-only
action (Section 6).

---

## 2. Clerk applications reused (no new applications created)

The seven existing Clerk applications were reused as directed. The ARMA Clerk instance is
`prepared-molly-42.clerk.accounts.dev` (test-mode/development instance, referenced by the
ARMA `convex/auth/config.ts` `AUTH_PROVIDERS` default and by the ARMA Vercel bindings).
The Law Shield instance is a live instance, `clerk.app.armalawshield.com` (publishable key
prefix `pk_live_`, application "LawShield (Partner System)", home URL
`app.armalawshield.com`), independent of the ARMA instance. The ARMA Cannabis Clerk
application id recorded in the registry is `app_3O8U4ENmrcB9JfEa5tc5du37MmY`.

| # | Clerk application (per directive) | Vercel projects carrying its keys | Notes |
|---|---|---|---|
| 1 | ARMA System 360 | arma-alert, arma-attorney-portal, arma-command-center, arma-domus, arma-sentinel, arma360-admin, arma360-partner, arma360-schools, arma-system-360-website | Instance `prepared-molly-42.clerk.accounts.dev` |
| 2 | ARMA Cannabis System | arma-cannabis | **0 env vars total** — see Section 4 |
| 3 | FSTS OPERON CRM | operon-crm | production-only Clerk vars |
| 4 | FSTS PATCHES DEFENCE | patches-system, patches-website | mixed/shared targets |
| 5 | FSTS TAYA | taya-system | includes `VITE_CLERK_PROXY_URL` |
| 6 | FSTS SERVEXA | portal-servexa-system | shared production+preview |
| 7 | LawShield Partner System | lawshield-system, law-shield-website | live instance `clerk.app.armalawshield.com` |

No Clerk application was created. No Clerk application settings, domains, or keys were
modified. The FSTS Core Identity application (Chat 1) was not touched.

---

## 3. Per-project Vercel Clerk environment-variable scoping

Read from `GET /v9/projects/{projectId}/env?decrypt=false`. Target sets are shown exactly as
returned (`production`, `preview`, `development`). Value types: `plain`, `encrypted`,
`sensitive` (sensitive values are not returned at all).

| Vercel project | Clerk env var | Targets | Type | Dev/prod separation |
|---|---|---|---|---|
| arma-alert | VITE_CLERK_PUBLISHABLE_KEY | production, preview, development | plain | **shared** (single key across all targets) |
| arma-attorney-portal | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production | encrypted | partial — publishable split |
| arma-attorney-portal | VITE_CLERK_PUBLISHABLE_KEY | production, preview, development | plain | **shared** |
| arma-command-center | CLERK_JWT_ISSUER_DOMAIN | production, preview, development | plain | **shared** |
| arma-command-center | VITE_CLERK_PUBLISHABLE_KEY | production, preview, development | plain | **shared** |
| arma-domus | VITE_CLERK_PUBLISHABLE_KEY | production, preview, development | plain | **shared** |
| arma-sentinel | CLERK_JWT_ISSUER_DOMAIN | production, preview, development | plain | **shared** |
| arma-sentinel | VITE_CLERK_PUBLISHABLE_KEY | production, preview, development | plain | **shared** |
| arma360-admin | VITE_CLERK_PUBLISHABLE_KEY | preview, development | plain | **split (correct)** |
| arma360-admin | VITE_CLERK_PUBLISHABLE_KEY | production | plain | **split (correct)** |
| arma360-partner | VITE_CLERK_PUBLISHABLE_KEY | preview, development | plain | **split (correct)** |
| arma360-partner | VITE_CLERK_PUBLISHABLE_KEY | production | plain | **split (correct)** |
| arma360-schools | VITE_CLERK_PUBLISHABLE_KEY | preview, development | plain | **split (correct)** |
| arma360-schools | VITE_CLERK_PUBLISHABLE_KEY | production | plain | **split (correct)** |
| arma-system-360-website | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production, preview | sensitive | **shared** |
| arma-system-360-website | CLERK_SECRET_KEY | production, preview | sensitive | **shared** |
| arma-system-360-website | NEXT_PUBLIC_CLERK_SIGN_IN_URL | production, preview | sensitive | **shared** |
| arma-system-360-website | NEXT_PUBLIC_CLERK_SIGN_UP_URL | production, preview | sensitive | **shared** |
| arma-cannabis | — (0 env vars total) | — | — | **none configured** |
| operon-crm | VITE_CLERK_PUBLISHABLE_KEY | production | encrypted | production-only |
| operon-crm | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production | encrypted | production-only |
| operon-crm | CLERK_SECRET_KEY | production | encrypted | production-only |
| patches-system | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production | encrypted | mixed |
| patches-system | CLERK_SECRET_KEY | production, preview | sensitive | **shared** |
| patches-system | EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY | production, preview | sensitive | **shared** |
| patches-website | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production, preview | sensitive | **shared** |
| patches-website | CLERK_SECRET_KEY | production, preview | sensitive | **shared** |
| patches-website | NEXT_PUBLIC_CLERK_SIGN_IN_URL | production, preview | sensitive | **shared** |
| patches-website | NEXT_PUBLIC_CLERK_SIGN_UP_URL | production, preview | sensitive | **shared** |
| taya-system | VITE_CLERK_PUBLISHABLE_KEY | production, preview | encrypted | **shared** |
| taya-system | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production | encrypted | production-only |
| taya-system | VITE_CLERK_PROXY_URL | production | plain | production-only (`https://fstsclientsystem.com/api/clerk-proxy`) |
| taya-system | CLERK_PUBLISHABLE_KEY | preview, production | sensitive | **shared** |
| taya-system | CLERK_SECRET_KEY | production | sensitive | production-only |
| portal-servexa-system | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | preview, production | encrypted | **shared** |
| portal-servexa-system | CLERK_SECRET_KEY | production, preview | sensitive | **shared** |
| portal-servexa-system | CLERK_JWT_ISSUER_DOMAIN | production, preview | sensitive | **shared** |
| portal-servexa-system | NEXT_PUBLIC_CLERK_SIGN_IN_URL | production, preview | sensitive | **shared** |
| portal-servexa-system | NEXT_PUBLIC_CLERK_SIGN_UP_URL | production, preview | sensitive | **shared** |
| portal-servexa-system | NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL | production, preview | sensitive | **shared** |
| portal-servexa-system | NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL | production, preview | sensitive | **shared** |
| lawshield-system | VITE_CLERK_PUBLISHABLE_KEY | production | encrypted | production-only |
| lawshield-system | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production | encrypted | production-only |
| lawshield-system | CLERK_SECRET_KEY | production | encrypted | production-only |
| law-shield-website | NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY | production | encrypted | production-only |
| law-shield-website | CLERK_SECRET_KEY | production | sensitive | production-only |

---

## 4. Findings

### 4.1 Development/production instance separation is NOT satisfied for most projects

Only **arma360-admin, arma360-partner, arma360-schools** carry a correctly split
`VITE_CLERK_PUBLISHABLE_KEY` — one value scoped to `preview`+`development` and a distinct
value scoped to `production`. Every other ARMA, PATCHES, TAYA, SERVEXA and website project
shares a **single Clerk publishable key (and, where present, a single `CLERK_SECRET_KEY`)
across `production` and `preview`** (and often `development`). This means preview/development
deployments authenticate against the production Clerk instance — a structural violation of
"verify dev/prod instance separation" and of "do not copy prod creds into dev".

This was **not** remediated in this workstream, because the correction requires the owner to
provision independent development Clerk instances/keys in the Clerk dashboard (no Clerk API
key is available to this session, and creating/copying keys is a credential write). It is
recorded as an owner-only action (Section 6).

### 4.2 arma-cannabis has zero environment variables

The `arma-cannabis` Vercel project has **0 environment variables of any kind** (not just
Clerk). Its Clerk publishable key, Convex URL, and any other runtime variable are entirely
absent. The registry notes the Vercel project `arma-cannabis-security-logistics`
(`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`) is bound to a repository in a different GitHub
organisation (`fstechsolutions/fs-cannabis-dashboard-app`), not to the ARMA Cannabis
repository. Configuring arma-cannabis is blocked on: (a) the owner provisioning the
Cannabis dev Convex deployment binding (`gregarious-seahorse-139`, Addendum 022A) and the
reused Cannabis Clerk app keys; and (b) resolving the repository binding. No env var was
written.

### 4.3 OPERON CRM and Law Shield are production-only

`operon-crm`, `lawshield-system` and `law-shield-website` have Clerk variables scoped to
`production` only. There is **no** independent development Clerk credential for OPERON
(consistent with the Addendum 021 finding "Independent development Clerk credentials for
OPERON not provisioned") and none for Law Shield's Vercel projects. Preview/development
deployments of these projects therefore have no Clerk binding at all (fail-closed) rather
than a shared production key — which is the safer failure mode but still leaves
development unrunnable. Provisioning independent development Clerk credentials is an
owner-only action.

### 4.4 TAYA carries a Clerk proxy URL

`taya-system` has a plain `VITE_CLERK_PROXY_URL = https://fstsclientsystem.com/api/clerk-proxy`
scoped to `production` only, plus a `CLERK_PUBLISHABLE_KEY` (sensitive) shared across
`preview`+`production`. The proxy URL is production-scoped, which is correct; the shared
publishable/secret keys are the separation gap noted in 4.1.

### 4.5 Convex-side Clerk bindings are not readable with the available credential

The Convex-side Clerk binding is the `CLERK_JWT_ISSUER_DOMAIN` environment variable on each
Convex deployment (consumed by `convex/auth/config.ts`). `CONVEX_DEPLOY_KEY` is a
team-level **read-only metadata** key and cannot read deployment environment variables, so
the Convex-side issuer binding could not be read directly. The Vercel-side
`CLERK_JWT_ISSUER_DOMAIN` values (arma-command-center, arma-sentinel) are present but their
values are `plain` and were not printed. Verifying the Convex deployment env vars requires
the Convex dashboard (owner-only). The ARMA source `convex/auth/config.ts` was previously
confirmed (Addendum 020) to fail closed on a missing `CLERK_JWT_ISSUER_DOMAIN` — the
`prepared-molly-42` test-mode fallback was removed.

---

## 5. What was NOT done (and why)

- No Clerk application created, deleted, renamed, or reconfigured.
- No Clerk key copied into any development environment.
- No Vercel environment variable written, changed, or deleted.
- No Convex environment variable read or written (read-only metadata key).
- No hub-auth change (Chat 1 owns FSTS Core Identity).
- No Clerk dashboard verification of the seven applications' instance separation (no Clerk
  API key; owner-only).

---

## 6. Owner-only actions (exact)

1. **Provision independent development Clerk instances/keys** for every project that
   currently shares a production Clerk key across `production`+`preview` (Section 4.1), and
   for OPERON CRM / Law Shield which have no development Clerk binding (Section 4.3). This
   is the only way to satisfy "verify dev/prod instance separation" and "do not copy prod
   creds into dev".
2. **Configure arma-cannabis** — bind the reused ARMA Cannabis Clerk application keys and
   the dev Convex deployment `gregarious-seahorse-139` (Addendum 022A), and resolve the
   cross-organisation repository binding (`fstechsolutions/fs-cannabis-dashboard-app`).
3. **Verify in the Clerk dashboard** that each of the seven applications is the intended
   instance (ARMA test-mode `prepared-molly-42.clerk.accounts.dev`; Law Shield live
   `clerk.app.armalawshield.com`; the other five as recorded), and that no development
   instance is pointed at a production Clerk application.
4. **Verify the Convex-side `CLERK_JWT_ISSUER_DOMAIN`** on each Convex deployment against
   the correct Clerk instance (requires the Convex dashboard).

---

## 7. Evidence

- Vercel env metadata snapshot: `/workspace/vercel_clerk_env.json` (17 projects, Clerk vars
  only, `decrypt=false`).
- Registry cross-reference: `config/integrations.json` (`systems.*.envVars`,
  `systems.*.vercelProjects`, `addendum022A`).
- Law Shield Clerk instance evidence: `config/pricing-evidence-chat2-batch010-addendum014.json`
  (`clerkApplication.frontendApi = clerk.app.armalawshield.com`, `pk_live_` prefix).
- Addendum 021 OPERON development-Clerk finding: `config/final-evidence-chat2-batch010-addendum021.json`.
- Credential files contain **no** `*CLERK*` key (verified by grep over
  `/workspace/.env.providers` and `/workspace/.env.providers2`).
