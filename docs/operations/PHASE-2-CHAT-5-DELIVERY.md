# Phase 2 — Chat 5 Delivery Report: QUALIVANTA QA Certification and REGIVANTA Regulatory Handoff

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat5-qa-regulatory`
Base: `origin/main` (cleanup PR #3 merged)

## 1. Scope delivered

This phase implements the **AI Hub side** of the QUALIVANTA QA-certification
boundary and the REGIVANTA regulatory-handoff boundary. It does not claim that
either external system is integrated.

### New packages

| Package                                                    | Purpose                                                                                                           |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------- |
| `packages/evidence` (`@fsts/evidence`)                     | Canonical JSON, SHA-256 hashing, evidence-manifest hashing, reference-only enforcement, QA/regulatory audit chain |
| `services/qa-certification` (`@fsts/qa-certification`)     | Certification evaluation, release gate, status history, recertification                                           |
| `services/regulatory-handoff` (`@fsts/regulatory-handoff`) | Handoff envelope, minimum-evidence enforcement, scope, approval, execution gate                                   |
| `connectors/qualivanta` (`@fsts/connector-qualivanta`)     | Injected-transport QUALIVANTA client                                                                              |
| `connectors/regivanta` (`@fsts/connector-regivanta`)       | Injected-transport REGIVANTA client                                                                               |

### Contracts added to `@fsts/contracts`

- `qa-certification.ts` — certification request/result, governed artifact,
  evidence reference, status record, release-gate requirement/decision, guards.
- `regulatory-handoff.ts` — handoff envelope, certification binding, status
  record, receipt, approval, execution condition/decision, guards.
- `qa-regulatory-audit.ts` — QA/regulatory audit event and chain.

### Fixtures

- `packages/testing/src/qa-regulatory.ts` — deterministic, contract-conformant
  fixtures for certification, handoff, approval, and execution conditions.

### Documentation

- `docs/integrations/QUALIVANTA.md` — updated status section.
- `docs/integrations/REGIVANTA.md` — new boundary document.
- `docs/integrations/QA-REGULATORY-COMPATIBILITY.md` — compatibility matrix.
- `docs/decisions/0009-qa-certification-and-regulatory-handoff.md` — ADR.

## 2. Test coverage

| Suite                         | Tests |
| ----------------------------- | ----- |
| `packages/evidence`           | 15    |
| `services/qa-certification`   | 35    |
| `services/regulatory-handoff` | 37    |
| `connectors/qualivanta`       | 12    |
| `connectors/regivanta`        | 11    |

All fifteen required behaviors are covered (see the compatibility matrix,
section 4).

## 3. Access blocker (exact)

Read access to the QUALIVANTA and REGIVANTA repositories was **not available**
during this phase: both repositories returned HTTP 404 with no credentials
provisioned for them. Consequently only AI Hub-side contracts, services,
adapters, fixtures, and documentation were implemented. Endpoint paths, signer
keys, receipt schemas, and status vocabularies are AI Hub-side placeholders and
must be reconciled once access is granted.

## 4. What is implemented, contract-tested, blocked, and owner/legal

See `docs/integrations/QA-REGULATORY-COMPATIBILITY.md` for the full matrix. In
summary:

- **Implemented in AI Hub** — QA certification contracts and service, release
  gate, regulatory-handoff contracts and service, evidence package, both
  connectors, fixtures, audit events.
- **Contract-tested** — all of the above, against a mock transport and
  deterministic fixtures.
- **Waiting on QUALIVANTA / REGIVANTA access** — wire reconciliation of endpoint
  paths, signer keys, receipt schemas, and status vocabularies; live signature
  verification; live promotion-pipeline and regulator-facing enforcement.
- **Requires owner or legal approval** — credentials and signer-key
  provisioning; jurisdiction/regulatory-framework values; evidence retention and
  minimum-evidence rules; enforcing the gate in a live pipeline.

## 5. Ownership boundary respected

Not implemented in this phase: signed ingress core, provider execution, cost
persistence, Compliance Hub / API Hub clients, a QUALIVANTA or REGIVANTA
frontend, or production deployment/credentials.

## 6. Validation

Full validation is run with `pnpm verify` (format:check, lint, typecheck, test,
build, scan:secrets). The draft PR is opened against `main` and is **not
merged** and **not deployed**.
