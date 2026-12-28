# FSTS AI Hub — Integration Compatibility Matrix

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 / Chat 4

This matrix lists every integration contract in scope for the Compliance Hub and
API Hub integration, who produces it, who consumes it, the authentication
expectation, and the honest integration status.

> **P0 status (current):** Compliance Core is **mocked**; the pinned producer
> contract is a **mismatch** (the AI Hub client assumes `POST /v1/decisions`, the
> producer exposes 26 governed state operations and no verdict operation); the
> current producer is **not independently verified** (repository access returns
> HTTP 404). Live compliance-dependent execution is **disabled** and tracked as a
> blocker by Chat 1. API Hub outbound delivery is **disabled**
> (`API_HUB_OUTBOUND_DELIVERY_DISABLED` default `true`). See
> `docs/integrations/COMPLIANCE-CORE-CONTRACT-CONFIRMATION.md`.
>
> **Issue #10 / #11 follow-up (2026-12-22):** the API Hub governed ingress and
> receipt path is documented in
> `docs/integrations/API-HUB-GOVERNED-INGRESS-AND-RECEIPT.md`; the Compliance
> Core producer-contract status is in
> `docs/integrations/COMPLIANCE-CORE-PRODUCER-CONTRACT-STATUS.md`; the
> `require_approval` guard review is in
> `docs/integrations/APPROVAL-GUARD-REVIEW-cc86fae.md`. The `/v1/operations` and
> `/v1/service-requests` paths in rows 5 and 6 below are **unconfirmed** by the
> API Hub contract record.

## Status legend

- **Implemented + tested** — code, contracts, and tests exist in this repository.
- **Tested, not connected** — behavior is proven against injected transports and
  verifiers; no live connection exists.
- **Blocked by repository access** — the counterpart repository is not
  accessible from this environment, so the counterpart implementation could not
  be verified.
- **Blocked by contract mismatch** — the counterpart's real producer contract
  differs from the consumer contract; reconciliation required before connection.
- **Interface only** — a type/interface exists; no implementation in this chat.

## Phase 2 integration status summary

| Counterpart     | Label                | Basis                                                                                                                                                                                                                        | Owner boundary                                                                                 |
| --------------- | -------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| Compliance Core | **mocked**           | Pinned producer contract mismatch; current producer not independently verified. Issue #11 tracks coordination with the Compliance Core PM.                                                                                   | Compliance Core owns compliance evaluations; API Hub owns shared connectivity.                 |
| ARMA API Hub    | **contract-matched** | Consumer contracts aligned with `@arma/contracts` at the manifest-declared baseline `176c8706...` (**not independently verified** — vendored ARMA tree absent); outbound delivery disabled by default; no live verification. | ARMA API Hub owns shared service registration, shared authentication, and shared connectivity. |
| QUALIVANTA      | **mocked**           | Producer contract unverified (repository not accessible); connector disabled by default.                                                                                                                                     | QUALIVANTA owns QA evidence, release assurance, and GOLD.                                      |
| REGIVANTA       | **mocked**           | Producer contract unverified (repository not accessible); connector disabled by default.                                                                                                                                     | REGIVANTA owns operational monitoring and the enterprise financial ledger / Cost Guard.        |
| Bridge V1       | **not established**  | No Bridge V1 reference exists in this repository; any handoff change must be reconciled against Bridge V1 before it is made.                                                                                                 | Reconcile before changing any handoff. Operational acknowledgement is not regulatory approval. |

No connection in this matrix is live-verified. Unverified connections stay
disabled, and no enterprise-certification claim is made.

## Matrix

| #   | Producer                                          | Contract / version                                                                                                                  | Consumer                                                                       | Authentication expectation                                                                                                                                                                                                | Integration status                                                                                             |
| --- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| 1   | AI Hub (`ComplianceHubConnector.requestDecision`) | `ComplianceDecisionRequest` `v1`                                                                                                    | Compliance Hub (`POST /v1/decisions`)                                          | Service-to-service bearer token (`getServiceToken`); correlation header `x-correlation-id`                                                                                                                                | Implemented + tested (client); **blocked by repository access + contract mismatch** on the Compliance Hub side |
| 2   | Compliance Hub                                    | `ComplianceDecision` `v1` (signature required)                                                                                      | AI Hub decision gate (`authorizeComplianceDecision`)                           | Signed decision (`HMAC-SHA256` / `ED25519` / `ECDSA-P256-SHA256`) verified by injected verifier; plus service bearer token on transport                                                                                   | Implemented + tested (gate); **blocked by repository access + contract mismatch** on the Compliance Hub side   |
| 3   | Compliance Hub                                    | `ComplianceHubPolicyReference` `v1`                                                                                                 | AI Hub (`ComplianceHubConnector.getApplicablePolicies`)                        | Service-to-service bearer token                                                                                                                                                                                           | Implemented + tested (Phase 1); **blocked by repository access** on the Compliance Hub side                    |
| 4   | AI Hub decision gate                              | `ComplianceDecisionReceipt` `v1`                                                                                                    | AI Hub audit / evidence store                                                  | Internal — integrity via `decisionHash` (SHA-256 over canonical decision excluding signature)                                                                                                                             | Implemented + tested                                                                                           |
| 5   | AI Hub (`ApiHubDeliveryClient.deliver`)           | `ApiHubServiceRequestEnvelope` `1.0.0`                                                                                              | ARMA API Hub (`POST /v1/service-requests`)                                     | Injected request signer (`ApiHubRequestSigner`) over canonical request string; service bearer token; `x-correlation-id`; `x-idempotency-key`                                                                              | Implemented + tested (client); tested, not connected to live API Hub                                           |
| 6   | ARMA API Hub                                      | `ApiHubSignedReceipt` `1.0.0`                                                                                                       | AI Hub (`ApiHubDeliveryClient`)                                                | Strict schema + accepted `schemaVersion`; **signature verified against a configured trusted key**; **bound to the originating request** (`subjectId`, `subjectType`, `correlationId`, `receivedBodyHash`); trusted issuer | Implemented + tested; tested, not connected                                                                    |
| 7   | ARMA API Hub                                      | `ApiHubError` `1.0.0`                                                                                                               | AI Hub (`ApiHubDeliveryClient`)                                                | Validated against strict schema; `schemaVersion` must be in `["1.0.0"]`                                                                                                                                                   | Implemented + tested; tested, not connected                                                                    |
| 8   | ARMA API Hub                                      | `ApiHubConnectorHealthReport` `1.0.0`                                                                                               | AI Hub (`ApiHubDeliveryClient.getConnectorHealth`)                             | Validated against strict schema; `schemaVersion` must be in `["1.0.0"]`                                                                                                                                                   | Implemented + tested; tested, not connected                                                                    |
| 9   | AI Hub integration gateway                        | `AuditEvent` `v1` (`compliance_decision`, `integration_request`, `integration_delivery`, `integration_failure`, `connector_health`) | AI Hub audit sink                                                              | Internal — `integrityHash` (SHA-256 over canonical event), payload redacted before hashing                                                                                                                                | Implemented + tested                                                                                           |
| 10  | AI Hub decision gate                              | `ComplianceAuthorization` (in-process, non-forgeable)                                                                               | AI Hub integration gateway; single provider path (Chat 2)                      | Module-private `WeakSet` membership + frozen object + re-binding check before delivery/provider call                                                                                                                      | Implemented + tested                                                                                           |
| 11  | AI Hub integration gateway                        | `GovernedExecutionResult` (in-process)                                                                                              | Callers of `executeGovernedOperation`                                          | Internal — fail-closed result with `failureCode`; distinguishes `deliveryState: "accepted"` from `completed: false`                                                                                                       | Implemented + tested                                                                                           |
| 12  | AI Hub single provider path (Chat 2 + Chat 4)     | `GovernedProviderCallRequest` / `GovernedProviderCallResult` (in-process)                                                           | Model provider boundary (`ProviderExecutionBoundary` → `ModelGateway.execute`) | Must consume a gate-issued `ComplianceAuthorization` + gateway decision id; `detectModelGatewayBypass` rejects any call without one                                                                                       | Implemented + tested (mocked); tested, not connected                                                           |
| 13  | AI Hub API Hub delivery client                    | `ApiHubDeliverySuccess` (in-process)                                                                                                | Callers of `ApiHubDeliveryClient.deliver`                                      | Internal — `accepted: true`, `completed: false`, `deliveryState: "accepted"`, `receiptVerified`; an accepted request is never reported as completed                                                                       | Implemented + tested                                                                                           |

## Contract versions

| Contract                                    | Version | Source of truth                                                                                                                                                                                                                                                                       |
| ------------------------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compliance decision exchange                | `v1`    | `packages/contracts/src/compliance-hub.ts` (AI Hub consumer contract)                                                                                                                                                                                                                 |
| API Hub envelope / receipt / error / health | `1.0.0` | `packages/contracts/src/api-hub.ts`, aligned with `@arma/contracts` at the manifest-declared baseline `176c870660be72516f80691b4be72d5d5d271c41` per `intake-manifest.json` (**not independently verified** — the vendored ARMA tree and manifest are not present in this repository) |
| Audit events                                | `v1`    | `packages/contracts/src/audit.ts`                                                                                                                                                                                                                                                     |

## Classification mapping (AI Hub ↔ API Hub)

| AI Hub         | API Hub        |
| -------------- | -------------- |
| `public`       | `PUBLIC`       |
| `internal`     | `INTERNAL`     |
| `confidential` | `CONFIDENTIAL` |
| `restricted`   | `PROTECTED`    |
| `regulated`    | `REGULATED`    |

## Access blocker

The canonical Compliance Hub repository is **not accessible** from this
environment. `thefsts/FSTS-COMPLIANCE-CORE` @ `c7ac04b2d40624bef1742f819a9f7eee43e3d12c`
returns **HTTP 404 "Not Found"** to `gh api repos/thefsts/FSTS-COMPLIANCE-CORE`;
the token is scoped to `thefsts/fsts-ai-hub` only. The Compliance Hub-side
implementation was therefore **not invented**; only the AI Hub side is
implemented, against the AI Hub's own consumer contract and the producer
artifacts that ARMA API Hub vendors and pins.

## Producer contract mismatch

The real producer (`FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0) is a governed
**LIVE SERVICE** of 26 state operations reached through `runGovernedPipeline` —
**not** a `POST /v1/decisions` verdict endpoint. The AI Hub client's assumed
`/v1/decisions` surface is not in the producer's operation registry. Rows 1–3
are therefore **blocked by repository access + contract mismatch** until the
contract is reconciled. See
`docs/integrations/COMPLIANCE-CORE-CONTRACT-COMPARISON.md` for the full
producer-vs-client diff.

## Verdict operation proposal

No verdict operation exists in the producer registry. A Core-owned proposal
covering `allow`, `deny`, and `require_approval`, request binding, and failure
semantics is in
[`COMPLIANCE-CORE-VERDICT-PROPOSAL.md`](./COMPLIANCE-CORE-VERDICT-PROPOSAL.md).
Neither producer contract has been changed. On the AI Hub side,
`require_approval` is enforced as a denial for execution: no provider call is
dispatched until an independent, unexpired, action-bound approval is verified,
and a verified approval only permits one re-evaluation of the gate.
