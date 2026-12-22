# FSTS AI Hub — QA and Regulatory Compatibility Matrix

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 (Chat 5) — AI Hub-side contracts, services, and connectors

This matrix states, for each capability, what is **implemented in the AI Hub**,
what is **contract-tested**, what is **waiting on QUALIVANTA / REGIVANTA
access**, and what **requires owner or legal approval**. It does not claim any
live external integration.

## 0. Approved ownership boundaries (Phase 2)

- **QUALIVANTA owns QA evidence, release assurance, and GOLD.** The AI Hub does
  not self-certify, alter evidence, or claim GOLD.
- **REGIVANTA owns operational monitoring** and may request authorized
  QUALIVANTA retesting. The AI Hub does not duplicate REGIVANTA's operational
  monitoring, enterprise financial ledger, or Cost Guard.
- **Reconcile against Bridge V1 before changing any handoff.** Bridge V1 is not
  established in this repository, so no handoff change is made until it is
  reconciled.
- **An operational acknowledgement is not regulatory approval.** A QA pass, a
  delivery receipt, or an operational acknowledgement never satisfies a
  regulatory or approval-required gate.
- Both QUALIVANTA and REGIVANTA remain **mocked** (contract-tested against
  AI Hub-side contracts only) and their connectors stay disabled by default
  until their producer contracts are confirmed.

## 1. Capability status legend

- **Implemented** — code exists in the AI Hub and builds.
- **Contract-tested** — covered by unit tests against a mock transport and
  deterministic fixtures.
- **Blocked on access** — cannot be verified against the real external system
  because repository/endpoint access was unavailable.
- **Owner/legal** — requires a human owner or legal decision before it can be
  relied on in production.

## 2. QUALIVANTA capabilities

| Capability                                                                         | Implemented | Contract-tested | Blocked on access | Owner/legal |
| ---------------------------------------------------------------------------------- | ----------- | --------------- | ----------------- | ----------- |
| Versioned certification-request contract                                           | Yes         | Yes             | —                 | —           |
| Certification result states (pending/passed/failed/expired/revoked/superseded)     | Yes         | Yes             | —                 | —           |
| Evidence references + integrity hashes, reference-only                             | Yes         | Yes             | —                 | —           |
| Release-gate logic (governed config requires current cert)                         | Yes         | Yes             | —                 | Yes         |
| Fail closed on missing/expired/revoked/wrong-version cert                          | Yes         | Yes             | —                 | —           |
| Prevent AI self-certification / evidence alteration                                | Yes         | Yes             | —                 | —           |
| Regression-triggered recertification                                               | Yes         | Yes             | —                 | —           |
| Ownership and expiration rules                                                     | Yes         | Yes             | —                 | Yes         |
| Commit-SHA binding on governed artifact + equivalence                              | Yes         | Yes             | \u2014            | \u2014      |
| Trusted-signer verification of certification decision (injected verifier)          | Yes         | Yes             | \u2014            | Yes         |
| GOLD ownership boundary (QUALIVANTA-only designation source)                       | Yes         | Yes             | \u2014            | \u2014      |
| Authorized QUALIVANTA retest request (REGIVANTA-requested, non-AI, artifact-bound) | Yes         | Yes             | \u2014            | \u2014      |
| Live promotion-pipeline enforcement                                                | No          | No              | Yes               | Yes         |

## 3. REGIVANTA capabilities

| Capability                                                             | Implemented | Contract-tested | Blocked on access | Owner/legal |
| ---------------------------------------------------------------------- | ----------- | --------------- | ----------------- | ----------- |
| Regulatory-handoff envelope with minimum required evidence             | Yes         | Yes             | —                 | —           |
| Bind to tenant/system/environment/jurisdiction/policy/cert/correlation | Yes         | Yes             | —                 | —           |
| Reference-only evidence (no duplicated regulated/customer data)        | Yes         | Yes             | —                 | Yes         |
| Acknowledgement / rejection / revision / submission-failure states     | Yes         | Yes             | —                 | —           |
| QA pass is not treated as regulatory approval                          | Yes         | Yes             | —                 | —           |
| No AI self-approval of regulatory submission                           | Yes         | Yes             | —                 | —           |
| Tamper-evident status history and audit chain                          | Yes         | Yes             | —                 | —           |
| Fail closed where regulatory acknowledgement is required               | Yes         | Yes             | —                 | Yes         |
| Receipt provenance verified before recording an external status        | Yes         | Yes             | \u2014            | \u2014      |
| Acknowledgement cannot satisfy an approval-required gate               | Yes         | Yes             | \u2014            | \u2014      |
| Operational monitoring ownership boundary (REGIVANTA)                  | Yes         | Yes             | \u2014            | \u2014      |
| Operational acknowledgement is not regulatory approval                 | Yes         | Yes             | \u2014            | \u2014      |
| Authorized QUALIVANTA retest request path (REGIVANTA may request)      | Yes         | Yes             | \u2014            | \u2014      |
| REGIVANTA connector (submit/get receipt), disabled by default          | Yes         | Yes             | Yes (endpoints)   | Yes (creds) |
| Live regulator-facing approval                                         | No          | No              | Yes               | Yes         |

## 4. Required test coverage (15 behaviors)

All fifteen required behaviors are covered across the AI Hub test suites:

| #   | Behavior                                          | Primary suite                                         |
| --- | ------------------------------------------------- | ----------------------------------------------------- |
| 1   | Valid QA certification                            | `services/qa-certification`                           |
| 2   | Missing certification rejection                   | `services/qa-certification`                           |
| 3   | Expired / revoked rejection                       | `services/qa-certification`                           |
| 4   | Wrong model / prompt / workflow version rejection | `services/qa-certification`                           |
| 5   | Integrity-hash mismatch                           | `services/qa-certification`, `packages/evidence`      |
| 6   | Self-certification rejection                      | `services/qa-certification`                           |
| 7   | Regression triggers recertification               | `services/qa-certification`                           |
| 8   | Valid regulatory handoff                          | `services/regulatory-handoff`                         |
| 9   | Minimum-data enforcement                          | `services/regulatory-handoff`, `connectors/regivanta` |
| 10  | Wrong tenant / jurisdiction rejection             | `services/regulatory-handoff`                         |
| 11  | QA pass not treated as regulatory approval        | `services/regulatory-handoff`                         |
| 12  | Regulatory rejection / revision path              | `services/regulatory-handoff`                         |
| 13  | Correlation and audit propagation                 | `services/regulatory-handoff`, `packages/evidence`    |
| 14  | Sensitive-data redaction                          | `packages/evidence`, `services/qa-certification`      |
| 15  | External system unavailable behavior              | `connectors/qualivanta`, `connectors/regivanta`       |

## 5. Cross-system compatibility

| AI Hub contract version        | Expected external counterpart             | Status                                               |
| ------------------------------ | ----------------------------------------- | ---------------------------------------------------- |
| QA certification `v1`          | QUALIVANTA certification API (unverified) | Contract-tested; wire format unverified (no access)  |
| Regulatory handoff `v1`        | REGIVANTA handoff API (unverified)        | Contract-tested; wire format unverified (no access)  |
| QA/regulatory audit event `v1` | AI Hub internal audit                     | Implemented and tested                               |
| QA operations ownership `v1`   | QUALIVANTA / REGIVANTA (unverified)       | Contract-tested; ownership boundary recorded         |
| Bridge V1 reconciliation       | Bridge V1 counterpart contract            | **Blocked** \u2014 unavailable; handoff frozen at v1 |

## 6. Access blocker (exact)

Scoped read-only access could **not** confirm the real QUALIVANTA or REGIVANTA
producer contracts. `gh repo view thefsts/qualivanta` and
`gh repo view thefsts/regivanta` both return
`GraphQL: Could not resolve to a Repository`, and `git ls-remote` for either
returns `remote: Repository not found.` Both connectors therefore stay
**disabled by default** (`QUALIVANTA_CONNECTOR_BLOCKER` /
`REGIVANTA_CONNECTOR_BLOCKER`, status `disabled`). The AI Hub implements only
its own contracts, services, adapters, fixtures, and documentation. Endpoint
paths, signer keys, receipt schemas, and status vocabularies are AI Hub-side
placeholders and must be reconciled with the real systems once access is
granted. No repository needs to be made public for this work.

## 6a. Shared contract reuse (Chat 4 coordination)

- `@fsts/contracts` now exports `canonicalJson` / `CanonicalJsonError`, matching
  Chat 4's `phase2/chat4-hub-integrations` implementation (sorted keys, omit
  undefined, reject non-finite/bigint/function/symbol, depth limit 32).
- `@fsts/evidence` routes its canonicalization through `canonicalJson` and
  exposes `toSharedAuditEvent` to map QA/regulatory audit events onto the shared
  `AuditEvent` contract (type `security_event`, retention `long`).

## 6b. Bridge V1 reconciliation blocker (Phase 2 P0)

The regulatory handoff must be reconciled against **Bridge V1** before any
handoff change. Bridge V1 is **unavailable** with scoped read-only access: no
Bridge V1 document or contract exists in `thefsts/fsts-ai-hub`, and the Bridge
V1 repository is not resolvable. This is recorded as
`BRIDGE_V1_RECONCILIATION_BLOCKER` (`code: "bridge_v1_unavailable"`,
`status: "unreconciled"`, in `packages/contracts/src/qa-operations.ts`). The
regulatory handoff contract is therefore **frozen at v1**: no handoff field or
state change is made until Bridge V1 is reconciled. The blocker is reported
rather than inventing a counterpart contract.

## 7. What is deliberately not implemented

By ownership boundary, this phase does **not** implement: the signed ingress
core, provider execution, cost persistence, Compliance Hub/API Hub clients, a
QUALIVANTA or REGIVANTA frontend, or production deployment/credentials.
