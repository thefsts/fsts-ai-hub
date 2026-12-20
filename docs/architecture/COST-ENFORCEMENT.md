# FSTS AI Hub — Authenticated Usage Ingestion and Durable Cost Enforcement

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2, Chat 3 — implemented and tested, not yet wired to a live caller
License: FSTS Source-Available License v1.0

## 1. Purpose and scope

This document describes the durable cost enforcement pipeline that connects the
existing Cost Optimization Engine to Convex persistence. It answers three
questions for every authenticated AI execution:

1. What did this call cost, under which price version, for which tenant, system,
   environment, AI identity, agent, workflow, provider, and model?
2. Was the call allowed to run at all, given the budget policy that applied at
   the moment of execution?
3. What durable, auditable evidence exists that the decision was made and
   enforced?

The pipeline is deliberately narrow. It **owns** usage persistence, idempotent
ingestion, provider-price lookup and historical price preservation, estimated
cost persistence, budget reservation and consumption, soft and hard budget
decisions, cost attribution, Cost Guard anomaly records, reconciliation
interfaces and records, cost audit events, and the cost pipeline tests.

It **does not** implement cryptographic request authentication (Chat 1),
provider execution (Chat 2), cross-system connectors (Chat 4), the QA and
certification workflow (Chat 5), live billing-provider ingestion, or any
frontend, Clerk, Vercel, or production deployment.

## 2. Capability truth

| Capability                                               | Status                                                                                                  |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| Usage persistence to `aiUsageRecords`                    | Implemented and tested                                                                                  |
| Idempotent ingestion and conflict detection              | Implemented and tested                                                                                  |
| Versioned provider pricing and historical lookup         | Implemented and tested                                                                                  |
| Estimated cost computed in integer micros                | Implemented and tested                                                                                  |
| Durable budget reservation before execution              | Implemented and tested                                                                                  |
| Reservation finalization after execution                 | Implemented and tested                                                                                  |
| Concurrent reservation safety                            | Implemented and tested                                                                                  |
| Reservation release and ordinary expiry                  | Implemented and tested                                                                                  |
| Durable pending-settlement hold for dispatched attempts  | Implemented and tested                                                                                  |
| Authorized reconciliation release of an unresolved hold  | Implemented and tested                                                                                  |
| Soft-limit warning and hard-limit denial                 | Implemented and tested                                                                                  |
| AI-agent and self-budget modification denial             | Implemented and tested                                                                                  |
| FSTS-owned versus client-owned attribution               | Implemented and tested                                                                                  |
| PlayRaise classified `client_owned`                      | Implemented and tested                                                                                  |
| Cached-token pricing                                     | Implemented and tested                                                                                  |
| Fail-closed on missing price or budget policy            | Implemented and tested                                                                                  |
| Billing-mismatch anomaly recording                       | Implemented and tested                                                                                  |
| Manual and imported reconciliation records               | Implemented and tested                                                                                  |
| Prompt, secret, and credential redaction                 | Implemented and tested                                                                                  |
| Cost audit-event generation                              | Implemented and tested                                                                                  |
| Per-attempt reservation handoff (initial/retry/fallback) | Implemented and tested                                                                                  |
| Late usage settlement after expiry/release/hold          | Implemented and tested                                                                                  |
| Guaranteed hard spend cap                                | **Not guaranteed** — see §7.7; the pending-settlement hold (§7.8) closes the TTL-expiry over-commit gap |
| Cryptographic request authentication                     | Not integrated (owned by Chat 1)                                                                        |
| Provider execution and real token accounting             | Not integrated (owned by Chat 2)                                                                        |
| Live billing-provider ingestion                          | Not implemented (not authorized)                                                                        |
| Public HTTP ingestion endpoint                           | Not implemented (intentionally none)                                                                    |

## 3. Authentication handoff contract

The pipeline never verifies a signature itself. Cryptographic request
authentication belongs to Chat 1. Chat 3 consumes the result of that
verification through a versioned, runtime-validated handoff contract in
`packages/contracts/src/usage-ingestion.ts`.

The contract carries an `AuthenticatedUsageContext`:

- `contractVersion` — `v1`.
- `verification` — a `ServiceRequestVerification` with the literal
  `signatureVerified: true`, `verifiedBy: "service_request_authenticator"`,
  the `keyId`, the `requestDigest`, the `nonce`, and `verifiedAt`. The literal
  type means an unverified context cannot be represented in a well-typed caller.
- `organizationId`, `tenantId`, `connectedSystemId`, `environment`.
- `scopes` — the granted scopes for the request.
- `correlationId` and `idempotencyKey`.

Two scopes are defined: `ai:usage:write` for ingestion, reservation, and anomaly
recording, and `ai:cost:reconcile` for reconciliation and attribution reads.

**`signatureVerified: true` is a data field, not proof of authentication.**
It records that Chat 1's authenticator ran and succeeded; it cannot by itself
prove anything to Chat 3. Authority comes only from the persisted service
identity, connected system, tenant, organization, and scopes that Chat 3
re-binds the handoff to. A caller that can set `signatureVerified: true` still
fails closed unless the persisted identity exists, is active, and actually holds
the required scopes.

The Convex side re-binds the supplied identifiers to persisted rows. It loads
the service identity by `keyId`, then the connected system, tenant, and
organization, and rejects the request unless all four exist, are active, and
agree with each other. A caller-supplied tenant identifier is never trusted on
its own. The binding also checks that the requested scope is present. Scopes
asserted by the caller are never authority: they may only narrow the persisted
grant, never widen it. Any scope claimed in the handoff that the persisted
identity does not hold fails closed with `caller_scope_not_granted`.

Because the handoff is a data contract and not a security boundary, the pipeline
is only as trustworthy as the Chat 1 authenticator that produces it. Until Chat
1 is wired in, the pipeline is exercised through internal mutations only.

## 4. Internal-only surface

Every function in `convex/cost/` is an `internalMutation` or `internalQuery`.
There is no public Convex function, no HTTP route, and no unauthenticated
ingestion endpoint. The only public production surface of the backend remains
`GET /v1/health`.

| Module                        | Function               | Kind             | Purpose                                                                 |
| ----------------------------- | ---------------------- | ---------------- | ----------------------------------------------------------------------- |
| `convex/cost/pricing.ts`      | `addPriceVersion`      | internalMutation | Append a versioned provider price; denies AI agents; audits             |
| `convex/cost/pricing.ts`      | `resolvePrice`         | internalQuery    | Resolve the price version effective at a timestamp                      |
| `convex/cost/budgets.ts`      | `setBudgetPolicy`      | internalMutation | Create or update a budget policy; enforces self-modification denial     |
| `convex/cost/budgets.ts`      | `getBudgetStatus`      | internalQuery    | Current limits, spend, remaining, and decision for a scope              |
| `convex/cost/reservations.ts` | `reserveBudget`        | internalMutation | Reserve estimated cost against every applicable budget before execution |
| `convex/cost/reservations.ts` | `releaseReservation`   | internalMutation | Release an abandoned or failed reservation                              |
| `convex/cost/reservations.ts` | `expireReservations`   | internalMutation | Sweep time-expired reservations                                         |
| `convex/cost/reservations.ts` | `getReservation`       | internalQuery    | Read a reservation with its allocations                                 |
| `convex/cost/usage.ts`        | `ingestUsage`          | internalMutation | Finalize a reservation and persist the usage record                     |
| `convex/cost/usage.ts`        | `getUsageRecord`       | internalQuery    | Read a persisted usage record                                           |
| `convex/cost/anomalies.ts`    | `recordAnomaly`        | internalMutation | Persist a Cost Guard or ingestion anomaly                               |
| `convex/cost/anomalies.ts`    | `recordReconciliation` | internalMutation | Persist a manual or imported reconciliation and its variance            |
| `convex/cost/anomalies.ts`    | `listAnomalies`        | internalQuery    | List anomalies for a tenant                                             |
| `convex/cost/anomalies.ts`    | `listReconciliations`  | internalQuery    | List reconciliation records for a tenant                                |
| `convex/cost/attribution.ts`  | `getCostAttribution`   | internalQuery    | Attribute cost by ownership, identity, workflow, provider, and model    |

## 5. Durable schema

Three tables were added to `convex/schema.ts`, and `aiUsageRecords` was extended
with optional fields. Every read path is index-backed; there is no `.filter()`
used in place of an index, and `undefined` is never stored.

### 5.1 `aiUsageRecords` extensions

Added optional fields: `environment`, `systemOwnership`, `priceVersionId`,
`priceVersionEffectiveAt`, `providerReportedUsage`, `idempotencyPayloadDigest`,
`reservationId`, `executionKey`, `attemptKey`, `attemptKind`, `attemptIndex`,
`latencyMs`, and `routingReason`.

Estimated cost (`estimatedCostMicros`) and provider-reported usage
(`providerReportedUsage`) are stored separately. The estimate is computed by the
Hub from the price version in force at execution time; the reported usage is
whatever the provider returned, sanitized and bounded. `actualCostMicros` is
only written when a provider-reported cost is supplied.

### 5.2 `budgetReservations`

Holds the reservation lifecycle. Each reservation records the tenant, system,
correlation ID, idempotency key and payload digest, per-attempt identity
(`executionKey`, `attemptKey`, `attemptKind`, `attemptIndex`), AI identity,
agent version, workflow, provider, model, routing tier, the price version and
its effective time, currency, estimated cost, status, allocations, and
timestamps.

`status` is one of `reserved`, `dispatched`, `pending_settlement`, `consumed`,
`released`, or `expired`. `dispatched` means the attempt was actually sent to
the provider and its outcome is unknown; `pending_settlement` is a dispatched
attempt whose TTL elapsed and which is now a durable hold that keeps consuming
budget (§7.8). The `allocations` array records, per applicable budget policy,
the policy ID, scope kind, scope key, period, period bounds, reserved micros,
and the soft and hard limits that applied at reservation time. This is what
makes a reservation reproducible even after a policy later changes.

The hold lifecycle is recorded with optional fields `dispatchedAt` (when the
attempt was sent), `heldAt` (when the TTL sweep turned it into a hold), and the
reconciliation decision that resolved it: `reconciliationDecision`
(`release` | `confirm_charge`), `reconciliationReason`,
`reconciliationEvidenceRef`, `reconciledAt`, and `reconciledBy`.

Indexes: `by_tenant_id_and_idempotency_key`,
`by_tenant_id_and_attempt_key`, `by_tenant_id_and_execution_key`,
`by_tenant_id_and_created_at`, `by_status_and_expires_at`,
`by_correlation_id`.

### 5.3 `costAnomalies`

Holds Cost Guard and ingestion findings. Fields include tenant, system, AI
identity, type, severity, description, observed and expected values, currency,
correlation ID, optional usage record, source, acknowledgement flag, and
detection time. Indexes: `by_tenant_id_and_detected_at`, `by_tenant_id_and_type`,
`by_correlation_id`.

Anomaly types cover budget threshold and overage findings, billing mismatch,
price drift, spend spikes, cache inefficiency, retry amplification, loop
detection, missing price, currency mismatch, reservation expiry, and other
Cost Guard categories.

### 5.4 `billingReconciliations`

Holds reconciliation records comparing estimated spend against a reported
figure. Fields include tenant, system, provider, period bounds, currency,
estimated and reported cost, variance in micros and basis points, a mismatch
flag, usage record count, source, correlation ID, and reconciliation time.
Indexes: `by_tenant_id_and_period_start`, `by_correlation_id`.

## 6. Pricing and historical reproduction

Pricing is append-only. A price version is a new row with its own `effectiveAt`
and optional `expiresAt`, plus the input, output, and cached-input micros per
million tokens, the currency, the source, and the verification time. Adding a
second version with the same provider, model, and `effectiveAt` is rejected as a
conflict; a historical price is never silently overwritten.

Resolution walks the
`by_provider_key_and_model_key_and_effective_at` index for versions with
`effectiveAt <= at`, newest first, and returns the first version that has not
expired. Cost is computed by the existing tested
`estimateTokenCostMicros` helper in integer micros with rounding up, rejecting
invalid token counts and falling back to the input rate when a cached rate is
absent. No floating-point currency arithmetic is used anywhere in the pipeline.

The price version identifier and effective time are copied onto both the
reservation and the usage record, so a later price change never rewrites what a
past call cost.

## 7. Budget enforcement

### 7.1 Policy scopes and periods

A budget policy applies to one scope kind — `tenant`, `system`, `agent`, or
`workflow` — with a scope key and an optional connected system. A policy has a
period of `request`, `daily`, `weekly`, or `monthly`, a currency, a hard limit
in micros, an optional soft-limit threshold in basis points, and an enforcement
action.

Period bounds are computed in UTC from the reservation timestamp. A `request`
period applies to the single call and does not accumulate prior spend.

### 7.2 Reservation before execution

`reserveBudget` is the gate. In one serializable Convex transaction it:

1. Resolves the authenticated context and required scope.
2. Computes a stable payload digest and checks the idempotency key.
3. Resolves the price version and computes the estimated cost in micros.
4. Resolves every budget policy that applies to the tenant, system, AI identity,
   and workflow.
5. For each policy, checks currency agreement, computes current spend from active
   reservations and consumed usage in the period, and compares the projected
   spend against the soft and hard limits.
6. Denies the request if any policy would be exceeded, with a reason code.
7. Otherwise writes the reservation with its allocations, records a soft-limit
   anomaly and audit event when a threshold is crossed, and returns the
   reservation ID, estimated cost, price version, and expiry.

Because Convex mutations are serializable transactions with optimistic
concurrency control, two concurrent reservations against the same hard budget
cannot both commit. One succeeds and the other is denied; the test exercises
this with two parallel mutations and asserts exactly one reservation.

### 7.3 Finalization

`ingestUsage` is the second half of the gate. It validates the authenticated
context, sanitizes provider-reported usage, and checks the idempotency key. It
then loads the reservation, verifies it belongs to the same tenant and system,
verifies the payload matches the reservation, and requires the reservation to be
still active. The price version is loaded from the reservation, the estimated
cost is recomputed for the actual token counts, and the usage record is written
with the estimate, the sanitized reported usage, and any provider-reported cost.

The reservation is patched to `consumed` with the consumed micros, any overage,
the usage record reference, a finalization digest, and a finalization timestamp.
An overage beyond the hard limit records a `budget_overage` anomaly, and a
provider-reported cost that diverges from the estimate beyond the tolerance
records a `provider_billing_mismatch` anomaly.

A reservation that has already `expired` or been `released` may still be
followed by real provider usage (for example after an ambiguous timeout). Late
usage settles exactly once: the reservation transitions to `consumed`, spend
accounting counts `consumedMicros` once instead of the released/expired
allocation, and a `cost.late_usage_settled` audit event is written. A replay of
the same late usage is a duplicate and never charges twice.

### 7.4 Release, ordinary expiry, and the pending-settlement hold

A reservation that is never finalized expires. The default time-to-live is
fifteen minutes, capped at twenty-four hours. Expiry is **outcome-aware**:

- A reservation that is still `reserved` when its TTL elapses never reached the
  provider. It is abandoned: time-expired rows are ignored in spend accounting
  even before a sweep runs, and `expireReservations` marks them `expired` (with
  `releasedMicros` and a `cost.reservation_expired` audit event) so the state is
  durable. This is ordinary expiry and it frees the budget.
- A reservation that was marked `dispatched` (the attempt was actually sent to
  the provider, outcome unknown) is **not** expired by the sweep. It becomes a
  durable `pending_settlement` hold with `heldAt` set and a
  `cost.reservation_held` audit event. A hold continues to consume budget
  regardless of `expiresAt`; expiry alone never frees it (§7.8).

`releaseReservation` handles an explicit release for a failed or abandoned
execution that never reached the provider. It refuses to release a `dispatched`
or `pending_settlement` reservation (`dispatched_requires_reconciliation` /
`pending_settlement_requires_reconciliation`), because the provider may already
have charged for it.

An ambiguous timeout (the provider may or may not have charged) MUST NOT trigger
a release: releasing would free the reserved spend prematurely and let a retry
exceed the budget. The reservation stays counted, and a retry is denied until
the attempt is resolved. Resolution happens exactly once, by one of two paths:

- **Real late usage.** `ingestUsage` settles the hold to `consumed` with the
  true cost and a `cost.late_usage_settled` audit event whose reason code is
  `late_usage_after_hold`. A second settlement of the same reservation is a
  conflict (`reservation_already_finalized`) and never charges again.
- **Authorized reconciliation.** `resolveHeldReservation` requires the
  `ai:cost:reconcile` scope on both the handoff and the persisted service
  identity, plus a non-empty reason (and optionally an evidence reference). It
  applies a `release` or `confirm_charge` decision, records the decision,
  reason, evidence reference, timestamp, and actor on the reservation, and
  writes a `cost.hold_released` audit event. Denials are written as
  `cost.hold_release_denied` audit events. A second decision on an already
  resolved hold is a duplicate, not a second state change.

Both paths write audit events. A hold is never freed by time alone.

### 7.5 Self-modification denial

An actor of type `ai_agent` is always denied budget and price modification. A
service actor is denied modification of an `agent`-scoped budget whose scope key
equals the actor's own key, so a service cannot raise the budget of the agent it
runs. Denials are written as `cost.budget_modification_denied` audit events.

### 7.6 Per-attempt dispatch handoff (Chat 2 ↔ Chat 3)

Every provider dispatch attempt — initial call, retry, and fallback — must be
covered by its own budget reservation **before** the provider is called. The
handoff is versioned (`ATTEMPT_HANDOFF_CONTRACT_VERSION = "v1"`) and defined in
`packages/contracts/src/usage-ingestion.ts`.

An `AttemptIdentity` carries `executionKey`, `attemptKey`, `attemptKind`
(`initial` | `retry` | `fallback`), and `attemptIndex`. The initial attempt uses
index 0; every retry or fallback uses an index >= 1, and indices must increase
strictly within an execution. `reserveBudget` enforces this server-side:

- A reservation is bound to exactly one `attemptKey` and cannot be reused for
  another attempt.
- Re-using an `attemptKey` with a different payload is a conflict.
- A retry or fallback must follow an earlier reserved attempt in the same
  execution; an index that is not strictly greater than the current maximum is a
  conflict, and a duplicate index is a conflict.

Chat 2 dispatches a provider call only when the reservation decision is
`allowed` or `allowed_with_warning` (`isDispatchAuthorized`). On `denied` or
`conflict`, Chat 2 must make **zero** provider calls. The mocked integration
tests in `convex/cost-attempt-integration.test.ts` prove this with a provider
gateway that counts invocations and uses no live credentials.

### 7.7 What the reservation does and does not guarantee

A reservation is a **pre-dispatch budget gate**, not a guaranteed hard spend cap.
The reserved amount is an estimate computed from token counts and the price
version in force at reservation time. Actual provider charges can still exceed
the reserved amount — for example because the provider bills more tokens than
estimated, applies its own pricing or rounding, retries internally, or reports
usage only after the reservation expired. When that happens the pipeline records
the overage (`overageMicros`, a `budget_overage` anomaly, and a
`provider_billing_mismatch` anomaly when a reported cost diverges) rather than
retroactively blocking a charge that already occurred. The reservation prevents
a caller from _starting_ work it is not authorized to spend on; it cannot claw
back money the provider has already charged.

### 7.8 Pending-settlement hold — dispatched attempts with unknown outcomes

**Resolved staging blocker.** The earlier combined integration evidence
(`convex/cost-timeout-ttl-integration.test.ts` at commit
`fe48b1e3ad2a2005a4ceb567226c4b22378f48b0`, CI run 50570140074) proved a gap:
an ambiguous provider timeout left a reservation `reserved`, its TTL elapsed,
the reservation stopped counting toward spend, and a retry was **granted**
while the charge was still unknown — over-committing a 10_000 micro hard limit
to 15_000 micros. That behaviour is preserved in git history and in the test's
header comment as evidence of the gap. The fix is the durable
pending-settlement hold described here.

**How the hold works.** Every provider dispatch attempt is marked
`dispatched` through `markAttemptDispatched` (requires `ai:usage:write`, bound
to the same tenant/system as the reservation, audits `cost.attempt_dispatched`).
A `dispatched` attempt has an unknown outcome until usage is ingested. When its
reservation TTL elapses, `expireReservations` does **not** expire it: it moves
it to `pending_settlement` (with `heldAt`) and audits `cost.reservation_held`.
Spend accounting uses `reservationHoldsSpend`, which counts `consumed`,
`dispatched`, and `pending_settlement` rows regardless of `expiresAt`, and
counts `reserved` rows only while `expiresAt > now`. A hold therefore keeps
consuming budget until it is resolved.

**Resolution.** A hold is resolved exactly once, either by real late usage
(`ingestUsage` → `consumed`, `cost.late_usage_settled` with reason
`late_usage_after_hold`) or by an authorized, audited reconciliation decision
(`resolveHeldReservation`, requiring `ai:cost:reconcile` on both the handoff
and the persisted identity plus a non-empty reason; `release` or
`confirm_charge`; audited as `cost.hold_released`). `releaseReservation` refuses
to release a hold. Ordinary expiry still applies to `reserved` reservations that
never reached the provider, so an abandoned pre-dispatch reservation does not
permanently consume a budget.

**What the regression test now proves**
(`convex/cost-timeout-ttl-integration.test.ts`, mocked provider, no live
credentials):

1. A new attempt after TTL is **denied** (`hard_budget_limit_reached`) with
   **zero additional provider calls** — the adapter call count is unchanged and
   no reservation row exists for the retry attempt.
2. Late usage **replaces the hold with exactly one charge**: the reservation
   becomes `consumed` with `consumedMicros` equal to the estimate, one
   `cost.late_usage_settled` event with reason `late_usage_after_hold`, one
   usage row, and committed spend equal to one charge (7_500, below the 10_000
   limit).
3. A duplicate settlement with a different idempotency key is a conflict
   (`reservation_already_finalized`) and does **not** charge again.
4. Ordinary expiry still applies to a reservation that never reached the
   provider (`expired`, budget freed, retry granted).
5. An unresolved hold cannot be released by the ordinary path; reconciliation
   without the `ai:cost:reconcile` grant is denied
   (`service_identity_missing_scope`), a decision without a reason is denied
   (`reconciliation_reason_required`), and an authorized decision releases the
   hold with a `cost.hold_released` audit event and frees the budget.

**Remaining limitation.** The hold makes the pre-dispatch gate durable across
TTL expiry for dispatched attempts, but it still cannot make the reservation a
guaranteed spend cap: a provider charge that exceeds the estimate is recorded as
overage rather than blocked (§7.7), and an unresolved hold consumes budget until
a usage signal or an authorized reconciliation decision arrives. If no such
signal ever arrives, the hold stays counted until an operator reconciles it —
which is the intended fail-closed behaviour, and is why reconciliation is an
audited, scoped action rather than a timer.

## 8. Idempotency and conflict detection

Idempotency is enforced with the `by_tenant_id_and_idempotency_key` index on both
usage records and reservations. A repeated request with the same key and the
same payload returns the existing result as a duplicate without charging twice.
A repeated request with the same key and a different payload is rejected as a
conflict and recorded as `cost.ingestion_conflict`.

Payload equality is decided by a canonical-JSON digest built from four FNV-1a
32-bit seeds, giving a 128-bit digest. This digest is a conflict-detection
convenience and is explicitly **not** a cryptographic security boundary; it is
never used for authentication or authorization.

## 9. Attribution

`getCostAttribution` returns cost for a period, scoped to the authenticated
tenant and system, broken into buckets by ownership, tenant, AI identity, agent
version, workflow, provider, model, and execution outcome. The
`systemOwnership` field is persisted on each usage record so a bucket can be
classified without re-reading the connected system.

Ownership separation reuses the tested `areOwnershipCostsSeparated` guard from
`services/cost-optimization`. FSTS-owned systems map to the first-party
ownership vocabulary and client-owned systems map to `client_owned`. PlayRaise
is seeded as `client_owned` and its cost is reported separately from FSTS-owned
cost; the test asserts that the two are never merged.

## 10. Redaction and secret protection

Provider-reported usage is sanitized before persistence. Keys are sorted and
bounded to thirty-two entries, and values are bounded to 256 characters.
Secret-bearing keys — anything matching secret, password, credential,
`token_value`, `api_key`, `authorization`, `bearer`, or `cookie` — have their
values replaced wholesale with `[REDACTED]`, regardless of type. Content-bearing
keys — prompt, response, content, message, completion, body, text, transcript —
are replaced wholesale for string and object values, while numeric counters such
as `prompt_tokens` and `completion_tokens` are preserved because they are
legitimate usage measurements. Remaining strings pass through the shared
`redactString` helper from `packages/redaction`.

The usage record schema has no prompt, response, or credential field at all, so
sensitive content cannot be stored through this path even if a caller sends it.
Audit events and anomaly descriptions are metadata-only and carry no prompt or
response content.

## 11. Anomalies and reconciliation

`recordAnomaly` persists a Cost Guard or ingestion finding after validating the
values, currency, description, and source, and after confirming that a
referenced usage record belongs to the same tenant and system. It writes a
`cost.anomaly_recorded` audit event.

`recordReconciliation` compares a reported cost against the estimated cost for a
period and provider. It rejects a system that does not belong to the tenant,
rejects a currency mismatch, and rejects any source that looks like a live
billing provider. Only `manual_report` and `imported_provider_report` are
accepted. This is the durable record of a comparison, not a claim that the Hub
reconciles live billing; live billing-provider ingestion is explicitly not
implemented and is not authorized.

## 12. Audit events

Every material decision writes an audit event through `writeAuditEvent`, with a
correlation ID, actor type and key, outcome, reason code, and metadata. Event
types include `cost.price_version_added`, `cost.budget_policy_set`,
`cost.budget_modification_denied`, `cost.reservation_created`,
`cost.soft_limit_warning`, `cost.reservation_finalized`,
`cost.reservation_released`, `cost.reservation_expired`,
`cost.attempt_dispatched`, `cost.reservation_held`, `cost.hold_released`,
`cost.hold_release_denied`, `cost.late_usage_settled`, `cost.usage_ingested`,
`cost.usage_duplicate`, `cost.ingestion_conflict`, `cost.anomaly_recorded`,
`cost.reconciliation_recorded`, and denial events with reason codes such as
`price_missing`, `budget_policy_missing`, `currency_mismatch`,
`hard_budget_exceeded`, `scope_missing`, `identity_inactive`,
`caller_scope_not_granted`, `invalid_attempt_identity`,
`attempt_without_prior_attempt`, `attempt_key_conflict`, `attempt_mismatch`,
`attempt_index_conflict`, `attempt_index_not_monotonic`,
`dispatched_requires_reconciliation`,
`pending_settlement_requires_reconciliation`, `reservation_not_held`,
`reconciliation_reason_required`, `reservation_already_consumed`,
`reservation_already_resolved`, `late_usage_after_expiry`,
`late_usage_after_release`, and `late_usage_after_hold`.

## 13. Fail-closed behavior

The pipeline denies rather than guesses when context is missing:

- Missing price version → deny with `price_missing`.
- Missing budget policy for the resolved scope → deny with
  `budget_policy_missing`.
- Currency disagreement between price and policy → deny with
  `currency_mismatch`.
- Inactive or mismatched identity, system, tenant, or organization → deny.
- Missing required scope → deny with `scope_missing`.
- Reservation not found, already finalized, not active, or payload mismatch →
  deny.
- Releasing a `dispatched` or `pending_settlement` reservation through the
  ordinary release path → deny with
  `dispatched_requires_reconciliation` /
  `pending_settlement_requires_reconciliation`.
- Reconciliation of a hold without the `ai:cost:reconcile` grant or without a
  reason → deny with `service_identity_missing_scope` /
  `missing_required_scope` / `reconciliation_reason_required`.
- Reconciliation with a live billing source → deny with
  `live_billing_reconciliation_not_supported`.

Each denial writes an audit event so the refusal is durable and inspectable.

## 14. Testing

`convex/cost-pipeline.test.ts` drives the real internal mutations through
`convex-test` against the real schema, with fake timers pinned to a fixed
timestamp. It covers all eighteen required scenarios: successful ingestion,
idempotent duplicate, idempotency conflict, cross-tenant and cross-system
rejection, historical pricing reproduction, soft-limit warning, hard-limit
denial, concurrent reservations, finalization, abandoned reservation release and
expiry, agent and self-budget modification denial, FSTS-versus-client
attribution, PlayRaise remaining client-owned, cached-token pricing, fail-closed
missing price and budget, billing mismatch and reconciliation, redaction and
secret protection, and audit-event generation.

`packages/contracts/src/usage-ingestion.test.ts` covers the handoff contract:
version and scopes, a valid context, the inability to represent an unverified
context, malformed digests and short nonces, unknown environments and empty
scopes, payload defaults, invalid token counts, the outcome and decision
vocabularies, and the absence of prompt, response, or credential fields.

`convex/schema.test.ts` asserts the new tables and their index coverage.

`convex/cost-timeout-ttl-integration.test.ts` is the combined Chat 2 ↔ Chat 3
integration proof for the timeout → TTL-expiry → new-attempt scenario described
in §7.8. It uses a mocked provider adapter (no live credentials) and four tests:
the dispatched attempt's hold denies a retry after TTL with zero additional
provider calls while late usage settles the hold exactly once and a duplicate
settlement does not charge again; ordinary expiry still frees a reservation that
never reached the provider; an unresolved hold can only be released by an
authorized, reasoned, audited reconciliation decision; and a reconciliation
decision can confirm the charge instead of releasing it.

```bash
pnpm test:convex   # vitest run --config vitest.config.convex.mts
pnpm test          # workspace suites plus the Convex suite
pnpm verify        # format:check + lint + typecheck + test + build + scan:secrets
```

## 15. Dependencies on other chats

- **Chat 1 (cryptographic request authentication).** The pipeline consumes an
  `AuthenticatedUsageContext` but does not produce one. Until Chat 1 supplies a
  verified context, the pipeline is reachable only through internal mutations
  and internal queries. No crypto is duplicated here.
- **Chat 2 (provider execution).** The pipeline reserves budget before execution
  and finalizes after execution, but it does not call a provider or count real
  tokens. A caller in Chat 2 must call `reserveBudget` before the provider call,
  `markAttemptDispatched` at the moment the attempt is actually sent (so the
  reservation becomes a durable hold if its TTL elapses with an unknown
  outcome), and `ingestUsage` after it, passing the reservation ID.
- **Chat 4 (cross-system connectors).** Attribution and reconciliation records
  are ready to be consumed by connectors, but no connector is wired.
- **Chat 5 (QA and certification).** No certification workflow is implemented.
