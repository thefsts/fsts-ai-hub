# API Hub Governed Ingress and Receipt Path (issue #10)

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat4-hub-integrations`
Status: Documented from the API Hub's own contract records; AI-Hub-side values remain **unconfirmed**; live outbound delivery **disabled**
Reference date: 2026-12-22

## 1. Purpose and sources

Issue #10 (`P0 cross-PM dependency — reconcile existing AI Hub API connector with
governed ingress`) asks the AI Hub and the ARMA API Hub to agree one governed
ingress and one receipt path instead of two competing connector surfaces. This
document records what the API Hub side has actually published, with exact
revisions, and states precisely what the AI Hub side must still supply. It
invents no endpoint, no path, no issuer, no key, and no operation name.

Sources (all in the public repository `thefsts/arma-api-hub`, read directly):

| Source                                                                                                  | Revision                                                                                                            |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `main`                                                                                                  | `7b07b89f142d272c72abf4356b58b5ddc6d78e9f`                                                                          |
| Convergence branch `phase9/final-api-hub-convergence`                                                   | head `356822c8b81d073ec01d30f400fddd20cea48dd9`                                                                     |
| Receipt/ingress implementation commit                                                                   | `ee1f4e19` ("wire the executable API runtime and return signed acceptance receipts")                                |
| `contracts/ai-hub/ai-hub-connector-contract.json`                                                       | contractVersion `1.0.0`, referenceDate 2026-12-22, `reviewedAgainst` main `7b07b89`, convergenceCandidate `b0920cb` |
| `contracts/compliance-core/core-invocation-contract.json`                                               | contractVersion `1.0.0`, referenceDate 2026-12-22, `reviewedAgainst` main `7b07b89`, convergenceCandidate `b0920cb` |
| `packages/contracts/src/envelopes.ts`                                                                   | `serviceRequestEnvelopeSchema`, `signedReceiptSchema`                                                               |
| `packages/compliance-core-client/src/core-transport.ts`                                                 | `buildSignedReceipt`, `verifySignedReceipt`, `RECEIPT_ACCEPTANCE_IS_NOT_COMPLETION`                                 |
| `apps/api/src/app.ts`                                                                                   | `POST /v1/dispatch` handler                                                                                         |
| `tests/integration/executable-runtime-wiring.test.ts`, `tests/integration/governed-ingress-e2e.test.ts` | runtime and end-to-end evidence for the dispatch path                                                               |

The API Hub's own contract record marks its status
`DERIVED_FROM_EXISTING_HUB_CONTRACTS` and states that the AI Hub repository was
not accessible from that lane, so every AI-Hub-side value is recorded there as a
requirement (`receivingSideBlockers`), not a claim.

## 2. The governed ingress: `POST /v1/dispatch`

The API Hub's executable governed ingress is `POST /v1/dispatch` on the API
service (`apps/api/src/app.ts`). It is an **admission** endpoint: an accepted
request is durably enqueued and only the governed worker may dispatch it. The
ingress itself never calls the Compliance Core and never holds a destination
credential.

### 2.1 Request shape

The request body is a JSON object with two members:

| Field      | Type                    | Meaning                                                                                |
| ---------- | ----------------------- | -------------------------------------------------------------------------------------- |
| `body`     | string (non-empty, raw) | The exact raw body bytes the receipt will bind (`receivedBodyHash = sha256Hex(body)`). |
| `envelope` | `GovernedRequest`       | The signed governed request.                                                           |

`GovernedRequest` carries 14 signed fields plus `signature`:

```
apiVersion, tenantId, serviceIdentityId, productId, environment, action,
resourceType, resourceId, timestamp, nonce, requestId, correlationId,
idempotencyKey, payloadHash, signature
```

The signature is HMAC-SHA256 over
`sha256Hex(canonicalize(projectFields(envelope, SIGNED_FIELDS)))`, where
`SIGNED_FIELDS` is the 14 fields listed above. `IDEMPOTENCY_FIELDS` is the
9-field subset that excludes `timestamp`, `nonce`, `requestId`, `correlationId`,
and `idempotencyKey`.

### 2.2 Validation and admission sequence

The handler applies, in order:

1. Shape check on `body` (non-empty string) and `envelope`
   (`validateGovernedEnvelope`). Failure → `400 ENVELOPE_INVALID`
   (`errorClass: INPUT`, `retryable: false`).
2. Environment binding: `signed.environment` must equal the ingress environment.
   Failure → `403 ENVIRONMENT_MISMATCH` (`errorClass: AUTHORIZATION`).
3. Trace minting (`emitter.mintTrace`). Failure → `500 INTERNAL_FAILURE`.
4. Trusted identity: `resolveGovernedSecret(signed.serviceIdentityId)` must
   resolve. Failure → `401 CREDENTIAL_UNKNOWN`. The credential is bound to the
   service identity, never to a caller-supplied key id.
5. Clock skew: `|now - signed.timestamp| <= MAX_CLOCK_SKEW_MS`. Failure →
   `401 SIGNATURE_CLOCK_SKEW_EXCEEDED`.
6. Signature: `computeRequestSignature(signed, secret)` compared in constant
   time. Failure → `401 SIGNATURE_SIGNATURE_MISMATCH`.
7. Authorization binding: `deriveHubScope(signed.action)` must map the action to
   exactly one least-privilege Hub scope. Failure → `400 UNKNOWN_OPERATION`.
8. Ingress configured: `enqueueGovernedDispatch` must exist. Failure →
   `503 INGRESS_NOT_CONFIGURED` (`retryable: true`).
9. Receipt signing configured: `resolveAcceptanceReceiptSigner()` must exist.
   Failure → `503 RECEIPT_SIGNING_NOT_CONFIGURED` (`retryable: true`). This
   check runs **before** the durable enqueue, so the Hub never accepts work it
   cannot acknowledge with a signed receipt.
10. Durable enqueue with `jobId = signed.requestId`, `type: "governed.dispatch"`,
    `maxAttempts: 5`, `tenantId`, `environment`. Failure →
    `503 DEPENDENCY_UNAVAILABLE` (`retryable: true`); accepted work is never
    silently dropped.

A nonce format (`/^[A-Za-z0-9._:-]{16,128}$/`) and id format
(`/^[A-Za-z0-9._:-]{8,128}$/`) are enforced by `validateGovernedEnvelope`.

### 2.3 Replay and idempotency

Replay protection on `/v1/dispatch` is the **durable idempotency boundary**, not
an in-process nonce guard. `jobId` is the signed `requestId`; the durable queue
returns the existing row for an identical replay and fails closed on a
conflicting payload for the same `jobId`. A replay is therefore acknowledged as
a signed `DUPLICATE` receipt and can never cause a second dispatch. The
volatile nonce guard is enforced on `/v1/validate`, which has no durable
idempotency store behind it.

### 2.4 Success response

`202 Accepted` with:

| Header                  | Value                                 |
| ----------------------- | ------------------------------------- |
| `x-arma-trace-id`       | minted trace id                       |
| `x-arma-job-id`         | durable job id (`= signed.requestId`) |
| `x-arma-receipt-status` | `ACCEPTED` or `DUPLICATE`             |

The response body is the `SignedReceipt` itself (strict schema). Operational
context (trace, job) travels in headers, never in the body.

## 3. The signed acceptance receipt

### 3.1 Shape (`signedReceiptSchema`, strict)

`schemaVersion`, `receiptId`, `subjectId`, `subjectType`
(`SERVICE_REQUEST` | `EVENT` | `WEBHOOK_DELIVERY`), `status`
(`ACCEPTED` | `REJECTED` | `DUPLICATE` | `DEAD_LETTERED`), `accepted`,
`receivedBodyHash`, `receiptHash`, `acceptedAt`, `issuer`, `signature`
(`algorithm`, `keyId`, `value`), `correlation` (`correlationId`, optional
`causationId`), and optional `reasonCode` (`/^[A-Z][A-Z0-9_]{2,63}$/`).

For `/v1/dispatch`: `subjectId = signed.requestId`,
`subjectType = "SERVICE_REQUEST"`,
`receivedBodyHash = sha256Hex(governedBody)`,
`correlation.correlationId = signed.correlationId`,
`receiptId = "rcpt-" + sha256Hex(requestId + "|" + correlationId).slice(0, 32)`,
`issuer` and `keyId` from the configured receipt signer, and `status` is
`DUPLICATE` when the durable enqueue returned an existing row, otherwise
`ACCEPTED`.

`receiptHash` is SHA-256 over the canonical receipt body (all fields except
`receiptHash` and `signature`); `signature.value` is HMAC-SHA256 over
`receiptHash` using the shared verification secret.

### 3.2 Verification (`verifySignedReceipt`)

Order of checks, fail-closed at the first failure:

1. receipt well-formedness (strict schema)
2. `schemaVersion` supported
3. issuer trust
4. key trust (expected key id pinning)
5. request-id binding (`subjectId`)
6. correlation binding
7. body-hash binding (`receivedBodyHash`)
8. receipt hash
9. status consistency
10. signature
11. freshness (`maxAgeMs: 300000`, `futureSkewMs: 30000`)

Failure reasons: `RECEIPT_MALFORMED`,
`RECEIPT_SCHEMA_VERSION_UNSUPPORTED`, `RECEIPT_ISSUER_UNTRUSTED`,
`RECEIPT_KEY_UNTRUSTED`, `RECEIPT_REQUEST_BINDING_MISMATCH`,
`RECEIPT_CORRELATION_MISMATCH`, `RECEIPT_BODY_HASH_MISMATCH`,
`RECEIPT_HASH_MISMATCH`, `RECEIPT_SIGNATURE_INVALID`,
`RECEIPT_STATUS_INCONSISTENT`, `RECEIPT_STALE`.

### 3.3 Accepted is not completed

`RECEIPT_ACCEPTANCE_IS_NOT_COMPLETION` is the API Hub's own invariant:

- `ACCEPTED` and `DUPLICATE` require `accepted: true`; `REJECTED` and
  `DEAD_LETTERED` require `accepted: false`; any other combination is
  `RECEIPT_STATUS_INCONSISTENT`.
- Acceptance means the API Hub accepted the delivery for processing and bound it
  to the request. It does **not** mean the work completed, executed
  successfully, or produced a compliance verdict.
- `DUPLICATE` means an idempotent replay: `accepted: true`, no second side
  effect, never a new execution.
- Completion is a separate signal owned by the AI Hub (execution result / cost
  event) and is never inferred from a receipt.

Honesty invariants carried by the API Hub contract record: `ACCEPTED !=
COMPLETED`, `RECEIVED != APPLIED`, `APPROVED != ACTIVE`, `PASS != COMPLIANT`,
`IMPLEMENTED != CERTIFIED`.

## 4. Other API Hub surfaces (for reference)

The convergence candidate also exposes `POST /v1/validate`, `GET /v1/health`,
`GET /v1/metrics`, `POST`/`GET /v1/operations/events`,
`GET /v1/operations/readiness`, `GET /v1/operations/metrics`, `GET /healthz`,
and `GET /readyz`. None of these is a compliance verdict endpoint, and the API
Hub contract record does not declare any AI Hub connector path.

## 5. The AI Hub side today (unconfirmed against the API Hub contract)

The AI Hub currently has two API Hub connector surfaces in
`connectors/api-hub/src/`:

| Surface           | File                                   | Path                                                                                              | Auth                                                                                                                                             | Status                                                                                        |
| ----------------- | -------------------------------------- | ------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------- |
| Operation call    | `index.ts` (`ApiHubConnector.invoke`)  | `POST /v1/operations`                                                                             | Bearer service token + `x-correlation-id`                                                                                                        | Implemented + tested against an injected transport; **not confirmed** by the API Hub contract |
| Envelope delivery | `delivery.ts` (`ApiHubDeliveryClient`) | `DEFAULT_DELIVERY_PATH = "/v1/service-requests"`, `DEFAULT_HEALTH_PATH = "/v1/connectors/health"` | Signed envelope (`canonicalRequestString = METHOD\npath\ntimestamp\nnonce\nbodyHash`) + service token + `x-correlation-id` + `x-idempotency-key` | Implemented + tested against an injected transport; **not confirmed** by the API Hub contract |

Defaults in `delivery.ts`: `serviceId = "fsts-ai-hub"`,
`destination = "fsts-api-hub"`, trusted receipt issuers `["fsts-api-hub"]`,
timeout 10 s, retry 2 attempts. Outbound delivery is disabled by default
(`API_HUB_OUTBOUND_DELIVERY_DISABLED` default `true`).

The API Hub contract record explicitly records the discrepancy
`AIHUB-10-OPERATIONS-VS-SERVICE-REQUESTS` as **OPEN**: it does not choose
between `/v1/operations` and `/v1/service-requests`, and it declares
`routing.httpPath: null` and `operationNames.declared: []` until the AI Hub
owner confirms them. The API Hub behaviour until resolved is FAIL_CLOSED: no
adapter sends a request to either path.

## 6. What the AI Hub must supply to unblock issue #10

These are the API Hub's `receivingSideBlockers` and open discrepancy, restated
as the AI Hub's action list. None of them is invented here; each must be
confirmed by the AI Hub owner (and, where a producer value is involved, by the
API Hub PM).

| Blocker / discrepancy                            | What the AI Hub must supply                                                                                                                     |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `AIHUB-10-CONNECTOR-CONTRACT`                    | Exact connector request/response shape, base URL, explicit paths, environment, and `apiVersion`.                                                |
| `AIHUB-10-ISSUER-KEY-ROTATION`                   | Signed-receipt issuer id, key id, and an overlapping rotation procedure (so an in-flight receipt is never orphaned).                            |
| `AIHUB-10-SERVICE-IDENTITY`                      | The AI Hub service identity (`routing.destination`) and how the API Hub verifies the AI Hub's envelope signature.                               |
| `AIHUB-10-OPERATION-NAMES`                       | The AI Hub operation names for governed delivery (the API Hub declares none).                                                                   |
| `AIHUB-10-OPERATIONS-VS-SERVICE-REQUESTS` (OPEN) | Which of `/v1/operations` or `/v1/service-requests` (if either) is authoritative, and whether one is a catalogue and the other a delivery path. |

Related Compliance Core blockers recorded in the API Hub's
`core-invocation-contract.json` (they gate the same live path):
`CORE-46-DEPLOYMENT`, `CORE-46-AUTH-CONFIRM`, `CORE-46-CREDENTIAL-RESOLUTION`,
`CORE-46-RECEIPT-KEY`.

## 7. Open questions for the API Hub PM

1. Does the AI Hub deliver governed requests through `POST /v1/dispatch` (the
   executable ingress above), or does the API Hub expect the AI Hub to call the
   older `/v1/operations` or `/v1/service-requests` surfaces? The API Hub
   contract record leaves this open; this document does not choose.
2. If `/v1/dispatch` is the agreed ingress, what are the AI Hub's
   `serviceIdentityId`, `productId`, `action` names, and `apiVersion` values
   accepted by `deriveHubScope` and `resolveGovernedSecret`?
3. What issuer id, key id, and rotation procedure will the API Hub accept for
   the AI Hub's signed receipts, and what issuer/key will the AI Hub accept for
   the API Hub's acceptance receipts?
4. Is the AI Hub expected to send the `body` as raw bytes matching
   `receivedBodyHash`, or as canonical JSON? The dispatch handler hashes the
   exact `body` string it receives.
5. How is completion reported back to the AI Hub, given that acceptance is not
   completion and the AI Hub must not infer completion from a receipt?

## 8. What this chat did not do

- Did not make any live call to the API Hub or the Compliance Core.
- Did not change either producer contract.
- Did not invent a path, issuer, key, operation name, or service identity.
- Did not enable API Hub outbound delivery; it remains disabled by default.
- Did not merge, deploy, request credentials, or incur new spending.

## 9. Update — current API Hub connector contract obtained (2026-12-22)

The ARMA API Hub PM published the AI Hub connector contract on its candidate
`356822c8b81d073ec01d30f400fddd20cea48dd9` (issue #10 closeout comment
`7971155693`). It was read read-only from `thefsts/arma-api-hub` and is **not**
changed here.

- **Contract:** `FSTS-ARMA-API-HUB-AI-HUB-CONNECTOR` v1.0.0, referenceDate
  2026-12-22, `recordStatus: DERIVED_FROM_EXISTING_HUB_CONTRACTS`, authority
  `ARMA_API_HUB`, counterpart `thefsts/fsts-ai-hub#10`.
- **Source:** `contracts/ai-hub/ai-hub-connector-contract.json` @ `356822c8`.
- **Fixtures:** `contracts/governed-product/fixtures/v1.0.0/` @ `356822c8`
  (`fixture-manifest.json`, `aihub-receipt.{accepted,duplicate,rejected}.json`,
  `signed-receipt.*.json`, `aihub-cost-reference.json`, and the
  `core-*` fixtures).
- **Canonical connector request:** the existing `serviceRequestEnvelopeSchema`
  (12 required fields + optional `idempotency`, `tenant`). This matches the AI
  Hub's `ApiHubServiceRequestEnvelopeSchema` field-for-field.

The contract leaves the AI-Hub-side values as `receivingSideBlockers` owned by
the AI Hub owner: `AIHUB-10-CONNECTOR-CONTRACT`,
`AIHUB-10-ISSUER-KEY-ROTATION`, `AIHUB-10-SERVICE-IDENTITY`,
`AIHUB-10-OPERATION-NAMES`, and the open
`AIHUB-10-OPERATIONS-VS-SERVICE-REQUESTS` discrepancy.

### 9.1 Proven discrepancies against the published contract and fixtures

These are verified by recomputing the API Hub's own fixtures, not assumed.

1. **Signed material mismatch.** The contract states the request signature is
   HMAC-SHA256 over the "canonicalized envelope body excluding signature". The
   AI Hub's `canonicalRequestString` signs
   `METHOD\npath\ntimestamp\nnonce\nbodyHash` instead. The two differ.
2. **Receipt signature algorithm mismatch.** The contract states
   `receiptHash = SHA-256(canonical receipt body excluding receiptHash and
signature)` and `signature = HMAC-SHA256(receiptHash)`. The AI Hub's
   `canonicalReceiptString` verifies the signature over
   `canonicalJson(receipt minus signature)` (which still includes
   `receiptHash`). Recomputing the published fixture
   `signed-receipt.accepted.json` with the manifest's test-only secret:
   - HMAC over `receiptHash` → matches the fixture signature (`f59693e9…`);
   - HMAC over the AI Hub's `canonicalReceiptString` → does **not** match
     (`3c9ea9e6…`).
     The AI Hub verifier is therefore incompatible with the published receipt
     signature today.
3. **Receipt freshness not enforced.** The contract requires freshness
   (`maxAgeMs: 300000`, `futureSkewMs: 30000`, reason `RECEIPT_STALE`). The AI
   Hub verifier has no freshness check.
4. **Receipt hash not recomputed.** The AI Hub verifier does not recompute
   `receiptHash` from the receipt body before checking the signature.
5. **Path still unresolved.** The contract declares `routing.httpPath: null` and
   `operationNames.declared: []`; the AI Hub posts to `/v1/service-requests`
   (`delivery.ts`) and `/v1/operations` (`index.ts`). Neither is confirmed.
6. **AI-Hub-issued receipts expected.** The `aihub-receipt.*.json` fixtures are
   receipts the API Hub expects **from** the AI Hub (issuer
   `aihub-synthetic-fixture`, key `aihub-fixture-key-0001`, synthetic
   test-only). The real AI Hub receipt issuer, key id, and rotation procedure
   remain unconfirmed (`AIHUB-10-ISSUER-KEY-ROTATION`).

### 9.2 What this update did not do

- Did not change either producer contract.
- Did not edit the AI Hub verifier to match the contract in this record; the
  discrepancy is documented for the owner/PM decision.
- Did not enable live outbound delivery; it remains disabled by default.
- Did not invent a path, issuer, key, operation name, or service identity.

## 10. Re-check — ARMA PR #10 head `62b8f5d7` (2026-12-23)

The ARMA API Hub convergence branch (`phase9/final-api-hub-convergence`, draft
PR #10) advanced from `4b089260` to `62b8f5d7` (two docs-only commits:
`8e069c73`, `62b8f5d7`). Both producer contracts at `62b8f5d7` are
**byte-identical** to `4b089260`:

- `contracts/ai-hub/ai-hub-connector-contract.json` (22474 bytes)
- `contracts/compliance-core/core-invocation-contract.json` (13296 bytes)

So no contract field, path, or discrepancy changed since §9. The `AIHUB-10-*`
blockers and the six proven discrepancies in §9.1 stand. No field was invented
and live outbound delivery remains disabled.
