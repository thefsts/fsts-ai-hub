# Batch 010 Addendum 006 — ARMA Product and Add-On Ownership Correction Report

**Workstream:** FSTS Master Configuration PM — Chat 2
**Date:** 2026-12-29
**Status:** Configuration and existing-functionality reconciliation only. No new feature development, no production activation, no new spending, no destructive changes, no duplicate databases, no duplicate geofence services, no duplicate billing. Stripe approval gate remains **CLOSED**.
**Machine-readable evidence:** `config/pricing-evidence-chat2-batch010-addendum006.json`
**Supersedes:** the add-on ownership entries in `config/pricing-evidence-chat2-batch010-addendum004.json` (Teen Driver parent product, Child Watch and Weapons Detection resolution).

---

## 1. Owner directive and correction

The owner confirmed the commercial ownership of three ARMA add-ons that the Addendum 004 recovery had left unresolved or mis-parented:

| Add-on | Owner-confirmed commercial owner | Prior Chat 2 record | Correction |
|---|---|---|---|
| **Weapons Detection** | **ARMA Sentinel** | Unresolved — Blocked by repository access | Ownership resolved to ARMA Sentinel |
| **Teen Driver** | **ARMA Domus** | Recorded under ARMA Alert (marketing site groups it under "Options for ARMA Alert") | Ownership corrected to ARMA Domus |
| **Child Watch** | **ARMA Domus**, with geofence functionality | Unresolved — Blocked by repository access | Ownership resolved to ARMA Domus with family-safety geofence |

The owner also set binding constraints that this report honours: Teen Driver may use authorised ARMA Alert integrations where supported, but its **commercial ownership remains with ARMA Domus**; the shared ARMA System 360 backend `wry-starling-882` must be preserved; **no separate databases, no duplicate geofence services and no duplicate billing for the same entitlement**; consent, guardian authorisation, tenant isolation, data retention and human oversight must be preserved; and no price may be invented nor any Stripe catalogue change activated before approval.

---

## 2. Classification vocabulary applied

Per the owner's earlier direction, the seven-term vocabulary is used throughout and in the evidence file: **Not investigated / Blocked by repository access / Published but unverified / Historical pricing / Owner-approved pricing / Custom quote / Not published after verified investigation.** The terms "NOT PUBLISHED" and "NO SOURCE" are not used for repositories that were never accessible to this chat.

The ARMA System 360 application repository — the only authoritative source of commercial pricing — was not accessible from this chat. The GitHub token available here is scoped to `thefsts/fsts-ai-hub` only. Accordingly, the authoritative ARMA pricing baseline is classified **Blocked by repository access**, not "not published".

---

## 3. Ownership assignments (machine-readable)

Recorded in `config/pricing-evidence-chat2-batch010-addendum006.json` under `ownershipAssignments`:

- **Weapons Detection → ARMA Sentinel** — classification *Blocked by repository access*. Not found on the ARMA marketing site (add-ons, sentinel, industries pages) nor in the production JS bundle (`/assets/index-DJqynN-Q.js`, 0 matches for "weapons detection"/"weapons"). Exact commercial name, price and eligibility remain to be recovered from the ARMA System 360 application repository.
- **Teen Driver → ARMA Domus** — classification *Published but unverified*. The marketing surface still lists "Teen Driver Protection" under "Options for ARMA Alert" and the Domus page describes "Teen driver awareness" as a Domus scenario; the production bundle has 8 matches for "teen driver". The marketing grouping is a discrepancy to be corrected; commercial ownership is ARMA Domus.
- **Child Watch → ARMA Domus (with geofence)** — classification *Blocked by repository access*. Price to be recovered from the ARMA System 360 application repository.

---

## 4. The nine required checks, per add-on

Each add-on carries the nine numbered requirement objects in the evidence file (`addOnReconciliation`). Summary of what was verifiable from this chat versus what is blocked:

| # | Requirement | Weapons Detection (Sentinel) | Teen Driver (Domus) | Child Watch (Domus) |
|---|---|---|---|---|
| 1 | Existing repository implementation | Blocked — repo not accessible | Blocked — repo not accessible; marketing confirms Domus scenario | Blocked — repo not accessible |
| 2 | Previously approved pricing | Blocked — repo not accessible | Published but unverified (marketing only) | Blocked — repo not accessible |
| 3 | Env vars & provider integrations | Blocked — repo not accessible | Blocked; may use authorised ARMA Alert integrations | Blocked; geofence provider integration to verify |
| 4 | Database & service bindings | Blocked; must bind to `wry-starling-882`, no new DB | Blocked; must bind to `wry-starling-882`, no new DB | Blocked; reuse ARMA Geofence project 1824179, no new geofence DB |
| 5 | Subscription entitlement requirements | Blocked; add-on attaches to a required base product | Blocked; add-on attaches to a required base product | Blocked; add-on attaches to a required base product |
| 6 | Permissions, privacy & compliance | Blocked; human oversight + tenant isolation required | Guardian authorisation + consent + retention required | Guardian authorisation + consent + retention + geofence privacy required |
| 7 | Pricing model (standalone / recurring / usage / bundled) | Not determined — pending repository recovery | Not determined — pending repository recovery | Not determined — pending repository recovery |
| 8 | Stripe product & price mapping | Proposed keys prepared, amount null, NOT CREATED | Proposed keys prepared, amount null, NOT CREATED | Proposed keys prepared, amount null, NOT CREATED |
| 9 | Required FSTS core hub connections | Recorded in `hubConnectionRequirements` | Recorded in `hubConnectionRequirements` | Recorded in `hubConnectionRequirements` |

No price, tier eligibility or entitlement rule has been invented. Where the authoritative source was unreachable, the requirement is recorded as blocked rather than guessed.

---

## 5. Family-safety geofence configuration

The owner directed that Child Watch carries geofence functionality and that no duplicate geofence service or database be created. The repository already contains an **ARMA Geofence** Convex project:

- Project id **1824179**, slug `arma-geofence`, dev deployment `precise-roadrunner-520`, **0 functions**, no production deployment, disposition "keep".
- Live HTTP re-verified this session: `https://precise-roadrunner-520.convex.cloud/version` → **200**.

The correct configuration is to **reuse this existing ARMA Geofence project** as the single geofence service, binding Child Watch (and any Domus family-safety geofence) to it, rather than standing up a new geofence database. Because the project currently has **0 functions and no production deployment**, the geofence capability is recorded as a **software dependency**, not a configuration gap: the geofence logic must be implemented/deployed before Child Watch geofence can go live. This is existing-functionality reconciliation only and does not authorise new feature development in this batch.

---

## 6. Shared backend preservation

The shared ARMA System 360 production backend is preserved as directed:

- **`wry-starling-882`** — Convex project **1799071**, slug `arma-platform`, 1112 functions, live HTTP re-verified this session: `https://wry-starling-882.convex.cloud/version` → **200**.

All three add-ons bind to this shared backend. No separate database is created for any add-on. Carried configuration gaps from prior batches remain recorded (the `VITE_CONVEX_URL` correction on `arma-sentinel`/`arma-command-center` pointing at a dead project, and the unset `ARMA_TRUSTED_ISSUER` on the FSTS API Hub) and are not resolved here because provider access is unavailable.

---

## 7. Duplicate-billing reconciliation

The evidence file records `duplicateBillingReconciliation` for the three add-ons: each add-on maps to exactly one commercial owner and one entitlement, so that the same entitlement is never billed twice. Teen Driver is owned commercially by ARMA Domus even where ARMA Alert integrations are used, preventing a double charge across Domus and Alert. Child Watch and its geofence are a single Domus entitlement sharing the one ARMA Geofence service.

---

## 8. Stripe product and price mapping plan

Prepared but **not created**. The approval gate is CLOSED and the test catalogue is empty (0 products, 0 prices, 0 coupons, 0 payment links, 0 webhook endpoints). Proposed keys follow the `<product>_<plan>__<interval>` convention, with amounts left **null** and status **PREPARED — PENDING_APPROVAL — NOT CREATED**:

| Proposed product key | Owner | Price keys |
|---|---|---|
| `arma_sentinel_weapons_detection` | ARMA Sentinel | `...__monthly`, `...__annual` |
| `arma_domus_teen_driver` | ARMA Domus | `...__monthly`, `...__annual` |
| `arma_domus_child_watch` | ARMA Domus | `...__monthly`, `...__annual` |

Forbidden until approval: `products.create`, `products.update`, `prices.create`, `prices.update`, and any archive/delete.

---

## 9. Handoff to Configuration Chat 1

The corrected product and pricing assignments are ready for Chat 1 to incorporate into the master configuration and Stripe pricing registries. This report and `config/pricing-evidence-chat2-batch010-addendum006.json` are the handoff artefacts. `config/pricing-approval-gate.json` has been updated: the stale "NO AUTHORITATIVE REPOSITORY SOURCE FOUND" ARMA evidence slots now carry the corrected classification vocabulary and ownership, three add-on slots have been added, and a `batch010Addendum006` block records the ownership assignments, geofence reuse, shared-backend preservation, closed Stripe gate and evidence-file pointer.

---

## 10. Owner-only actions

1. Confirm the exact commercial name, price and eligible base tier for Weapons Detection (ARMA Sentinel) and Child Watch (ARMA Domus) — or grant ARMA System 360 repository access so the values can be recovered.
2. Confirm the exact price for Teen Driver (ARMA Domus).
3. Confirm whether each add-on is included in a base tier or separately priced, and whether annual billing applies.
4. Approve the proposed Stripe product/price keys and authorise creation only after the complete pricing matrix is approved.
5. Approve correction of the marketing-surface grouping for Teen Driver Protection (currently under "Options for ARMA Alert").
6. Grant repository access to the ARMA System 360 repositories to verify implementation, environment variables and function bindings.
7. Supply Vercel/Convex access to apply the carried configuration corrections (`VITE_CONVEX_URL` → `wry-starling-882`; `ARMA_TRUSTED_ISSUER`).

---

## 11. What this session did and did not do

**Did:** applied the owner's ownership correction across the evidence file and the approval gate; recorded all nine required checks per add-on; identified and verified the existing ARMA Geofence project for reuse; re-verified live HTTP for both the geofence dev deployment and the shared production backend; prepared (not created) Stripe product/price mappings; recorded duplicate-billing reconciliation and core-hub connection requirements; updated the approval gate's ARMA evidence slots to the corrected vocabulary and ownership.

**Did not:** invent any price; create or modify any Stripe product, price or catalogue entry; create a separate database or duplicate geofence service; apply any provider-side configuration change; activate production; spend; or develop new features. All other seven-system configuration tasks continue without interruption.
