# Batch 010 Addendum 028 — ARMA System 360 Production Clerk Correction Plan

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 028 — P0-02
**Date:** 2026-12-30 (UTC)
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Status:** PREPARED — NOT ACTIVATED. Requires owner-held production credentials.

---

## 1. Confirmed defect

The **production** targets of eight ARMA Vercel projects and the production
Convex deployment `wry-starling-882` currently bind the **test** Clerk instance
`prepared-molly-42.clerk.accounts.dev` (publishable key with `pk_test_` prefix,
secret key with `sk_test_` prefix). A test instance in production is a confirmed
production binding defect.

## 2. Affected production targets

| # | Vercel project | Target |
|---|---|---|
| 1 | `arma-sentinel` | production |
| 2 | `arma-command-center` | production |
| 3 | `arma-domus` | production |
| 4 | `arma-alert` | production |
| 5 | `arma-attorney-portal` | production |
| 6 | `arma360-partner` | production |
| 7 | `arma360-schools` | production |
| 8 | `arma360-admin` | production |

Plus the production Convex deployment **`wry-starling-882`** (the
`CLERK_JWT_ISSUER_DOMAIN` value it consumes is the test issuer).

## 3. Correction prepared (not activated)

When the owner supplies the production Clerk instance, apply the following to
each production target above:

1. `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` → production `pk_live_...` value.
2. `CLERK_SECRET_KEY` → production `sk_live_...` value (type `sensitive`,
   visibility `secret`).
3. `CLERK_JWT_ISSUER_DOMAIN` → production instance issuer domain
   (e.g. `https://clerk.<production-domain>`), type `sensitive`,
   visibility `secret`.
4. On `wry-starling-882`: set `CLERK_JWT_ISSUER_DOMAIN` to the production
   issuer; the production Convex backend fails closed until it is set.

The correction is **not** activated in this addendum because the production
Clerk instance domain and keys are not present in any provider credential or
repository available to this lane.

## 4. Exact owner-held credentials required

| Credential | Purpose | Where it must be applied |
|---|---|---|
| Production Clerk publishable key (`pk_live_...`) | Frontend Clerk provider | 8 ARMA Vercel production targets |
| Production Clerk secret key (`sk_live_...`) | Server-side Clerk API | 8 ARMA Vercel production targets |
| Production Clerk issuer domain (`https://clerk.<domain>`) | JWT verification | 8 ARMA Vercel production targets + `wry-starling-882` |
| Production Clerk instance ownership / dashboard access | To create/confirm the production instance | Clerk dashboard (owner-only; no Clerk API key exists in this lane) |

No Clerk API key exists in the provider credentials available to Chat 2, so
Clerk instance verification and creation are **owner-only** actions.

## 5. Explicit non-actions

- No production environment variable was changed by this addendum.
- No production deployment was triggered.
- No test credential was promoted to production.
- No new spending.
