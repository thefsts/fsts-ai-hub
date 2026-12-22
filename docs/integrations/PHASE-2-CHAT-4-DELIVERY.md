# Phase 2 / Chat 4 — Compliance Hub and API Hub Integration Delivery Report

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat4-hub-integrations`
Base: `main` @ `3fe0944594533685d1bd1786d42f076ae86d67d3` (PR #3 merged, main CI green)

## 1. Summary

> **P0 status:** Compliance Core is **mocked**; the pinned producer contract is a
> **mismatch**; the current producer is **not independently verified**. Live
> compliance-dependent execution and API Hub outbound delivery are **disabled**.
> The contract confirmation package and PM-approval proposal are in
> `docs/integrations/COMPLIANCE-CORE-CONTRACT-CONFIRMATION.md`. No supported
> verdict operation exists in the producer registry; the Core-owned proposal is
> in `docs/integrations/COMPLIANCE-CORE-VERDICT-PROPOSAL.md`. Neither producer
> contract has been changed. `require_approval` is enforced as a denial for
> execution: zero provider calls until an independent, unexpired, action-bound
> approval is verified, and a verified approval permits exactly one
> re-evaluation of the gate.

The AI Hub is now interoperable with the FSTS Compliance Hub and the ARMA API Hub
through secure, versioned, fail-closed contracts:

- **Compliance decisions occur before governed execution.** The integration
  gateway requests a signed decision, validates it, binds it to the exact
  tenant/system/environment/action/classification/policy version/correlation,
  and only then delivers or calls a provider.
- **The API Hub is the controlled delivery boundary.** The gateway never calls
  providers directly; it submits a signed, versioned envelope through the API
  Hub with correlation IDs and idempotency keys.
- **Everything fails closed.** Deny, timeout, unavailable service, open circuit,
  malformed or unsigned response, wrong scope, stale decision, policy-version
  mismatch, untrusted/invalid receipt, and ambiguous outcome all deny — with no
  bypass path.
- **There is exactly one provider execution path.** `executeGovernedProviderCall`
  composes the Chat 2 agent allowlist + model gateway routing with the Chat 4
  compliance gate; a compliance denial, timeout, or invalid decision results in
  **zero provider calls and zero API Hub deliveries**.
- **An accepted delivery request is not a completed delivery.** The gateway
  records `deliveryState: "accepted"` and `completed: false` and never reports a
  bare `delivered: true`.

## 2. Implemented and Tested

### Contracts (`packages/contracts`)

- `canonical.ts` — deterministic canonical JSON (sorted keys, depth-bounded,
  rejects non-finite numbers and non-JSON types).
- `compliance-hub.ts` — `ComplianceDecisionRequest` `v1`, `ComplianceDecision`
  `v1` (signature required), `ComplianceDecisionReceipt` `v1`,
  `PolicyVersionCompatibility`, `checkPolicyVersionCompatibility()`.
- `api-hub.ts` — consumer-side mirror of `@arma/contracts` in the vendored ARMA
  API Hub tree (apiHub baseline `176c870660be72516f80691b4be72d5d5d271c41` per
  `contracts/compliance-core/intake-manifest.json`): service request envelope `1.0.0`,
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
- **Receipt trust and request binding.** A 2xx response is only accepted as
  delivery evidence after the signed receipt is verified against a configured
  **trusted key** (`trustedReceiptKeys`), the issuer is trusted
  (`trustedReceiptIssuers`, default `["fsts-api-hub"]`), and the receipt is
  **bound to the originating request** (`subjectType: SERVICE_REQUEST`,
  `subjectId === requestId`, `correlationId`, `receivedBodyHash`). A bare
  acceptance ack is rejected by default (`receipt_missing`) and only accepted
  when `acceptUnsignedAck: true` is explicitly configured (with `receiptVerified:
false` and a bound `requestId`).
- **Accepted ≠ completed.** `ApiHubDeliverySuccess` exposes `accepted: true`,
  `completed: false`, `deliveryState: "accepted"`, and `receiptVerified`.
- `getConnectorHealth()` — validates connector health reports.
- Outbound delivery disabled by default (`outboundDeliveryEnabled` defaults to
  `false`; `API_HUB_OUTBOUND_DELIVERY_ENABLED=false`).
- Tests: 36 in `delivery.test.ts` (41 total in the package), including receipt
  trust, signature, issuer, binding, and unsigned-ack cases.

### Integration gateway (`services/integration-gateway`)

- `executeGovernedOperation()` — credential-reference preflight → action
  fingerprint → audit request → compliance decision gate → audit decision →
  defense-in-depth binding re-check → API Hub delivery → audit delivery/failure.
- Redacted audit evidence for request, decision, delivery, and failure.
- Delivery audit payload records `accepted`, `deliveryState`, `completed`,
  `receiptVerified`, `status`, `decisionId`, `receiptId` (never a bare
  `delivered: true`); result carries `deliveryState` and `completed`.
- **Single governed provider path** (`provider-execution.ts`,
  `executeGovernedProviderCall()`): credential-reference preflight → agent
  allowlist (`authorizeAgentAction`) → model routing (`decideModelRoute`) →
  compliance gate (`authorizeComplianceDecision`) → authorization binding →
  `detectModelGatewayBypass` → single provider boundary. Returns
  `providerCalled` true only when the boundary was actually invoked.
- Tests: 42 (32 gateway + 10 provider-execution), including mocked proofs that a
  compliance denial, timeout, invalid decision, unverifiable signature, or
  policy-version mismatch results in **zero provider calls and zero API Hub
  deliveries**.

### Configuration (`packages/config`)

- New settings with fail-closed defaults: outbound delivery switch, timeouts,
  max attempts (bounded to 5), circuit thresholds and cooldowns, required and
  accepted policy versions, newer patch/minor flags, max decision age.
- `acceptedPolicyVersions()` and `policyVersionCompatibility()` helpers.
- Tests: 13 (6 new).

### Documentation

- `docs/integrations/COMPLIANCE-HUB.md` — updated for Phase 2.
- `docs/integrations/API-HUB.md` — updated for Phase 2 (receipt verification,
  accepted vs completed).
- `docs/integrations/COMPATIBILITY-MATRIX.md` — producer, contract/version,
  consumer, authentication expectation, integration status (incl. single
  provider path and producer contract mismatch).
- `docs/integrations/COMPLIANCE-CORE-CONTRACT-COMPARISON.md` — canonical repo
  confirmation, access error, and producer-vs-client contract diff.
- `docs/operations/INTEGRATION-RUNBOOK.md` — corrected for the real producer
  contract, the single provider path, accepted-vs-completed semantics, and
  receipt trust/binding.
- `.env.example` — new integration settings documented (names only, no values).

## 3. Tested, Not Connected

All connector behavior is exercised against **injected transports, signers, and
verifiers**. There is no live connection to a Compliance Hub or an API Hub:

- Compliance Hub decision exchange — tested against a mock decision client and
  mock signature verifier.
- API Hub delivery — tested against a mock envelope transport and mock request
  signer; receipts are verified with a test HMAC key.
- Provider execution — tested against a mock provider boundary; no provider is
  called.
- No production credentials, service tokens, signing keys, or live endpoints are
  configured or committed. Outbound delivery remains disabled by default.

## 4. Blocked by Repository Access + Contract Mismatch

The canonical Compliance Hub repository is **not accessible** from this
environment:

- `thefsts/FSTS-COMPLIANCE-CORE` @ `c7ac04b2d40624bef1742f819a9f7eee43e3d12c`
  returns **HTTP 404 "Not Found"** to `gh api repos/thefsts/FSTS-COMPLIANCE-CORE`
  (the token is scoped to `thefsts/fsts-ai-hub` only).
- The producer artifacts that ARMA API Hub **vendors and pins** to that SHA show
  the real producer is a governed **LIVE SERVICE** (`FSTS-COMPLIANCE-CORE-LIVE-SERVICE`
  v1.0.0, 26 state operations via `runGovernedPipeline`), **not** the
  `POST /v1/decisions` decision endpoint the AI Hub client assumes.
- The Compliance Hub-side implementation was **not invented**. The AI Hub client
  cannot be connected to the real producer until the contract is reconciled
  (see `docs/integrations/COMPLIANCE-CORE-CONTRACT-COMPARISON.md` §6).

## 5. Required Test Scenarios

| #   | Scenario                                                                                                | Where covered                                                                                                    |
| --- | ------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | Compliance allow                                                                                        | `connectors/compliance-hub/src/decision.test.ts`, `services/integration-gateway/src/integration-gateway.test.ts` |
| 2   | Compliance deny                                                                                         | same                                                                                                             |
| 3   | Compliance timeout / unavailable                                                                        | same                                                                                                             |
| 4   | Malformed or unsigned response rejection                                                                | same                                                                                                             |
| 5   | Wrong tenant / system / environment rejection                                                           | same                                                                                                             |
| 6   | Stale or mismatched decision rejection                                                                  | same                                                                                                             |
| 7   | Policy-version mismatch                                                                                 | same                                                                                                             |
| 8   | API Hub successful delivery                                                                             | `connectors/api-hub/src/delivery.test.ts`, gateway tests                                                         |
| 9   | Duplicate idempotent delivery                                                                           | same                                                                                                             |
| 10  | Conflicting duplicate rejection                                                                         | same                                                                                                             |
| 11  | Non-2xx handling                                                                                        | same                                                                                                             |
| 12  | Retry / circuit-breaker limits                                                                          | `packages/resilience/src/resilience.test.ts`, connector tests                                                    |
| 13  | Correlation propagation                                                                                 | connector and gateway tests                                                                                      |
| 14  | Redaction                                                                                               | gateway tests, `packages/redaction`                                                                              |
| 15  | No bypass when a dependency is unavailable                                                              | gateway tests                                                                                                    |
| 16  | Receipt signature + trusted key + binding                                                               | `connectors/api-hub/src/delivery.test.ts`                                                                        |
| 17  | Accepted delivery ≠ completed delivery                                                                  | `services/integration-gateway/src/integration-gateway.test.ts`                                                   |
| 18  | Denial/timeout/invalid decision → zero provider calls + zero API Hub deliveries                         | `services/integration-gateway/src/provider-execution.test.ts`                                                    |
| 19  | `require_approval` → zero provider calls until approval verified; verified approval → one re-evaluation | `connectors/compliance-hub/src/approval.test.ts`, `services/integration-gateway/src/provider-execution.test.ts`  |

## 6. Out of Scope (Ownership Boundary)

- Core signing primitives (Chat 1) — the verifier and signer are injected.
- Provider execution internals (Chat 2) — the single path consumes the Chat 2
  provider/model boundary; it does not reimplement it.
- Durable cost pipeline (Chat 3).
- QUALIVANTA / REGIVANTA workflows (Chat 5).
- Production credentials or live production connections.

## 7. Follow-up: unblocking live transport and compliance (issue #10 / #11)

- **Issue #11 (Compliance Core producer contract and fixtures)** — the producer
  repository `thefsts/FSTS-COMPLIANCE-CORE` still returns HTTP 404 and no
  producer export has been received. The current contract evidence available
  from the ARMA API Hub projection (26 operations, 22 core scopes, 8 Hub scopes,
  11 governed actions, 19 routable / 7 unroutable, 6 Convex service-function
  entrypoints, version negotiation, 18 failure codes, 4 `CORE-46-*` blockers),
  the fixture list requested, and the blocked status are recorded in
  `docs/integrations/COMPLIANCE-CORE-PRODUCER-CONTRACT-STATUS.md`. Compliance
  Core remains **mocked**; live compliance-dependent execution remains
  **disabled**.
- **Issue #10 (governed ingress and receipt path)** — the agreed API Hub
  governed ingress `POST /v1/dispatch` (`{ body, envelope }`), the 14 signed
  envelope fields and HMAC-SHA256 signature, the validation/admission sequence,
  the signed acceptance receipt (`signedReceiptSchema` / `verifySignedReceipt`,
  failure reasons, freshness), the accepted-vs-completed invariant, durable
  idempotency / `DUPLICATE` semantics, the AI Hub's current unconfirmed
  `/v1/operations` and `/v1/service-requests` surfaces, and the
  `AIHUB-10-*` blockers and open questions are recorded in
  `docs/integrations/API-HUB-GOVERNED-INGRESS-AND-RECEIPT.md`. API Hub outbound
  delivery remains **disabled**.
- **Approval guard review (`cc86fae`)** — reviewed separately in
  `docs/integrations/APPROVAL-GUARD-REVIEW-cc86fae.md`. A verified approval
  permits exactly one re-evaluation of the compliance gate, never a direct
  provider dispatch. Two binding gaps were fixed (approval `requestingAiIdentityId`
  and `agentVersionId` were not bound to the executing operation; the approval id
  was not recorded in audit evidence), with 2 new unit tests and 2 new gateway
  tests. The re-evaluation request still carries no approval reference because
  the producer contract has no such field (open question #3 for the Core PM).
- **Verification** — `pnpm verify` EXIT 0; **466 tests / 34 files**.
- **Branch hygiene / CI** — commit `0721104` failed CI (run `51183479911`)
  at the frozen-lockfile install step with
  `ERR_PNPM_LOCKFILE_MISSING_DEPENDENCY` for
  `vitest@4.1.11(@types/node@24.13.6)(vite@8.4.4(...))`. The cause was not
  the branch lockfile but the **PR merge commit**: `main` (`ecec63b`) raised
  `vitest` to `^4.1.12` across the workspace, and the automatic merge kept the
  branch's `^4.1.11` in `packages/resilience/package.json` while taking
  `main`'s lockfile, which no longer contains a `4.1.11` snapshot. Resolved by
  merging `main` into the branch (merge commit `aea850e`, so the reviewed
  `cc86fae` SHA is preserved), aligning `packages/resilience` to `^4.1.12`,
  and regenerating `pnpm-lock.yaml` with pnpm 9.15.9 plus Prettier. CI run
  `51184561583` on `aea850e` is **success** in all three jobs (verify, Convex
  backend validation, dependency audit). No application code, contract, or
  behaviour changed in that commit.
