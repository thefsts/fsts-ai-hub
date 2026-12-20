# FSTS AI Hub — Integration Runbook (Compliance Hub + API Hub)

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 / Chat 4

Operational procedures for the Compliance Hub decision gate and the API Hub
delivery boundary. Every procedure is fail-closed: when in doubt, deny and
escalate.

## 1. Health Signals

| Signal                      | Where                                                      | Healthy                                     | Degraded                                       |
| --------------------------- | ---------------------------------------------------------- | ------------------------------------------- | ---------------------------------------------- |
| Compliance decision latency | `ComplianceHubConnector` metrics / audit                   | within `COMPLIANCE_HUB_DECISION_TIMEOUT_MS` | timeouts in `integration_failure` audit events |
| Compliance circuit state    | `CircuitBreaker.snapshot()`                                | `closed`                                    | `open` / `half_open`                           |
| API Hub delivery latency    | `ApiHubDeliveryClient` metrics / audit                     | within `API_HUB_TIMEOUT_MS`                 | retries / timeouts                             |
| API Hub circuit state       | `CircuitBreaker.snapshot()`                                | `closed`                                    | `open` / `half_open`                           |
| API Hub connector health    | `ApiHubDeliveryClient.getConnectorHealth()`                | connectors `healthy`                        | `degraded` / `down`                            |
| Outbound delivery switch    | `API_HUB_OUTBOUND_DELIVERY_ENABLED`                        | `false` unless intentionally enabled        | unexpected `true`                              |
| Decision denial rate        | `compliance_decision` audit events with `authorized:false` | stable                                      | spike in one `failureCode`                     |

Audit event types to watch: `integration_request`, `compliance_decision`,
`integration_delivery`, `integration_failure`, `connector_health`.

## 2. Compliance Hub Outage

**Symptoms:** `compliance_decision` denials with `failureCode` of `timeout`,
`unavailable`, or `malformed_response`; Compliance Hub circuit `open`.

**Expected behavior (verify, do not "fix" by bypassing):**

1. Governed execution stops. No operation reaches the API Hub.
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

## 3. API Hub Outage

**Symptoms:** `integration_failure` with `stage: "delivery"` and
`failureCode` of `upstream_error`, `timeout`, `invalid_response`, or
`outbound_disabled`; API Hub circuit `open`.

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

## 4. Idempotency Conflicts

**Symptoms:** `failureCode: "idempotency_conflict"` from the API Hub delivery
client.

**Meaning:** the same idempotency key was reused with a materially different
request body, or the API Hub rejected a conflicting duplicate.

**Procedure:**

1. Do not retry with the same key. Generate a new idempotency key only for a
   genuinely new action.
2. Investigate why the same key was paired with a different body — this may
   indicate a bug or a replay attempt.
3. Preserve the audit evidence.

## 5. Circuit Breaker Operations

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

## 6. Policy-Version Mismatch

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

## 7. Kill Switch (Outbound Delivery)

Outbound delivery is disabled by default (`API_HUB_OUTBOUND_DELIVERY_ENABLED=false`).
To stop all outbound delivery immediately:

1. Set `API_HUB_OUTBOUND_DELIVERY_ENABLED=false` (or unset it) and restart the
   service.
2. Confirm `integration_failure` events report `outbound_disabled`.
3. Compliance decisions may still be requested and audited; no delivery occurs.

The API Hub also has its own `API_HUB_OUTBOUND_DELIVERY_DISABLED=true` default.
Both sides must opt in for delivery to occur.

## 8. Signature Verification Failures

**Symptoms:** `failureCode: "invalid_signature"` or `"malformed_response"`.

**Procedure:**

1. Confirm the verifier is configured. With no verifier, the gate rejects every
   decision by design.
2. Confirm the key ID and algorithm match the Compliance Hub's signing key.
3. Do not disable signature verification. A decision that cannot be verified is
   not a decision.

## 9. Escalation

Escalate to the platform owner for: any suspected bypass attempt, any request to
raise retry limits above the ceiling, any request to disable the compliance gate
or signature verification, any idempotency conflict on a production tenant, and
any live connection enablement.
