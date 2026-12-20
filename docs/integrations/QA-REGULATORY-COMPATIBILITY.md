# FSTS AI Hub — QA and Regulatory Compatibility Matrix

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 (Chat 5) — AI Hub-side contracts, services, and connectors

This matrix states, for each capability, what is **implemented in the AI Hub**,
what is **contract-tested**, what is **waiting on QUALIVANTA / REGIVANTA
access**, and what **requires owner or legal approval**. It does not claim any
live external integration.

## 1. Capability status legend

- **Implemented** — code exists in the AI Hub and builds.
- **Contract-tested** — covered by unit tests against a mock transport and
  deterministic fixtures.
- **Blocked on access** — cannot be verified against the real external system
  because repository/endpoint access was unavailable.
- **Owner/legal** — requires a human owner or legal decision before it can be
  relied on in production.

## 2. QUALIVANTA capabilities

| Capability                                                                     | Implemented | Contract-tested | Blocked on access | Owner/legal |
| ------------------------------------------------------------------------------ | ----------- | --------------- | ----------------- | ----------- |
| Versioned certification-request contract                                       | Yes         | Yes             | —                 | —           |
| Certification result states (pending/passed/failed/expired/revoked/superseded) | Yes         | Yes             | —                 | —           |
| Evidence references + integrity hashes, reference-only                         | Yes         | Yes             | —                 | —           |
| Release-gate logic (governed config requires current cert)                     | Yes         | Yes             | —                 | Yes         |
| Fail closed on missing/expired/revoked/wrong-version cert                      | Yes         | Yes             | —                 | —           |
| Prevent AI self-certification / evidence alteration                            | Yes         | Yes             | —                 | —           |
| Regression-triggered recertification                                           | Yes         | Yes             | —                 | —           |
| Ownership and expiration rules                                                 | Yes         | Yes             | —                 | Yes         |
| QUALIVANTA connector (submit/get)                                              | Yes         | Yes             | Yes (endpoints)   | Yes (creds) |
| Live signature verification against real signer keys                           | No          | No              | Yes               | Yes         |
| Live promotion-pipeline enforcement                                            | No          | No              | Yes               | Yes         |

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
| REGIVANTA connector (submit/get receipt)                               | Yes         | Yes             | Yes (endpoints)   | Yes (creds) |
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

| AI Hub contract version        | Expected external counterpart             | Status                                              |
| ------------------------------ | ----------------------------------------- | --------------------------------------------------- |
| QA certification `v1`          | QUALIVANTA certification API (unverified) | Contract-tested; wire format unverified (no access) |
| Regulatory handoff `v1`        | REGIVANTA handoff API (unverified)        | Contract-tested; wire format unverified (no access) |
| QA/regulatory audit event `v1` | AI Hub internal audit                     | Implemented and tested                              |

## 6. Access blocker (exact)

Read access to the QUALIVANTA and REGIVANTA repositories was **not available**
during Phase 2 (Chat 5): both repositories returned HTTP 404 with no credentials
provisioned for them. As a result, the AI Hub implements only its own contracts,
services, adapters, fixtures, and documentation. Endpoint paths, signer keys,
receipt schemas, and status vocabularies are AI Hub-side placeholders and must
be reconciled with the real systems once access is granted.

## 7. What is deliberately not implemented

By ownership boundary, this phase does **not** implement: the signed ingress
core, provider execution, cost persistence, Compliance Hub/API Hub clients, a
QUALIVANTA or REGIVANTA frontend, or production deployment/credentials.
