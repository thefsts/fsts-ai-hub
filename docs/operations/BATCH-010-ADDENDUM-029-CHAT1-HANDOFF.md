# Batch 010 Addendum 029 — Chat 2 → Chat 1 Handoff

**Date:** 2026-12-30
**From:** Chat 2 (ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES DEFENCE, TAYA, SERVEXA)
**To:** Chat 1 (FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA, centralized service contracts and governance, shared provider configuration, centralized Convex environment registry, authorized portfolio backup management)
**Authority:** Batch 010 Addendum 029 P0-02 and P0-05; Addendum 029A; Mandatory Coordination Directive — Chat 1 and Chat 2
**Status:** Prepared, not activated. No kill switch released, no outbound service activated.

This handoff follows the format required by the coordination directive: affected system and repository, existing branch, PR and commit, exact item, requested correction, acceptance criteria, responsible chat and status.

---

## H-029-01 — Centralized Convex environment registry: development verification keys created by Chat 2

**Affected system / repo:** ARMA Cannabis System (`thefsts/arma-cannabis-security-logistics`), ARMA System 360 (`thefsts/thefsts-arma-system-360-platform`), OPERON CRM (`thefsts/operon-crm`)
**Existing branch / PR / commit:** Cannabis `integrate/cannabis-phase2-standalone` @ `4030831`; ARMA 360 `security/p0-01-arma-authz-repair-dec2026` @ `7a244c4`; OPERON `security/portal-token-hashing-dec2026` @ `6e29b3f`
**Exact item:** During development verification Chat 2 created five short-lived Convex deploy keys against three development deployments. These are verification artifacts, not permanent configuration. Chat 1 owns the centralized Convex environment registry and must be aware of them.
**Detail:**

| Deployment | Key name | Purpose |
| --- | --- | --- |
| `gregarious-seahorse-139` (Cannabis dev) | `chat2-addendum-029-dev-deploy` | deployment and env inspection |
| `gregarious-seahorse-139` (Cannabis dev) | `chat2-addendum-029-seed-import2` | seed data import (includes `deployment:backups:import`, `deployment:data:write`) |
| `striped-lemur-561` (ARMA 360 dev) | `chat2-addendum-029-arma-verify` | authenticated verification |
| `striped-lemur-561` (ARMA 360 dev) | `chat2-addendum-029-arma-seed` | seed data import (includes `deployment:data:write`, `deployment:backups:import`) |
| `nautical-buffalo-821` (OPERON dev) | `chat2-addendum-029-operon-verify` | authenticated verification (includes `deployment:data:write`, `deployment:backups:import`) |

**Requested action:** None outstanding. Chat 2 deleted all six keys at cleanup (HTTP 200 each) and removed the local key files; this entry is retained as a record only. No production deployment was touched.
**Acceptance criteria:** Chat 1 acknowledges the entries or confirms the registry does not track ephemeral dev keys.
**Responsible chat:** Chat 1 (registry), Chat 2 (cleanup)
**Status:** Closed — keys deleted at cleanup

---

## H-029-02 — Hub connection status corrections for ARMA Cannabis System

**Affected system / repo:** ARMA Cannabis System (`thefsts/arma-cannabis-security-logistics`), registry `fsts-ai-hub/config/integrations.json`
**Existing branch / PR / commit:** Cannabis `integrate/cannabis-phase2-standalone` @ `4030831`
**Exact item:** The recovered Cannabis candidate `9700b86` was integrated into the standalone Cannabis repository (Addendum 029 P0-01). This changed the real hub-contract state of the Cannabis connections, which were previously recorded as `blocked-by-access`.
**Requested correction (already applied by Chat 2 in the product-side registry, for Chat 1 confirmation):**

| Connection | Previous | Corrected |
| --- | --- | --- |
| `arma-cannabis-system-to-api-hub` | blocked-by-access | declared |
| `arma-cannabis-system-to-compliance-core` | blocked-by-access | declared |
| `arma-cannabis-system-to-ai-hub` | blocked-by-access | missing-software-functionality |
| `arma-cannabis-system-to-qualivanta` | blocked-by-access | missing-software-functionality |
| `arma-cannabis-system-to-regivanta` | blocked-by-access | missing-software-functionality |
| `cannabis-to-lawshield` | owner-approval-required | owner-approval-required (preserved) |

**Evidence:** `packages/shared/src/contracts/apiHub.ts`, `packages/shared/src/contracts/complianceCore.ts`, `packages/shared/src/contracts/alertArma.ts`, `convex/cannabisTraceability/apiHub.ts` (`API_HUB_CONTRACT_VERSION = "operon.cannabis-api-hub.v1"`). Only `declared` is true in each verification block; no connection is recorded as applied, verified or operational.
**Requested action:** Confirm the corrected statuses in the authoritative centralized configuration registry.
**Acceptance criteria:** Centralized registry reflects the same six statuses with no overstatement of evidence.
**Responsible chat:** Chat 1 (authoritative registry), Chat 2 (product-side update supplied)
**Status:** Product-side update applied and validated; awaiting Chat 1 confirmation

---

## H-029-03 — Hub readiness matrix for all six Chat 2 products

**Affected system / repo:** ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES DEFENCE, TAYA, SERVEXA
**Exact item:** Chat 2 inspected all six repositories for Compliance Core, API Hub and AI Hub adapter or contract code. The result is a readiness matrix that Chat 1 should use as the single source of truth for what is genuinely missing.
**Detail:**

- ARMA System 360: no Compliance Core / API Hub / AI Hub adapter. Cannabis-to-Sentinel transport exists (`convex/alert/cannabisTransport*.ts`, `convex/security/cannabisFacilitySecurity.ts`).
- ARMA Cannabis System: consumption-side API Hub and Compliance Core contract surfaces present (declared, fail-closed, endpoint not configured). No AI Hub surface.
- OPERON CRM, PATCHES DEFENCE, TAYA, SERVEXA: no hub adapter or contract code found. PATCHES keeps its existing `configured-pending-endpoint` API Hub manifest status; nothing was upgraded.

**Requested action:** Chat 1 confirms the matrix and, where a product-side adapter is genuinely required, records it as new software functionality rather than a configuration gap.
**Acceptance criteria:** Centralized registry and Chat 1 planning both reflect that five of six products have no hub adapter and that no product has an AI Hub surface.
**Responsible chat:** Chat 1 (confirmation), Chat 2 (evidence supplied)
**Status:** Open

---

## H-029-04 — QUALIVANTA and REGIVANTA development verification for Cannabis

**Affected system / repo:** ARMA Cannabis System; QUALIVANTA; REGIVANTA
**Existing branch / commit:** Cannabis `integrate/cannabis-phase2-standalone` @ `4030831`
**Exact item:** Addendum 029A item 8 requires coordination with QUALIVANTA and REGIVANTA for development verification and compliance assurance of the Cannabis integration.
**Requested action:** Chat 1 schedules and runs QUALIVANTA / REGIVANTA development verification against the Cannabis dev deployment `gregarious-seahorse-139` and the Cannabis dev Clerk instance `firm-muskox-5407`. Chat 2 will supply the development deployment details and any product-side evidence required.
**Acceptance criteria:** A QUALIVANTA / REGIVANTA development verification record exists for the Cannabis integration, or a documented statement that the verification is pending a Chat 1-owned service.
**Responsible chat:** Chat 1
**Status:** Open — pending Chat 1

---

## H-029-05 — Development Clerk JWT template created for OPERON CRM

**Affected system / repo:** OPERON CRM dev Clerk instance `possible-tadpole-35.clerk.accounts.dev`
**Existing branch / commit:** OPERON `security/portal-token-hashing-dec2026` @ `6e29b3f`
**Exact item:** To run authenticated application-level verification against OPERON dev, Chat 2 created a Clerk JWT template named `convex` (`jtmp_3OJEgcd7Hw0WBe6W7A6fKPVvnjh`, claim `{"aud":"convex"}`, lifetime 60s, RS256, allowed clock skew 5) in the OPERON **development** Clerk instance. This is a development-only configuration change.
**Requested action:** Chat 1 notes the change for the centralized configuration registry. No production Clerk instance was modified.
**Acceptance criteria:** Registry records the OPERON dev `convex` JWT template.
**Responsible chat:** Chat 1 (registry), Chat 2 (change made)
**Status:** Change applied in dev; informational

---

## H-029-06 — Development verification artifacts (dev-only, synthetic)

**Affected system / repo:** OPERON CRM dev (`nautical-buffalo-821`, Clerk `possible-tadpole-35`); ARMA 360 dev (`striped-lemur-561`, Clerk `prepared-molly-42`); Cannabis dev (`gregarious-seahorse-139`, Clerk `firm-muskox-5407`)
**Exact item:** Authenticated verification created synthetic development-only records. These are not production data and are recorded here for transparency.
**Detail:**

- OPERON dev Clerk users: `user_3OJEg7V1ojy0sHNVf4h4TqiPEzI` (verification user) and `user_3OJEsZp1DCzgNyCVhSHR2UYBZmk` (revoked-user test, `isActive: false`).
- OPERON dev Convex rows: organizations `Chat2 Operon Verify Org`, `Chat2 Operon Tenant B`; two clients; two `client.created` audit log rows.
- ARMA 360 dev: existing test user `user_3I5lupLHpHpRoRAzHrY0SyuiXhn` used for verification.
- Cannabis dev: verification used the existing dev Clerk instance and dev Convex deployment.

**Requested action:** None. Recorded so Chat 1's backup and registry work is not surprised by dev-only synthetic rows.
**Acceptance criteria:** Informational only.
**Responsible chat:** Chat 2
**Status:** Informational

---

## H-029-07 — No kill switch released, no outbound activation

**Affected system / repo:** All six Chat 2 products; FSTS API Hub; FSTS AI Hub; FSTS Compliance Core
**Exact item:** Addendum 029 P0-02 forbids releasing integration kill switches or activating outbound services without separate authorization. Chat 2 confirms that no kill switch was released and no outbound hub call was activated. Cannabis external regulatory services remain fail-closed.
**Requested action:** Chat 1 confirms the same on the hub side.
**Acceptance criteria:** Mutual confirmation that no activation occurred.
**Responsible chat:** Chat 1 and Chat 2
**Status:** Chat 2 confirmed; awaiting Chat 1 confirmation

---

## Summary of what was reused rather than rebuilt

- `fsts-ai-hub/packages/contracts/src/*.ts` shared contracts — reused, no new contract invented.
- `fsts-ai-hub/docs/integrations/PRODUCT-ADAPTER.md`, `API-HUB.md`, `COMPLIANCE-HUB.md`, `QUALIVANTA.md` — reused as the contract documentation.
- Cannabis `packages/shared/src/contracts/{apiHub,complianceCore,alertArma}.ts` and `convex/cannabisTraceability/apiHub.ts` — existing product-side contract surfaces, reused.
- `fsts-ai-hub/config/integrations.json` — existing registry, updated in place rather than duplicated.

No duplicate gateway, no shared product credential and no direct cross-system database dependency was created.
