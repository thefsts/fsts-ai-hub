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
- `docs/decisions/0008-qa-certification-and-regulatory-handoff.md` — ADR.

## 2. Test coverage

| Suite                         | Tests |
| ----------------------------- | ----- |
| `packages/evidence`           | 17    |
| `services/qa-certification`   | 52    |
| `services/regulatory-handoff` | 53    |
| `connectors/qualivanta`       | 14    |
| `connectors/regivanta`        | 13    |

`packages/contracts` adds 18 QA-operations ownership/retest/acknowledgement and
Bridge V1 freeze tests (`src/qa-operations.test.ts`).

All fifteen required behaviors are covered (see the compatibility matrix,
section 4).

## 2a. Hardening follow-up

- Release eligibility requires a verified QUALIVANTA decision from a trusted
  signer, bound to the exact commit SHA, artifact versions, tenant, system, and
  environment. Unknown signers, revoked/superseded certifications, and
  wrong-release results block promotion (mocked tests).
- REGIVANTA receipt provenance is verified before an external status is
  recorded; a bare `received` receipt is not a decision; an acknowledgement
  cannot satisfy an approval-required gate (proven in tests).
- Shared canonical serialization (`canonicalJson`) and the shared `AuditEvent`
  contract are reused from `@fsts/contracts`, coordinated with Chat 4.
- Both connectors are disabled by default and refuse to construct unless
  explicitly enabled.

## 2b. P0 architecture update — QA and operations ownership

- **Ownership boundary contracts** (`packages/contracts/src/qa-operations.ts`,
  `QA_OPERATIONS_CONTRACT_VERSION = "v1"`): QUALIVANTA owns QA evidence,
  release assurance, and GOLD (`QUALIVANTA_OWNED_CAPABILITIES`); REGIVANTA owns
  operational monitoring (`REGIVANTA_OWNED_CAPABILITIES`) and may request
  authorized QUALIVANTA retesting (`REGIVANTA_REQUESTABLE_CAPABILITIES`).
- **GOLD ownership guard**: `GoldDesignationSourceSchema` accepts only
  `"qualivanta"`; `isGoldDesignationOwnedByQualivanta` /
  `assertGoldDesignationOwnedByQualivanta` fail closed on any other source.
- **Authorized QUALIVANTA retest request** (`QualivantaRetestRequest`): a
  REGIVANTA-requested retest must carry an explicit, non-AI `RetestAuthorization`
  (`scope: "qualivanta_retest"`), cannot be self-authorized, and is bound to the
  exact governed artifact (commit SHA + versions) and scope. Guards:
  `evaluateQualivantaRetestRequest` in contracts and
  `buildQualivantaRetestRequest` / `evaluateQualivantaRetestRequest` in
  `services/qa-certification`.
- **Operational acknowledgement is not regulatory approval**
  (`OperationalAcknowledgementSchema`): a REGIVANTA operational-monitoring
  acknowledgement is explicitly not a `RegulatoryApproval`;
  `canSatisfyRegulatoryApproval` returns `false` for it, and
  `buildOperationalAcknowledgement` /
  `assertOperationalAcknowledgementIsNotRegulatoryApproval` in
  `services/regulatory-handoff` keep the execution gate's approval state
  unchanged.
- **Bridge V1 blocker**: `BRIDGE_V1_RECONCILIATION_BLOCKER`
  (`code: "bridge_v1_unavailable"`, `status: "unreconciled"`) records that
  Bridge V1 is unavailable with scoped read-only access. The regulatory handoff
  contract is frozen at v1; no handoff field or state change is made until
  Bridge V1 is reconciled. The blocker is reported rather than inventing a
  counterpart contract.

## 3. Access blocker (exact)

Scoped read-only access could **not** confirm the real QUALIVANTA or REGIVANTA
producer contracts. `gh repo view thefsts/qualivanta` and
`gh repo view thefsts/regivanta` both return
`GraphQL: Could not resolve to a Repository`, and `git ls-remote` for either
returns `remote: Repository not found.` Both connectors therefore stay
disabled. Consequently only AI Hub-side contracts, services, adapters,
fixtures, and documentation were implemented. Endpoint paths, signer keys,
receipt schemas, and status vocabularies are AI Hub-side placeholders and must
be reconciled once access is granted. No repository needs to be made public.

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
build, scan:secrets). The draft PR (#7) is opened against `main` and is **not
merged**, **not deployed**, and no live gate is enabled. Exact HEAD, CI run,
full `pnpm verify` output, and the secret-scan result are reported on the PR
and in the handoff message.
