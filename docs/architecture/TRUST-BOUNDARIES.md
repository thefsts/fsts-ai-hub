# FSTS AI Hub — Trust Boundaries

Owner: Full Stack Tech & Solutions LLC
Status: Foundation (Phase 1)

## 1. Purpose

This document defines where trust begins and ends in the FSTS AI Hub. Every
boundary is a place where data, identity, or authority crosses from one trust
domain into another. At each boundary the Hub assumes the input is hostile until
it has been verified.

## 2. Trust Domains

The Hub recognizes the following trust domains:

1. **The Hub control plane.** The Hub's own services and packages. Trusted to
   enforce policy, but still subject to least privilege internally.
2. **FSTS-owned product systems.** First-party systems owned by Full Stack Tech
   & Solutions LLC. Trusted to be well-behaved, but still required to
   authenticate and revalidate.
3. **Authorized client systems.** Client-owned systems operating under an
   explicit authorization. Each receives an independent tenant boundary.
4. **The ARMA API Hub.** The owner of external connectivity, provider
   credentials, shared service registration, and shared service authentication.
   Trusted for connectivity and shared authentication, not for AI-specific
   policy.
5. **The Compliance Core (Compliance Hub).** The owner of compliance policy,
   control references, and compliance evaluations. Trusted for compliance
   supply, not for execution.
6. **Model and tool providers.** External providers. Never trusted. Always
   accessed through the model gateway and approved registries.
7. **Human operators and approvers.** Authenticated humans. Trusted only after
   identity verification and only within their assigned roles.
8. **QUALIVANTA.** The owner of QA evidence, release assurance, and GOLD.
   Trusted for QA evidence and release assurance, not for runtime execution or
   regulatory approval.
9. **REGIVANTA.** The owner of operational monitoring and the enterprise
   financial ledger / Cost Guard. Trusted for operational monitoring and
   enterprise financial records, not for AI runtime policy. It may request
   authorized QUALIVANTA retesting.

## 3. Boundaries and Controls

### 3.1 Product system → Hub

- **Crossing:** A product system submits a request to the Hub.
- **Controls:** Service-to-service identity, signed request envelope
  verification (ECDSA P-256 / SHA-256), body-digest verification, server-clock
  timestamp freshness, atomic nonce replay protection, durable idempotency,
  tenant/system/environment/scope authorization, rate limiting, emergency
  controls, contract validation, tenant derivation from the verified principal,
  isolation checks, policy evaluation, and a tamper-evident audit event for every
  decision.
- **Rule:** A product system never receives unrestricted direct access to
  internal Hub services. It connects only through a versioned product adapter.
  The only machine-to-machine ingress surface is
  `POST /v1/executions/authorize`; it calls only internal Convex functions.

### 3.1.1 Governed ingress boundary (Phase 2 Chat 1)

The ingress boundary is implemented and tested in the repository but is **not
deployed** and **not live-verified**. At this boundary the Hub:

- accepts only `application/json` within an explicit body-size limit,
- verifies the versioned signed envelope before touching nonce, idempotency, or
  rate-limit state,
- trusts only the server clock for freshness and never a caller-supplied time,
- fails closed on unknown, expired, revoked, suspended, or disabled identities
  and on unknown tenants or systems,
- returns normalized error codes without leaking verification internals, and
- returns an authorization receipt that is **not** proof a product action
  executed.

See `docs/architecture/CONVEX-BACKEND.md` section 8 and
`docs/decisions/0008-signed-request-cryptography.md`.

### 3.2 Hub → API Hub

- **Crossing:** The Hub invokes an external operation.
- **Controls:** The request carries a credential reference, never a value. The
  API Hub resolves the reference. The Hub validates the response against the
  contract.
- **Rule:** The Hub never holds provider credentials.

### 3.3 Hub → Compliance Hub

- **Crossing:** The Hub requests applicable policies.
- **Controls:** The Hub validates every policy reference. The Compliance Hub
  never executes product actions.
- **Rule:** The Compliance Hub supplies policy; the Hub enforces it.

### 3.4 Hub → model provider

- **Crossing:** The Hub calls a model.
- **Controls:** The call must pass through the model gateway. The provider and
  model must be approved. The call is subject to residency, classification,
  capability, quality, reliability, latency, and cost checks in that order.
- **Rule:** No model call may bypass the gateway. Bypass is detected and
  reported.

### 3.5 Hub → product system (action application)

- **Crossing:** The Hub instructs a product system to apply an action.
- **Controls:** The response contract carries a `requiresProductRevalidation`
  flag. The product system must revalidate before applying.
- **Rule:** The Hub never assumes a product system applied an action without
  revalidation.

### 3.6 Human → Hub

- **Crossing:** A human operator or approver acts.
- **Controls:** Identity verification, role-based and attribute-based access
  control, and the prohibition on self-approval.
- **Rule:** An AI identity can never approve its own restricted action, and a
  human approval is bound to a specific action by an integrity hash.

### 3.7 Hub → QUALIVANTA and REGIVANTA

- **Crossing:** The Hub submits a release manifest for QA assurance and a
  minimum-evidence regulatory handoff.
- **Controls:** Versioned contracts, reference-only evidence, integrity hashes,
  and fail-closed gates. Neither connector is live-connected; both are disabled
  by default until their producer contracts are confirmed.
- **Rules:**
  - **QUALIVANTA owns QA evidence, release assurance, and GOLD.** The Hub does
    not self-certify or alter evidence.
  - **REGIVANTA owns operational monitoring** and may request authorized
    QUALIVANTA retesting. The Hub does not duplicate REGIVANTA's enterprise
    financial ledger or Cost Guard; Chat 3 exports AI cost evidence for
    REGIVANTA instead.
  - **Reconcile against Bridge V1 before changing any handoff.** No handoff
    change is made until it is reconciled against Bridge V1.
  - **An operational acknowledgement is not regulatory approval.** A QA pass, a
    delivery receipt, or an operational acknowledgement never satisfies a
    regulatory or approval-required gate.

### 3.8 Approved ownership boundaries (Phase 2)

The following boundaries are approved and govern every Phase 2 change:

| Concern                                   | Owner                                    |
| ----------------------------------------- | ---------------------------------------- |
| Shared service registration               | ARMA API Hub                             |
| Shared service authentication             | ARMA API Hub                             |
| AI-specific permissions and controls      | AI Hub                                   |
| AI usage, attribution, budget enforcement | AI Hub (Chat 3)                          |
| Enterprise financial ledger / Cost Guard  | REGIVANTA                                |
| Compliance evaluations                    | Compliance Core                          |
| Shared connectivity                       | ARMA API Hub                             |
| QA evidence, release assurance, GOLD      | QUALIVANTA                               |
| Operational monitoring                    | REGIVANTA                                |
| Regulatory approval                       | Regulator / REGIVANTA (never the AI Hub) |

Repositories, deployments, databases, and authorization boundaries stay
separate. Unverified connections stay disabled. No enterprise-certification
claim is made. If a counterpart contract is unavailable, the blocker is reported
rather than invented.

## 4. Isolation Guarantees

- **Tenant isolation.** Data and actions for one tenant are never visible to or
  executable by another tenant.
- **System isolation.** A connected system's data and actions are scoped to that
  system.
- **Environment isolation.** Production, staging, and test environments are
  isolated. A test identity cannot act in production.
- **Ownership boundary.** FSTS-owned and client-owned systems are classified
  separately and never share a tenant boundary.

## 5. Credential Handling

- The Hub stores and transmits credential **references** only.
- Credential values live in the API Hub (or the owning system) and are never
  logged, audited, or exported.
- Redaction is applied as defense in depth before any payload leaves a service.

## 6. Failure Behavior at Boundaries

At every boundary, the Hub fails closed:

- Unverifiable identity → deny.
- Invalid contract → deny.
- Missing isolation context → deny.
- Policy evaluation error → deny.
- Expired or inapplicable approval → deny.
- Unapproved provider or model → deny.
- Budget hard limit exceeded → deny.
- Unknown error → deny.

## 7. Emergency Controls

- **Per-agent, per-tool, per-provider, per-system suspension.** Any of these can
  be suspended independently.
- **Global emergency stop.** A single control halts all AI execution across the
  Hub.
- **No self-reinstatement.** A suspended AI cannot reinstate itself.

See `docs/operations/EMERGENCY-SHUTDOWN.md` for the operational procedure.
