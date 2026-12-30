# Batch 010 Addendum 028 — ARMA Cannabis System Controlled Integration Plan

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 028 — P0-01
**Date:** 2026-12-30 (UTC)
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Status:** PREPARED — NOT EXECUTED. No merge, no architecture migration, no production activation.

---

## 1. Purpose and authority boundary

This document prepares the **controlled integration** of the recovered Cannabis
Phase 2 candidate from `operon-crm` branch `integrate/cannabis-phase2-final`
(commit `9700b86`, plus the follow-on documentation commit `3061c3e`) into the
standalone ARMA Cannabis System. It is a **plan only**. Per Addendum 028 P0-01:

- The architecture migration is **not** executed without separate approval.
- Prior Cannabis functionality is **preserved**.
- Chat 1 has already verified the Cannabis development backups; no backup
  action is taken in this lane.
- **No production activation** occurs.

---

## 2. Recognised identity and preserved assets

| Item | Value | State |
|---|---|---|
| Vercel project | `arma-cannabis-system` (renamed from `arma-cannabis-security-logistics`) | Recognised (Addendum 027) |
| Vercel project ID | `prj_vMlRBamHJeB1OdXizWGSgH2sC0WP` | Preserved |
| Custom domains | `armacannabis.com`, `www.armacannabis.com`, `fs-cannabis-dashboard-app.vercel.app` | Recognised |
| GitHub repository | `thefsts/arma-cannabis-security-logistics` (branch `main`) | Preserved |
| Independent Clerk app | Cannabis development instance `firm-muskox-5407` | Preserved |
| Convex dev deployment | `gregarious-seahorse-139` | Preserved |
| Convex prod deployment | `proficient-marmot-12` | Preserved (not activated) |

No Vercel project ID, GitHub repository, Clerk application, or Convex
deployment was renamed, replaced, or deleted by this addendum.

---

## 3. Verified source authentication contract (dev/preview)

Verified against the standalone repository source on 2026-12-30:

- `apps/web-cannabis/src/lib/env.ts` — `readEnv()` **requires**
  `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_CONVEX_URL`, and
  `VITE_CANNABIS_API_BASE_URL` (throws `Missing required environment variable`
  when absent). Optional: `VITE_COMPLIANCE_CORE_BASE_URL`, `VITE_APP_ENV`
  (defaults to `development`).
- `apps/web-cannabis/src/App.tsx` mounts `<ClerkProvider publishableKey=...>`.
- `src/context/TenantContext.tsx` and `RoleContext.tsx` use `useOrganization`
  from `@clerk/react`.
- `convex/rbac/helpers.ts` calls `ctx.auth.getUserIdentity()`.
- The standalone scaffold has **no `convex/auth.config.ts`**, so it does not
  consume `CLERK_JWT_ISSUER_DOMAIN` at the Convex layer (the recovered
  candidate *does* add `convex/auth.config.ts`, which fails closed if
  `CLERK_JWT_ISSUER_DOMAIN` is unset).

### 3.1 Vercel environment state (preview + development)

Current `arma-cannabis-system` environment variables (all targets
`preview,development`, zero `securityIssues` after this addendum's repair):

| Key | Type | Visibility |
|---|---|---|
| `CLERK_JWT_ISSUER_DOMAIN` | sensitive | secret |
| `CLERK_SECRET_KEY` | sensitive | secret |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | encrypted | config |
| `VITE_CLERK_PUBLISHABLE_KEY` | encrypted | config |
| `VITE_CONVEX_URL` | plain | config |

### 3.2 Identified configuration gap (owner-gated)

`VITE_CANNABIS_API_BASE_URL` is **required by the scaffold source** but is
**not set** on the Vercel project. `VITE_APP_ENV` is optional (defaults to
`development`). The value of `VITE_CANNABIS_API_BASE_URL` depends on the
architecture decision that is explicitly deferred to the owner (standalone
scaffold vs. recovered candidate); it must **not** be guessed or invented.
This gap is recorded as an owner action, not filled in this lane.

---

## 4. Recovered candidate inventory

| Property | Value |
|---|---|
| Source repository | `thefsts/operon-crm` |
| Branch | `integrate/cannabis-phase2-final` |
| Candidate commit | `9700b86` (ancestor of branch HEAD `3061c3e`) |
| Diff vs `origin/main` | 79 files, +25572 / −13 |
| Certification | `docs/reports/OPERON_CANNABIS_PHASE2_FOUR_LANE_INTEGRATION_CERTIFICATION.md` — "INTEGRATION GREEN — GO for merge to main pending PM authorization" |
| Live regulatory production | NO-GO (METRC / ARMA not configured) |

### 4.1 New environment variables introduced by the candidate

- `ARMA_API_HUB_CANNABIS_DECISION_URL`
- `ARMA_API_HUB_SENTINEL_INCIDENT_URL`
- `ARMA_API_HUB_SIGNING_SECRET`
- `ARMA_CANNABIS_DECISION_HMAC_SECRET`
- `ARMA_CANNABIS_ENTITLEMENT_HMAC_SECRET`
- `ARMA_TRACEABILITY_ACK_HMAC_SECRET`
- `ARMA_TRACEABILITY_SIGNING_SECRET`
- `FSTS_INTERNAL_ADMIN_EMAILS`

The candidate also adds `convex/auth.config.ts`, which reads
`CLERK_JWT_ISSUER_DOMAIN` and throws if unset.

### 4.2 Contract surface

- `convex/cannabis/complianceContract.ts` —
  `operon.cannabis-pos-decision.v1` envelope,
  `operon.cannabis-compliance-decision.v1` contract, fail-closed decision
  mapping (`APPROVE→allow`, `HOLD→review`, `DENY→deny`), consumers include
  `arma-cannabis`, `sentinel`, `compliance-hub`, `law-shield`.
- `convex/cannabisTraceability/*` — traceability ingest/reconciliation,
  evidence, API Hub adapter.
- `convex/posSafety/*` — POS safety evidence, hashing, adapters.

---

## 5. Controlled integration sequence (for separate owner approval)

Each step is gated; none is executed in this addendum.

1. **Owner decision** — approve the architecture direction (retain standalone
   scaffold vs. adopt the recovered candidate) and authorise the integration.
2. **Backup confirmation** — confirm Chat 1's verified Cannabis development
   backups remain current before any code movement.
3. **Branch preparation** — create an integration branch from the standalone
   repository `main`; do not force-push, do not delete branches.
4. **Selective transplant** — bring the candidate modules in behind the
   existing dashboard, preserving prior Cannabis functionality.
5. **Environment provisioning** — provision the eight candidate environment
   variables (as credential references, never copied values) plus
   `VITE_CANNABIS_API_BASE_URL` on preview/development only.
6. **Development deployment + verification** — deploy to
   `gregarious-seahorse-139`; verify auth enforced and contracts intact.
7. **Production** — remains **NO-GO**; requires separate production approval,
   METRC/ARMA configuration, and production Clerk/Convex activation.

---

## 6. Explicit non-actions

- No merge into `main` or any production branch.
- No architecture migration executed.
- No production activation.
- No deletion or renaming of repositories, projects, or deployments.
- No new spending.
- No modification of partner (Law Shield) infrastructure.
