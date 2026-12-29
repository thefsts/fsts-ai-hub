# Batch 010 Addendum 017 — P0 Portfolio Configuration, Security and Backup Completion Report

- **Workstream:** FSTS Master Configuration PM — Chat 2
- **Date:** 2026-12-29 (UTC)
- **Scope:** ARMA System 360, OPERON CRM, PATCHES DEFENCE, ARMA Cannabis System, TAYA, SERVEXA, Law Shield, plus portfolio-wide Convex backup/DR, centralized hub readiness, monitoring and master pricing.
- **Convex version observed across all 13 authoritative deployments:** `20261221T010119Z-bbaa04ba5dc8` (all HTTP 200 on `/version`).
- **Approval gate:** CLOSED. No Stripe writes, no new spending, no plan upgrades, no production activation, no history rewriting. All commits authored/committed as `thefsts <amorebey@gmail.com>`.
- **Evidence file:** `config/portfolio-configuration-evidence-chat2-batch010-addendum017.json`

Configuration completion percentages below use the stated basis: *verified-complete configuration items ÷ total assessed configuration items for that system*. They are configuration percentages only and do not represent software functionality.

---

## Live changes applied this addendum

| ID | System | Change | Result |
|---|---|---|---|
| CHANGE-017-01 | ARMA | Deleted unused frontend secret `CLERK_SECRET_KEY` from Vercel `arma-sentinel` (prod/preview/dev) | HTTP 200 |
| CHANGE-017-02 | ARMA | Deleted unused frontend secret `CLERK_SECRET_KEY` from Vercel `arma-command-center` (prod/preview/dev) | HTTP 200 |
| CHANGE-017-03 | ARMA | Deleted unused frontend secret `CLERK_SECRET_KEY` from Vercel `arma-attorney-portal` (prod) | HTTP 200 |
| CHANGE-017-04 | OPERON | Opened PR #138 adding `requireLegacyAuthAllowed()` guard to `authActions.login` and `verifyPasswordAction` (P0 legacy identity fallback) | PR open, not merged |

All three `CLERK_SECRET_KEY` deletions are safe: no app under `apps/` (and no legacy `arma-v2-platform` app) consumes `CLERK_SECRET_KEY`; these are pure Vite static projects with no server runtime.

---

## 1. ARMA System 360 (Convex 1799071 — prod `wry-starling-882`, dev `striped-lemur-561`)

1. **Configuration completion:** ~55% — basis: 8/8 app Convex bindings verified, 3/3 unused frontend secrets contained, but production Clerk instance, 2 legacy build roots, 4 missing issuer-domain bindings and all monitoring remain open (≈11 of 20 assessed items complete).
2. **Changes completed:** CHANGE-017-01..03 secret containment; confirmed all 8 apps bind prod→`wry-starling-882` and preview/dev→`striped-lemur-561`.
3. **Remaining tasks:** production Clerk instance decision; switch `arma-alert`/`arma-attorney-portal` build roots to `apps/*`; add `CLERK_JWT_ISSUER_DOMAIN` to `arma-domus`, `arma-alert`, `arma360-admin/schools/partner`; monitoring.
4. **GitHub errors:** none. 4 open PRs on `thefsts-arma-system-360-platform` (#38, #37, #36, #34) awaiting review.
5. **Vercel errors:** none. All 8 apps READY @ `7368a90`.
6. **Convex errors:** none. prod+dev `/version` 200; `/health` → `{status:ok, service:arma-convex}`.
7. **Clerk/provider errors:** prod and dev share test-mode Clerk instance `prepared-molly-42` (`pk_test_…`). No production Clerk instance.
8. **Backup readiness:** blocked (see §8).
9. **Monitoring readiness:** none (see §11).
10. **Centralized hub dependencies:** internal FSTS hubs; configuration not operational.
11. **Authenticated functional verification:** not performed — no authenticated session available in this lane; unauthenticated HTTP probes 200 on sentinel/command/domus/alert/admin/schools/partner/attorney-portal.
12. **Remaining software functionality:** Sentinel Geofence, Domus Child Watch, PATCHES integrated add-ons have no canonical implementation. Product ownership preserved: Weapons Detection + security Geofence → Sentinel; Elderly safety, Teen Driver, Child Watch with Geofence → Domus; Traffic Stop Mode, Home Ghost, Ghost Perimeter → PATCHES DEFENCE; Law Shield optional independent partner integration.
13. **Owner actions:** ARMA-R2 (prod Clerk instance), ARMA-R3 (build roots), ARMA-R4 (issuer domain on 4 apps), ARMA-R5 (build incomplete features?).
14. **Estimated remaining work:** 1–2 days configuration once Clerk instance and build-root decisions are made.
15. **Development restart readiness:** ready for config; feature restart NOT authorized.
16. **Production readiness:** NOT production-ready (test-mode Clerk, missing issuer bindings, incomplete features).

## 2. OPERON CRM (Convex 1818848 — prod `groovy-mouse-304`, dev `nautical-buffalo-821`)

1. **Configuration completion:** ~60% — basis: prod health independently verified, preview protection and credential separation verified, P0 fix prepared; Dispatch authorization, dev Clerk isolation confirmation and monitoring open (≈9 of 15 items complete).
2. **Changes completed:** PR #138 (legacy auth guard). Independently confirmed prod `/health` → 200 `ok:true, stripeMode:test, missingRequired:[], warnings:[]` (Chat 1's health repair verified). Confirmed preview protection (`ssoProtection` + `gitForkProtection`) and `VITE_CONVEX_URL` split (CHANGE-014-01/02 still applied).
3. **Remaining tasks:** merge PR #138; repair Dispatch authorization (`requireCurrentOrgMember` zero callers); confirm dev Clerk isolation; supply Stripe/Resend keys for dev.
4. **GitHub errors:** none. 8 open PRs incl. #138 (new), #137, #135, #134, #133, #132, #131, #130, #129, #125.
5. **Vercel errors:** none. `operon-crm` READY.
6. **Convex errors:** dev `/health` 200 `ok:true` with 2 warnings (no `STRIPE_SECRET_KEY_TEST`, no `RESEND_API_KEY`). Dev function count (2,163, reported by Chat 1) not independently countable from this lane.
7. **Clerk/provider errors:** `CLERK_JWT_ISSUER_DOMAIN` set in prod. Stripe secret keys absent from prod envStatus (only price IDs present).
8. **Backup readiness:** blocked (§8).
9. **Monitoring readiness:** none (§11).
10. **Centralized hub dependencies:** internal hubs, not operational.
11. **Authenticated functional verification:** not performed (no authenticated session).
12. **Remaining software functionality:** Dispatch authorization gap; geofence, campaigns, workforce, social, CRM/billing modules present. No direct OPERON→ARMA DB connection observed.
13. **Owner actions:** merge PR #138; fix Dispatch authz; provide Stripe/Resend keys.
14. **Estimated remaining work:** 1–2 days after PR review.
15. **Development restart readiness:** ready for config.
16. **Production readiness:** NOT production-ready (P0 pending merge; Dispatch authz; Stripe keys).

**P0 — Legacy identity fallback:** `auth.ts` mutations are gated by `requireLegacyAuthAllowed()` (throws when `CLERK_JWT_ISSUER_DOMAIN` is set — it is set in prod). `authActions.ts` `login` and `verifyPasswordAction` accepted legacy `simpleHash` (weak non-cryptographic hash, `lib/utils.ts:simpleHash`) **without** the guard; `authActions` is referenced nowhere in the frontend or other convex modules, making it a publicly-callable unguarded legacy login surface in production. PR #138 adds the guard to both actions (fail-closed when Clerk is configured, unchanged when not). **Status: resolved in PR, pending merge/deploy.**

## 3. PATCHES DEFENCE (Convex 2888066 — prod `handsome-gopher-116`, dev `combative-peacock-959`)

1. **Configuration completion:** ~50% — basis: system/website separation, partner creds, mobile env, pricing inventory and deployment states verified; marketing-site secret containment, Stripe separation confirmation and monitoring open (≈8 of 16 items complete).
2. **Changes completed:** verification only; no live writes (Stripe gate closed).
3. **Remaining tasks:** contain server secrets on marketing site; confirm Stripe test/live separation; confirm Clerk prod/dev instance separation; remove dead `packages/privacy-core/src/plans.ts`; monitoring.
4. **GitHub errors:** none. 9 open PRs (#25, #24, #23, #19, #18, #17, #15, #14, #12).
5. **Vercel errors:** `patches-website` latest production deployment CANCELED @ `f56b298` (docs-only commit — benign); last READY @ `ae77ab5`. `patches-system` READY @ `f56b298`.
6. **Convex errors:** prod `/health` 404 (no route); dev HTTP actions disabled. Both `/version` 200.
7. **Clerk/provider errors:** Clerk configured on both projects; instance separation unconfirmed. **Marketing-site sensitive-variable audit:** `patches-website` (marketing site) carries `CHECKR_API_KEY`, `CLERK_SECRET_KEY`, `CONVEX_DEPLOY_KEY`, `GITHUB_ACCESS_TOKEN`, `OPENAI_API_KEY`, `RESEND_API_KEY`, `SENTRY_AUTH_TOKEN/ORG/PROJECT`, `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `SUPABASE_SERVICE_ROLE_KEY`, `REGIVANTA_DEMO_*` — server secrets on a marketing site.
8. **Backup readiness:** blocked (§8).
9. **Monitoring readiness:** Sentry env present on website but no Sentry project exists for PATCHES; no UptimeRobot monitor.
10. **Centralized hub dependencies:** internal hubs, not operational.
11. **Authenticated functional verification:** not performed.
12. **Remaining software functionality:** PATCHES integrated add-ons incomplete. Pricing inventory recovered: 6 tiers (integer cents, matches website); legacy `plans.ts` conflict for 5/6 plans (dead, zero importers); family-plan proposal not in source (preserved for owner review); beta pricing retained; documented add-ons retained. ARMA partner entitlement contracts verified present (`ARMA_PARTNER_CLIENT_ID/SECRET`); no unapproved integrations activated.
13. **Owner actions:** contain marketing-site secrets; confirm Stripe/Clerk separation; resolve pricing conflict; family-plan decision.
14. **Estimated remaining work:** 1–2 days after owner decisions.
15. **Development restart readiness:** ready for config.
16. **Production readiness:** NOT production-ready (marketing-site secret exposure; unconfirmed Stripe/Clerk separation).

## 4. ARMA Cannabis System (Convex 3096074 — existing production `proficient-marmot-12`)

1. **Configuration completion:** ~15% — basis: scaffold reviewed, but Vercel binding mismatched, 0 env vars, no Clerk app, undiscovered dev deployment, no monitoring (≈2 of 14 items complete).
2. **Changes completed:** repository/PR #1/branch review only; no live writes.
3. **Remaining tasks:** relink Vercel project; reconcile `gregarious-seahorse-139`; configure Clerk + Convex env mapping + Vercel env; hub integration config; monitoring.
4. **GitHub errors:** none. PR #1 open (base main `2cf7fac`, +5122/−126, 102 files, "DO NOT MERGE until PM review").
5. **Vercel errors:** **binding mismatch** — project `arma-cannabis-security-logistics` linked to `fstechsolutions/fs-cannabis-dashboard-app` (repoId 722091802, branch `master`, framework nextjs, `sourceless:true`), zero deployments, domain `fs-cannabis-dashboard-app.vercel.app`.
6. **Convex errors:** `proficient-marmot-12` HTTP actions disabled. **Undiscovered deployment `gregarious-seahorse-139` is live (HTTP 200) but not in the Convex team project inventory.**
7. **Clerk/provider errors:** no independent Clerk application configured yet.
8. **Backup readiness:** blocked (§8).
9. **Monitoring readiness:** none.
10. **Centralized hub dependencies:** contract-only via API Hub (`packages/shared` contracts alertArma/apiHub/complianceCore); not operational.
11. **Authenticated functional verification:** not performed.
12. **Remaining software functionality:** scaffold only (apps/web-cannabis, convex schema/rbac/audit/integrations, security gates, CI). `armacannabis.com` deferred to January 2027 — not purchased or activated. Config requirements prepared for grow facilities, dispensaries, delivery, secure transportation, future state-level integrations.
13. **Owner actions:** relink Vercel project; reconcile dev deployment; configure Clerk/Convex/env; review PR #1.
14. **Estimated remaining work:** 3–5 days (binding + Clerk + env + review).
15. **Development restart readiness:** scaffold ready; PR #1 pending PM review.
16. **Production readiness:** NOT production-ready.

## 5. TAYA (Convex 2527710 — prod `uncommon-cobra-336`, dev `clean-marlin-94`)

1. **Configuration completion:** ~55% — basis: bindings and system/website separation verified, but stale doc references and monitoring open (≈7 of 13 items complete).
2. **Changes completed:** verification only.
3. **Remaining tasks:** confirm `clean-marlin-94` authoritative; correct stale doc references; configure monitoring.
4. **GitHub errors:** none. 3 open PRs (#64, #63, #8).
5. **Vercel errors:** `taya-system` READY @ `e10cef5`; `taya-website` READY @ `49525e8` (earlier CANCELED @ `409d2b8`).
6. **Convex errors:** prod `/health` 404; dev HTTP actions disabled. Both `/version` 200.
7. **Clerk/provider errors:** Clerk configured on `taya-system` (incl. `VITE_CLERK_PROXY_URL` = `https://fstsclientsystem.com/api/clerk-proxy`). `taya-website` has 0 env vars (repo `TAYA-Website` not in workspace).
8. **Backup readiness:** blocked (§8).
9. **Monitoring readiness:** none.
10. **Centralized hub dependencies:** internal hubs, not operational.
11. **Authenticated functional verification:** not performed.
12. **Remaining software functionality:** internal FSTS technology system (not standalone commercial). Stale `clean-marlin-94` references in docs only.
13. **Owner actions:** confirm dev deployment; monitoring.
14. **Estimated remaining work:** 0.5–1 day.
15. **Development restart readiness:** ready for config.
16. **Production readiness:** configuration mostly complete; monitoring pending.

## 6. SERVEXA (Convex 2866614 — prod `whimsical-ibex-864`, dev `wooden-eel-922`)

1. **Configuration completion:** ~55% — basis: bindings and separation verified, Sentry env present; provider credential isolation and monitoring open (≈7 of 13 items complete).
2. **Changes completed:** verification only.
3. **Remaining tasks:** confirm provider credential isolation; configure monitoring.
4. **GitHub errors:** none. 0 open PRs.
5. **Vercel errors:** `portal-servexa-system` READY @ `fbe21ca`; `portalservexa-website` READY @ `fbe21ca`.
6. **Convex errors:** prod and dev HTTP actions disabled; `/version` 200.
7. **Clerk/provider errors:** Clerk configured (`CLERK_JWT_ISSUER_DOMAIN`, `CLERK_SECRET_KEY`). `SENTRY_*` env present on system project; no Sentry project exists for SERVEXA.
8. **Backup readiness:** blocked (§8).
9. **Monitoring readiness:** Sentry env present, no project; no UptimeRobot monitor.
10. **Centralized hub dependencies:** internal hubs, not operational.
11. **Authenticated functional verification:** not performed.
12. **Remaining software functionality:** internal FSTS technology system (not standalone commercial). 22 env vars on system project incl. `FSTS_*`, `GITHUB_ACCESS_TOKEN`, `RESEND_API_KEY`.
13. **Owner actions:** confirm provider credential isolation; monitoring.
14. **Estimated remaining work:** 0.5–1 day.
15. **Development restart readiness:** ready for config.
16. **Production readiness:** configuration mostly complete; monitoring pending.

## 7. Law Shield (Convex 3095920 — prod `perfect-capybara-241`, dev `modest-aardvark-280`)

1. **Configuration completion:** ~50% — basis: routes fail-closed, signed receiver and processor present; auth provider unverified, Clerk issuer unconfirmed, monitoring open (≈7 of 14 items complete).
2. **Changes completed:** verification only.
3. **Remaining tasks:** resolve missing Convex authentication provider (coordinate Chat 1); confirm independent Clerk issuer; confirm partner authorization for backup/retention; monitoring.
4. **GitHub errors:** none. PR #41, #27, #26 plus dependabot PRs open.
5. **Vercel errors:** `lawshield-system` READY @ `8154fa2`; `law-shield-website` CANCELED @ `8154fa2` (docs-only, benign), last READY @ `764ed74`.
6. **Convex errors:** prod `/health` 404; dev HTTP actions disabled; `/version` 200.
7. **Clerk/provider errors:** independent Clerk configured (`CLERK_SECRET_KEY` prod, publishable keys); independent issuer not independently confirmed. **Missing Convex authentication provider reported by Chat 1 — coordination required.**
8. **Backup readiness:** blocked (§8); must respect independent partner authorization — no consolidation into shared FSTS bucket.
9. **Monitoring readiness:** none.
10. **Centralized hub dependencies:** ARMA partner integration via `arma-lawshield.v1` contract; production transfers NOT enabled (`LAW_SHIELD_ARMA_INTEGRATION_DISABLED` set in prod).
11. **Authenticated functional verification:** production routes fail-closed verified — `/v1/matters` → 400 `MISSING_SECURITY_HEADERS`; `/arma/processor` → 401. Synthetic dev-only integration tests not run (dev HTTP actions disabled).
12. **Remaining software functionality:** signed ARMA receiver, durable evidence processor, evidence receipts, replay protection, tenant/legal-matter isolation, attorney authorization — present in source; independent legal records and privileged evidence remain within Law Shield. Law Shield is not an FSTS-owned commercial product.
13. **Owner actions:** resolve auth provider with Chat 1; confirm Clerk issuer; confirm partner backup authorization.
14. **Estimated remaining work:** 1–2 days after Chat 1 coordination.
15. **Development restart readiness:** ready for config.
16. **Production readiness:** fail-closed and safe; integration disabled pending authorization.

---

## 8. Convex backup and disaster recovery (portfolio-wide) — BLOCKED

**Status: blocked — owner action required.** `CONVEX_DEPLOY_KEY` is a team-level Platform API key (`v2`), rejected by the Convex CLI ("Please set CONVEX_DEPLOY_KEY to a new key…"). The Convex Platform API exposes no backup route (404 `RouteNotFound`), and the Convex dashboard requires sign-in (401 `/api/auth/session`). No authenticated session exists in this lane. Consequently: no existing backup inventory could be read, plan entitlements could not be read, and **no baseline backup could be created**.

Requirements documented for execution once access is provided: per-deployment baseline backups for all 13 authoritative deployments; daily production + weekly development backups where plan supports; include file storage; backup required before major schema/deployment changes; encrypted archival retention; verified access isolation (no shared unrestricted bucket); documented restore procedures and isolated restoration tests; recorded cost estimates. Law Shield backup/retention must respect its independent partner authorization. No plan upgrades or chargeable storage initiated.

## 9. Centralized service readiness

Configuration present, **not operational** (no connection claimed operational merely because configuration is present). Projects: FSTS Compliance Core (3046274, dev `dusty-kookabura-339`), FSTS API Hub (3046278, dev `merry-mockingbird-631`), FSTS AI Hub (3045957, dev `standing-dotterel-776`), QUALIVANTA (2890657, prod `helpful-woodpecker-132`, dev `optimistic-caiman-593`), REGIVANTA (2873550, prod `perfect-ferret-465`, dev `vivid-pony-158`). No centralized infrastructure duplicated. System registrations, scoped identities, credential references, tenant bindings and governed integration contracts prepared for coordination with Chat 1.

## 10. Monitoring configuration — BLOCKED

Sentry org `full-stack-tech-solutions` has only 2 projects (`qualivanta-system`, `regivanta-system`); project creation returns 403/500 (read-only token). UptimeRobot has only 4 monitors (QUALIVANTA/REGIVANTA System+Website); `newMonitor`/`getAccountDetails` return `not_authorized` (read-only key). **No FSTS portfolio system has any Sentry project or UptimeRobot monitor.** Required coverage prepared: Sentry error monitoring, UptimeRobot availability, Convex backup-failure monitoring, deployment health, provider connectivity, security/configuration failures — all within approved plan limits once write credentials are provided.

## 11. Master pricing reconciliation

Inventory recovered for ARMA System 360, OPERON CRM (8 `STRIPE_PRICE_*` IDs), PATCHES DEFENCE (6 tiers, integer cents; legacy `plans.ts` conflict; family-plan proposal not in source; beta pricing retained), ARMA Cannabis (no published commercial pricing — none invented); QUALIVANTA/REGIVANTA pricing coordinated with Chat 1. Law Shield partner pricing separated from FSTS-owned commercial products. **No price carries an owner-approval artefact; `ownerApprovalStatus = NONE`. The Stripe approval gate remains CLOSED.** Classification vocabulary applied: Not investigated / Blocked by repository access / Published but unverified / Historical pricing / Owner-approved pricing / Custom quote / Not published after verified investigation.

---

## Portfolio summary

| System | Config % | Backup | Monitoring | Prod ready |
|---|---|---|---|---|
| ARMA System 360 | ~55% | blocked | none | No |
| OPERON CRM | ~60% | blocked | none | No (P0 in PR) |
| PATCHES DEFENCE | ~50% | blocked | none | No |
| ARMA Cannabis | ~15% | blocked | none | No |
| TAYA | ~55% | blocked | none | Config mostly complete |
| SERVEXA | ~55% | blocked | none | Config mostly complete |
| Law Shield | ~50% | blocked | none | Fail-closed; integration disabled |

**Blockers (owner action):** Convex CLI/dashboard access (backups, env writes, function count); Sentry project-create permission; UptimeRobot write permission; Vercel relink for `arma-cannabis-security-logistics`; reconciliation of undiscovered Convex deployment `gregarious-seahorse-139`.
