# Batch 010 Addendum 007 — Provider Access Verification Report

**Workstream:** FSTS Master Configuration PM — Chat 2
**Date:** 2026-12-29
**Status:** Read-only verification. No Stripe catalogue change, no production activation, no new spending, no destructive changes. Stripe approval gate remains **CLOSED**.
**Machine-readable record:** `config/integrations.json` → `batch010Addendum007`

---

## 1. Purpose

Addendum 005 and Addendum 006 both recorded that every provider control plane was unreachable from this chat because the environment contained only a GitHub token scoped to `thefsts/fsts-ai-hub`. The owner has now supplied credentials for GitHub, Cloudflare (API token, account id, R2 S3 keys), Sentry, UptimeRobot and Stripe. This report records what those credentials actually unlock, verified by live API calls made this session. All checks were **read-only**; no provider object was created, modified or deleted.

---

## 2. Verification results

| Provider | Result | What was verified | Access classification |
|---|---|---|---|
| **GitHub** | ✅ Authenticated | Token identity `thefsts` (user id 265047701); `thefsts/fsts-ai-hub` returns 200 with `admin`, `maintain`, `push`, `triage`, `pull` | Full access to the one selected repository only |
| **Cloudflare API** | ✅ Authenticated | `GET /accounts` returns account `e795d72e1d78e7db7be43141e19a5c47` ("Amorebey@gmail.com's Account", type standard) | Account-level token; **0 zones** returned |
| **Cloudflare R2** | ✅ Authenticated | SigV4 `ListBuckets` returns two buckets: `fsts-qualivanta-production`, `fsts-regivanta-production` | Read access; both buckets currently **empty** (KeyCount 0) |
| **Sentry** | ✅ Authenticated | Org `full-stack-tech-solutions` ("Full Stack Tech & Solutions", id 4511976272494592); **2 projects only** | Org read; 2 projects |
| **UptimeRobot** | ✅ Authenticated (read-only) | `getMonitors` returns **4 monitors** | Read-only key; `getAccountDetails` returns `not_authorized` (expected for a read-only key) |
| **Stripe** | ✅ Authenticated (restricted test key) | `GET /v1/products`, `/v1/prices`, `/v1/coupons`, `/v1/payment_links`, `/v1/webhook_endpoints` all return 200 with **empty lists** on `acct_1TGTcD9BDJqAz1O3` | Read on catalogue objects; no `balance_read`, `customer_read`, `subscription_read`, `connected_account_read` |
| **Vercel** | ❌ Not supplied | No credential provided this session | Blocked — no credentials |
| **Convex** | ❌ Not supplied | No credential provided this session | Blocked — no credentials |
| **Clerk** | ❌ Not supplied | No credential provided this session | Blocked — no credentials |

**Note on the Cloudflare token:** `GET /user/tokens/verify` returns 401 for this token because it is an **account-owned** token, not a user token. The token itself is valid — `GET /accounts` and `GET /accounts/{id}/r2/buckets` succeed with it. This is a normal Cloudflare behaviour, not a credential failure.

---

## 3. Findings

### 3.1 Cloudflare DNS is not managed in this account

`GET /zones?per_page=50` returns `success: true` with an empty result set (total_count 0). The account holds **no DNS zones**, so the `arma360systems.com`, `patchesdefense.com`, `qualivanta.tech` and `regivanta.com` zones are managed elsewhere (most likely at the registrar or in a separate Cloudflare account). This means the DNS-level configuration work (e.g. the `portal.arma360systems.com` and `app.arma360systems.com` 404 `DEPLOYMENT_NOT_FOUND` hosts recorded in Addendum 005) cannot be corrected from this token and must be handled in the account that actually holds the zones.

### 3.2 R2 buckets exist but are empty

Two production buckets exist — `fsts-qualivanta-production` and `fsts-regivanta-production` — matching the two foundational systems. Both return `KeyCount 0`. They are provisioned and reachable but hold no objects, so no hub storage binding currently depends on stored content. There are **no R2 buckets for ARMA, OPERON, PATCHES, TAYA or SERVEXA**, which is consistent with those systems not yet having a shared-hub object-storage binding.

### 3.3 Monitoring coverage is limited to the two foundational systems

UptimeRobot monitors (read-only verified):

| Monitor id | Name | URL | Status | Interval |
|---|---|---|---|---|
| 805104796 | QUALIVANTA System | https://app.qualivanta.tech | 2 (up) | 300s |
| 805104865 | QUALIVANTA Website | https://www.qualivanta.tech | 2 (up) | 300s |
| 805104633 | REGIVANTA System | https://app.regivanta.com | 2 (up) | 300s |
| 805104775 | REGIVANTA Website | https://www.regivanta.com | 2 (up) | 300s |

Sentry projects (verified): `qualivanta-system` (javascript-nextjs) and `regivanta-system` (javascript-nextjs) only.

**Gap:** there are **no UptimeRobot monitors and no Sentry projects** for ARMA System 360, OPERON CRM, PATCHES, ARMA Cannabis System, TAYA, SERVEXA or Law Shield. Live HTTP checks this session confirm these surfaces are up (`www.arma360systems.com` 200, `www.patchesdefense.com` 200, `app.patchesdefense.com` 200, and the four monitored hosts all 200), so the gap is observability coverage, not availability. The UptimeRobot key is read-only and cannot create monitors; Sentry access is org read with `project:releases` and `event:write` but the token was not exercised for project creation and no project was created.

### 3.4 Stripe catalogue is confirmed empty

`products`, `prices`, `coupons`, `payment_links` and `webhook_endpoints` all return empty lists on the test account `acct_1TGTcD9BDJqAz1O3`. This independently confirms the approval gate is **CLOSED** and that no product or price has been created — consistent with the Addendum 006 Stripe mapping plan (`PREPARED — PENDING_APPROVAL — NOT CREATED`). The restricted key cannot read customers or subscriptions, and no write operation was attempted.

---

## 4. What this unlocks and what remains blocked

**Unlocked (read/verify):** GitHub repository work (branch, commit, PR) on `thefsts/fsts-ai-hub`; Cloudflare account and R2 bucket inspection; Sentry org/project inspection; UptimeRobot monitor inspection; Stripe catalogue read.

**Still blocked:** Vercel (project/env configuration, the `VITE_CONVEX_URL` correction, `ignoreCommand` settings); Convex (function deployment, `ARMA_TRUSTED_ISSUER`, geofence project deployment); Clerk (auth configuration); Cloudflare DNS zone changes (zones not in this account); any Stripe write (gate closed by owner instruction, and the key is restricted).

The carried configuration gaps from prior batches therefore remain open: `VITE_CONVEX_URL` on `arma-sentinel`/`arma-command-center` pointing at a dead project, and `ARMA_TRUSTED_ISSUER` unset on the FSTS API Hub.

---

## 5. Recommended next owner actions

1. Supply Vercel, Convex and Clerk credentials (or apply the carried corrections directly) so the remaining provider-side configuration can be executed.
2. Identify the Cloudflare account/registrar that holds the `arma360systems.com` and `patchesdefense.com` DNS zones so the `portal.`/`app.` 404 hosts can be corrected.
3. Decide whether to add UptimeRobot monitors and Sentry projects for the seven systems (requires a write-capable UptimeRobot key and confirmation of Sentry project creation).
4. Keep the Stripe gate closed until the full pricing matrix is approved; when approved, a key with `products:write`/`prices:write` will be required to create the three proposed add-on products.

---

## 6. What this session did and did not do

**Did:** authenticated every supplied credential; verified scopes with read-only calls; confirmed the Stripe catalogue is empty; identified the monitoring coverage gap and the empty R2 buckets; recorded the Cloudflare zero-zone finding; wrote this report and the `batch010Addendum007` block in `config/integrations.json`.

**Did not:** create, modify or delete any provider object; create any Stripe product or price; deploy anything; spend; activate production; or invent any price.
