# Batch 010 Addendum 020 — P0 Portfolio Security and Configuration Reconciliation

**Lane:** FSTS Master Configuration PM — Chat 2
**Baseline:** Addendum 019
**Date:** 2026-12-29
**Git identity:** `thefsts <amorebey@gmail.com>`
**Approval gate:** CLOSED — no Stripe writes, no production activation, no destructive DB changes, no new spending, no unauthorized merges.

---

## Executive summary

This addendum closes the P0 portfolio security and configuration reconciliation across
nine workstreams (P0-01 … P0-09). Under explicit owner authorization, the ARMA System 360
P0 security repair was **executed** on development-only branches: 1,104 exported Convex
functions across 252 files were classified, 386 functions across 88 files were repaired,
and the insecure authentication fallback was removed. The OPERON CRM legacy-auth repair
was completed (a previously unguarded public bcrypt action pair was guarded) and
authenticated Dispatch/Geofence isolation tests were added. The Convex deployment
inventory was reconciled directly against Convex metadata. The PATCHES, ARMA Cannabis,
TAYA, SERVEXA and Law Shield configuration states were verified, and the full readable
commercial pricing matrix (184 rows, 9 products) is reproduced in full below.

No credential value was recovered, printed, or written into any report or repository file.
No production deployment was promoted. No Stripe price was created, modified, or activated.

---

## P0-01 — ARMA System 360 authorization review and repair (EXECUTE — COMPLETE)

**Functions reviewed:** 1,104 exported Convex functions across 252 files.
**Flagged figure:** the "247 flagged functions across 41 files" was a file-level triage
figure; re-derivation at function granularity produced 426 unguarded public functions
across 93 files.

**Classification of the 426 unguarded public functions:**

| Category | Count |
| --- | --- |
| Authenticated | 13 |
| Confirmed missing authorization | 139 |
| Intentionally public | 18 |
| Internal-only | 22 |
| Requires investigation | 14 |
| Role-authorized | 38 |
| Service-identity-authorized | 8 |
| Tenant-authorized | 174 |

**Repairs completed (development-only):** 386 functions across 88 files (+646 / −57):
174 guard-tenant, 14 guard-role, 176 guard-auth, 22 convert-internal.

**Insecure fallback removed:** `convex/auth/config.ts` now fails closed on a missing
`CLERK_JWT_ISSUER_DOMAIN`; the `prepared-molly-42` test-mode fallback was removed.

**Post-repair audit:** 938 functions carry auth; 166 remain unguarded (40 unguarded public
— allowlisted as intentionally public — and 126 unguarded internal, not externally callable).

**Tests:** `tests/unit/chat2/chat2.authzRegression.test.mjs` (10 regression tests) plus
`chat2.authzAllowlist.json` (41 entries). `node --test tests/unit/chat2/*.test.mjs` →
**89/89 pass**. Cross-tenant access denied.

**PR:** #39, commit `e9eb0b9`, branch `security/p0-01-arma-authz-repair-dec2026` — open, unmerged.

---

## P0-02 — Convex inventory reconciliation (COMPLETE)

All **14** authoritative deployments respond HTTP 200 on `/version` with identical version
`20261221T010119Z-bbaa04ba5dc8`. Fresh Convex project metadata (team 447824, slug `ARMA`,
**22 projects**) confirms environment types directly: `prodDeploymentReference = "production"`
and `devDeploymentReference = "dev/amorebey"` for every dual-environment project.

**ARMA System 360 (project 1799071):** production `wry-starling-882`, development
`striped-lemur-561`. ARMA dev is **confirmed present** in the Chat 1 authoritative
deployment inventory (`backupCoordination.authoritativeDeploymentInventory`, 13 deployments
across 7 projects, transferred to Chat 1; awaiting receipt confirmation before classifying
any system backup-ready). No literal "backup register" document exists in the repository —
the Chat 1 transfer inventory is the register. `docs/operations/CONVEX-PROJECT-INVENTORY.md`
still showed ARMA 1799071 dev as "—" (stale); corrected here to `striped-lemur-561`.

`gregarious-seahorse-139` is live (HTTP 200) but **unassigned** to any project metadata and
must not be attached to ARMA Cannabis or any project. **No duplicate databases were created
and no database assignments were changed.**

---

## P0-03 — OPERON CRM (COMPLETE — review, repair, tests; PRs unmerged)

**PRs reviewed together:** #138 (base `main`, head `security/guard-legacy-auth-actions-dec2026`,
commits `bf2a388`, `e7115ce`, 3 files, +43/−0) and #139 (base = #138's branch, head
`security/complete-legacy-auth-guards-dec2026`, commits `10f9c9f`, `06ee785`). These are
**stacked** PRs; both are open and mergeable, neither merged.

**Complete legacy-auth repair verified:** guards now cover `auth.ts`, `authActions.ts`,
`adminReset.ts`, `emailService.ts` and `lib/password.ts` (20 functions). A **gap was found
and fixed**: `lib/password.ts` exported two PUBLIC unauthenticated actions (`hashPassword`,
`verifyPassword`) with zero application consumers; both now call `requireLegacyAuthAllowed()`
(commit `06ee785`). The guard fails closed when `CLERK_JWT_ISSUER_DOMAIN` is set.

**Client portal authentication path verified:** `clientPortal.ts` is a token-scoped public
portal independent of Clerk (magic-link → single-use verification → 64-char session token,
24h TTL; rate-limited; account-enumeration-safe; every session-scoped query checks
`session.orgId === args.orgId` and client/org active state). Admin operations use
`requireOrgMember`. Finding noted (no change): `portalSessions.tokenHash` stores the raw
token rather than a hash.

**Contradictory timestamp corrected:** the production alias `app.operoncrm.com` points at
`dpl_525NSYPVnFDnTmxpoAN3fDU4WXTy`, created **2026-11-12T18:49:07Z**, commit `aad926b9`
(branch `harden/go-live-certification`, PR #134, `readySubstate: PROMOTED`). All December-2026
builds (2026-12-21 and 2026-12-29) are `target: null` previews, **not** production. Latest
preview: `dpl_BJthsBTybLTsE7AYbf2SgpEwWHat` (commit `06ee785`, `STAGED`).

**Origin of the "missing Clerk integration" determined:** it is **environment-variable
scoping**, not missing application code, not an incorrect build root, and not an older
deployment. The live production bundle contains the Clerk live publishable key
(`clerk.operoncrm.com`) and a `ClerkProvider` + `ConvexProviderWithClerk` wrapper, and the
production commit's `main.tsx` references `ClerkProvider` four times. The Clerk keys
(`VITE_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`) are
scoped **production-only**, while `VITE_CONVEX_URL` exists for preview + development. Fix:
add the Clerk keys to preview/development scopes (owner action).

**Dispatch + geofence isolation tests prepared:**
`crm-platform/apps/convex/convex/tests/chat2-dispatch-geofence-isolation.test.ts`
(vitest + convex-test) covers the Dispatch membership gate, fetch-then-authorize paths,
geofence operations, and static invariants (every dispatch export has `actingUserId` +
`requireOrgMember`; every geofence export has `userId` + `requireOrgMember`; the geofence
directory has no ARMA reference and no external fetch; a 20-function legacy-auth allowlist
must call `requireLegacyAuthAllowed()`). Static checker result: dispatch exports 11, geofence
exports 8, legacy auth functions 20 → **PASS (0 failures)**; TS syntax check 0 errors.
(`repos/operon-crm` has no `node_modules`; tests are static/pure-module.)

**Governed OPERON-to-ARMA integration (proposed, no shared database):** contract-only over
the approved API / API Hub boundary. OPERON does not read ARMA's database and does not call
ARMA Convex functions directly; any cross-system data crosses an authenticated, signed,
tenant-scoped API contract. OPERON geofence is independent of ARMA (verified: zero ARMA
references, zero external fetch).

**Commit:** `06ee785` on PR #139 — open, unmerged.

---

## P0-04 — PATCHES DEFENCE (COMPLETE — credential isolation prepared)

**No secrets printed, recovered, or rotated.** Runtime-consumer verification was performed
by static grep across `repos/PATCHES` (excluding `node_modules`/`.git`).

- **patches-system** (`prj_KYgDSVjVQTnLfAECpS6tdrrfkPgu`, nextjs, root None, 9 vars):
  used → `ARMA_PARTNER_CLIENT_ID/SECRET` (convex/http.ts, convex/partner/router.ts),
  `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL`
  (apps/web), `NEXT_PUBLIC_SITE_URL` (layout.tsx). Zero consumers →
  `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CONVEX_URL`,
  `VERCEL_PREVIEW_FEEDBACK_ENABLED`.
- **patches-website** (`prj_kfLTYREOHmaWAQg5d6ZwodDqhmeD`, nextjs, root `apps/web`, 30 vars):
  used → `STRIPE_SECRET_KEY` (convex/billing.ts, convex/stripe/client.ts),
  `STRIPE_WEBHOOK_SECRET` (convex/http.ts, convex/stripe/client.ts). **25 vars have zero
  consumers** (SUPABASE_*, RESEND_API_KEY, OPENAI_API_KEY, SENTRY_*, REGIVANTA_DEMO_*,
  CHECKR_API_KEY, GITHUB_ACCESS_TOKEN, FSTS_ALERT_*, CONVEX_DEPLOY_KEY, NEXT_PUBLIC_APP_NAME/URL,
  NEXT_PUBLIC_CLERK_SIGN_IN/UP_URL, NEXT_PUBLIC_ENABLE_*, PRIVATE_BUCKET, PUBLIC_BUCKET,
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY). Confirmed zero references to RESEND/OPENAI/SUPABASE
  anywhere in the repository — these are template leftovers.

**Separate Clerk + Convex bindings prepared:** each Vercel project should bind only the
Clerk/Convex env its build root actually consumes. `patches-system` keeps Clerk +
`NEXT_PUBLIC_CONVEX_URL` + `NEXT_PUBLIC_SITE_URL` + `ARMA_PARTNER_*`; `patches-website`
keeps Stripe + Clerk + `NEXT_PUBLIC_CONVEX_URL` + `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY` and
drops the 25 zero-consumer vars. Server-side secrets belong in Convex env, not Vercel.

**Stale marketing vs repository pricing reconciled (documented only):** the live
`www.patchesdefense.com/plans` is a stale deployment (`dpl_5qHF6XBrVs9wibHwzCuddPPmMu6i`,
commit `ae77ab5`, 2026-08-28; newer builds CANCELED). Live ladder:
14.99 / 29.99 / 49.99 / 69.99 / 99.99 / 129.99 (annual = 10× monthly). Repository canonical
ladder (`priceCatalog.ts` + `apps/web/app/plans/page.tsx`):
14.99 / 24.99 / 39.99 / 59.99 / 89.99 / 129.99 (annual = floor(monthly×12×0.90)). They differ
on five of six tiers. Neither is owner-approved; no deployment was promoted and no Stripe
change was made.

---

## P0-05 — ARMA Cannabis System (COMPLETE — binding verified; prep documented)

**Vercel binding verified:** project `arma-cannabis-security-logistics`
(`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`), framework vite, root `apps/web-cannabis`, linked to
`thefsts/arma-cannabis-security-logistics` (repoId 1380929287), production branch `main`,
**0 env vars**, `ssoProtection: prod_deployment_urls_and_all_previews`, `gitForkProtection: true`.
Production alias: `fs-cannabis-dashboard-app.vercel.app` (+ team aliases).

**Prevent unintended auto production activation:** production activation remains CLOSED; do
not promote `main`. A protected preview is built from the approved candidate branch, with
`ssoProtection` already protecting all previews.

**Clerk application reused:** `app_3O8U4ENmrcB9JfEa5tc5du37MmY` / `ins_3O8U4I83wWq8xbQbSZDKW5JynA7`
— reuse this existing application; do **not** create a new one. Keys are an owner action.

**Independent development Convex deployment prepared:** within existing project **3096074**
(production `proficient-marmot-12`, dev currently `null`). Do **not** attach
`gregarious-seahorse-139`. The Convex Platform API in this lane is read-only, so the owner
must create the dev deployment.

**Domain:** `armacannabis.com` remains reserved — do not purchase or activate. **No duplicate
infrastructure created.**

---

## P0-06 — TAYA and SERVEXA configuration matrix (COMPLETE)

**TAYA** (`taya-system`, `prj_zQ7iyIhAOw5SyIaQp5xu3Oy101W1`, 6 Vercel vars) — internal FSTS
technology system, **not** a standalone commercial product. Key consumers: `VITE_CONVEX_URL`
(browser build + tests + scripts), `VITE_CLERK_PUBLISHABLE_KEY` (App.tsx),
`CLERK_SECRET_KEY` (Convex backend: clerkInvitations, getCurrentUser, selfServiceOnboarding,
users, migrations), `VITE_CLERK_PROXY_URL` (vite configs). Server-side credentials
(`RESEND_API_KEY`, `OPENAI_API_KEY`, `CRM_ENCRYPTION_KEY`, `SQUARE_WEBHOOK_SIGNATURE_KEY`,
`SUPERADMIN_*`, `PLATFORM_FROM_EMAIL`) belong in **Convex env**, not Vercel.
**Duplication:** `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` has **zero consumers** in the TAYA repo
(Next.js prefix in a Vite app) — remove. `CLERK_PUBLISHABLE_KEY` duplicates
`VITE_CLERK_PUBLISHABLE_KEY`.

**SERVEXA** (`portal-servexa-system`, `prj_CDUyecieFiCJThcvhuu51oHRm3dh`, 22 Vercel vars) —
internal FSTS technology system, **not** a standalone commercial product. Only **5** vars
have source consumers: `NEXT_PUBLIC_CONVEX_URL` (7 files), `NEXT_PUBLIC_APP_URL` (5 files),
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` (providers.tsx, proxy.ts), `CLERK_JWT_ISSUER_DOMAIN`
(convex/auth.config.ts), `FSTS_PLATFORM_OWNER_EMAIL` (convex/memberships.ts).
**17 of 22 Vercel vars have zero source consumers** — template duplication from
REGIVANTA/TAYA; remove unnecessary duplication.

**Cost-free monitoring:** existing UptimeRobot monitors cover QUALIVANTA and REGIVANTA
(4 monitors, read-only in this lane). Recommend adding free UptimeRobot monitors for TAYA and
SERVEXA production URLs; no paid upgrade.

**Governed hub integration requirements:** contract-only over the approved API / API Hub
boundary; no shared database; server-side credentials in Convex env; remove zero-consumer
vars before adding new bindings.

---

## P0-07 — Law Shield partner integration (COMPLETE — review + prepared contract)

**PR #42 reviewed** (`fix(convex): add missing Clerk auth provider config (fail-closed)`,
head `fix/convex-clerk-auth-provider-dec2026`, base `main`, commits `5cb8df4`, `bbdd0ba`,
`e9efa75`; 5 files). It adds `convex/auth.config.ts` trusting `CLERK_JWT_ISSUER_DOMAIN` and
throwing when unset (fail-closed, no hard-coded fallback, no shared FSTS issuer) — the
correct fix, because without it `ctx.auth.getUserIdentity()` returns null and every
actor-scoped query/mutation fails closed.

**Verified against the dedicated Clerk instance and JWT contract:** independent live
instance `clerk.app.armalawshield.com` (`ins_3IgDQQAggIvxHnSS4c2508O2Bav`); the JWT contract
(domain = `CLERK_JWT_ISSUER_DOMAIN`, `applicationID: "convex"`) matches that instance and the
Convex JWT template. Convex deployments: production `perfect-capybara-241`, development
`modest-aardvark-280` (project 3095920). PR #42 also corrects stale references from the
deleted deployment `abundant-hummingbird-953`.

**Cannabis → Law Shield contract prepared:** `docs/integrations/CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md`
— contract-only, synthetic data, documented authorization boundaries (server-to-server HMAC,
per-matter authorization, kill switches, no shared DB, no partner records accessed).
`INTEGRATION_CONTRACTS.md` previously referenced no Law Shield contract (finding).

**ARMA System 360 integration preserved** (`arma-lawshield.v1`). **No unauthorized actions:**
no merge, no deploy, no evidence transfer, no partner records accessed, no backups taken.

---

## P0-08 — Complete commercial pricing approval package

The full readable pricing matrix is reproduced below. **Stripe approval gate: CLOSED** — no
price is created, modified, approved, or activated. Machine-readable copy:
`config/pricing-matrix-addendum020-full-readable.json` (184 rows, 9 products).

**Preserved:** the approved PATCHES **$49.99 Ghost paid beta granting Black-tier access**
(APPROVED, NOT ACTIVATED). **Proposed:** family-plan options beginning at **Protect, up to
six devices** (PROPOSED, not implemented, not priced). **Not standalone commercial software:**
TAYA and SERVEXA. **Not invented:** no price was invented and Stripe was not modified.


## Full Readable Commercial Pricing Matrix (P0-08)

Every row below is recovered from a cited source. **Stripe approval gate: CLOSED** — no price is created, modified, approved or activated. Classification key: `APPROVED` (owner-approved baseline, not activated), `APPROVED_BETA` (owner-approved paid beta), `PUBLISHED_MARKETING` (live site, unverified), `BETA_PUBLISHED` (beta numbers on live site), `NOT_PUBLISHED` (no source), `PROPOSED` (owner proposal only).


### QUALIVANTA  (10 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| QUALIVANTA | Starter | standard commercial plan | APPROVED | $199/mo | $199/mo | no price published (pricing page: 'plans being finalized') | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Starter | annual subscription (10x monthly) | APPROVED | $1,990/yr | $1,990/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Professional | standard commercial plan | APPROVED | $499/mo | $499/mo | no price published (pricing page: 'plans being finalized') | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Professional | annual subscription (10x monthly) | APPROVED | $4,990/yr | $4,990/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Business | standard commercial plan | APPROVED | $999/mo | $999/mo | no price published (pricing page: 'plans being finalized') | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Business | annual subscription (10x monthly) | APPROVED | $9,990/yr | $9,990/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Enterprise | standard commercial plan | APPROVED | $1,999+/mo | $1,999+/mo | no price published (pricing page: 'plans being finalized') | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Enterprise | annual subscription (10x monthly) | APPROVED | $19,990+/yr | $19,990+/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Government | standard commercial plan | APPROVED | $2,999+/mo | $2,999+/mo | no price published (pricing page: 'plans being finalized') | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA | Government | annual subscription (10x monthly) | APPROVED | $29,990+/yr | $29,990+/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |

### REGIVANTA  (19 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| REGIVANTA | Starter | standard commercial plan | APPROVED | $199/mo | $199/mo | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Starter | annual subscription (10x monthly) | APPROVED | $1,990/yr | $1,990/yr | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Professional | standard commercial plan | APPROVED | $399/mo | $399/mo | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Professional | annual subscription (10x monthly) | APPROVED | $3,990/yr | $3,990/yr | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Business | standard commercial plan | APPROVED | $799/mo | $799/mo | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Business | annual subscription (10x monthly) | APPROVED | $7,990/yr | $7,990/yr | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Enterprise | standard commercial plan | APPROVED | $1,499+/mo | $1,499+/mo | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Enterprise | annual subscription (10x monthly) | APPROVED | $14,990+/yr | $14,990+/yr | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Government | standard commercial plan | APPROVED | Custom | Custom | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Government | annual subscription (10x monthly) | APPROVED | Custom | Custom | CONFLICT — marketing publishes a 9-tier ladder (PRICE-01) | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| REGIVANTA | Founding Small Business | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $199/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| REGIVANTA | Public Small Business | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $249/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| REGIVANTA | Business | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $399/mo | monthly | MARKETING PUBLISHED — CONFLICTS WITH BASELINE (PRICE-01) |
| REGIVANTA | Command | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $699/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| REGIVANTA | Command + Protect | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $999/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| REGIVANTA | MSP | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $1,499+/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| REGIVANTA | MSP Protect | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $2,499+/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| REGIVANTA | Enterprise | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $3,500+/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| REGIVANTA | Enterprise Private | marketing-proposed plan | PUBLISHED_MARKETING | none — not in approved baseline | none — not in repo baseline | $30,000–$150,000+/yr | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |

### QUALIVANTA + REGIVANTA Combined Suite  (10 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| QUALIVANTA + REGIVANTA Combined Suite | Starter | bundle (combined suite) | APPROVED | $349/mo | $349/mo | no price published | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Starter | annual subscription (10x monthly) | APPROVED | $3,490/yr | $3,490/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Professional | bundle (combined suite) | APPROVED | $799/mo | $799/mo | no price published | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Professional | annual subscription (10x monthly) | APPROVED | $7,990/yr | $7,990/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Business | bundle (combined suite) | APPROVED | $1,599/mo | $1,599/mo | no price published | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Business | annual subscription (10x monthly) | APPROVED | $15,990/yr | $15,990/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Enterprise | bundle (combined suite) | APPROVED | $2,999+/mo | $2,999+/mo | no price published | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Enterprise | annual subscription (10x monthly) | APPROVED | $29,990+/yr | $29,990+/yr | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Government | bundle (combined suite) | APPROVED | Custom | Custom | no price published | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA + REGIVANTA Combined Suite | Government | annual subscription (10x monthly) | APPROVED | Custom | Custom | no price published | annual | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |

### QUALIVANTA / REGIVANTA / COMBINED add-ons  (10 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Additional application | add-on (per application) | APPROVED | $49/mo | $49/mo | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Additional team member | add-on (per user) | APPROVED | $19/mo per member | $19/mo per member | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Additional 1,000 standard executions | add-on (usage-based) | APPROVED | $149 per 1,000 | $149 per 1,000 | not published on any marketing page | usage-based | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Extended evidence retention | add-on | APPROVED | $79/mo | $79/mo | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Advanced AI allowance | add-on | APPROVED | $149/mo | $149/mo | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Additional compliance framework | add-on | APPROVED | $199/mo | $199/mo | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | White-label reporting | add-on | APPROVED | $249/mo | $249/mo | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Managed QA services | managed service | APPROVED | $999+/mo | $999+/mo | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Managed security and compliance | managed service | APPROVED | $1,999+/mo | $1,999+/mo | not published on any marketing page | monthly | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |
| QUALIVANTA / REGIVANTA / COMBINED add-ons | Dedicated infrastructure | custom-contract offering | APPROVED | Custom | Custom | not published on any marketing page | custom | OWNER-APPROVED (baseline 2026-12-23) — NOT ACTIVATED |

### ARMA SYSTEM 360  (14 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| ARMA SYSTEM 360 | Individual / Family | individual subscription (beta) | BETA_PUBLISHED | none — no repo baseline | none — no repo baseline | $15.99/mo | monthly | BETA PUBLISHED — UNVERIFIED (no repo baseline) |
| ARMA SYSTEM 360 | Professional / Family+ | organizational subscription (beta) | BETA_PUBLISHED | none — no repo baseline | none — no repo baseline | $29.99/mo | monthly | BETA PUBLISHED — UNVERIFIED (no repo baseline) |
| ARMA SYSTEM 360 | Enterprise | enterprise plan (beta) | BETA_PUBLISHED | none — no repo baseline | none — no repo baseline | $79.99/mo | monthly | BETA PUBLISHED — UNVERIFIED (no repo baseline) |
| ARMA SYSTEM 360 | ARMA Alert + PATCHES | bundle add-on (beta) | BETA_PUBLISHED | none — no repo baseline | none — no repo baseline | $29.99/mo | monthly | BETA PUBLISHED — UNVERIFIED (no repo baseline) |
| ARMA SYSTEM 360 | ARMA Domus + Home Ghost | bundle add-on (beta) | BETA_PUBLISHED | none — no repo baseline | none — no repo baseline | $39.99/mo | monthly | BETA PUBLISHED — UNVERIFIED (no repo baseline) |
| ARMA SYSTEM 360 | ARMA Total Ghost Protection | bundle add-on (beta) | BETA_PUBLISHED | none — no repo baseline | none — no repo baseline | $59.99/mo | monthly | BETA PUBLISHED — UNVERIFIED (no repo baseline) |
| ARMA SYSTEM 360 | Enterprise / municipal pilot | custom-contract offering | BETA_PUBLISHED | none — no repo baseline | none — no repo baseline | Custom — 'pilot program, pricing customized based on facility count, integration needs, and deployment scope' | custom | BETA PUBLISHED — UNVERIFIED (no repo baseline) |
| ARMA SYSTEM 360 | School / Education | education plan | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — Education is a named segment (School / Education demo path) with no published price | custom | NOT PUBLISHED — NO SOURCE |
| ARMA SYSTEM 360 | Government / municipal | government plan | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — municipal deployments are pilot/custom only | custom | NOT PUBLISHED — NO SOURCE |
| ARMA SYSTEM 360 | ARMA Domus (standalone) | individual application (evidence slot) | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED | custom | NOT PUBLISHED — NO SOURCE |
| ARMA SYSTEM 360 | ARMA Sentinel (standalone) | individual application (evidence slot) | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED | custom | NOT PUBLISHED — NO SOURCE |
| ARMA SYSTEM 360 | ARMA Alert (standalone) | individual application (evidence slot) | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED | custom | NOT PUBLISHED — NO SOURCE |
| ARMA SYSTEM 360 | ARMA Command Center (standalone) | individual application (evidence slot) | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED | custom | NOT PUBLISHED — NO SOURCE |
| ARMA SYSTEM 360 | Armor Public Safety | individual application (evidence slot) | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED | custom | NOT PUBLISHED — NO SOURCE |

### OPERON CRM  (114 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| OPERON CRM — Geofence Business Edition | Solo Marketer | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $149/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Solo Marketer | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $126.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Business Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $249/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Business Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $211.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Agency | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $399/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Agency | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $339.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Agency Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $599/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Agency Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $509.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | White Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $799/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | White Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $679.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Enterprise | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $1499/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Geofence Business Edition | Enterprise | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $1274.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $29/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $24.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $79/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $67.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Elite | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | Elite | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $84.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | White-Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $199/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Small Business CRM | White-Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $169.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Self-Employed | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Self-Employed | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Small Business | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $69/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Small Business | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $58.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $84.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Business | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $149/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Business | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $126.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | White-Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $299/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | White-Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $254.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $84.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $149/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $126.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | White-Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $249/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Social Publisher Pro | White-Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $211.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $29/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $24.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $79/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $67.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Elite | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | Elite | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $84.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | White-Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $199/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Sports & Fitness CRM | White-Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $169.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $69/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $58.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $84.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $150/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $127.5/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | White Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $199/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Restaurant / Retail / Clubs CRM + POS | White Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $169.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $69/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $58.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $84.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Elite | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $149/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | Elite | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $126.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | White Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $299/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Real Estate CRM | White Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $254.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $69/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $58.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $84.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Elite | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $149/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | Elite | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $126.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | White Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $299/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Mortgage CRM | White Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $254.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $79/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $67.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $119/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $101.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Elite | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $169/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | Elite | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $143.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | White Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $299/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — E-Commerce CRM | White Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $254.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Starter | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Starter | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $41.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Growth | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $79/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Growth | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $67.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Pro | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $119/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Pro | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $101.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Elite | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $169/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | Elite | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $143.65/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | White Label | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $299/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Gun / FFL CRM | White Label | annual subscription (15% off monthly) | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $254.15/mo billed yearly (15% off) | annual | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — Professional CRM | Enterprise | custom-quoted plan | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — monthlyPrice null ('Custom scope for larger organizations') | custom | NOT PUBLISHED — NO SOURCE |
| OPERON CRM — Cannabis CRM | Starter | custom-quoted plan | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — monthlyPrice null (contact sales) | custom | NOT PUBLISHED — NO SOURCE |
| OPERON CRM — Cannabis CRM | Growth | custom-quoted plan | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — monthlyPrice null (contact sales) | custom | NOT PUBLISHED — NO SOURCE |
| OPERON CRM — Cannabis CRM | Pro | custom-quoted plan | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — monthlyPrice null (contact sales) | custom | NOT PUBLISHED — NO SOURCE |
| OPERON CRM — Cannabis CRM | Enterprise | custom-quoted plan | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — monthlyPrice null (contact sales) | custom | NOT PUBLISHED — NO SOURCE |
| OPERON CRM — Founding Beta | Founding Beta | founding / beta plan | APPROVED | $99/mo (OPERON_FOUNDING_BETA_MONTHLY_CENTS=9_900) | $99/mo | $99 Founding Beta · No Annual Discount | monthly | OWNER-APPROVED (paid beta) — NOT ACTIVATED |
| OPERON CRM — add-ons | Social Publisher Pro add-on | add-on | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — add-ons | Reputation Management | add-on | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $49/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — add-ons | Email Marketing Pro | add-on | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $29/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — add-ons | Integrations Plus | add-on | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $39/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — add-ons | Lead Generation | add-on | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | From $59/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — add-ons | Geofence Marketing | add-on | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | From $1,000 | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — managed geofence services | Local Geofence Campaign | managed service | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | Starting at $1,000 + client budget | one-time + monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — managed geofence services | Advanced / Multi-Location Geofence | managed service | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $1,500–$2,500+ + client budget | one-time + monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — managed geofence services | Enterprise / Event / Multi-Market Geofence | managed service | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $3,000+ custom + client budget | one-time + monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| OPERON CRM — managed geofence services | Ongoing Geofence Management | managed service | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $500+/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |

### PATCHES  (5 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| PATCHES | Essential | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $14.99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| PATCHES | Protect | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $29.99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| PATCHES | Ghost | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | $49.99/mo Ghost (paid beta) | $49.99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| PATCHES | Ghost Guard | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $69.99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |
| PATCHES | Black | standard commercial plan | PUBLISHED_MARKETING | none — no repo baseline | none — no repo baseline | $99.99/mo | monthly | MARKETING PUBLISHED — UNVERIFIED (no repo baseline) |

### ARMA CANNABIS SYSTEM  (1 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| ARMA CANNABIS SYSTEM | All plans | unresolved | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — no pricing on any accessible surface (internal ops dashboard only) | unknown | NOT PUBLISHED — NO SOURCE |

### LAW SHIELD (partner integration)  (1 rows)

| Family | Plan | Class | Classification | Approved | Repository | Live marketing | Billing | Status |
|---|---|---|---|---|---|---|---|---|
| LAW SHIELD (partner integration) | Partner program | partner integration | NOT_PUBLISHED | none — no repo baseline | none — no repo baseline | NOT PUBLISHED — partner program only, no consumer prices on armalawshield.com | unknown | NOT PUBLISHED — NO SOURCE |

### ARMA System 360 — subsystem price detail (from pricingTiers.ts)

| Subsystem | Beta | Production | Unit |
|---|---|---|---|
| armaAlert | basic: 15.99, standard: 29.99, premium: 79.99 | basic: 19, standard: 49, premium: 89 | USD/month |
| sentinel | tier1: 125, tier2: 250, tier3: 500 | tier1: 199, tier2: 399, tier3: 799 | USD/month |
| domus | basic: 15.99, standard: 29.99, premium: 79.99 | basic: 19.99, standard: 49.99, premium: 99.99 | USD/month |
| attorneyPortal | {'civilRights': 149, 'criminalDefense': 129, 'carCrashPI': 119, 'trialDays': 14, 'yearlyDiscountPct': 17, 'annual': {'civilRights': 1490, 'criminalDefense': 1290, 'carCrashPI': 1190}} |  | USD/month |
| crmPos | 39.99 | crmOnly: 69.99, crmWithMarketing: 89.99 | USD/month |
| addOns | {'elderGuardian': {'priceYearly': 100}} |  | USD/month |

### PATCHES DEFENCE — retail ladder conflict (three ladders)

**Ladder A — REPOSITORY canonical** (`convex/stripe/priceCatalog.ts` + `apps/web/app/plans/page.tsx`), annual = floor(monthly×12×0.90):

| Plan | Monthly | Annual | Devices |
|---|---|---|---|
| Essential | $14.99 | $161.89 | 1 |
| Protect | $24.99 | $269.89 | 2 |
| Ghost | $39.99 | $431.89 | 3 |
| Ghost Guard | $59.99 | $647.89 | 5 |
| Black | $89.99 | $971.89 | 7 |
| Family Guard | $129.99 | $1403.89 | 8 |

**Ladder B — PUBLISHED MARKETING** (live www.patchesdefense.com/plans, matches `packages/privacy-core/src/plans.ts`), annual = 10×monthly:

| Plan | Monthly | Annual | Devices |
|---|---|---|---|
| Essential | $14.99 | $149.00 | 1 |
| Protect | $29.99 | $299.00 | 2 |
| Ghost | $49.99 | $499.00 | 3 |
| Ghost Guard | $69.99 | $699.00 | 5 |
| Black | $99.99 | $999.00 | 7 |
| Family Guard | $129.99 | $1299.00 | 8 |

**Ladder C — `packages/privacy-core/src/plans.ts`** (zero importers): identical amounts to Ladder B (cents): essential $14.99, protect $29.99, ghost $49.99, ghost_guard $69.99, black $99.99, family_guard $129.99.

**Add-ons:** Emergency Wipe +$14.99/eligible device (PUBLISHED_MARKETING; repo plans page shows 'terms not finalized'). ARMA-integrated PATCHES add-ons (REPOSITORY, zero importers): alert_patches $29.99, domus_home_ghost $39.99, total_ghost $59.99.

**Paid beta (APPROVED, NOT ACTIVATED):** Ghost $49.99/mo paid beta granting Black-tier access; retail reference Black $99.99/mo.

**Family plan proposal (PROPOSED, not implemented):** family-plan options beginning at Protect, up to six devices. Not priced or published; existing `family_guard` (8 devices) is a different artefact.

**Non-priced tiers (PUBLISHED_MARKETING planning positions):** Executive $149/user/mo; Business from $199/mo; Enterprise/OEM/partner API custom contracts.


### OPERON CRM — plan categories (USD whole dollars/month)

| Category | Plans |
|---|---|
| small_business | Starter $29, Growth $49, Pro $79, Elite $99, White Label $199 |
| restaurant_retail | Starter $69, Growth $99, Pro $150, White Label $199 |
| professional | Self-Employed $49, Small Business $69, Growth $99, Business $149, White Label $299 |
| social_media | Starter $29, Growth $49, Pro $149, White Label $249 |

OPERON module add-ons: see detailRef (full add-on ladder: Storage, Contacts, Email, AI Boost/Plus/Pro/Power, additional users, locations, lead generation, reputation, Operon Geofence 99/199/399/749, social publisher, POS, e-commerce, gym, gun range, custom domain, branding, white-label, JONNIE AI, promotion network, developer/API packs, AI gateway, intelligence, reporting, automations, email marketing, document/proposal, e-signature, client portal, integrations, forms, setup fees, training, priority support, dedicated success)


### QUALIVANTA / REGIVANTA / Combined Suite / add-ons


**QUALIVANTA** — Starter $199/mo (APPROVED); Starter $1,990/yr (APPROVED); Professional $499/mo (APPROVED); Professional $4,990/yr (APPROVED); Business $999/mo (APPROVED); Business $9,990/yr (APPROVED); Enterprise $1,999+/mo (APPROVED); Enterprise $19,990+/yr (APPROVED); Government $2,999+/mo (APPROVED); Government $29,990+/yr (APPROVED)


**REGIVANTA** — Starter $199/mo (APPROVED); Starter $1,990/yr (APPROVED); Professional $399/mo (APPROVED); Professional $3,990/yr (APPROVED); Business $799/mo (APPROVED); Business $7,990/yr (APPROVED); Enterprise $1,499+/mo (APPROVED); Enterprise $14,990+/yr (APPROVED); Government Custom (APPROVED); Government Custom (APPROVED); Founding Small Business none — not in approved baseline (PUBLISHED_MARKETING); Public Small Business none — not in approved baseline (PUBLISHED_MARKETING); Business none — not in approved baseline (PUBLISHED_MARKETING); Command none — not in approved baseline (PUBLISHED_MARKETING); Command + Protect none — not in approved baseline (PUBLISHED_MARKETING); MSP none — not in approved baseline (PUBLISHED_MARKETING); MSP Protect none — not in approved baseline (PUBLISHED_MARKETING); Enterprise none — not in approved baseline (PUBLISHED_MARKETING); Enterprise Private none — not in approved baseline (PUBLISHED_MARKETING)


**QUALIVANTA + REGIVANTA Combined Suite** — Starter $349/mo (APPROVED); Starter $3,490/yr (APPROVED); Professional $799/mo (APPROVED); Professional $7,990/yr (APPROVED); Business $1,599/mo (APPROVED); Business $15,990/yr (APPROVED); Enterprise $2,999+/mo (APPROVED); Enterprise $29,990+/yr (APPROVED); Government Custom (APPROVED); Government Custom (APPROVED)


**QUALIVANTA / REGIVANTA / COMBINED add-ons** — Additional application $49/mo (APPROVED); Additional team member $19/mo per member (APPROVED); Additional 1,000 standard executions $149 per 1,000 (APPROVED); Extended evidence retention $79/mo (APPROVED); Advanced AI allowance $149/mo (APPROVED); Additional compliance framework $199/mo (APPROVED); White-label reporting $249/mo (APPROVED); Managed QA services $999+/mo (APPROVED); Managed security and compliance $1,999+/mo (APPROVED); Dedicated infrastructure Custom (APPROVED)


### Not standalone commercial software

- **TAYA** — internal FSTS technology system, not separately marketed. Repository add-on ladder (unverified): Social Publisher Pro $49, AI Blog Writer $39, Smart SEO Pro $29, Website Health Pro $19, Accessibility Pro $19, Forms Pro $24.

- **SERVEXA** — internal FSTS technology system, not separately marketed. Repository plans (unverified): Starter $29, Professional $79, Business $199 (no self-serve checkout).

- **Law Shield** — independent partner system (partner-owned), custom quote, no public price list.

- **ARMA Cannabis System** — NOT_PUBLISHED; no pricing config in source; pricing is internal-only and never sent to the standalone frontend.


### Outstanding owner pricing decisions

1. Designate the authoritative PATCHES retail ladder (A: repository canonical 14.99/24.99/39.99/59.99/89.99/129.99 with 10% annual discount, or B: published marketing 14.99/29.99/49.99/69.99/99.99/129.99 with 10x annual).
2. Confirm whether the $49.99 Ghost paid beta (granting Black) is still the approved beta construct.
3. Approve or reject the family-plan proposal (up to six devices from Protect).
4. Decide whether Executive / Business / Enterprise get prices or remain agreement-only.
5. Approve the ARMA-integrated PATCHES add-on prices (alert_patches 29.99, domus_home_ghost 39.99, total_ghost 59.99) and whether they enter the Stripe catalogue.
6. Approve the Emergency Wipe add-on price (+$14.99/device) for the repository plans page.


---

## P0-09 — Final checkpoint

**Actual configuration changes:** three (ARMA P0-01 repairs PR #39 `e9eb0b9`; OPERON
lib/password.ts guard + isolation tests PR #139 `06ee785`; this Addendum 020 evidence,
report, pricing matrix and prepared contract). No production activation, no Stripe writes,
no destructive DB changes.

**Verified deployment inventory:** 14 deployments live on `/version`
`20261221T010119Z-bbaa04ba5dc8`; 22 Convex projects; ARMA dev `striped-lemur-561` in the
Chat 1 backup register.

**Confirmed security findings and repair scope:** ARMA 386 functions repaired across 88
files (1,104 reviewed); OPERON `lib/password.ts` public bcrypt actions guarded; 17
zero-consumer SERVEXA vars; 25 zero-consumer PATCHES-website vars; stale PATCHES marketing
ladder.

**Open PRs and exact commits (none merged):**

| Repo | PR | Commit | Merged |
| --- | --- | --- | --- |
| thefsts-arma-system-360-platform | #39 | `e9eb0b9` | No |
| operon-crm | #138 | `e7115ce` | No |
| operon-crm | #139 | `06ee785` | No |
| lawshield | #42 | `e9efa75` | No |
| fsts-ai-hub | Addendum 020 | (this commit) | No |

**Authenticated verification evidence:** Convex `/version` probes (14/14 HTTP 200); Vercel
project/env/deployment API reads; live bundle inspection (OPERON Clerk key, PATCHES marketing
ladder); static test suites (ARMA 89/89, OPERON static check PASS).

**Backup coverage:** 13 deployments across 7 projects transferred to Chat 1; awaiting receipt
confirmation before classifying any system backup-ready.

**Remaining owner-only tasks:** designate the authoritative PATCHES retail ladder (A vs B);
confirm the $49.99 Ghost paid beta; approve/reject the family-plan six-device proposal;
approve ARMA-integrated PATCHES add-on prices and Emergency Wipe price; add OPERON Clerk keys
to preview/development scopes; create the ARMA Cannabis dev Convex deployment in project
3096074; supply ARMA Cannabis Clerk keys (reuse `app_3O8U4ENmrcB9JfEa5tc5du37MmY`); approve
merge of PRs #39, #138, #139, #42; rotate PATCHES credentials after runtime-consumer
verification; grant a live-scope Stripe key if live-catalog reconciliation is required.

**Configuration completion estimates:** ARMA System 360 — security repair complete (dev),
production activation closed. OPERON CRM — auth repair + tests complete, env scoping fix
pending owner. PATCHES DEFENCE — credential isolation prepared, ladder decision pending
owner. ARMA Cannabis — binding verified, dev Convex + Clerk keys pending owner. TAYA/SERVEXA
— config matrix complete, duplication removal pending. Law Shield — PR #42 reviewed, Cannabis
contract prepared. Pricing — full matrix complete, approval gate closed.

**Production restart readiness:** NOT READY — production activation closed; owner approvals
and Chat 1 foundational hub work outstanding.

**Development restart readiness:** READY — security repairs landed on branches, tests green,
configuration matrix documented.

---

*Prepared by FSTS Master Configuration PM — Chat 2. Read-only reconciliation plus the
owner-authorized development-only ARMA System 360 security repairs. No credential values
included. No production activation, no Stripe writes, no destructive database changes.*
