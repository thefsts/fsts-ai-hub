# FSTS AI Hub — Integration Compatibility Matrix

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 / Chat 4

This matrix lists every integration contract in scope for the Compliance Hub and
API Hub integration, who produces it, who consumes it, the authentication
expectation, and the honest integration status.

## Status legend

- **Implemented + tested** — code, contracts, and tests exist in this repository.
- **Tested, not connected** — behavior is proven against injected transports and
  verifiers; no live connection exists.
- **Blocked by repository access** — the counterpart repository is not
  accessible from this environment, so the counterpart implementation could not
  be verified.
- **Interface only** — a type/interface exists; no implementation in this chat.

## Matrix

| #   | Producer                                          | Contract / version                                                                                                                  | Consumer                                                       | Authentication expectation                                                                                                                   | Integration status                                                                          |
| --- | ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| 1   | AI Hub (`ComplianceHubConnector.requestDecision`) | `ComplianceDecisionRequest` `v1`                                                                                                    | Compliance Hub (`POST /v1/decisions`)                          | Service-to-service bearer token (`getServiceToken`); correlation header `x-correlation-id`                                                   | Implemented + tested (client); **blocked by repository access** on the Compliance Hub side  |
| 2   | Compliance Hub                                    | `ComplianceDecision` `v1` (signature required)                                                                                      | AI Hub decision gate (`authorizeComplianceDecision`)           | Signed decision (`HMAC-SHA256` / `ED25519` / `ECDSA-P256-SHA256`) verified by injected verifier; plus service bearer token on transport      | Implemented + tested (gate); **blocked by repository access** on the Compliance Hub side    |
| 3   | Compliance Hub                                    | `ComplianceHubPolicyReference` `v1`                                                                                                 | AI Hub (`ComplianceHubConnector.getApplicablePolicies`)        | Service-to-service bearer token                                                                                                              | Implemented + tested (Phase 1); **blocked by repository access** on the Compliance Hub side |
| 4   | AI Hub decision gate                              | `ComplianceDecisionReceipt` `v1`                                                                                                    | AI Hub audit / evidence store                                  | Internal — integrity via `decisionHash` (SHA-256 over canonical decision excluding signature)                                                | Implemented + tested                                                                        |
| 5   | AI Hub (`ApiHubDeliveryClient.deliver`)           | `ApiHubServiceRequestEnvelope` `1.0.0`                                                                                              | ARMA API Hub (`POST /v1/service-requests`)                     | Injected request signer (`ApiHubRequestSigner`) over canonical request string; service bearer token; `x-correlation-id`; `x-idempotency-key` | Implemented + tested (client); tested, not connected to live API Hub                        |
| 6   | ARMA API Hub                                      | `ApiHubSignedReceipt` `1.0.0`                                                                                                       | AI Hub (`ApiHubDeliveryClient`)                                | Validated against strict schema; `schemaVersion` must be in `["1.0.0"]`; correlation must match request                                      | Implemented + tested; tested, not connected                                                 |
| 7   | ARMA API Hub                                      | `ApiHubError` `1.0.0`                                                                                                               | AI Hub (`ApiHubDeliveryClient`)                                | Validated against strict schema; `schemaVersion` must be in `["1.0.0"]`                                                                      | Implemented + tested; tested, not connected                                                 |
| 8   | ARMA API Hub                                      | `ApiHubConnectorHealthReport` `1.0.0`                                                                                               | AI Hub (`ApiHubDeliveryClient.getConnectorHealth`)             | Validated against strict schema; `schemaVersion` must be in `["1.0.0"]`                                                                      | Implemented + tested; tested, not connected                                                 |
| 9   | AI Hub integration gateway                        | `AuditEvent` `v1` (`compliance_decision`, `integration_request`, `integration_delivery`, `integration_failure`, `connector_health`) | AI Hub audit sink                                              | Internal — `integrityHash` (SHA-256 over canonical event), payload redacted before hashing                                                   | Implemented + tested                                                                        |
| 10  | AI Hub decision gate                              | `ComplianceAuthorization` (in-process, non-forgeable)                                                                               | AI Hub integration gateway; future provider execution (Chat 2) | Module-private `WeakSet` membership + frozen object + re-binding check before delivery                                                       | Implemented + tested                                                                        |
| 11  | AI Hub integration gateway                        | `GovernedExecutionResult` (in-process)                                                                                              | Callers of `executeGovernedOperation`                          | Internal — fail-closed result with `failureCode`                                                                                             | Implemented + tested                                                                        |
| 12  | Provider execution (Chat 2)                       | —                                                                                                                                   | —                                                              | Must consume a gate-issued `ComplianceAuthorization`                                                                                         | Interface only (out of scope for this chat)                                                 |

## Contract versions

| Contract                                    | Version | Source of truth                                                                                                  |
| ------------------------------------------- | ------- | ---------------------------------------------------------------------------------------------------------------- |
| Compliance decision exchange                | `v1`    | `packages/contracts/src/compliance-hub.ts` (AI Hub consumer contract)                                            |
| API Hub envelope / receipt / error / health | `1.0.0` | `packages/contracts/src/api-hub.ts`, aligned with `@arma/contracts` @ `0d4a9405b900f6370b4506b60e165c38324fd55e` |
| Audit events                                | `v1`    | `packages/contracts/src/audit.ts`                                                                                |

## Classification mapping (AI Hub ↔ API Hub)

| AI Hub         | API Hub        |
| -------------- | -------------- |
| `public`       | `PUBLIC`       |
| `internal`     | `INTERNAL`     |
| `confidential` | `CONFIDENTIAL` |
| `restricted`   | `PROTECTED`    |
| `regulated`    | `REGULATED`    |

## Access blocker

The Compliance Hub repository is **not accessible** from this environment. The
ARMA API Hub documentation references `thefsts/FSTS-COMPLIANCE-CORE` at commit
`c7ac04b2d40624bef1742f819a9f7eee43e3d12c`, but that repository returns 404 and
the organization repository list does not include it. The Compliance Hub-side
implementation was therefore **not invented**; only the AI Hub side is
implemented, against the AI Hub's own consumer contract and the ARMA API Hub
documentation. Rows 1–3 remain **blocked by repository access** until the
Compliance Hub repository is reachable and its contracts can be confirmed.
