# FSTS AI Hub — Integration Runbook (Compliance Hub + API Hub)

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 / Chat 4

Operational procedures for the Compliance Hub decision gate and the API Hub
delivery boundary. Every procedure is fail-closed: when in doubt, deny and
escalate.

> **Read this first — producer contract status.** The AI Hub's Compliance Hub
> client is built against a `POST /v1/decisions` decision contract, but the
> canonical producer (`thefsts/FSTS-COMPLIANCE-CORE` @ `c7ac04b2…`) exposes a
> governed **LIVE SERVICE** of 26 state operations, not a `/v1/decisions`
> verdict endpoint. This workspace cannot read the producer repo (HTTP 404), so
> the client **cannot be connected to the real producer as-is**. See
> `docs/integrations/COMPLIANCE-CORE-CONTRACT-COMPARISON.md`. Outbound delivery
> stays disabled and the gate stays fail-closed until the contract is
> reconciled.

## 0. The single governed provider execution path

There is exactly **one** path in the AI Hub that may reach a model provider:
`executeGovernedProviderCall()` in
`services/integration-gateway/src/provider-execution.ts`. It composes the Chat 2
provider/model boundary with the Chat 4 compliance gate:

```
request
  → credential-reference preflight (raw credentials prohibited)
  → agent version allowlist (Chat 2 — authorizeAgentAction)
  → model gateway routing (Chat 2 — decideModelRoute, approved models only)
  → compliance decision gate (Chat 4 — authorizeComplianceDecision, allow only)
  → authorization binding check (gate-issued, non-forgeable)
  → detectModelGatewayBypass (rejects any call without a gateway decision id)
  → single provider execution boundary (Chat 2 ModelGateway.execute)
```

Every stage fails closed. A compliance denial, timeout, or invalid decision
returns **before** the provider boundary is invoked: **zero provider calls and
zero API Hub deliveries**. No service may call a provider adapter directly.
Operators must not add a second provider path, and must not route around this
function.

### 0.1 `require_approval` and approval verification

A `require_approval` decision **never** dispatches a provider call. The gateway
fails closed with `failureCode: "require_approval"` unless an approval is
supplied, in which case `verifyApprovalForRequireApproval()` must return
`verified` — the approval must be `approved`, the approver identity must be
resolved from an injected trusted source (`ApproverIdentityVerifier`, never a
caller-supplied value), the approver must be independent of the requesting AI,
the approval must not be expired, it must be bound to the same
`actionFingerprint` (via `parametersIntegrityHash`), the same
tenant/organization/environment/connected system, and the same
`policyVersionId` as the decision. A missing or unverifiable trusted source
fails closed with no re-evaluation. Otherwise the call fails with
`failureCode: "approval_not_verified"` and zero provider calls.

A verified approval is **not** permission. It allows exactly **one**
re-evaluation of the decision gate with a fresh decision request id and
idempotency key; only a subsequent signed `allow` bound to the same
`actionFingerprint` authorizes dispatch. If the re-evaluation returns
`require_approval` or `deny`, execution fails closed with zero provider calls.

**Operator procedure for `approval_not_verified`:**

1. Inspect the audit event at stage `approval_verification` for the specific
   rejection code (`approval_not_approved`, `approval_self_approved`,
   `approval_expired`, `approval_scope_mismatch`, `approval_policy_mismatch`,
   `decision_not_require_approval`).
2. Do **not** hand-edit or bypass the approval record. Re-request approval
   through the approval engine with the correct action parameters.
3. If the re-evaluation still requires approval, escalate to the Compliance Core
   owner — the policy is not satisfied by the supplied approval.

The producer does not yet expose a verdict operation with these semantics; the
Core-owned proposal is in
[`../integrations/COMPLIANCE-CORE-VERDICT-PROPOSAL.md`](../integrations/COMPLIANCE-CORE-VERDICT-PROPOSAL.md).

## 1. Health Signals

| Signal                      | Where                                                      | Healthy                                     | Degraded                                                  |
| --------------------------- | ---------------------------------------------------------- | ------------------------------------------- | --------------------------------------------------------- |
| Compliance decision latency | `ComplianceHubConnector` metrics / audit                   | within `COMPLIANCE_HUB_DECISION_TIMEOUT_MS` | timeouts in `integration_failure` audit events            |
| Compliance circuit state    | `CircuitBreaker.snapshot()`                                | `closed`                                    | `open` / `half_open`                                      |
| API Hub delivery latency    | `ApiHubDeliveryClient` metrics / audit                     | within `API_HUB_TIMEOUT_MS`                 | retries / timeouts                                        |
| API Hub circuit state       | `CircuitBreaker.snapshot()`                                | `closed`                                    | `open` / `half_open`                                      |
| API Hub connector health    | `ApiHubDeliveryClient.getConnectorHealth()`                | connectors `healthy`                        | `degraded` / `down`                                       |
| Outbound delivery switch    | `API_HUB_OUTBOUND_DELIVERY_ENABLED`                        | `false` unless intentionally enabled        | unexpected `true`                                         |
| Decision denial rate        | `compliance_decision` audit events with `authorized:false` | stable                                      | spike in one `failureCode`                                |
| Receipt verification        | `integration_delivery` audit `receiptVerified`             | `true` for signed receipts                  | `false` / `receipt_missing` / `invalid_receipt_signature` |

Audit event types to watch: `integration_request`, `compliance_decision`,
`integration_delivery`, `integration_failure`, `connector_health`.

## 2. Compliance Hub Outage

**Symptoms:** `compliance_decision` denials with `failureCode` of `timeout`,
`unavailable`, or `malformed_response`; Compliance Hub circuit `open`.

**Expected behavior (verify, do not "fix" by bypassing):**

1. Governed execution stops. No operation reaches the provider or the API Hub.
2. Retries are bounded (default 2 attempts, hard ceiling 5) with exponential
   backoff and jitter — no retry storm.
3. The circuit opens after the configured consecutive failures and short-circuits
   further calls with `unavailable`.
4. Audit events record `integration_failure` with `stage: "compliance_decision"`.

**Procedure:**

1. Confirm the circuit state and failure code distribution from audit events.
2. Check Compliance Hub availability and the service token (never print the
   token).
3. Do **not** disable the compliance gate, do **not** raise retry attempts above
   the ceiling, and do **not** replay approvals. There is no bypass path.
4. If the outage is prolonged, use the emergency shutdown procedure
   (`docs/operations/EMERGENCY-SHUTDOWN.md`) to halt governed execution entirely.
5. Once the Compliance Hub recovers, the circuit transitions `open` → `half_open`
   after the cooldown and closes on a successful probe. Verify a single
   successful decision before resuming traffic.

**Producer failure-code note.** The real Compliance Core reports failures with
its own taxonomy (`AUTHENTICATION_FAILED`, `AUTHORIZATION_DENIED`,
`SCOPE_DENIED`, `IDEMPOTENCY_CONFLICT`, `STALE_REQUEST`, `INTEGRITY_FAILED`,
`UNSUPPORTED_VERSION`, `DEPENDENCY_UNAVAILABLE`, `RATE_LIMITED`, …). The AI Hub
denial codes (`denied`, `timeout`, `unavailable`, `malformed_response`,
`invalid_signature`, `scope_mismatch`, `stale_decision`,
`policy_version_mismatch`, …) must be mapped from those producer codes once the
contract is reconciled. Until then, treat any unmapped producer code as
`malformed_response` (fail closed).

## 3. API Hub Outage

**Symptoms:** `integration_failure` with `stage: "delivery"` and
`failureCode` of `upstream_error`, `timeout`, `invalid_response`,
`receipt_missing`, `invalid_receipt_signature`, `untrusted_receipt_key`,
`untrusted_receipt_issuer`, `receipt_binding_mismatch`, or `outbound_disabled`;
API Hub circuit `open`.

**Expected behavior:**

1. The compliance decision was already obtained and recorded; the delivery
   failure is recorded separately. No partial success is reported.
2. Retries are bounded and only retryable failures are retried.
3. The circuit opens after the configured consecutive failures.

**Procedure:**

1. Check the API Hub status and `/v1/connectors/health`.
2. Verify `API_HUB_BASE_URL`, service token availability, and that
   `API_HUB_OUTBOUND_DELIVERY_ENABLED` is set as intended.
3. Do not bypass the API Hub for external calls. The AI Hub must never hold
   provider credentials or call providers directly.
4. On recovery, confirm a successful delivery and that the idempotency key
   prevented duplicate side effects (a `duplicate: true` success is expected if
   a prior attempt was accepted but the response was lost).

## 4. Accepted delivery request ≠ completed delivery

An API Hub **acceptance** is not proof that the delivery **completed**. The AI
Hub records these as distinct states and never collapses them:

- `ApiHubDeliverySuccess.accepted === true` and `completed === false`,
  `deliveryState: "accepted"`. The API Hub has accepted the request into its
  delivery pipeline (HTTP 2xx with a bound, verified receipt or an explicitly
  allowed ack). It has **not** confirmed the downstream side effect.
- The gateway result carries `deliveryState` and `completed`; the success
  reason reads "delivery request accepted by API Hub (delivery not confirmed)".
- Audit payloads record `accepted`, `deliveryState`, `completed`,
  `receiptVerified`, `status`, `decisionId`, `receiptId` — and never a bare
  `delivered: true`.

Operators must not treat an accepted delivery as completed. Completed delivery
evidence must come from the API Hub's own delivery/receipt confirmation, not
from the AI Hub's acceptance record. A `duplicate: true` acceptance means a
prior attempt was already accepted; it is still not a completion.

## 5. Receipt trust and request binding

Before the AI Hub accepts an API Hub response as delivery evidence, it verifies
the receipt (`ApiHubDeliveryClient`, `connectors/api-hub/src/delivery.ts`):

1. **Schema/version** — the receipt must be a valid `ApiHubSignedReceipt` with
   an accepted schema version.
2. **Request binding** (`receipt_binding_mismatch`) — the receipt must bind to
   the originating request: `subjectType === "SERVICE_REQUEST"`,
   `subjectId === envelope.requestId`, `correlation.correlationId ===
request.correlationId`, and `receivedBodyHash === envelope.bodyHash`.
3. **Trusted issuer** (`untrusted_receipt_issuer`) — the receipt `issuer` must
   be in the configured `trustedReceiptIssuers` (default `["fsts-api-hub"]`).
4. **Trusted key** (`untrusted_receipt_key`) — the receipt `signature.keyId`
   must resolve to a configured `trustedReceiptKeys` entry.
5. **Signature** (`invalid_receipt_signature`) — the key's verifier must accept
   the signature over `canonicalReceiptString(receipt)` (canonical JSON of the
   receipt with the `signature` field removed), with a matching algorithm.
6. **Unsigned ack** — a bare acceptance ack (`{accepted: true, requestId}`) is
   rejected by default (`receipt_missing`). It is only accepted when
   `acceptUnsignedAck: true` is explicitly configured, and then the ack's
   `requestId` must still match the originating request
   (`receipt_binding_mismatch`), and the result is marked `receiptVerified:
false`.

**Procedure on receipt failure:**

1. Treat the response as **not accepted** — the client throws
   `ApiHubDeliveryError` and the gateway records `integration_failure`.
2. Confirm the API Hub's signing key is in `trustedReceiptKeys` and the issuer
   is in `trustedReceiptIssuers`. Never disable verification to "make it pass".
3. If the key is unknown, rotate/register the trusted key through change
   control — do not accept an unverified receipt.
4. If binding fails, investigate for a mismatched request/correlation or a
   replayed receipt from a different request.

## 6. Idempotency Conflicts

**Symptoms:** `failureCode: "idempotency_conflict"` from the API Hub delivery
client, or producer `IDEMPOTENCY_CONFLICT` (HTTP 409) from the Compliance Core.

**Meaning:** the same idempotency key was reused with a materially different
request body, or the API Hub rejected a conflicting duplicate.

**Procedure:**

1. Do not retry with the same key. Generate a new idempotency key only for a
   genuinely new action.
2. Investigate why the same key was paired with a different body — this may
   indicate a bug or a replay attempt.
3. Preserve the audit evidence.

## 7. Circuit Breaker Operations

The circuit breaker is configured per connector:

| Setting           | Env var                                                                          | Default       |
| ----------------- | -------------------------------------------------------------------------------- | ------------- |
| Failure threshold | `COMPLIANCE_HUB_CIRCUIT_FAILURE_THRESHOLD` / `API_HUB_CIRCUIT_FAILURE_THRESHOLD` | 5             |
| Cooldown          | `COMPLIANCE_HUB_CIRCUIT_COOLDOWN_MS` / `API_HUB_CIRCUIT_COOLDOWN_MS`             | 30000 ms      |
| Max attempts      | `COMPLIANCE_HUB_MAX_ATTEMPTS` / `API_HUB_MAX_ATTEMPTS`                           | 2 (ceiling 5) |
| Timeout           | `COMPLIANCE_HUB_DECISION_TIMEOUT_MS` / `API_HUB_TIMEOUT_MS`                      | 10000 ms      |

Manual reset is an operator action (`CircuitBreaker.reset()`), not an automatic
one. Only reset after confirming the dependency is healthy. Resetting an open
circuit while the dependency is still down will simply reopen it.

## 8. Policy-Version Mismatch

**Symptoms:** `failureCode: "policy_version_mismatch"`.

**Meaning:** the Compliance Hub returned a decision for a policy version that is
not compatible with the configured expectation.

**Procedure:**

1. Compare the decision's `policyVersion` with
   `COMPLIANCE_HUB_REQUIRED_POLICY_VERSION`.
2. A major-version drift is never compatible. Do not "fix" it by enabling
   `allowNewerMinor` or `allowNewerPatch` for a major change.
3. If a minor or patch rollout is intended, update the configuration explicitly
   (`COMPLIANCE_HUB_ACCEPTED_POLICY_VERSIONS`, `COMPLIANCE_HUB_ALLOW_NEWER_PATCH`,
   `COMPLIANCE_HUB_ALLOW_NEWER_MINOR`) through normal change control.
4. Until then, governed execution fails closed.

## 9. Kill Switch (Outbound Delivery)

Outbound delivery is disabled by default (`API_HUB_OUTBOUND_DELIVERY_ENABLED=false`).
To stop all outbound delivery immediately:

1. Set `API_HUB_OUTBOUND_DELIVERY_ENABLED=false` (or unset it) and restart the
   service.
2. Confirm `integration_failure` events report `outbound_disabled`.
3. Compliance decisions may still be requested and audited; no delivery occurs.

The API Hub also has its own `API_HUB_OUTBOUND_DELIVERY_DISABLED=true` default.
Both sides must opt in for delivery to occur. Do not enable live outbound
traffic until the Compliance Core contract is reconciled and access is granted.

## 10. Signature Verification Failures

**Symptoms:** `failureCode: "invalid_signature"` or `"malformed_response"` on a
compliance decision; `invalid_receipt_signature` / `untrusted_receipt_key` on an
API Hub receipt.

**Procedure:**

1. Confirm the verifier is configured. With no verifier, the gate rejects every
   decision by design.
2. Confirm the key ID and algorithm match the Compliance Hub's signing key (or
   the API Hub's trusted receipt key).
3. Do not disable signature verification. A decision or receipt that cannot be
   verified is not evidence.

## 11. Escalation

Escalate to the platform owner for: any suspected bypass attempt, any request to
raise retry limits above the ceiling, any request to disable the compliance gate
or signature verification, any idempotency conflict on a production tenant, any
receipt-verification failure, and any live connection enablement.
