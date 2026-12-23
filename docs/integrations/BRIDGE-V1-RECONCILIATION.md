# Bridge V1 Reconciliation — Request, Baseline, and Exact Differences

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat5-qa-regulatory`
Status: **BLOCKED — Bridge V1 counterpart contract unavailable; regulatory handoff frozen at v1**

## 1. Purpose and status

This document is the Chat 5 record for the Bridge V1 reconciliation task. It
does three things:

1. States the formal request to the QUALIVANTA and REGIVANTA owners for the
   versioned Bridge V1 contract and producer-owned fixtures.
2. Enumerates the **exact PR #9 regulatory handoff surface** (every schema
   field, state, guard, reason code, and fixture) that the Bridge V1 contract
   must be compared against.
3. Reports the **exact differences**: none can be computed yet, because the
   Bridge V1 counterpart contract is unavailable. No difference is asserted
   and no counterpart contract is invented.

The regulatory handoff contract stays **frozen at v1** until the comparison is
complete. This is recorded in code as `BRIDGE_V1_RECONCILIATION_BLOCKER`
(`code: "bridge_v1_unavailable"`, `status: "unreconciled"`) and enforced by
`assertRegulatoryHandoffFrozenAtV1` in `packages/contracts/src/qa-operations.ts`.

## 2. Formal request to the QUALIVANTA and REGIVANTA owners

Requested artifacts (also listed in code as `BRIDGE_V1_REQUESTED_ARTIFACTS`):

1. The **versioned Bridge V1 producer contract** — an explicit version
   identifier and change history.
2. **Supported operations** and operation identifiers.
3. **Handoff envelope field semantics** — required vs optional fields and
   their types.
4. **Handoff status states** and the allowed transitions between them.
5. **Receipt shape, provenance, signing payload, and trusted signer keys.**
6. **Regulatory approval semantics** and expiry rules.
7. **Identity and scope requirements** — tenant, organization, environment,
   connected system, jurisdiction.
8. **Version negotiation rules** — supported versions and failure behavior.
9. **Failure mapping** — producer failure codes to AI Hub denials.
10. **Producer-owned fixtures** — valid, invalid, and boundary cases.

Until every item is received, the AI Hub does not change the handoff contract
and does not guess at the counterpart shapes.

## 3. PR #9 comparison baseline — the exact frozen v1 handoff surface

Source of truth: `packages/contracts/src/regulatory-handoff.ts` and
`services/regulatory-handoff/src/index.ts` on PR #9. Each row is a surface the
Bridge V1 contract must be compared against; the "Bridge V1 counterpart" column
is intentionally **unfilled** until the contract is received.

### 3.1 Version negotiation

| PR #9 (v1)                                                                                                    | Bridge V1 counterpart |
| ------------------------------------------------------------------------------------------------------------- | --------------------- |
| `REGULATORY_HANDOFF_CONTRACT_VERSION = "v1"`                                                                  | _pending_             |
| `isSupportedRegulatoryHandoffContractVersion(version)` → `version === "v1"` only; no silent downgrade/upgrade | _pending_             |

### 3.2 Handoff envelope (`RegulatoryHandoffEnvelopeSchema`, `.strict()`)

| Field                 | PR #9 (v1) type / constraint                       | Bridge V1 counterpart |
| --------------------- | -------------------------------------------------- | --------------------- |
| `contractVersion`     | literal `"v1"`                                     | _pending_             |
| `id`                  | `IdSchema`                                         | _pending_             |
| `tenantId`            | `IdSchema`                                         | _pending_             |
| `organizationId`      | `IdSchema`                                         | _pending_             |
| `environmentId`       | `IdSchema`                                         | _pending_             |
| `connectedSystemId`   | `IdSchema`                                         | _pending_             |
| `jurisdiction`        | `/^[A-Z]{2}(-[A-Z0-9]{1,3})?$/`                    | _pending_             |
| `regulatoryFramework` | string 1..128, optional                            | _pending_             |
| `policyVersionId`     | `IdSchema`                                         | _pending_             |
| `policyHash`          | `Sha256HashSchema`                                 | _pending_             |
| `certification`       | `HandoffCertificationBindingSchema`                | _pending_             |
| `evidence`            | array 1..64 of `RegulatoryEvidenceReferenceSchema` | _pending_             |
| `handoffReason`       | string 1..1024                                     | _pending_             |
| `requestedBy`         | `ActorReferenceSchema`                             | _pending_             |
| `subjectAiIdentityId` | `IdSchema`, optional                               | _pending_             |
| `correlationId`       | `CorrelationIdSchema`                              | _pending_             |
| `traceId`             | string 8..128                                      | _pending_             |
| `idempotencyKey`      | `IdempotencyKeySchema`                             | _pending_             |
| `createdAt`           | `TimestampSchema`                                  | _pending_             |
| unknown fields        | rejected (`.strict()`)                             | _pending_             |

### 3.3 Certification binding (`HandoffCertificationBindingSchema`, `.strict()`)

| Field                  | PR #9 (v1) type             | Bridge V1 counterpart |
| ---------------------- | --------------------------- | --------------------- |
| `certificationId`      | `IdSchema`                  | _pending_             |
| `status`               | `CertificationStatusSchema` | _pending_             |
| `artifactFingerprint`  | `Sha256HashSchema`          | _pending_             |
| `evidenceManifestHash` | `Sha256HashSchema`          | _pending_             |
| `issuedAt`             | `TimestampSchema`           | _pending_             |
| `expiresAt`            | `TimestampSchema`           | _pending_             |

### 3.4 Evidence reference (`RegulatoryEvidenceReferenceSchema`, `.strict()`)

| Field                | PR #9 (v1) type                                                                                                                            | Bridge V1 counterpart |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| `evidenceId`         | `IdSchema`                                                                                                                                 | _pending_             |
| `kind`               | enum: `certification_result`, `test_evidence_manifest`, `policy_reference`, `control_mapping`, `audit_export`, `release_manifest`, `other` | _pending_             |
| `ref`                | string 1..512                                                                                                                              | _pending_             |
| `integrityHash`      | `Sha256HashSchema`                                                                                                                         | _pending_             |
| `dataClassification` | `DataClassificationSchema`                                                                                                                 | _pending_             |
| `payloadMode`        | literal `"reference_only"`                                                                                                                 | _pending_             |
| `recordedAt`         | `TimestampSchema`                                                                                                                          | _pending_             |
| minimum kinds        | `MINIMUM_REGULATORY_EVIDENCE_KINDS = ["certification_result", "policy_reference"]`                                                         | _pending_             |

### 3.5 Handoff statuses and transitions

| PR #9 (v1)                                                                                            | Bridge V1 counterpart |
| ----------------------------------------------------------------------------------------------------- | --------------------- |
| statuses: `draft`, `submitted`, `acknowledged`, `rejected`, `revision_requested`, `submission_failed` | _pending_             |
| `draft` → `submitted` \| `submission_failed`                                                          | _pending_             |
| `submitted` → `acknowledged` \| `rejected` \| `revision_requested` \| `submission_failed`             | _pending_             |
| `revision_requested` → `submitted`                                                                    | _pending_             |
| `submission_failed` → `submitted`                                                                     | _pending_             |
| `acknowledged` → (none)                                                                               | _pending_             |
| `rejected` → (none)                                                                                   | _pending_             |
| actor roles: `ai_hub`, `regivanta`, `human_reviewer`, `regulator`                                     | _pending_             |

### 3.6 Status history record (`RegulatoryHandoffStatusRecordSchema`, `.strict()`)

| Field                | PR #9 (v1) type                   | Bridge V1 counterpart |
| -------------------- | --------------------------------- | --------------------- |
| `contractVersion`    | literal `"v1"`                    | _pending_             |
| `id`                 | `IdSchema`                        | _pending_             |
| `handoffId`          | `IdSchema`                        | _pending_             |
| `fromStatus`         | status \| `null`                  | _pending_             |
| `toStatus`           | status                            | _pending_             |
| `actor`              | `ActorReferenceSchema`            | _pending_             |
| `actorRole`          | `HandoffActorRoleSchema`          | _pending_             |
| `reason`             | string 1..2048, optional          | _pending_             |
| `externalReference`  | string 1..256, optional           | _pending_             |
| `correlationId`      | `CorrelationIdSchema`             | _pending_             |
| `occurredAt`         | `TimestampSchema`                 | _pending_             |
| `previousRecordHash` | `"GENESIS"` \| `Sha256HashSchema` | _pending_             |
| `recordHash`         | `Sha256HashSchema`                | _pending_             |

### 3.7 Receipt and provenance

| PR #9 (v1)                                                                                                                             | Bridge V1 counterpart |
| -------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| receipt fields: `contractVersion`, `handoffId`, `status`, `externalReference?`, `reason?`, `correlationId`, `receivedAt`, `provenance` | _pending_             |
| receipt statuses: `received`, `acknowledged`, `rejected`, `revision_requested`, `submission_failed`                                    | _pending_             |
| provenance: `system: "regivanta"`, `signerKeyId`, `signature` (1..2048), `actor` (non-AI)                                              | _pending_             |
| signing payload: canonical JSON of receipt with `provenance.signature` removed                                                         | _pending_             |
| trusted signer check: `isRegivantaReceiptSignerTrusted(provenance, trustedSignerKeyIds)`                                               | _pending_             |

### 3.8 Regulatory approval and execution gate

| PR #9 (v1)                                                                                                                                                                                                                                                                                                                                                                           | Bridge V1 counterpart |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| approval fields: `contractVersion`, `id`, `handoffId`, `tenantId`, `connectedSystemId`, `jurisdiction`, `approvalStatus` (`approved`\|`rejected`), `approvingAuthority`, `approvalReference`, `actor`, `approvedAt`, `expiresAt?`, `correlationId`                                                                                                                                   | _pending_             |
| approval states: `not_requested`, `pending`, `approved`, `rejected`, `expired`                                                                                                                                                                                                                                                                                                       | _pending_             |
| execution condition: `contractVersion`, `tenantId`, `organizationId`, `environmentId`, `connectedSystemId`, `jurisdiction`, `handoffId`, `requireAcknowledgement`, `requireApproval` (default false), `correlationId`, `evaluatedAt`                                                                                                                                                 | _pending_             |
| decision: `contractVersion`, `allowed`, `reasonCode`, `reasons` (max 64), `handoffId?`, `handoffStatus?`, `approvalState`, `evaluatedAt`, `correlationId`                                                                                                                                                                                                                            | _pending_             |
| reason codes: `acknowledgement_not_required`, `acknowledged`, `handoff_missing`, `handoff_scope_mismatch`, `awaiting_acknowledgement`, `regulatory_rejected`, `revision_requested`, `submission_failed`, `audit_chain_invalid`, `regulatory_approval_missing`, `regulatory_approval_rejected`, `regulatory_approval_expired`, `qa_pass_is_not_regulatory_approval`, `unknown_status` | _pending_             |

### 3.9 Guards and invariants

| PR #9 (v1) invariant                                                                                              | Bridge V1 counterpart |
| ----------------------------------------------------------------------------------------------------------------- | --------------------- |
| QA pass is not regulatory approval                                                                                | _pending_             |
| AI identity may never self-approve (`isRegulatorySelfApproval`)                                                   | _pending_             |
| scope match on tenant/system/environment/jurisdiction (`isHandoffScopeMatch`)                                     | _pending_             |
| approval must be explicit, approved, non-AI, unexpired                                                            | _pending_             |
| operational acknowledgement is not regulatory approval (`OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL`) | _pending_             |
| tamper-evident status history (`previousRecordHash`/`GENESIS`)                                                    | _pending_             |

### 3.10 Producer-owned fixtures

| PR #9 (v1) fixtures                                                                                                                              | Bridge V1 counterpart |
| ------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------- |
| `packages/testing/src/qa-regulatory.ts` builders (`buildRetestAuthorization`, `buildQualivantaRetestRequest`, `buildOperationalAcknowledgement`) | _pending_             |
| valid / invalid / boundary handoff, receipt, approval, and gate cases in `services/regulatory-handoff` and `packages/contracts` tests            | _pending_             |

## 4. Exact differences (as of this report)

**None can be computed.** The Bridge V1 counterpart contract and fixtures have
not been received, and no Bridge V1 document or contract exists in
`thefsts/fsts-ai-hub`. Therefore:

- no field, state, transition, receipt, approval, reason-code, version, or
  fixture difference is asserted;
- no counterpart contract is invented or assumed to match;
- the regulatory handoff contract remains **frozen at v1**.

When the versioned Bridge V1 contract and fixtures arrive, each row in §3 is
filled and every mismatch is reported as an exact difference (PR #9 value vs
Bridge V1 value) before any handoff change is proposed.

## 5. Freeze enforcement

- `REGULATORY_HANDOFF_FROZEN_VERSION = "v1"`.
- `isRegulatoryHandoffFrozenAtV1(version)` returns `true` only for `"v1"`.
- `assertRegulatoryHandoffFrozenAtV1(version)` throws
  `regulatory_handoff_frozen_at_v1` for any other version.
- `BRIDGE_V1_RECONCILIATION_BLOCKER` remains `code: "bridge_v1_unavailable"`,
  `status: "unreconciled"`.

## 6. What this does not change

- No handoff schema or state change (frozen at v1 pending Bridge V1).
- No live QUALIVANTA or REGIVANTA connection; both connectors remain disabled
  by default.
- No merge, production deployment, new spending, or enterprise-certification
  claim.
- No shared database, deployment, or authorization boundary.
