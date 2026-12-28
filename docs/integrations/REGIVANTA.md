# FSTS AI Hub — REGIVANTA Integration Boundary

Owner: Full Stack Tech & Solutions LLC
Status: Contract and integration design only — not connected

## 1. Purpose

REGIVANTA owns post-release production health and continuous assurance for FSTS
products, and receives the regulatory handoff for a governed AI release. The AI
Hub is the runtime governance and orchestration control plane for approved AI.
The two systems are independently deployed and **never share databases**.

This document defines the AI Hub side of the REGIVANTA regulatory-handoff
boundary: what the AI Hub produces, what it validates, what it refuses to claim,
and what remains blocked on REGIVANTA access.

## 2. Division of responsibility

| Concern                                                                      | System of record      |
| ---------------------------------------------------------------------------- | --------------------- |
| Regulatory applicability, controls, policy decisions, evidence requirements  | Compliance Hub / Core |
| Release certification and test evidence                                      | QUALIVANTA            |
| AI identities, model/provider routing, prompts, tools, runtime authorization | AI Hub                |
| Regulatory handoff envelope and minimum-evidence assembly                    | AI Hub                |
| Post-release production health and continuous assurance                      | REGIVANTA             |
| Regulatory acknowledgement, approval, and regulator-facing status            | REGIVANTA / regulator |

The AI Hub **does not** decide regulatory approval. A QA certification pass is
**not** regulatory approval.

**Ownership boundary (Phase 2).** REGIVANTA owns operational monitoring and the
enterprise financial ledger / Cost Guard. Chat 3 exports AI cost evidence for
REGIVANTA and does not duplicate that ledger or Cost Guard. REGIVANTA may
request authorized QUALIVANTA retesting; QUALIVANTA owns QA evidence, release
assurance, and GOLD. Any handoff change must be reconciled against Bridge V1
before it is made; Bridge V1 is not established in this repository. An
operational acknowledgement is not regulatory approval. This integration is
**mocked** until the producer contract is confirmed.

## 3. Regulatory handoff envelope

The AI Hub produces a versioned `RegulatoryHandoffEnvelope`
(`packages/contracts/src/regulatory-handoff.ts`) that carries only the minimum
required evidence and binds the handoff to:

- tenant, organization, environment, and connected-system identifiers;
- jurisdiction (`JurisdictionSchema`, e.g. `US`, `EU-DE`) and optional regulatory
  framework;
- policy version ID and policy hash;
- the certification binding: certification ID, status, artifact fingerprint,
  evidence-manifest hash, issued and expiry timestamps;
- a minimum evidence set (`certification_result` and `policy_reference` are
  mandatory) of **reference-only** evidence items with integrity hashes;
- correlation ID, trace ID, and idempotency key.

Evidence items are **references and hashes**, never duplicated regulated or
customer information. Every evidence item uses `payloadMode: "reference_only"`,
and the schema is `.strict()` so unknown or inline fields are rejected.

## 4. Handoff lifecycle

`RegulatoryHandoffStatus` is one of: `draft`, `submitted`, `acknowledged`,
`rejected`, `revision_requested`, `submission_failed`.

Valid transitions (`isValidHandoffStatusTransition`):

- `draft → submitted | submission_failed`
- `submitted → acknowledged | rejected | revision_requested | submission_failed`
- `revision_requested → submitted`
- `submission_failed → submitted`
- `acknowledged` and `rejected` are terminal.

Every status change is recorded as a chained `RegulatoryHandoffStatusRecord`
with `previousRecordHash` / `recordHash` for a tamper-evident status history.
`acknowledged`, `rejected`, and `revision_requested` require an **external**
actor role (`regivanta`, `human_reviewer`, or `regulator`) — the AI Hub or an
AI actor cannot assert an external regulatory status.

## 5. Approval and execution conditions

- `recordRegulatoryApproval` rejects AI actors and self-approval
  (`isRegulatorySelfApproval`), requires an acknowledged handoff, and requires
  an approving authority and reference.
- `deriveRegulatoryApprovalState` derives approval state from regulatory
  approvals only — it never derives approval from a QA certification.
- `evaluateRegulatoryExecutionGate` fails closed when a regulatory
  acknowledgement or approval is a required execution condition. It returns
  `qa_pass_is_not_regulatory_approval` when approval is required but only a
  passed QA certification exists, and fails closed on missing handoff,
  scope mismatch, invalid audit chain, awaiting acknowledgement, rejection,
  revision request, submission failure, or missing/expired approval.

## 5a. Receipt provenance (verified before recording an external status)

- `RegulatoryHandoffReceipt` now requires `provenance`: `{ system: "regivanta",
signerKeyId, signature, actor }`.
- `regivantaReceiptSigningPayload(receipt)` produces the canonical JSON of the
  receipt with `provenance.signature` removed;
  `isRegivantaReceiptProvenanceWellFormed` and
  `isRegivantaReceiptSignerTrusted` check structure and signer trust.
- `verifyRegivantaReceiptProvenance(receipt, trust)` fails closed on a malformed
  provenance, an untrusted signer key, a missing verifier, or an invalid
  signature (`receipt_provenance_untrusted` / `receipt_signature_invalid`).
- `recordExternalHandoffStatus` verifies the receipt's handoff ID, correlation
  ID, and provenance **before** building a status record. A bare `received`
  receipt is not an external decision and is rejected with
  `receipt_not_a_decision`.
- An acknowledgement cannot satisfy an approval-required gate: with
  `requireApproval: true` and only an acknowledged handoff (no explicit
  regulatory approval), `evaluateRegulatoryExecutionGate` returns
  `qa_pass_is_not_regulatory_approval` with `approvalState: "pending"`. This is
  proven in tests, including after recording an acknowledged receipt.

## 5b. Operational monitoring, operational acknowledgement, and retest requests (Phase 2 P0)

- **REGIVANTA owns operational monitoring.** `REGIVANTA_OWNED_CAPABILITIES` in
  `packages/contracts/src/qa-operations.ts` records this. The AI Hub does not
  duplicate operational monitoring.
- **An operational acknowledgement is not regulatory approval.** A
  `RegivantaOperationalAcknowledgement` (`OperationalAcknowledgementSchema`,
  `source: "regivanta_operational_monitoring"`) records that REGIVANTA
  operational monitoring observed a handoff. It is explicitly **not** a
  `RegulatoryApproval` and can never satisfy a regulatory-approval requirement:
  `canSatisfyRegulatoryApproval` returns `false` for it,
  `OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL` is `true`, and
  `assertOperationalAcknowledgementIsNotRegulatoryApproval` fails closed if a
  caller tries to use one as approval. The execution gate's approval state is
  unchanged by an operational acknowledgement (proven in tests).
- **Authorized retest requests.** REGIVANTA may request authorized QUALIVANTA
  retesting through `QualivantaRetestRequest`
  (`requestingSystem: "regivanta"`), which requires an explicit, non-AI
  `RetestAuthorization` and is bound to the exact governed artifact and scope.
  REGIVANTA never performs QA retesting or GOLD designation itself.

## 5c. Bridge V1 reconciliation blocker

The regulatory handoff must be reconciled against **Bridge V1** before any
handoff change. Bridge V1 is **unavailable** with scoped read-only access: no
Bridge V1 document or contract exists in `thefsts/fsts-ai-hub`, and the Bridge
V1 repository is not resolvable. This is recorded as
`BRIDGE_V1_RECONCILIATION_BLOCKER` (`code: "bridge_v1_unavailable"`,
`status: "unreconciled"`). The regulatory handoff contract is therefore
**frozen at v1** \u2014 no handoff field or state change is made until Bridge V1 is
reconciled. The blocker is reported rather than inventing a counterpart
contract.

## 6. Connector

`connectors/regivanta` is a versioned, injected-transport client:

- `submitHandoff(envelope)` validates the envelope (including minimum-data
  enforcement) **before** sending, then `POST /v1/handoffs` and validates the
  returned receipt (handoff ID and correlation ID must match).
- `getHandoffReceipt(handoffId, correlationId)` performs
  `GET /v1/handoffs/{id}` and maps 404 to `handoff_not_found`.

The connector fails closed on unavailable, non-2xx, malformed, or
scope/correlation-mismatched responses. It is **disabled by default**
(`enabled?: boolean`, default `false`); construction throws
`connector_disabled` until a live transport is explicitly enabled and the
producer contract is verified.

## 7. Audit trail

`packages/evidence` provides `buildQaRegulatoryAuditEvent` and
`verifyQaRegulatoryAuditChain`: redacted, reference-only QA/regulatory audit
events chained with `previousEventHash` / `integrityHash` (`GENESIS` for the
first event). `services/regulatory-handoff` provides `buildHandoffAuditSummary`
for a redacted handoff audit summary.

## 8. Current implementation status

### Implemented and tested in the AI Hub

- Regulatory-handoff contracts (`packages/contracts/src/regulatory-handoff.ts`).
- Regulatory-handoff service (`services/regulatory-handoff`): minimum-evidence
  enforcement, envelope build/validate, scope evaluation, tamper-evident status
  history, approval derivation, approval recording, execution gate, audit
  summary.
- REGIVANTA connector (`connectors/regivanta`).
- QA/regulatory audit events and chain verification (`packages/evidence`).
- Fixtures (`packages/testing/src/qa-regulatory.ts`).

### Contract-tested, not live-integrated

- All handoff, minimum-data, scope, approval, execution-gate, and connector
  behaviors are covered by unit tests
  (`services/regulatory-handoff/src/regulatory-handoff.test.ts`,
  `connectors/regivanta/src/regivanta.test.ts`) against a mock transport.

### Waiting on REGIVANTA access (exact blocker)

- Scoped read-only access could **not** confirm the real REGIVANTA producer
  contract. `gh repo view thefsts/regivanta` returns
  `GraphQL: Could not resolve to a Repository`, and
  `git ls-remote https://github.com/thefsts/regivanta` returns
  `remote: Repository not found.` The connector therefore stays **disabled**
  (`REGIVANTA_CONNECTOR_BLOCKER.code = "regivanta_endpoint_unavailable"`).
- The exact handoff endpoint paths (`/v1/handoffs`, `/v1/handoffs/{id}`),
  receipt schema, and regulator-facing status vocabulary are AI Hub-side
  placeholders and must be reconciled with the real REGIVANTA implementation
  once access is granted.

### Requires owner or legal approval

- Confirming jurisdiction and regulatory-framework values, evidence retention,
  and minimum-evidence rules with the owner and legal.
- Provisioning REGIVANTA service credentials.
- Any decision to make regulatory acknowledgement a hard execution condition in
  a live pipeline.

### Not implemented here (by ownership boundary)

- Live REGIVANTA connection and regulator-facing approval.
- Any REGIVANTA frontend.
- Production deployment or credentials.
