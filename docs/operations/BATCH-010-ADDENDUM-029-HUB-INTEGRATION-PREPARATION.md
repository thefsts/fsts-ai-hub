# Batch 010 Addendum 029 — Centralized FSTS Hub Integration Preparation

**Authoritative:** Batch 010 Addendum 029 P0-02, plus Addendum 029A (ARMA Cannabis Architecture Clarification)
**Date:** 2026-12-30
**Identity:** thefsts <amorebey@gmail.com>
**Owner of this document:** Chat 2 (ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES DEFENCE, TAYA, SERVEXA)
**Status:** Prepared, not activated. No kill switch released, no outbound service activated, no duplicate gateway created.

---

## 1. Purpose

This document records the development integration preparation for the six Chat 2 products against the centralized FSTS services owned by Chat 1: **FSTS Compliance Core**, **FSTS API Hub** and **FSTS AI Hub**, together with QUALIVANTA and REGIVANTA. It is a preparation record only. It does not release any integration kill switch and does not activate any outbound call.

The preparation followed three rules taken directly from the coordination directive and the architecture non-negotiables in `config/integrations.json`:

1. Reuse the existing Compliance Core, API Hub and AI Hub contracts. Do not create duplicate gateways.
2. Do not share product credentials between systems. Reference a credential, never embed or copy one.
3. Do not create direct cross-system database dependencies. Products keep their own Convex deployments and their own data.

## 2. Centralized services and contracts reused

No new contract was invented for this addendum. The following existing surfaces were reused as-is:

| Surface | Location | Use |
| --- | --- | --- |
| Compliance Core / API Hub / AI Hub shared contracts | `fsts-ai-hub/packages/contracts/src/*.ts` | Canonical contract versions (`v1`, `1.0`) validated by `scripts/validate-config.mjs` |
| Product adapter boundary | `fsts-ai-hub/docs/integrations/PRODUCT-ADAPTER.md` | Request/response envelope, `requiresProductRevalidation` flag, ownership classification, security properties |
| API Hub integration guide | `fsts-ai-hub/docs/integrations/API-HUB.md` | Envelope, idempotency, signing form |
| Compliance Hub integration guide | `fsts-ai-hub/docs/integrations/COMPLIANCE-HUB.md` | Policy pack and decision contract |
| QUALIVANTA guide | `fsts-ai-hub/docs/integrations/QUALIVANTA.md` | Compliance assurance coordination |
| Cannabis consumption-side contracts | `arma-cannabis-security-logistics/packages/shared/src/contracts/apiHub.ts`, `complianceCore.ts`, `alertArma.ts` | Existing product-side envelope and decision types |
| Cannabis traceability hub module | `arma-cannabis-security-logistics/convex/cannabisTraceability/apiHub.ts` | `API_HUB_CONTRACT_VERSION = "operon.cannabis-api-hub.v1"` |
| Cannabis-to-Law Shield contract | `fsts-ai-hub/docs/integrations/CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md` | Preserved, owner-approval-required, untouched |

## 3. Development deployment liveness

All six development Convex deployments were probed with `GET https://<deployment>.convex.cloud/version` and returned HTTP 200:

| System | Convex dev deployment | Probe result |
| --- | --- | --- |
| ARMA System 360 | `striped-lemur-561` | HTTP 200 |
| ARMA Cannabis System | `gregarious-seahorse-139` | HTTP 200 |
| OPERON CRM | `nautical-buffalo-821` | HTTP 200 |
| PATCHES DEFENCE | `combative-peacock-959` | HTTP 200 |
| TAYA | `clean-marlin-94` | HTTP 200 |
| SERVEXA | `wooden-eel-922` | HTTP 200 |

Liveness is a deployment-reachability fact only. It is not evidence of a configured hub endpoint or of an operational integration.

## 4. Readiness matrix (evidence-based)

The matrix below was derived from source inspection, not from assumption. A product is only marked as having a hub contract surface if the contract or adapter code was actually found in its repository.

| System | Compliance Core | API Hub | AI Hub | Evidence note |
| --- | --- | --- | --- | --- |
| ARMA System 360 | missing-software-functionality | missing-software-functionality | missing-software-functionality | Cannabis-to-Sentinel transport present (`convex/alert/cannabisTransport*.ts`, `convex/security/cannabisFacilitySecurity.ts`); no Compliance Core / API Hub / AI Hub product adapter |
| ARMA Cannabis System | declared (contract surface present, endpoint not configured) | declared (contract surface present, endpoint not configured) | missing-software-functionality | Consumption-side contracts `apiHub.ts`, `complianceCore.ts`, `alertArma.ts` present; fail-closed; no outbound activation |
| OPERON CRM | missing-software-functionality | missing-software-functionality | missing-software-functionality | No hub adapter or contract code found in `operon-crm` |
| PATCHES DEFENCE | missing-software-functionality | configured-pending-endpoint | missing-software-functionality | Existing manifest status preserved; no hub adapter code found in the PATCHES repo |
| TAYA | missing-software-functionality | missing-software-functionality | missing-software-functionality | No hub adapter or contract code found in the TAYA repo |
| SERVEXA | missing-software-functionality | missing-software-functionality | missing-software-functionality | No hub adapter or contract code found in the SERVEXA repo |

No status in this matrix was upgraded beyond the evidence. In particular, nothing is recorded as `applied`, `verified-in-source-system`, `verified-at-deployment` or `operational` for a hub connection where no adapter exists.

## 5. Cannabis status correction

Addendum 029 P0-01 completed the controlled integration of recovered candidate `9700b86` into the standalone ARMA Cannabis repository (`thefsts/arma-cannabis-security-logistics`, branch `integrate/cannabis-phase2-standalone`, HEAD `4030831`). That work changed the real state of the Cannabis hub connections, so the registry was corrected rather than left stale:

| Connection | Previous status | Corrected status | Reason |
| --- | --- | --- | --- |
| `arma-cannabis-system-to-api-hub` | blocked-by-access | declared | Consumption-side API Hub contract surface now present in source; endpoint still not configured |
| `arma-cannabis-system-to-compliance-core` | blocked-by-access | declared | Consumption-side Compliance Core contract surface now present in source; endpoint still not configured |
| `arma-cannabis-system-to-ai-hub` | blocked-by-access | missing-software-functionality | No AI Hub contract or adapter in the Cannabis repository |
| `arma-cannabis-system-to-qualivanta` | blocked-by-access | missing-software-functionality | No QUALIVANTA contract or adapter in the Cannabis repository |
| `arma-cannabis-system-to-regivanta` | blocked-by-access | missing-software-functionality | No REGIVANTA contract or adapter in the Cannabis repository |
| `cannabis-to-lawshield` | owner-approval-required | owner-approval-required (preserved) | Separately authorized Law Shield architecture preserved; note appended only |

The `declared` status carries a verification block in which only `declared` is true. The monotonic evidence ladder (`operational` implies `deploymentVerified` implies `sourceVerified` implies `declared`) is respected, so no connection overstates its evidence.

The Cannabis `envVars` list in the registry was also set to the twelve names actually referenced in the recovered source: `ARMA_API_HUB_CANNABIS_DECISION_URL`, `ARMA_API_HUB_SENTINEL_INCIDENT_URL`, `ARMA_API_HUB_SIGNING_SECRET`, `ARMA_CANNABIS_DECISION_HMAC_SECRET`, `ARMA_CANNABIS_ENTITLEMENT_HMAC_SECRET`, `CLERK_JWT_ISSUER_DOMAIN`, `FSTS_INTERNAL_ADMIN_EMAILS`, `VITE_APP_ENV`, `VITE_CANNABIS_API_BASE_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_COMPLIANCE_CORE_BASE_URL`, `VITE_CONVEX_URL`.

## 6. Guardrails verified

| Guardrail | State | How it was verified |
| --- | --- | --- |
| No duplicate gateways | Held | No new gateway service was created; all products reference the existing Compliance Core / API Hub / AI Hub contracts |
| No shared product credentials | Held | Each product keeps its own Clerk instance and Convex deployment; no credential was copied between systems |
| No direct cross-system database dependencies | Held | Cannabis keeps its own Convex deployment `gregarious-seahorse-139`; no dependency on the OPERON database was introduced |
| Kill switch not released | Held | No kill-switch flag was changed in any product |
| Outbound not activated | Held | No outbound hub call was enabled; Cannabis external regulatory services remain fail-closed |
| OPERON production untouched | Held | All OPERON verification ran against dev deployment `nautical-buffalo-821` only |

## 7. Registry changes made in this addendum

`config/integrations.json` was updated and validated:

- Six Cannabis connection statuses corrected as described in section 5, each with new `notes`, `evidence` and `verification` blocks.
- `systems["arma-cannabis-system"]["envVars"]` set to the twelve names listed in section 5, with an explanatory note.
- A new top-level `batch010Addendum029` block added containing `p001CannabisControlledIntegration`, `p002HubIntegrationPreparation` (guardrails, dev deployment liveness, readiness matrix for all six systems, reused contracts, Chat 1 handoff reference), `p003SecurityCandidateVerification` and `p004ProductionPreparation`.

Validation after the change:

- `node scripts/validate-config.mjs` → clean, 0 errors, 0 warnings.
- `node scripts/scan-secrets.mjs` → clean, 242 files scanned, 0 findings.

## 8. What remains before any activation

The following items are genuinely outstanding and are not defects in this preparation:

1. **Product-side adapters for ARMA 360, OPERON CRM, PATCHES DEFENCE, TAYA and SERVEXA.** No Compliance Core, API Hub or AI Hub adapter code exists in those repositories. Building one is new software functionality and is out of scope for a configuration addendum.
2. **AI Hub contract surfaces for all six products.** None was found in any of the six repositories.
3. **Endpoint configuration for the Cannabis declared connections.** The contracts exist in source, but `ARMA_API_HUB_CANNABIS_DECISION_URL` and `VITE_COMPLIANCE_CORE_BASE_URL` are not set to a live hub endpoint in the development environment. Setting them would activate outbound calls and requires separate authorization.
4. **Chat 1 registry entries for the new development deploy keys** created during verification, and confirmation of the centralized Convex environment registry entries. This is recorded in the Chat 1 handoff document.
5. **QUALIVANTA and REGIVANTA development verification and compliance assurance** for the Cannabis integration, as required by Addendum 029A item 8. This is a Chat 1 coordination item.

## 9. Coordination

The Chat 1 handoff for this preparation is recorded in `docs/operations/BATCH-010-ADDENDUM-029-CHAT1-HANDOFF.md`. It lists the affected systems, the exact status corrections, the requested registry updates and the acceptance criteria, following the handoff format required by the coordination directive.

No kill switch was released and no outbound service was activated as part of this preparation. Any activation requires separate authorization.
