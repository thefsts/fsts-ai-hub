# Batch 009 Addendum 019 — P7 Owner Approval Package

**Directive:** FSTS MASTER CONFIGURATION PM — CHAT 1 — Batch 009 Addendum 019 P7
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Date:** 2026-12-29
**Status:** Consolidated owner decisions. Nothing in this package has been executed; each item states its exact effect, cost, risk and rollback.

---

## Decisions requiring owner approval

| # | Decision | Exact effect | Cost | Risk | Rollback |
|---|---|---|---|---|---|
| 1 | **Approve a hub identity issuer** (ADR-0005) | Set `FSTS_AUTH_ISSUER_DOMAIN` on Compliance Core dev + matching `ARMA_TRUSTED_ISSUER` on API Hub dev; enables `bootstrap:initialize` and the one-time initial platform-owner principal | None (existing IdP) | Medium — first authenticated caller gains platform-owner bootstrap | Unset the env var; `providers: []` fails closed again |
| 2 | **Approve Convex Professional upgrade** | Enables daily backups (prod) and weekly (dev) on all deployments | **$25 per developer/month** (recurring; ≈ $300/yr at 1 seat) | Low | Downgrade to Free/Starter; schedules stop |
| 3 | **Authorize encrypted archival storage** (R2 archival buckets, client-side encryption) | Durable long-term archive beyond 7-day manual retention | Storage (small, usage-based) | Low | Delete archival buckets |
| 4 | **Authorize Law Shield backup** (partner system) | Baseline backup of project 3095920 | None | Low | Delete backup | 
| 5 | **Provide scoped R2 credentials** (`fsts-qualivanta-production-rw`, `fsts-regivanta-production-rw`) | Enables R2 cross-bucket isolation denial test + authenticated QA/assurance evidence storage | None | Low | Revoke scoped keys |
| 6 | **Authorize QUALIVANTA + REGIVANTA production backend deployment** (PR #101 / #63) | Activates the prepared production candidates | Production usage | Medium | Redeploy prior revision |
| 7 | **Approve candidate merges** — AI Hub PR #50 (reconciled candidate); QUALIVANTA #101; REGIVANTA #63 | Advances repaired/reconciled code to main | None | Medium | Revert merge |
| 8 | **Close superseded AI Hub dispatch-gate branches** (PR #23, `phase2/chat3-dispatch-gate-convex-1acd11c`) | Removes duplicate dispatch-gate branches already in the candidate | None | Low | Reopen branch |
| 9 | **Authorize isolated restore test** (DR validation) | Proves backup restore into a throwaway deployment (never the live DB) | None (temp deployment) | Low | Delete isolated deployment |
| 10 | **Approve Compliance Core PR #52 merge** | Advances the corrected authorization design to main | None | Low | Revert merge |

---

## Already executed under the owner's P0 Foundational Development authorization (no further approval needed)

- Compliance Core PR #52 branch: authorization corrected to the verified caller; deployed to `dusty-kookabura-339`; 1355 tests pass.
- API Hub PR #24: governed Compliance Core transport adapter + 17 tests.
- AI Hub PR #50: reconciled development candidate (666 tests pass).
- P5 portfolio backups: 10 baseline backups created.
- P6 DR runbook corrected.

---

## Notes

- No production activation, no plan upgrade, no chargeable archival infrastructure, and no Stripe writes have been performed.
- All commits use `thefsts <amorebey@gmail.com>`.
