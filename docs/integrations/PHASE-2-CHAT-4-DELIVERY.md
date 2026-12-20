# Phase 2 / Chat 4 — Compliance Hub and API Hub Integration Delivery Report

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat4-hub-integrations`
Base: `main` @ `3fe0944594533685d1bd1786d42f076ae86d67d3` (PR #3 merged, main CI green)

## 1. Summary

The AI Hub is now interoperable with the FSTS Compliance Hub and the ARMA API Hub
through secure, versioned, fail-closed contracts:

- **Compliance decisions occur before governed execution.** The integration
  gateway requests a signed decision, validates it, binds it to the exact
  tenant/system/environment/action/classification/policy version/correlation,
  and only then delivers.
- **The API Hub is the controlled delivery boundary.** The gateway never calls
  providers directly; it submits a signed, versioned envelope through the API
  Hub with correlation IDs and idempotency keys.
- **Everything fails closed.** Deny, timeout, unavailable service, open circuit,
  malformed or unsigned response, wrong scope, stale decision, policy-version
  mismatch, and ambiguous outcome all deny — with no bypass path.

## 2. Implemented and Tested

### Contracts (`packages/contracts`)

- `canonical.ts` — deterministic canonical JSON (sorted keys, depth-bounded,
  rejects non-finite numbers and non-JSON types).
- `compliance-hub.ts` — `ComplianceDecisionRequest` `v1`, `ComplianceDecision`
  `v1` (signature required), `ComplianceDecisionReceipt` `v1`,
  `PolicyVersionCompatibility`, `checkPolicyVersionCompatibility()`.
- `api-hub.ts` — consumer-side mirror of `@arma/contracts` at pinned commit
  `0d4a9405b900f6370b4506b60e165c38324fd55e`: service request envelope `1.0.0`,
  signed receipt, API error, acceptance ack, connector health report,
  classification mapping (`toApiHubClassification` / `fromApiHubClassification`).
- `audit.ts` — new audit event types: `compliance_decision`,
  `integration_request`, `integration_delivery`, `integration_failure`,
  `connector_health`.
- Tests: 33 new contract tests (71 total in the package).

### Resilience (`packages/resilience`, new package)

- `CircuitBreaker` (closed / open / half_open, injectable clock).
- Bounded exponential backoff with jitter; `MAX_ATTEMPTS_CEILING = 5`.
- `executeWithResilience()` and `withTimeout()`.
- Tests: 23.

### Compliance Hub client (`connectors/compliance-hub`)

- `ComplianceHubConnector.requestDecision()` — validates the request, posts to
  `/v1/decisions` with bearer token and correlation header, validates the
  response against the strict decision schema, bounded retry/timeout/breaker.
- Decision gate (`gate.ts`): signature verification (fail closed without a
  verifier), scope binding, freshness, policy-version compatibility, outcome
  handling, receipts, frozen non-forgeable `ComplianceAuthorization` registered
  in a module-private `WeakSet`, `authorizationMatchesRequest()` re-binding.
- Tests: 35 new (41 total).

### API Hub client (`connectors/api-hub`)

- `ApiHubDeliveryClient.deliver()` — builds and signs the service request
  envelope, delegates signing to an injected signer, posts to
  `/v1/service-requests`, interprets receipts/acks/errors, handles idempotent
  duplicates and conflicting duplicates, validates schema versions and
  correlation IDs.
- `getConnectorHealth()` — validates connector health reports.
- Outbound delivery disabled by default (`outboundDeliveryEnabled` defaults to
  `false`; `API_HUB_OUTBOUND_DELIVERY_ENABLED=false`).
- Tests: 24 new (29 total).

### Integration gateway (`services/integration-gateway`)

- `executeGovernedOperation()` — credential-reference preflight → action
  fingerprint → audit request → compliance decision gate → audit decision →
  defense-in-depth binding re-check → API Hub delivery → audit delivery/failure.
- Redacted audit evidence for request, decision, delivery, and failure.
- Tests: 31 (including all 15 required test scenarios).

### Configuration (`packages/config`)

- New settings with fail-closed defaults: outbound delivery switch, timeouts,
  max attempts (bounded to 5), circuit thresholds and cooldowns, required and
  accepted policy versions, newer patch/minor flags, max decision age.
- `acceptedPolicyVersions()` and `policyVersionCompatibility()` helpers.
- Tests: 13 (6 new).

### Documentation

- `docs/integrations/COMPLIANCE-HUB.md` — updated for Phase 2.
- `docs/integrations/API-HUB.md` — updated for Phase 2.
- `docs/integrations/COMPATIBILITY-MATRIX.md` — producer, contract/version,
  consumer, authentication expectation, integration status.
- `docs/operations/INTEGRATION-RUNBOOK.md` — health signals, outage procedures,
  circuit breaker operations, policy-version mismatch, kill switch, signature
  failures, escalation.
- `.env.example` — new integration settings documented (names only, no values).

## 3. Tested, Not Connected

All connector behavior is exercised against **injected transports, signers, and
verifiers**. There is no live connection to a Compliance Hub or an API Hub:

- Compliance Hub decision exchange — tested against a mock decision client and
  mock signature verifier.
- API Hub delivery — tested against a mock envelope transport and mock request
  signer.
- No production credentials, service tokens, signing keys, or live endpoints are
  configured or committed.

## 4. Blocked by Repository Access

The **Compliance Hub repository is not accessible** from this environment:

- `thefsts/FSTS-COMPLIANCE-CORE` (referenced by ARMA API Hub docs at commit
  `c7ac04b2d40624bef1742f819a9f7eee43e3d12c`) returns 404.
- The organization repository list does not include a Compliance Hub repository.
- The Compliance Hub-side implementation was **not invented**. Only the AI Hub
  side is implemented, against the AI Hub's own consumer contract and the ARMA
  API Hub documentation.
- Endpoint paths (`/v1/decisions`), the real signature algorithm/key wiring, and
  the Compliance Hub's exact request/response field names must be confirmed
  against the real Compliance Hub before a live connection is enabled.

## 5. Required Test Scenarios

| #   | Scenario                                      | Where covered                                                                                                    |
| --- | --------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | Compliance allow                              | `connectors/compliance-hub/src/decision.test.ts`, `services/integration-gateway/src/integration-gateway.test.ts` |
| 2   | Compliance deny                               | same                                                                                                             |
| 3   | Compliance timeout / unavailable              | same                                                                                                             |
| 4   | Malformed or unsigned response rejection      | same                                                                                                             |
| 5   | Wrong tenant / system / environment rejection | same                                                                                                             |
| 6   | Stale or mismatched decision rejection        | same                                                                                                             |
| 7   | Policy-version mismatch                       | same                                                                                                             |
| 8   | API Hub successful delivery                   | `connectors/api-hub/src/delivery.test.ts`, gateway tests                                                         |
| 9   | Duplicate idempotent delivery                 | same                                                                                                             |
| 10  | Conflicting duplicate rejection               | same                                                                                                             |
| 11  | Non-2xx handling                              | same                                                                                                             |
| 12  | Retry / circuit-breaker limits                | `packages/resilience/src/resilience.test.ts`, connector tests                                                    |
| 13  | Correlation propagation                       | connector and gateway tests                                                                                      |
| 14  | Redaction                                     | gateway tests, `packages/redaction`                                                                              |
| 15  | No bypass when a dependency is unavailable    | gateway tests                                                                                                    |

## 6. Out of Scope (Ownership Boundary)

- Core signing primitives (Chat 1) — the verifier and signer are injected.
- Provider execution (Chat 2).
- Durable cost pipeline (Chat 3).
- QUALIVANTA / REGIVANTA workflows (Chat 5).
- Production credentials or live production connections.
