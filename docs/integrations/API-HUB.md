# FSTS AI Hub — API Hub Integration

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 — envelope delivery client implemented and tested; live connection pending

## 1. Purpose

This document defines the boundary between the FSTS AI Hub and the ARMA API Hub.
The AI Hub does **not** recreate the API Hub. External connectivity, request
signing, replay protection, idempotency, receipts, connector health, and provider
credentials are owned by the API Hub. The AI Hub is a governed client of the
API Hub and treats it as the controlled service-to-service delivery boundary.

## 2. Division of Responsibility

| Concern                                        | Owner   |
| ---------------------------------------------- | ------- |
| External connectivity                          | API Hub |
| Shared service registration                    | API Hub |
| Shared service authentication                  | API Hub |
| Request signing / nonce                        | API Hub |
| Replay protection                              | API Hub |
| Idempotency and receipts                       | API Hub |
| Connector health                               | API Hub |
| Provider credentials                           | API Hub |
| AI-specific permissions and execution controls | AI Hub  |
| Governance and policy                          | AI Hub  |
| Compliance decision gate                       | AI Hub  |
| Approval and audit                             | AI Hub  |
| Model routing decisions                        | AI Hub  |
| Cost accounting                                | AI Hub  |

**Ownership boundary (Phase 2).** ARMA API Hub owns shared service registration
and authentication; the AI Hub still enforces AI-specific permissions and
execution controls. Outbound delivery remains disabled by default
(`API_HUB_OUTBOUND_DELIVERY_DISABLED`), and the connection is **contract-matched**
against the pinned `@arma/contracts` commit, not live-verified.

## 3. Contract Source

The consumer-side contract mirror in `packages/contracts/src/api-hub.ts` is
aligned with the `@arma/contracts` package (private, 0.0.0, `zod` 4.6.5) in the
ARMA API Hub tree. The ARMA intake manifest
(`contracts/compliance-core/intake-manifest.json`) records the apiHub baseline
as `thefsts/arma-api-hub` @ `176c870660be72516f80691b4be72d5d5d271c41`
(`main`, integration PR #2, `phase7/compliance-core-integration`). That baseline
is the **manifest-declared baseline and is NOT independently verified here**: the
vendored `arma-api-hub/` tree and the intake manifest are not present in this
repository, so the commit SHA and the contract shapes cannot be re-verified
locally. The mirror provides:

- `API_HUB_ENVELOPE_SCHEMA_VERSION = "1.0.0"`
- `API_HUB_ACCEPTED_SCHEMA_VERSIONS = ["1.0.0"]`
- contracts: `API_HUB_SERVICE_REQUEST_CONTRACT`, `API_HUB_SIGNED_RECEIPT_CONTRACT`,
  `API_HUB_ERROR_CONTRACT`, `API_HUB_HEALTH_CONTRACT`
- `API_HUB_OUTBOUND_DELIVERY_DISABLED` defaults to `true` in the API Hub.

Any envelope, receipt, error, or health report whose `schemaVersion` is not in
the accepted list is rejected.

## 4. Classification Mapping

The AI Hub uses lower-case classifications; the API Hub uses upper-case. The
mapping is explicit and fails closed on unknown values:

| AI Hub         | API Hub        |
| -------------- | -------------- |
| `public`       | `PUBLIC`       |
| `internal`     | `INTERNAL`     |
| `confidential` | `CONFIDENTIAL` |
| `restricted`   | `PROTECTED`    |
| `regulated`    | `REGULATED`    |

`toApiHubClassification()` and `fromApiHubClassification()` throw on unknown
values.

## 5. Service Request Envelope (`1.0.0`)

`ApiHubServiceRequestEnvelopeSchema` (strict) carries:

- `schemaVersion`, `contract`, `requestId`
- `service`: `serviceId`, `operation`, `requestedAt`
- `correlation`: `correlationId`, optional `traceId`, `causationId`
- `tenant`: `tenantId`, optional `organizationId`, `environmentId`
- `idempotency`: `idempotencyKey`, optional `replayWindowSeconds`
- `routing`: `destination`, optional `region`, `priority`
- `classification`
- `bodyHash` (SHA-256 over the canonical JSON of the body)
- `body`
- `signature`: `algorithm`, `keyId`, `value`, optional `signedAt`
- `metadata` (optional)

The canonical request string is:

```text
METHOD\npath\ntimestamp\nnonce\nbodyHash
```

Signing is delegated to an injected `ApiHubRequestSigner`. The AI Hub computes
the canonical string and the body hash; it does not own signing keys. The
gateway refuses to deliver when no signer is configured (`missing_signer`).

## 6. Delivery Client

`ApiHubDeliveryClient` in `connectors/api-hub/src/delivery.ts` provides:

- `deliver(request)` — validates the request, builds and signs the envelope,
  POSTs it to `/v1/service-requests` with `content-type`, `authorization`,
  `x-correlation-id`, and `x-idempotency-key` headers, and interprets the
  response.
- `getConnectorHealth(correlationId?)` — fetches and validates a
  `ApiHubConnectorHealthReport`.

### Response interpretation

| API Hub response                                             | Result                                                                                                                        |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| 2xx signed receipt, `ACCEPTED`, verified + bound             | accepted (not completed)                                                                                                      |
| 2xx signed receipt, `DUPLICATE`, verified + bound            | accepted (not completed), `duplicate: true`                                                                                   |
| 2xx signed receipt, `REJECTED` + conflict/idempotency reason | `idempotency_conflict` (fail closed)                                                                                          |
| 2xx signed receipt, other `REJECTED`                         | `rejected` (fail closed)                                                                                                      |
| 2xx acceptance ack (only if `acceptUnsignedAck: true`)       | accepted (not completed), `receiptVerified: false`                                                                            |
| 2xx acceptance ack (default)                                 | `receipt_missing` (fail closed)                                                                                               |
| 2xx receipt fails binding / issuer / key / signature         | `receipt_binding_mismatch` / `untrusted_receipt_issuer` / `untrusted_receipt_key` / `invalid_receipt_signature` (fail closed) |
| 2xx invalid / unsupported schema version                     | `invalid_response` (fail closed)                                                                                              |
| non-2xx with `apiError`                                      | `upstream_error` (retryable for 5xx/429)                                                                                      |
| non-2xx with `IDEMPOTENCY` error class                       | `idempotency_conflict` (fail closed)                                                                                          |
| non-2xx with invalid error body                              | `invalid_response` (fail closed)                                                                                              |

### Receipt trust and request binding

A 2xx response is **not** accepted as delivery evidence until the receipt is
verified and bound to the originating request:

1. **Schema/version** — valid `ApiHubSignedReceipt` with an accepted
   `schemaVersion`.
2. **Request binding** (`receipt_binding_mismatch`) — `subjectType ===
"SERVICE_REQUEST"`, `subjectId === envelope.requestId`, `correlation.correlationId
=== request.correlationId`, `receivedBodyHash === envelope.bodyHash`.
3. **Trusted issuer** (`untrusted_receipt_issuer`) — `issuer` in
   `trustedReceiptIssuers` (default `["fsts-api-hub"]`).
4. **Trusted key** (`untrusted_receipt_key`) — `signature.keyId` resolves to a
   configured `trustedReceiptKeys` entry.
5. **Signature** (`invalid_receipt_signature`) — the key's verifier accepts the
   signature over `canonicalReceiptString(receipt)` (canonical JSON of the
   receipt with `signature` removed), with a matching algorithm.
6. **Unsigned ack** — rejected by default (`receipt_missing`); only accepted
   with `acceptUnsignedAck: true`, a bound `requestId`, and `receiptVerified:
false`.

### Accepted ≠ completed

`ApiHubDeliverySuccess` distinguishes an **accepted delivery request** from a
**completed delivery**: `accepted: true`, `completed: false`, `deliveryState:
"accepted"`, `receiptVerified`. Acceptance means the API Hub has taken the
request into its delivery pipeline; it does **not** confirm the downstream side
effect. The gateway records `deliveryState` and `completed` and never reports a
bare `delivered: true`.

### Outbound delivery kill switch

`outboundDeliveryEnabled` defaults to **false**. Unless it is explicitly set to
`true` (config `API_HUB_OUTBOUND_DELIVERY_ENABLED`), `deliver()` throws
`outbound_disabled`. This mirrors the API Hub's own
`API_HUB_OUTBOUND_DELIVERY_DISABLED=true` default: both sides must opt in.

## 7. Resilience

Delivery calls are wrapped by `@fsts/resilience`:

- **Timeout** — per-attempt timeout (default 10 s, `API_HUB_TIMEOUT_MS`).
- **Retry** — bounded exponential backoff with jitter; default 2 attempts, hard
  ceiling 5 (`API_HUB_MAX_ATTEMPTS`). Only retryable failures are retried.
- **Circuit breaker** — opens after consecutive failures
  (`API_HUB_CIRCUIT_FAILURE_THRESHOLD`, default 5), cools down
  (`API_HUB_CIRCUIT_COOLDOWN_MS`, default 30 s), then allows a half-open probe.

## 8. Correlation, Idempotency, and Audit

- The correlation ID propagates from the gateway into the compliance decision
  request, the API Hub envelope, the HTTP headers, and every audit event.
- The idempotency key propagates into the envelope and the `x-idempotency-key`
  header; a duplicate delivery is reported as success, a conflicting duplicate
  is rejected.
- The gateway emits `integration_delivery` on success and `integration_failure`
  on failure, both redacted.

## 9. Security Properties

- The AI Hub never holds provider credentials; it holds references.
- The AI Hub never sends an unvalidated envelope and never trusts an unvalidated
  response. A receipt is only accepted after its signature is verified against a
  configured trusted key and it is bound to the originating request.
- Contract versions are validated on every external envelope; incompatible
  versions are rejected.
- An accepted delivery request is never reported as a completed delivery.
- Outbound delivery is disabled unless explicitly configured.
- No API keys, webhook secrets, private keys, or deployment credentials are
  committed or stored in the AI Hub.

## 10. Current Implementation Status

- **Implemented and tested** — envelope contracts, classification mapping,
  delivery client, idempotency handling, receipts, connector health, resilience,
  gateway integration.
- **Tested, not connected** — all delivery behavior is exercised against an
  injected transport and signer; no live API Hub connection exists.
- **Not started / out of scope** — live signing keys, live service tokens, and
  production endpoint configuration (owned by deployment, never committed).

## 11. Dependencies on the API Hub

- A stable `/v1/service-requests` endpoint and `/v1/connectors/health` endpoint.
- Service-to-service authentication (bearer service token).
- Signed receipts and structured `apiError` responses.
- Connector health reports.

## 12. Governed ingress and receipt path (issue #10)

The API Hub's current executable governed ingress (`POST /v1/dispatch`), the
signed acceptance receipt contract and verification order, the accepted-vs-
completed invariant, durable idempotency semantics, and the open
`AIHUB-10-OPERATIONS-VS-SERVICE-REQUESTS` discrepancy are documented in
`docs/integrations/API-HUB-GOVERNED-INGRESS-AND-RECEIPT.md`. The `/v1/operations`
and `/v1/service-requests` paths used by this repository's connector are **not
confirmed** by the API Hub contract record; outbound delivery remains disabled.
