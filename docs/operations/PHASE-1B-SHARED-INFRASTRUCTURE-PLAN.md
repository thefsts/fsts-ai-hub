# Phase 1B — Shared Infrastructure & Integration Plan

**Status:** Active
**Owner:** Full Stack Tech & Solutions LLC
**Scope:** `fsts-ai-hub`, `arma-api-hub`, `FSTS-COMPLIANCE-CORE`, `qualivanta`, `regivanta`
**Constraint:** No new paid services, no duplicate infrastructure, no production
activation without owner confirmation.

This plan turns the Batch 001 discovery into an ordered, executable Phase 1B. It
separates work this lane can do now from work that requires the owner, and it
records the acceptance criteria for each item so completion is verifiable.

---

## 1. Principles

Phase 1B shares **configuration and contracts**, not databases. Each service
keeps its own data store and its own deployment. What is shared is the way
services are configured, the way they authenticate each other, and the way they
report cost and audit events.

Three rules govern every item below. Services are deny-by-default and
fail-closed: a missing or invalid credential reference stops the call rather
than degrading to an unauthenticated one. Credentials are referenced, never
copied. And no item may create a second implementation of a capability that
already has an authoritative owner — the API Hub owns external connectivity,
the Compliance Hub owns policy supply, the AI Hub owns model routing and cost
attribution, and REGIVANTA owns profitability and margin.

---

## 2. Work items

### 2.1 Shared Configuration Standard — **done**

Publish `docs/operations/SHARED-CONFIG-STANDARD.md` and enforce it with
`scripts/validate-config.mjs` wired into `pnpm verify`. Acceptance: the
validator exits `0` on `fsts-ai-hub`, and CI runs it on every pull request.
Status: complete on this branch.

### 2.2 Declarative Convex binding — **done**

Add `convex.json` (`{"functions": "convex/"}`) to `fsts-ai-hub`, matching
`arma-api-hub`. Acceptance: the validator's `convex-binding` rule passes and
`convex codegen` resolves the same function directory as before. Status:
complete on this branch.

### 2.3 Roll the standard out to the remaining services — **blocked on access**

Copy the validator and standard into `arma-api-hub` (accessible now),
`FSTS-COMPLIANCE-CORE`, `qualivanta`, and `regivanta` (pending session access).
Acceptance: each repository's `pnpm verify` runs `config:validate` and exits
`0`. Owner action: select each repository for a chat session, or widen this
lane's repository selection.

### 2.4 Service identity and signed service-to-service requests — **in progress**

The AI Hub already implements HMAC-SHA256 signing with nonce replay protection
and clock-skew bounds, and the API Hub has the matching verification path. The
remaining work is to confirm both sides use the same header names, the same
canonical string, and the same clock-skew window, and to record the contract in
one place. Acceptance: a cross-service contract test in each repository that
signs a request in one and verifies it in the other. Owner action: confirm the
human IdP and `ARMA_TRUSTED_ISSUER` so tokens can be validated end to end.

### 2.5 Idempotency and replay protection — **in progress**

Both services already implement `FRESH` / `DUPLICATE` / `CONFLICT` idempotency
outcomes. The remaining work is to confirm the key derivation is identical and
that the replay window is documented. Acceptance: a shared contract fixture
that both services test against. No owner action.

### 2.6 Live connector transport (API Hub, Compliance Hub) — **blocked on endpoints**

The AI Hub's API Hub and Compliance Hub connectors are implemented and tested
but not live-integrated. Acceptance: the connector resolves
`API_HUB_BASE_URL` / `API_HUB_CREDENTIAL_REF` and
`COMPLIANCE_HUB_BASE_URL` / `COMPLIANCE_HUB_CREDENTIAL_REF` from the
environment, fails closed when either is missing, and passes a live smoke test
against a non-production endpoint. Owner action: provide the endpoint URLs and
credential references (references only, never values).

### 2.7 Cost attribution boundary — **in progress**

The AI Hub owns model and token cost; the API Hub owns external API, connector,
webhook, and retry cost; REGIVANTA owns profitability, margin, and forecast.
Phase 1B confirms that each service emits cost events to its own owner and that
no service computes another's cost. Acceptance: a contract test that a cost
event carries an owner field and that the AI Hub rejects an event whose owner
is not the AI Hub. No owner action.

### 2.8 Health and readiness surface — **done**

`GET /v1/health` is the only public production surface, and it returns a
secret-free payload. Phase 1B confirms the same shape is used by every service
so a single uptime monitor can check them all. Acceptance: every service
exposes `GET /v1/health` with the same JSON shape and no secret in the body.
Owner action: point UptimeRobot monitors at the confirmed production URLs once
a deployment target exists.

### 2.9 Branch protection and required checks — **owner-only**

Enable `main` branch protection on `fsts-ai-hub` and `arma-api-hub` with
required checks `verify`, `convex`, and `dependency-audit`. Acceptance: a direct
push to `main` is rejected and a pull request cannot merge without the checks.
Owner action: repository admin.

### 2.10 Deployment provider confirmation — **owner-only**

Confirm the production deployment provider and production environment for each
service. Acceptance: the `infrastructure/{development,preview,production}`
documents describe a real target instead of a placeholder. Owner action:
architecture decision.

---

## 3. Order of execution

The items are ordered so that each one unblocks the next. The configuration
standard and the Convex binding come first because they are prerequisites for
enforcing anything else. The contract work (identity, idempotency, cost, health)
comes next because it needs no owner action and can proceed in parallel. The
connector transport follows once endpoints and credential references exist.
Branch protection and the deployment provider come last because they are
administrative and do not block engineering.

---

## 4. Acceptance summary

Phase 1B is complete when every service runs `config:validate` cleanly in CI,
every service exposes the same health shape, the signed-request and idempotency
contracts are tested on both sides, cost events carry an owner and are rejected
by the wrong owner, the live connectors resolve their endpoints and fail closed
when they are missing, `main` is protected on every service, and the deployment
provider is confirmed. Items that require the owner are tracked in the Batch 002
owner action list and are not silently assumed complete.
