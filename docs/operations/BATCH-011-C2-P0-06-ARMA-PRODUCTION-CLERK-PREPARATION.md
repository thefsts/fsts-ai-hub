# BATCH 011 — C2-P0-06 — ARMA Production Clerk Preparation

- Batch: 011 — Final Configuration Completion and Development Restart
- Assignment: C2-P0-06 ARMA production Clerk preparation
- Chat: Chat 2 (product side)
- Date: 2027-01-01
- Status: **PREPARED — NOT ACTIVATED.** No production credential written, no
  production deployment triggered, no production user created, no Clerk
  application created.
- Supersedes: `BATCH-010-ADDENDUM-028-ARMA-PRODUCTION-CLERK-CORRECTION-PLAN.md`
  (same defect; this document adds the confirmed issuer, the JWT template
  requirement, the webhook contract, the Google OAuth determination, a new CSP
  blocking prerequisite, and the exact per-variable correction).

## 1. Owner-confirmed production facts (Batch 011 §3)

| # | Confirmation |
| --- | --- |
| 5 | ARMA System 360 has an existing **production** Clerk application instance |
| 6 | Production Clerk issuer is **`https://clerk.arma360systems.com`** |
| 7 | Production Clerk domain **`arma360systems.com`** is verified |
| 8 | Development Clerk issuer remains `https://prepared-molly-42.clerk.accounts.dev` |

No new Clerk application is created. No signing key is switched, no credential
regenerated, no Clerk API version changed, no verified DNS record touched.

## 2. Confirmed defect (live evidence, 2027-01-01)

Every one of the eight production Vercel targets binds the **test** Clerk
instance. Evidence captured from the Vercel API
(`/workspace/tmp/evidence/arma_prod_clerk_vercel_env.json`):

| Vercel project | id | root dir | production Clerk vars observed |
| --- | --- | --- | --- |
| `arma-sentinel` | `prj_5zRG6u2flNYnzs3LYHHVwCOPsFk6` | `apps/web-sentinel` | `CLERK_JWT_ISSUER_DOMAIN` = `https://prepared-molly-42.clerk.accounts.dev` (plain, all 3 targets); `VITE_CLERK_PUBLISHABLE_KEY` = `pk_test_cHJlcGFyZWQtbW9sbHktNDIuY2xlcmsuYWNjb3VudHMuZGV2JA` (plain, all 3) |
| `arma-command-center` | `prj_f4oNvf1wqlo9brXxjflgozijAex3` | `apps/web-command-center` | same issuer + same `pk_test_…` (all 3 targets) |
| `arma-domus` | `prj_37biAdhE24eXaJePOmEcV4r7U7Hk` | `apps/web-domus` | `VITE_CLERK_PUBLISHABLE_KEY` = `pk_test_…` (all 3); **no issuer var** |
| `arma-alert` | `prj_6mfxjwmAGT8Hwq1qYZHOF7GcaRzf` | `arma-v2-platform/apps/web-alert-arma` | `VITE_CLERK_PUBLISHABLE_KEY` = `pk_test_…` (all 3); **no issuer var** |
| `arma-attorney-portal` | `prj_EDJ6lsUFcId6oKymEobSVDWmeRdj` | `arma-v2-platform/apps/web-attorney` | `VITE_CLERK_PUBLISHABLE_KEY` = `pk_test_…` (all 3); plus an **encrypted** `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` on production only (value not readable by this lane) |
| `arma360-partner` | `prj_Vddqaf90dkdoqkZM1p9heUQ1CPpf` | `apps/web-security-company` | `VITE_CLERK_PUBLISHABLE_KEY` = `pk_test_…` (split entries: preview+development, and production) |
| `arma360-schools` | `prj_3rqTILRsZG8Yr0ntj9Z3t0dJ7tvZ` | `apps/web-school` | `VITE_CLERK_PUBLISHABLE_KEY` = `pk_test_…` (split entries) |
| `arma360-admin` | `prj_ju5RobshDVJXftVKZPOS1ynf6aXe` | `apps/web-admin` | `VITE_CLERK_PUBLISHABLE_KEY` = `pk_test_…` (split entries) |

Plus the production Convex deployment **`wry-starling-882`**, whose
`CLERK_JWT_ISSUER_DOMAIN` is the test issuer (deployment memory records
`CLERK_SECRET_KEY` as set on that deployment; the value is the test secret).

**No `CLERK_SECRET_KEY` exists on any of the eight Vercel projects** — and none
is required: repository-wide search shows `CLERK_SECRET_KEY` is read only by
deployment/monitoring shell scripts (`scripts/deploy-production.sh`,
`scripts/verify-deployment.sh`, `scripts/monitor-deploy.sh`,
`scripts/deploy_pipeline.sh`), never by application runtime code. All eight
frontends are Vite SPAs (including `arma360-partner`, whose `vercel.json`
declares `framework: vite`), so there is no server runtime that would need it.

## 3. Are production keys already securely accessible?

**No.** Verified before requesting anything:

- `/workspace/.env.providers` and `/workspace/.env.providers2` contain **no**
  `CLERK_*` variable of any kind (`grep -c CLERK` → 0 in both files).
- No `sk_live_` value exists in any of the eight Vercel projects.
- The only production-scoped Clerk variable in Vercel is the encrypted
  `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` on `arma-attorney-portal`; the Vercel API
  returns it as ciphertext even with `decrypt=true`, and the attorney app reads
  `VITE_CLERK_PUBLISHABLE_KEY` instead (`apps/web-attorney/src/main.tsx:11`), so
  that variable is an unused stale leftover.
- No Clerk production API key (`sk_live_…`) exists in this lane, so the
  production Clerk dashboard cannot be read or written from here.

**Conclusion:** the production publishable key is the only value genuinely
missing, and it is owner-held. The production secret key is **not** needed for
the eight Vercel targets (§2). It is needed only on the Convex production
deployment if a server-side Clerk API call is required — and the current code
does not make one. So the owner request is **one value**, not four.

## 4. Required production JWT configuration

`convex/auth/config.ts` (fail-closed since P0-01) builds the provider list from
`CLERK_JWT_ISSUER_DOMAIN` and hard-codes `applicationID: "convex"`:

```ts
export const AUTH_PROVIDERS = [{ domain: issuerDomain, applicationID: "convex" }] as const;
```

Consequences for production:

1. The production Clerk instance must have a **JWT template named exactly
   `convex`** (the default Clerk Convex template). No custom claims are
   required — the codebase reads only `identity.subject`
   (`convex/school/emergencyAccountability.ts:31` and the other
   `ctx.auth.getUserIdentity()` call sites); organisation membership is resolved
   from the database rows kept in sync by the Clerk webhook, not from
   `org_id`/`org_role` claims (a repository-wide search for `identity.org_id`
   and `identity.org_role` returns zero hits).
2. On `wry-starling-882`, set `CLERK_JWT_ISSUER_DOMAIN` =
   `https://clerk.arma360systems.com`. `convex/auth/config.ts` throws at start
   when the variable is missing, so the deployment fails closed rather than
   silently trusting the test issuer.
3. The development deployment `striped-lemur-561` keeps
   `https://prepared-molly-42.clerk.accounts.dev`. The two issuers must never be
   shared — that is the environment-isolation boundary.
4. `CLERK_JWT_ISSUER_DOMAIN` is **not read by any frontend** (grep across
   `apps/` and `arma-v2-platform/apps/` → 0 hits). Its presence on three of the
   eight Vercel projects is vestigial; setting it on the other five is optional
   and does not affect runtime behaviour.

## 5. Required Clerk webhook configuration

The handler already exists and is deployed: `convex/auth/clerkWebhook.ts`
(437 lines), registered at `convex/http.ts` → `POST /api/clerk-webhook`.

**Endpoint (production):** `https://wry-starling-882.convex.site/api/clerk-webhook`

**Event subscriptions (exactly the six the handler implements):**

| Event | Effect |
| --- | --- |
| `user.created` | insert `users` row |
| `user.updated` | patch `users` row |
| `user.deleted` | delete `users` row + memberships |
| `organizationMembership.created` | upsert `memberships` row |
| `organizationMembership.updated` | patch `memberships` row |
| `organizationMembership.deleted` | delete `memberships` row |

Any other event type is logged and ignored (`clerkWebhook.ts` default branch) —
so subscribing to more events adds noise, not coverage.

**Signature verification:** Svix HMAC-SHA256 over
`"<svix-id>.<svix-timestamp>.<raw body>"`, with the header
`svix-signature` supporting multiple space-separated `v1,<base64>` signatures.
Requests missing any of `svix-id` / `svix-timestamp` / `svix-signature` are
rejected before the body is trusted; an invalid signature returns a rejection
without touching state.

**Credential storage:** `CLERK_WEBHOOK_SECRET` (the `whsec_…` signing secret
from Clerk Dashboard → Webhooks) is a **Convex environment variable on
`wry-starling-882` only**. It is never placed in a Vercel frontend, never in a
repository file, never in a client bundle. When it is missing the handler logs
`CLERK_WEBHOOK_SECRET is not set` and returns 500, which is the correct
fail-closed behaviour (the deployment runbook already documents this exact
endpoint and event list in §3 step 1).

**Important:** the webhook signing secret is **per Clerk instance**. The
production webhook endpoint needs the production instance's `whsec_…`; the
development instance's secret must not be reused.

## 6. Google OAuth determination

Owner observation: Google OAuth is **enabled but incomplete** on the production
Clerk instance.

- This lane cannot inspect the production Clerk dashboard (no `sk_live_…`
  credential, §3), so the exact incompleteness cannot be enumerated here.
- All eight apps render Clerk's default `<SignIn />` component
  (`apps/web-domus/src/App.tsx:103`, `apps/web-command-center/src/App.tsx:7`,
  `apps/web-admin/src/App.tsx:115`, `apps/web-security-company/src/App.tsx:17`,
  `apps/web-school/src/App.tsx:128`, `apps/web-attorney/src/App.tsx:26`,
  `apps/web-alert-arma/src/App.tsx:27`, `apps/web-sentinel/src/App.tsx:358`).
  `<SignIn />` renders **every** social provider enabled on the instance, so a
  half-configured Google provider puts a Google button in front of every user
  that will fail at the redirect or callback step.
- **Recommendation: disable Google sign-in on the production Clerk instance
  until it is fully configured.** Email/password and organisation invitations
  are unaffected, and the webhook-synced membership model does not depend on
  the sign-in method.
- If the owner prefers to enable it instead, the complete configuration is:
  1. a Google Cloud OAuth 2.0 client (Web application) with authorised
     redirect URI `https://clerk.arma360systems.com/v1/oauth_callback`;
  2. client ID + client secret entered in Clerk Dashboard → SSO connections →
     Google (production instance);
  3. the OAuth consent screen published (or test users limited);
  4. a post-change sign-in test on one production target before enabling for
     all eight.
  This is owner-only work; it needs no Chat 2 code change.

## 7. NEW blocking prerequisite — production CSP allowlist

**This was not identified in Addendum 028.** Every ARMA frontend ships a
Content-Security-Policy allowlist that names only the test Clerk hosts:

```
https://accounts.clerk.com https://*.clerk.accounts.dev https://*.clerk.com https://clerk-telemetry.com
```

`https://clerk.arma360systems.com` matches **none** of those patterns
(`*.clerk.accounts.dev` and `*.clerk.com` do not cover `clerk.arma360systems.com`).
With the production publishable key in place, the browser would block Clerk's
script, frame and XHR traffic and sign-in would fail even though the keys are
correct.

Files that must be updated (one line each) before production Clerk is switched
on:

| Vercel project | file(s) |
| --- | --- |
| `arma-sentinel` | `apps/web-sentinel/vite.config.ts` |
| `arma-command-center` | `apps/web-command-center/vite.config.ts` **and** `apps/web-command-center/vercel.json` (CSP is duplicated in the header config) |
| `arma-domus` | `apps/web-domus/vite.config.ts` |
| `arma-alert` | `arma-v2-platform/apps/web-alert-arma/vite.config.ts` |
| `arma-attorney-portal` | `arma-v2-platform/apps/web-attorney/vite.config.ts` |
| `arma360-partner` | `apps/web-security-company/vite.config.ts` |
| `arma360-schools` | `apps/web-school/vite.config.ts` |
| `arma360-admin` | no CSP currently declares Clerk hosts — verify and add if a CSP is introduced |

Note the two `arma-v2-platform/apps/…` paths: `arma-alert` and
`arma-attorney-portal` deploy from the nested legacy tree, not from `apps/`.
Both trees must be changed for those two, or the fix will not reach production.

**This is a code change and is NOT applied in this assignment** (it would need
its own candidate branch, review and owner approval, and it touches production
build configuration). It is recorded here as a hard prerequisite so the
production Clerk switch cannot be done in isolation.

## 8. Exact correction prepared (not activated)

### 8.1 Per Vercel project — production target only

| Variable | New production value | Type | Notes |
| --- | --- | --- | --- |
| `VITE_CLERK_PUBLISHABLE_KEY` | production `pk_live_…` | plain | the only value genuinely missing from this lane |
| `CLERK_JWT_ISSUER_DOMAIN` | `https://clerk.arma360systems.com` | plain | only where it already exists (sentinel, command-center, attorney-portal); vestigial, not read by frontend code |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (attorney-portal only) | leave as-is or delete | encrypted | unused stale leftover; the app reads `VITE_CLERK_PUBLISHABLE_KEY` |

**Vercel mechanics that must be respected:** on six of the eight projects the
existing `VITE_CLERK_PUBLISHABLE_KEY` entry covers
`['production','preview','development']` in a single record. Vercel does not
allow a different value per target inside one record, so the correction is:
delete the shared record and create **two** records —
`['production']` = `pk_live_…` and `['preview','development']` = the existing
`pk_test_…`. On `arma360-partner`, `arma360-schools` and `arma360-admin` the
targets are already split, so only the `['production']` record changes. Getting
this wrong would either leak the test key into production again or break the
development/preview environments.

### 8.2 Convex production deployment `wry-starling-882`

| Variable | Action |
| --- | --- |
| `CLERK_JWT_ISSUER_DOMAIN` | set to `https://clerk.arma360systems.com` |
| `CLERK_WEBHOOK_SECRET` | set to the **production** instance's `whsec_…` |
| `CLERK_SECRET_KEY` | already set; confirm it is the production instance's `sk_live_…` (current code does not call the Clerk API, so this is hygiene, not a runtime dependency) |

### 8.3 Clerk dashboard (owner-only)

1. Confirm the production instance has a JWT template named `convex`.
2. Register webhook endpoint `https://wry-starling-882.convex.site/api/clerk-webhook`
   with the six events in §5; copy the signing secret to `wry-starling-882`.
3. Disable Google sign-in until §6 is completed.
4. Copy the production publishable key for §8.1.

### 8.4 Order of operations (so production never breaks mid-switch)

1. CSP allowlist change merged and deployed (§7) — otherwise the key swap
   breaks sign-in.
2. Clerk dashboard: `convex` JWT template confirmed, webhook registered, Google
   disabled.
3. Convex `wry-starling-882`: `CLERK_JWT_ISSUER_DOMAIN` and
   `CLERK_WEBHOOK_SECRET` set.
4. Vercel: production-target `pk_live_…` on the eight projects.
5. Redeploy the eight production targets (env changes only take effect on a new
   deployment).
6. Verify (§9).

## 9. Verification checklist after the correction is authorised

1. `GET https://wry-starling-882.convex.cloud/version` → 200.
2. `POST https://wry-starling-882.convex.site/api/clerk-webhook` with no
   signature → rejected (not 200).
3. Create one test user in the **production** Clerk instance and confirm the
   webhook writes a `users` row; delete the user and confirm the row is removed.
4. Sign in on one production target with the production instance; confirm
   `ctx.auth.getUserIdentity()` is non-null (no "test token accepted in
   production" and no "production token rejected").
5. Confirm the development deployment still accepts only
   `https://prepared-molly-42.clerk.accounts.dev` tokens and rejects production
   tokens (environment isolation).
6. Confirm no `pk_test_` / `sk_test_` value remains on any production target.
7. Confirm the browser console shows no CSP violation for
   `clerk.arma360systems.com`.

## 10. Explicit non-actions in this assignment

- No production environment variable was changed.
- No production deployment was triggered.
- No production user was created.
- No Clerk application was created, no signing key switched, no credential
  regenerated, no Clerk API version changed, no DNS record touched.
- No CSP change was applied.
- No test credential was promoted to production.
- No new spending.

## 11. Classification

| Dimension | Status |
| --- | --- |
| Development configuration (ARMA 360) | complete (C2-P0-01) |
| Production Clerk preparation | **complete — correction prepared, not activated** |
| Production readiness | **not claimed** — blocked on owner-held `pk_live_…`, the CSP prerequisite (§7), and the Clerk dashboard steps (§8.3) |
| Remaining owner-only decisions | disable Google OAuth; authorise the CSP candidate change; supply the production publishable key; confirm the production `convex` JWT template and webhook |
