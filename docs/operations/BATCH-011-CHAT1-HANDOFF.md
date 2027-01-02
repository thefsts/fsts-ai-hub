# Batch 011 — Chat 2 → Chat 1 Handoff and Coordination Note

**Directive:** FSTS Master Configuration PM — Batch 011
**Date:** 2027-01-01
**From:** Chat 2 (ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES DEFENCE, TAYA, SERVEXA, authorized FSTS-side Law Shield integrations)
**To:** Chat 1 (FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA, centralized service contracts, shared provider configuration, authoritative environment and integration registries, authorized Convex backup management)
**Status:** Prepared. Registry corrections are *supplied* by Chat 2 for Chat 1 to apply to the authoritative registry; Chat 2 has not modified the authoritative registry.

---

## H-011-01 — QUALIVANTA / REGIVANTA coordination (C2-P0-02 obligation)

**Context.** Batch 011 §3 records the owner's confirmations: the `fsts-internal` dev tenant assignment for QUALIVANTA/REGIVANTA is approved and applied; REGIVANTA dev Clerk credentials were previously supplied and are to be reused from authorized secret storage (request only genuinely missing values); QUALIVANTA/REGIVANTA retain independent scoped R2 credentials; the Cloudflare temp token `FSTS-Ninja-Cloudflare-Temp` was extended 30 days (verify the existing token works; do not regenerate).

**Chat 2's position.** ARMA Cannabis preserves its standalone operation and its API Hub / Compliance Core consumption contracts without outbound activation. Cannabis `getApiHubStatus` returns `signingConfigured=false` (fail-closed outbound). The `arma-cannabis-system-to-api-hub` and `arma-cannabis-system-to-compliance-core` connections remain `declared`; the four QUALIVANTA/REGIVANTA connections for Cannabis and the other Chat 2 products remain `missing-software-functionality`.

**Requested of Chat 1.**

1. Confirm the `fsts-internal` dev tenant assignment is live for both QUALIVANTA and REGIVANTA.
2. Confirm which REGIVANTA dev Clerk credential values (if any) are genuinely missing from authorized secret storage; Chat 2 will not request values that already exist.
3. Confirm the QUALIVANTA connector status: `docs/integrations/QUALIVANTA.md` states the connector is **not implemented**, the live connection is **not connected**, and certification enforcement at AI Hub promotion is **not implemented**.
4. Confirm the Assurance Bridge blocker `BRIDGE_V1_RECONCILIATION_BLOCKER` (`phase2/chat5-qa-regulatory`) — the QUALIVANTA→REGIVANTA handoff is frozen at v1 and recorded `blocked-pending-counterpart-contract`.

**Chat 2 has not provisioned, configured or modified any QUALIVANTA or REGIVANTA service.** These are Chat 1's exclusive responsibility.

---

## H-011-02 — Registry corrections requested (C2-P0-05)

Chat 2 supplies the following corrections for Chat 1 to apply to the authoritative `config/integrations.json` (Chat 1 owns the authoritative integration registry). Chat 2 did not edit the registry.

### (a) Add missing TAYA and SERVEXA connection entries

The registry currently has **no connection entries at all** for TAYA or SERVEXA, although both are in the `systems` map. Chat 2 proposes the following entries (status reflects the C2-P0-05 finding that neither product has a centralized hub adapter):

| Proposed id | from | to | direction | status | notes |
| --- | --- | --- | --- | --- | --- |
| `taya-to-ai-hub` | taya | fsts-ai-hub | outbound | `missing-software-functionality` | no product-adapter envelope implemented; minimum inbound `POST /api/hub/adapter` required |
| `taya-to-api-hub` | taya | arma-api-hub | outbound | `missing-software-functionality` | no outbound API Hub client |
| `taya-to-compliance-core` | taya | FSTS-COMPLIANCE-CORE | outbound | `missing-software-functionality` | no outbound Compliance Core client |
| `servexa-to-ai-hub` | servexa | fsts-ai-hub | outbound | `missing-software-functionality` | no `convex/http.ts` today; adapter + HTTP layer required |
| `servexa-to-api-hub` | servexa | arma-api-hub | outbound | `missing-software-functionality` | no outbound API Hub client |
| `servexa-to-compliance-core` | servexa | FSTS-COMPLIANCE-CORE | outbound | `missing-software-functionality` | no outbound Compliance Core client |

### (b) Correct the `patches-to-arma-api-hub` entry

The existing entry `patches-to-arma-api-hub` is labelled `direction: outbound` with status `configured-pending-endpoint`. Evidence: PATCHES has **no outbound API Hub client** (a repository-wide search for `api-hub|API_HUB|compliance-signals` in PATCHES returns zero hits). The implemented surface is **inbound**: PATCHES exposes a fail-closed partner pipeline (`convex/partner/*`, 3,329 lines) and a partner SDK (`packages/arma-sdk`, `PARTNER_API_PATH_PREFIX = "/api/partner"`). The `arma-api-hub/contracts/products/patches.compliance-signals.register.json` descriptor (`svc-patches-compliance-signals`, capabilities `evidence.metadata.write` CONFIDENTIAL requiresApproval + `telemetry.write` INTERNAL) describes the inbound service PATCHES registers.

**Requested correction:** change the direction/semantics of `patches-to-arma-api-hub` to reflect that the implemented surface is inbound (ARMA API Hub → PATCHES partner API), and record that the outbound PATCHES → API Hub client is deferred (part of `C2-B011-HUB-ADAPTER-01` work package E, outbound deferred).

### (c) Confirm handoff item H-029-03

The Batch 010 Addendum 029 hub readiness matrix (H-029-03) remains open. Chat 2 requests Chat 1 confirm the current readiness matrix so the C2-P0-05 scope (`C2-B011-HUB-ADAPTER-01`) can be scheduled against live hub endpoints.

---

## H-011-03 — Blocking hub-side endpoints for the adapter work package

The bounded adapter work package `C2-B011-HUB-ADAPTER-01` (≈6.5 engineering days; see `BATCH-011-C2-P0-05-HUB-ADAPTER-IMPLEMENTATION-SCOPE.md` and `BATCH-011-OWNER-APPROVAL-PACKAGE.md` item 2) depends on the following **Chat 1 hub-side** surfaces:

1. **`/v1/operations` on the API Hub.** `arma-api-hub/apps/api/src/app.ts` registers only `GET /healthz`, `GET /readyz`, `POST /v1/validate`. No `/v1/operations` endpoint exists.
2. **`/v1/policies/applicable` on Compliance Core.** Required by `COMPLIANCE-HUB.md` §8; does not exist.
3. **QUALIVANTA connector.** Not implemented (`docs/integrations/QUALIVANTA.md`).

Chat 2 will not begin building product adapters against endpoints that do not exist. Requested: Chat 1 confirm which of these it will deliver and on what timeline.

---

## H-011-04 — Backup rotation receipt confirmation

Authorized Convex backup management is Chat 1's. Chat 2 has supplied the deployment inventory (13 deployments across 7 projects) and the retention requirements (Addendum 017 §8 / Addendum 019). Per Addendum 019, a system is not backup-ready until Chat 1 confirms receipt of backup evidence for that system. Requested: Chat 1 confirm receipt and execution of the backup rotations, and confirm the single conditional Compliance Core backup retirement authorized under Addendum 033B (conditional on a newer verified backup existing).

---

## H-011-05 — Law Shield boundary (C2-P0-07)

Chat 2 confirms it has not read partner records, modified partner authentication or databases, taken partner backups, or transferred evidence. The prepared Cannabis-to-Law Shield contract (`docs/integrations/CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md`, 495 lines, 18 sections, status "PREPARED — contract only. Not implemented, not deployed, not certified.") and its review record are unmodified; the §18 activation gate (six owner-only conditions, ending "PRODUCTION READY: NO.") is intact. The registry status `cannabis-to-lawshield` remains `owner-approval-required` with `applied:false`. No Chat 1 action is requested.

---

## H-011-06 — Candidate PRs (no merge performed)

Chat 2 has not merged any pull request. Three candidate PRs are open with green CI and await owner disposition (see `BATCH-011-OWNER-APPROVAL-PACKAGE.md` item 8): ARMA PR #39 (`7586d2c`), OPERON PR #140 (`76abff4`), Cannabis draft PR #2 (`983513b`). No Chat 1 action is requested.
