# FSTS AI Hub — Convex Backend

Owner: Full Stack Tech & Solutions LLC
Status: Foundation (Phase 1)
License: FSTS Source-Available License v1.0

## 1. Purpose

Phase 1 of the FSTS AI Hub is a **headless Convex backend**. Convex hosts the
database, the function runtime, the scheduler, and the HTTP API. There is no
frontend, no Clerk, and no Vercel in Phase 1. The only public production surface
is `GET /v1/health`.

This document describes the Convex schema, the function and HTTP surface, the
isolation and ownership model, the service-identity model, and the cost
persistence model. It is the operational companion to
`docs/architecture/SYSTEM-ARCHITECTURE.md`.

## 2. Deployment

The backend is bound to a single, pre-existing Convex deployment. It must never
create a second project, database, or deployment, and it must never rename,
reset, or wipe tables.

| Property         | Value                                        |
| ---------------- | -------------------------------------------- |
| Team             | ARMA                                         |
| Project          | `fsts-ai-hub`                                |
| Dev deployment   | `standing-dotterel-776`                      |
| Client URL       | `https://standing-dotterel-776.convex.cloud` |
| HTTP actions URL | `https://standing-dotterel-776.convex.site`  |

The deployment is linked locally with `convex dev`, which writes the link into
`.convex/` (gitignored). The deployment key is a secret supplied by the
environment and is never committed.

## 3. Schema

The schema is defined in `convex/schema.ts` using `defineSchema` / `defineTable`.
Every read path is backed by an index; there are no unbounded scans and no
`.filter()` used in place of an index. Optional fields are modeled with
`v.optional(...)`; `undefined` is never stored.

### 3.1 Tables and indexes

| Table                       | Purpose                                                          | Indexes                                                                                                                                                                              |
| --------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `organizations`             | Top-level owning organization                                    | `by_external_key`                                                                                                                                                                    |
| `tenants`                   | Tenant within an organization, with ownership classification     | `by_organization_id`, `by_organization_id_and_external_key`                                                                                                                          |
| `connectedSystems`          | A connected product/system within a tenant                       | `by_tenant_id`, `by_tenant_id_and_external_key`                                                                                                                                      |
| `serviceIdentities`         | Machine-to-machine identities (key ID + public verification key) | `by_key_id`, `by_connected_system_id`, `by_tenant_id`, `by_tenant_id_and_key_id`, `by_tenant_id_and_status`, `by_status_and_expires_at`                                              |
| `serviceRequestNonces`      | Durable nonce replay store, scoped to identity + tenant/system   | `by_scope_key_and_nonce`, `by_expires_at`                                                                                                                                            |
| `ingressIdempotencyRecords` | Durable idempotency records with redacted receipt                | `by_scope_key_and_idempotency_key`, `by_expires_at`                                                                                                                                  |
| `ingressRateLimits`         | Fixed-window rate-limit counters per scope/target/window         | `by_bucket_key`, `by_expires_at`                                                                                                                                                     |
| `rateLimitPolicies`         | Persisted, operator-configurable rate-limit limits               | `by_scope_and_target_key`                                                                                                                                                            |
| `emergencyControls`         | Persisted global/tenant/system/identity emergency controls       | `by_scope_and_target_key`, `by_scope_and_target_key_and_active`, `by_active`                                                                                                         |
| `providerPriceVersions`     | Versioned provider/model pricing                                 | `by_provider_key_and_model_key_and_effective_at`                                                                                                                                     |
| `budgetPolicies`            | Budget limits and enforcement actions                            | `by_tenant_id`, `by_tenant_id_and_scope_kind_and_scope_key`                                                                                                                          |
| `aiUsageRecords`            | Per-call AI usage and cost attribution                           | `by_tenant_id_and_occurred_at`, `by_connected_system_id_and_occurred_at`, `by_tenant_id_and_idempotency_key`, `by_correlation_id`                                                    |
| `budgetReservations`        | Durable budget reservation lifecycle                             | `by_tenant_id_and_idempotency_key`, `by_tenant_id_and_attempt_key`, `by_tenant_id_and_execution_key`, `by_tenant_id_and_created_at`, `by_status_and_expires_at`, `by_correlation_id` |
| `costAnomalies`             | Cost Guard and ingestion anomaly findings                        | `by_tenant_id_and_detected_at`, `by_tenant_id_and_type`, `by_correlation_id`                                                                                                         |
| `billingReconciliations`    | Estimated-versus-reported reconciliation records                 | `by_tenant_id_and_period_start`, `by_correlation_id`                                                                                                                                 |
| `auditEvents`               | Tamper-evident decision records with per-tenant integrity chain  | `by_correlation_id`, `by_tenant_id_and_occurred_at`                                                                                                                                  |

### 3.2 Ownership classification

Every tenant and connected system carries an `ownershipKind`:

- `fsts_owned` — owned by Full Stack Tech & Solutions.
- `client_owned` — owned by a client. **PlayRaise is `client_owned`.**
- `partner_owned` — owned by a partner.

Ownership is a first-class field, not a derived label. A client-owned system
never receives implicit access to an FSTS-owned system.

### 3.3 Status and environment

- `status`: `active` | `suspended` | `disabled`.
- `environment`: `development` | `staging` | `production`.

## 4. Functions and HTTP surface

### 4.1 Functions

Functions are written in object form with explicit `args` and `returns`
validators. Functions are internal by default; there is **no public Convex
function surface** — every function is `internalQuery` or `internalMutation` and
is reachable only through the HTTP router.

- `convex/health.ts` — internal `status` query. Returns
  `{ service: "fsts-ai-hub", status: "ok", architecture: "headless-convex", version: "0.1.0" }`.
- `convex/serviceIdentities.ts` — internal service-identity lifecycle:
  `register`, `activate`, `rotate`, `revoke`, `suspend`, `expire`,
  `recordLastUsed`, `getById`, `listByTenant`, `listByTenantAndStatus`.
- `convex/ingress.ts` — internal ingress decisions: `lookupIdentity` (returns
  verification material without `secretDigest`), `authorize` (the atomic
  authorization mutation), `recordDenial` (pre-authorization denials), and
  bounded cleanup mutations `cleanupExpiredNonces`, `cleanupExpiredIdempotency`,
  `cleanupExpiredRateLimits`.
- `convex/emergencyControls.ts` — internal emergency controls: `engage`, `lift`,
  `getActive`, `listActive`.
- `convex/rateLimits.ts` — internal rate-limit policy administration:
  `setPolicy`, `clearPolicy`, `getPolicy`.

- `convex/cost/` — the durable cost enforcement pipeline. All functions are
  internal; there is no public ingestion endpoint.

  | Module                        | Functions                                                                                    |
  | ----------------------------- | -------------------------------------------------------------------------------------------- |
  | `convex/cost/pricing.ts`      | `addPriceVersion`, `resolvePrice`                                                            |
  | `convex/cost/budgets.ts`      | `setBudgetPolicy`, `getBudgetStatus`                                                         |
  | `convex/cost/reservations.ts` | `reserveBudget`, `releaseReservation`, `expireReservations`, `getReservation`                |
  | `convex/cost/usage.ts`        | `ingestUsage`, `getUsageRecord`                                                              |
  | `convex/cost/anomalies.ts`    | `recordAnomaly`, `recordReconciliation`, `listAnomalies`, `listReconciliations`              |
  | `convex/cost/attribution.ts`  | `getCostAttribution`                                                                         |
  | `convex/cost/lib.ts`          | Shared validators, digests, period math, redaction, auth binding, pricing, and spend helpers |

  See `docs/architecture/COST-ENFORCEMENT.md` for the pipeline, the Chat 1
  authentication handoff contract, the reservation lifecycle, and the
  capability truth table.

### 4.2 HTTP actions

- `convex/http.ts` — `httpRouter()` exposing two public surfaces:
  - `GET /v1/health` — calls `internal.health.status` server-side. The response
    sets `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, and
    `Content-Type: application/json`, and contains no secret material.
  - `POST /v1/executions/authorize` — the governed machine-to-machine ingress.
    The HTTP action calls only internal Convex functions
    (`internal.ingress.lookupIdentity`, `internal.ingress.authorize`,
    `internal.ingress.recordDenial`). It enforces an explicit body-size limit
    (`MAX_BODY_BYTES`), content type, envelope parsing, body digest, ECDSA
    signature verification, timestamp freshness, atomic nonce claim,
    idempotency, tenant/system/environment/scope authorization, emergency
    controls, and rate limits, then returns a redacted, versioned authorization
    receipt with `Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.
    Every decision is persisted to `auditEvents`. An authorization receipt is
    **not** proof that a product action executed.

## 5. Service identity model

Service identities are machine-to-machine. No human identity provider (Clerk) is
involved. A service identity is identified by a **key ID** and authenticated with
an **asymmetric signature**: the service holds an ECDSA P-256 private key and the
Hub stores only the public verification key (`publicKey`, base64url SPKI DER)
plus a SHA-256 fingerprint. Plaintext secrets and private keys are never stored
in Convex. See `docs/decisions/0008-signed-request-cryptography.md`.

A `serviceIdentities` document carries: `organizationId`, `tenantId`,
`connectedSystemId`, `environment`, `keyId`, `algorithm`, `publicKey`,
`publicKeyFingerprint`, optional legacy `secretDigest` (never used to verify a
signature), `scopes`, `status` (`active` | `suspended` | `revoked` | `disabled`),
`version`, timestamps, optional `expiresAt`, `lastUsedAt`, `rotation`
(`rotatedAt`, `successorKeyId`, `graceEndsAt`), revocation and suspension
metadata, and `auditMetadata`.

Lifecycle operations are internal mutations only: register, activate, rotate
(additive successor + bounded grace window), revoke (terminal), suspend, expire,
record last-used, and bounded tenant-scoped reads. Key IDs are globally unique.
Inactive, expired, revoked, suspended, disabled, or unknown identities fail
closed. A service identity cannot change its own scopes, status, or budgets.

The signed request envelope (contract version `1.0`) carries: contract version,
key ID, signing algorithm, HTTP method, canonical path, timestamp, nonce, body
digest, correlation ID, idempotency key, organization, tenant, connected system,
environment, requested capability, payload, and signature. The canonical
contract lives in `packages/contracts/src/signed-request.ts`; the Convex-side
canonicalization, signing, and verification helpers live in `convex/lib/` and are
pinned to the same fixed vectors by tests in both packages.

## 6. Cost persistence

Cost optimization is connected to Convex without reducing coverage. Pricing is
stored as versioned `providerPriceVersions` with input/output/cached token
prices, effective and expiration dates, pricing source, and last verification.
Historical prices are never silently overwritten: a new price is a new version
with a later `effectiveAt`.

Budget policies carry warning thresholds, hard limits, and enforcement actions
(`warn`, `throttle`, `require_approval`, `block`). Usage records carry estimated
and actual cost, retry cost, tool-call count, agent-loop count, cache
utilization, execution result, and correlation ID. Attribution is by
organization, tenant, FSTS system, client system, AI identity, agent, workflow,
provider, model, environment, and correlation ID.

Security, compliance, classification, capability, quality, and reliability take
priority over cost. Cost is the last consideration in routing, never the first.

### 6.1 Durable cost enforcement

Phase 2, Chat 3 connects the Cost Optimization Engine to Convex persistence:

- **Usage ingestion** is an internal mutation (`convex/cost/usage.ts`). It
  consumes an `AuthenticatedUsageContext` produced by the Chat 1 authenticator
  through `packages/contracts/src/usage-ingestion.ts`, re-binds the identifiers
  to persisted rows, and never verifies a signature itself.
- **Idempotency** is enforced per tenant through
  `by_tenant_id_and_idempotency_key`. A repeated key with the same payload is a
  duplicate with no second charge; a repeated key with a different payload is a
  conflict.
- **Pricing** is append-only and versioned. The price version and its effective
  time are copied onto the reservation and the usage record, so historical cost
  is reproducible after a price change.
- **Budget enforcement** reserves estimated cost before execution and finalizes
  after it. Reservations are serializable, so concurrent requests cannot both
  overspend a hard budget. Abandoned reservations expire (default fifteen
  minutes, capped at twenty-four hours) and stop consuming budget.
- **Per-attempt handoff** (Chat 2 ↔ Chat 3): every initial call, retry, and
  fallback must be covered by its own reservation before dispatch. An attempt
  identity is `executionKey` + `attemptKey` + `attemptKind` + `attemptIndex`,
  and a reservation cannot be reused across attempts. Chat 2 dispatches only on
  `allowed`/`allowed_with_warning` and makes zero provider calls on `denied`.
  `signatureVerified: true` is a data field, not proof of authentication;
  caller-asserted scopes may only narrow the persisted grant.
- **Late settlement**: real usage that arrives after a reservation expired or was
  released settles exactly once (transitioning it to `consumed` and emitting
  `cost.late_usage_settled`). An ambiguous timeout never releases the reserved
  spend prematurely.
- **Spend-cap caveat**: the reservation is a pre-dispatch gate, not a guaranteed
  hard spend cap. Actual provider charges can exceed the reserved estimate; the
  pipeline records the overage rather than clawing back a completed charge.
- **Self-modification** is denied: an AI agent can never modify a budget or a
  price, and a service cannot raise the budget of the agent it runs.
- **Attribution** separates FSTS-owned from client-owned cost; PlayRaise is
  `client_owned`.
- **Anomalies and reconciliation** persist Cost Guard findings and
  estimated-versus-reported comparisons. Live billing-provider ingestion is not
  implemented; reconciliation accepts only manual or imported reports.
- **Redaction** replaces secret-bearing and content-bearing values before
  persistence, and the usage record schema has no prompt or response field.
- **Audit** events are written for accepted usage, duplicates, conflicts,
  reservations, finalization, release, expiry, denial, and anomaly.

All currency math is integer micros; no floating-point currency arithmetic is
used. Missing pricing, a missing budget policy, a currency mismatch, or an
inactive identity fails closed with an audit event.

## 7. Isolation and fail-closed behavior

- Tenant, system, and environment identifiers are validated server-side. A
  caller-supplied tenant ID is never trusted on its own.
- Cross-tenant and cross-system reads are denied by default.
- Reads for an unknown or empty scope return no rows, never a default allow.
- Invalid contract values (unknown ownership kind, status, or outcome) are
  rejected by the schema.

## 8. Ingress security boundary

`POST /v1/executions/authorize` is the governed ingress. Its verification order
is fixed so that structurally invalid or unauthentic requests never consume
nonce, idempotency, or rate-limit state:

1. Content type (`application/json`, optional `charset=utf-8`).
2. Body-size limit (`MAX_BODY_BYTES`, 64 KiB).
3. JSON parse and versioned envelope validation.
4. Method/path binding to `POST /v1/executions/authorize`.
5. Body digest (SHA-256 over canonical JSON, constant-time compare).
6. Identity lookup by key ID (index-backed) and algorithm binding.
7. ECDSA P-256 / SHA-256 signature verification.
8. Timestamp freshness against the server clock (`MAX_CLOCK_SKEW_MS`, 5 min, in
   either direction; stale and far-future both rejected).
9. Inside the atomic `authorize` mutation: identity status/expiration/rotation
   grace, tenant/system/environment binding, capability scope, emergency
   controls, rate limits, atomic nonce claim, idempotency, receipt, last-used,
   and audit.

Key properties:

- **Server-controlled time.** The caller's timestamp is only compared against
  the server clock; a caller never supplies "now", the skew window, the nonce
  lifetime, or the rate limits.
- **Durable replay protection.** Nonces are stored in `serviceRequestNonces`,
  scoped to `nonce:<identityId>|<tenantId>|<systemId>`. Claiming is a
  single-document insert inside a serializable mutation, so concurrent replay
  attempts cannot both succeed. `NONCE_TTL_MS` (15 min) is at least twice
  `MAX_CLOCK_SKEW_MS` (5 min), so cleanup can never reopen a still-valid replay
  window.
- **Idempotency.** `ingressIdempotencyRecords` stores the idempotency key, a
  SHA-256 digest of the canonical request, and the redacted receipt. Same key +
  same digest returns the prior receipt with `replayed: true`; same key +
  different digest returns `409 idempotency_conflict`. No raw body, signature,
  nonce, or secret is persisted.
- **Rate limiting.** Fixed-window counters in `ingressRateLimits` are evaluated
  across global, service-identity, tenant, connected-system, and capability
  scopes inside the same serializable mutation. All scopes are checked before any
  counter is incremented, so a denial never partially consumes another scope's
  budget. Emergency controls override rate-limit allowances.
- **Emergency controls.** `emergencyControls` holds active global, tenant,
  connected-system, and service-identity controls. A global stop or a matching
  scope control denies with `emergency_stop` regardless of rate-limit headroom.
- **Audit integrity.** Every decision writes an `auditEvents` row with a
  per-tenant `previousHash`/`integrityHash` chain (starting at `GENESIS`),
  correlation and trace IDs, a policy version, and a restricted metadata map.
  Secrets, signatures, nonces, public keys, and payloads are never written to
  audit.
- **Fail-closed.** A database or verification error returns `503 internal_error`
  with a `stage` recorded in the audit metadata; an unknown reason maps to
  `503`.

## 9. Testing

The Convex backend is tested with `convex-test` against the real schema and
runtime:

- `convex/schema.test.ts` — table availability and index coverage (including the
  five Phase 2 Chat 1 tables).
- `convex/health.test.ts` — health function payload and secret-free output.
- `convex/http.test.ts` — HTTP health status, headers, and secret-free output.
- `convex/isolation.test.ts` — organization/tenant/system isolation, ownership
  classification (PlayRaise `client_owned`), budget-policy isolation, provider
  price version history, idempotency and replay isolation, audit-event creation,
  fail-closed reads, secret redaction, and invalid-contract rejection.
- `convex/signed-request.test.ts` — canonicalization fixed vectors, envelope
  validation, and ECDSA verification.
- `convex/service-identities.test.ts` — registration, lifecycle, tenant-scoped
  bounded reads, no plaintext secret persistence, and internal-only surface.
- `convex/ingress.test.ts` — end-to-end ingress through the real HTTP router and
  real ECDSA: accepted requests, signature/body tampering, freshness, nonce
  replay (including concurrent), idempotency, identity lifecycle, tenant/system/
  environment/scope binding, key rotation, rate limiting, emergency controls,
  audit integrity and redaction, request framing, and bounded cleanup.
- `convex/lib/handler.test.ts` — fail-closed database-error behavior and
  verification order using injected dependencies.
- `convex/cost-pipeline.test.ts` — the eighteen required cost pipeline
  scenarios: ingestion, duplicate, conflict, cross-tenant/system rejection,
  historical pricing, soft warning, hard denial, concurrent reservations,
  finalization, release and expiry, agent self-budget denial, FSTS-versus-client
  attribution, PlayRaise ownership, cached-token pricing, fail-closed missing
  price and budget, billing mismatch and reconciliation, redaction, and audit
  events.
- `convex/cost-attempt-integration.test.ts` — mocked Chat 2 ↔ Chat 3
  per-attempt dispatch tests using a credential-free provider gateway that
  counts invocations: a budget denial triggers zero provider calls, an ambiguous
  timeout does not free the reserved spend prematurely, and duplicate or late
  usage settles exactly once.

The root test command runs the workspace suites and the Convex suite:

```bash
pnpm test          # turbo run test && vitest run --config vitest.config.convex.mts
pnpm test:convex   # vitest run --config vitest.config.convex.mts
```

The Convex cost functions reuse tested engine helpers from `services/` and
`packages/` source. Those modules only type-import `@fsts/contracts`, so the
root `tsconfig.json` maps `@fsts/contracts` to its source entry point and the
Convex typecheck and tests run without a prior workspace build.
