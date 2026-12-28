/**
 * Tests for the Regulatory Handoff Service.
 *
 * Covers the REGIVANTA boundary behaviors required by Phase 2 Chat 5: valid
 * handoff, minimum-data enforcement, scope rejection, QA-pass-is-not-approval,
 * rejection/revision paths, self-approval prohibition, correlation and audit
 * propagation, sensitive-data redaction, and fail-closed execution gates.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  buildCertificationResult,
  buildOperationalAcknowledgement as buildOperationalAckFixture,
  buildRegulatoryApproval,
  buildRegulatoryEvidenceReference,
  buildRegulatoryExecutionCondition,
  buildRegulatoryHandoffEnvelope,
  buildRegulatoryHandoffReceipt,
  signRegivantaReceipt,
  testSignatureVerifier,
  TEST_REGIVANTA_SIGNER_KEY_ID,
} from "@fsts/testing";
import {
  assertMinimumRegulatoryEvidence,
  assertOperationalAcknowledgementIsNotRegulatoryApproval,
  buildHandoffAuditSummary,
  buildHandoffCertificationBinding,
  buildHandoffStatusRecord,
  buildOperationalAcknowledgement,
  buildRegulatoryHandoffEnvelope as buildEnvelope,
  canRecordSatisfyRegulatoryApproval,
  deriveRegulatoryApprovalState,
  evaluateHandoffScope,
  evaluateRegulatoryExecutionGate,
  operationalAcknowledgementIsNotRegulatoryApproval,
  recordExternalHandoffStatus,
  recordRegulatoryApproval,
  validateRegulatoryHandoffEnvelope,
  verifyHandoffStatusHistory,
  verifyRegivantaReceiptProvenance,
  type RegulatoryHandoffState,
} from "./index.js";

const NOW = new Date("2026-01-15T00:00:00.000Z");
const CORRELATION_ID = "corr-test-00000001";

const REGIVANTA_ACTOR = {
  actorType: "service" as const,
  actorIdentityId: "svc-regivanta-test",
};
const REGULATOR_ACTOR = {
  actorType: "human" as const,
  actorIdentityId: "regulator-test-1",
};

function validEnvelopeInput() {
  return {
    id: "handoff-test-1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    jurisdiction: "US",
    regulatoryFramework: "test_framework",
    policyVersionId: "policyver-test-1",
    policyHash: "e5f6a7b8".padEnd(64, "0"),
    certification: buildCertificationResult(),
    evidence: [
      buildRegulatoryEvidenceReference(),
      buildRegulatoryEvidenceReference({
        evidenceId: "regevidence-test-2",
        kind: "policy_reference",
        ref: "aihub://policies/policyver-test-1",
      }),
    ],
    handoffReason: "test regulatory handoff",
    requestedBy: {
      actorType: "human" as const,
      actorIdentityId: "actor-test-1",
    },
    subjectAiIdentityId: "ai-test-1",
    correlationId: CORRELATION_ID,
    traceId: "trace-test-00000001",
    idempotencyKey: "idem-handoff-00000001",
    createdAt: "2026-01-01T00:00:00.000Z",
    now: NOW,
  };
}

function statusChain(
  statuses: Array<Parameters<typeof buildHandoffStatusRecord>[0]["toStatus"]>,
  roles: Array<Parameters<typeof buildHandoffStatusRecord>[0]["actorRole"]>,
) {
  const records = [];
  let previousRecordHash = "GENESIS";
  let fromStatus: Parameters<typeof buildHandoffStatusRecord>[0]["fromStatus"] =
    null;
  for (let index = 0; index < statuses.length; index++) {
    const toStatus = statuses[index]!;
    const actorRole = roles[index]!;
    const record = buildHandoffStatusRecord({
      id: `handoffstatus-${index + 1}`,
      handoffId: "handoff-test-1",
      fromStatus,
      toStatus,
      actor:
        actorRole === "ai_hub"
          ? { actorType: "service", actorIdentityId: "svc-aihub-test" }
          : actorRole === "regivanta"
            ? REGIVANTA_ACTOR
            : REGULATOR_ACTOR,
      actorRole,
      correlationId: CORRELATION_ID,
      occurredAt: `2026-01-0${index + 2}T00:00:00.000Z`,
      previousRecordHash,
    });
    records.push(record);
    previousRecordHash = record.recordHash;
    fromStatus = toStatus;
  }
  return records;
}

function handoffState(
  overrides: Partial<RegulatoryHandoffState> = {},
): RegulatoryHandoffState {
  const envelope = buildRegulatoryHandoffEnvelope();
  return {
    envelope,
    status: "acknowledged",
    statusRecords: statusChain(
      ["submitted", "acknowledged"],
      ["ai_hub", "regivanta"],
    ),
    approvals: [],
    ...overrides,
  };
}

describe("Regulatory handoff — valid handoff", () => {
  it("builds and validates a minimum-evidence handoff envelope", () => {
    const envelope = buildEnvelope(validEnvelopeInput());
    expect(envelope.id).toBe("handoff-test-1");
    expect(envelope.certification.status).toBe("passed");
    expect(envelope.evidence).toHaveLength(2);
    expect(validateRegulatoryHandoffEnvelope(envelope).id).toBe(
      "handoff-test-1",
    );
  });

  it("binds the handoff to tenant, system, environment, jurisdiction, policy, certification, and correlation ID", () => {
    const envelope = buildEnvelope(validEnvelopeInput());
    expect(envelope.tenantId).toBe("tenant-test-a");
    expect(envelope.connectedSystemId).toBe("sys-test-1");
    expect(envelope.environmentId).toBe("env-test-1");
    expect(envelope.jurisdiction).toBe("US");
    expect(envelope.policyVersionId).toBe("policyver-test-1");
    expect(envelope.certification.certificationId).toBe("certres-test-1");
    expect(envelope.correlationId).toBe(CORRELATION_ID);
  });

  it("builds a certification binding carrying the artifact fingerprint and manifest hash", () => {
    const certification = buildCertificationResult();
    const binding = buildHandoffCertificationBinding(certification);
    expect(binding.certificationId).toBe(certification.id);
    expect(binding.evidenceManifestHash).toBe(
      certification.evidenceManifestHash,
    );
    expect(binding.artifactFingerprint).toMatch(/^[a-f0-9]{64}$/);
  });

  it("fails closed when the bound certification is not valid", () => {
    expect(() =>
      buildEnvelope({
        ...validEnvelopeInput(),
        certification: buildCertificationResult({ status: "failed" }),
      }),
    ).toThrow(/handoff requires a valid certification/);
  });
});

describe("Regulatory handoff — minimum-data enforcement", () => {
  it("rejects evidence that omits a minimum required kind", () => {
    expect(() =>
      assertMinimumRegulatoryEvidence([buildRegulatoryEvidenceReference()]),
    ).toThrow(/minimum required regulatory evidence kind is missing/);
  });

  it("rejects empty evidence", () => {
    expect(() => assertMinimumRegulatoryEvidence([])).toThrow(
      /at least one evidence reference/,
    );
  });

  it("rejects evidence that is not reference-only", () => {
    expect(() =>
      assertMinimumRegulatoryEvidence([
        buildRegulatoryEvidenceReference(),
        buildRegulatoryEvidenceReference({
          evidenceId: "regevidence-test-2",
          kind: "policy_reference",
          payloadMode: "inline" as unknown as "reference_only",
        }),
      ]),
    ).toThrow(/must be reference-only/);
  });

  it("rejects evidence with prohibited inline fields", () => {
    const withInline = {
      ...buildRegulatoryEvidenceReference(),
      inlineContent: "raw regulated document",
    } as unknown as ReturnType<typeof buildRegulatoryEvidenceReference>;
    expect(() =>
      assertMinimumRegulatoryEvidence([
        withInline,
        buildRegulatoryEvidenceReference({
          evidenceId: "regevidence-test-2",
          kind: "policy_reference",
        }),
      ]),
    ).toThrow(/prohibited inline field/);
  });

  it("rejects evidence containing detectable sensitive material", () => {
    expect(() =>
      assertMinimumRegulatoryEvidence([
        buildRegulatoryEvidenceReference({
          ref: "qualivanta://evidence/sk-aaaaaaaaaaaaaaaaaaaaaaaa",
        }),
        buildRegulatoryEvidenceReference({
          evidenceId: "regevidence-test-2",
          kind: "policy_reference",
        }),
      ]),
    ).toThrow(/detectable sensitive material/);
  });

  it("rejects an envelope carrying an unknown field", () => {
    const envelope = {
      ...buildRegulatoryHandoffEnvelope(),
      customerRecord: { name: "not allowed" },
    };
    expect(() => validateRegulatoryHandoffEnvelope(envelope)).toThrow(
      /failed contract validation/,
    );
  });

  it("rejects an envelope whose certification binding is not passed", () => {
    const envelope = buildRegulatoryHandoffEnvelope();
    const tampered = {
      ...envelope,
      certification: { ...envelope.certification, status: "pending" as const },
    };
    expect(() => validateRegulatoryHandoffEnvelope(tampered)).toThrow(
      /must be a passed certification/,
    );
  });
});

describe("Regulatory handoff — tenant and jurisdiction scope", () => {
  it("accepts a handoff that matches the expected scope", () => {
    const scope = evaluateHandoffScope(buildRegulatoryHandoffEnvelope(), {
      tenantId: "tenant-test-a",
      connectedSystemId: "sys-test-1",
      environmentId: "env-test-1",
      jurisdiction: "US",
    });
    expect(scope.ok).toBe(true);
    expect(scope.reasonCodes).toEqual([]);
  });

  it("rejects a handoff from the wrong tenant", () => {
    const scope = evaluateHandoffScope(buildRegulatoryHandoffEnvelope(), {
      tenantId: "tenant-test-b",
      connectedSystemId: "sys-test-1",
      environmentId: "env-test-1",
      jurisdiction: "US",
    });
    expect(scope.ok).toBe(false);
    expect(scope.reasonCodes).toContain("tenant_mismatch");
  });

  it("rejects a handoff for the wrong jurisdiction", () => {
    const scope = evaluateHandoffScope(buildRegulatoryHandoffEnvelope(), {
      tenantId: "tenant-test-a",
      connectedSystemId: "sys-test-1",
      environmentId: "env-test-1",
      jurisdiction: "EU",
    });
    expect(scope.ok).toBe(false);
    expect(scope.reasonCodes).toContain("jurisdiction_mismatch");
  });

  it("fails the execution gate closed on a scope mismatch", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ jurisdiction: "EU" }),
      handoffState(),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("handoff_scope_mismatch");
  });
});

describe("Regulatory handoff — QA pass is not regulatory approval", () => {
  it("never derives an approved state from a passed QA certification alone", () => {
    const state = deriveRegulatoryApprovalState("acknowledged", [], NOW);
    expect(state).toBe("pending");
    expect(state).not.toBe("approved");
  });

  it("denies execution when approval is required but only a QA pass exists", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireApproval: true }),
      handoffState({ approvals: [] }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("qa_pass_is_not_regulatory_approval");
    expect(decision.approvalState).toBe("pending");
  });

  it("allows execution only after an explicit regulatory approval is recorded", () => {
    const envelope = buildRegulatoryHandoffEnvelope();
    const approval = recordRegulatoryApproval({
      id: "regapproval-test-1",
      handoff: envelope,
      handoffStatus: "acknowledged",
      approvalStatus: "approved",
      approvingAuthority: "test_regulator",
      approvalReference: "approval-ref-test-1",
      actor: REGULATOR_ACTOR,
      approvedAt: "2026-01-10T00:00:00.000Z",
      correlationId: CORRELATION_ID,
    });
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireApproval: true }),
      handoffState({ approvals: [approval] }),
      NOW,
    );
    expect(decision.allowed).toBe(true);
    expect(decision.approvalState).toBe("approved");
    expect(decision.reasonCode).toBe("acknowledged");
  });

  it("rejects an AI actor recording regulatory approval", () => {
    const envelope = buildRegulatoryHandoffEnvelope();
    expect(() =>
      recordRegulatoryApproval({
        id: "regapproval-test-2",
        handoff: envelope,
        handoffStatus: "acknowledged",
        approvalStatus: "approved",
        approvingAuthority: "test_regulator",
        approvalReference: "approval-ref-test-2",
        actor: { actorType: "ai", actorIdentityId: "ai-test-1" },
        approvedAt: "2026-01-10T00:00:00.000Z",
        correlationId: CORRELATION_ID,
      }),
    ).toThrow(
      /may not approve its own regulatory submission|may not record regulatory approval/,
    );
  });

  it("rejects a self-approval by the subject AI identity", () => {
    const envelope = buildRegulatoryHandoffEnvelope();
    expect(() =>
      recordRegulatoryApproval({
        id: "regapproval-test-3",
        handoff: envelope,
        handoffStatus: "acknowledged",
        approvalStatus: "approved",
        approvingAuthority: "test_regulator",
        approvalReference: "approval-ref-test-3",
        actor: { actorType: "service", actorIdentityId: "ai-test-1" },
        approvedAt: "2026-01-10T00:00:00.000Z",
        correlationId: CORRELATION_ID,
      }),
    ).toThrow(/may not approve its own regulatory submission/);
  });

  it("requires an acknowledged handoff before recording approval", () => {
    const envelope = buildRegulatoryHandoffEnvelope();
    expect(() =>
      recordRegulatoryApproval({
        id: "regapproval-test-4",
        handoff: envelope,
        handoffStatus: "submitted",
        approvalStatus: "approved",
        approvingAuthority: "test_regulator",
        approvalReference: "approval-ref-test-4",
        actor: REGULATOR_ACTOR,
        approvedAt: "2026-01-10T00:00:00.000Z",
        correlationId: CORRELATION_ID,
      }),
    ).toThrow(/requires an acknowledged handoff/);
  });

  it("denies execution when the regulatory approval is rejected or expired", () => {
    const rejected = buildRegulatoryApproval({ approvalStatus: "rejected" });
    const rejectedDecision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireApproval: true }),
      handoffState({ approvals: [rejected] }),
      NOW,
    );
    expect(rejectedDecision.allowed).toBe(false);
    expect(rejectedDecision.reasonCode).toBe("regulatory_approval_rejected");

    const expired = buildRegulatoryApproval({
      expiresAt: "2026-01-05T00:00:00.000Z",
    });
    const expiredDecision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireApproval: true }),
      handoffState({ approvals: [expired] }),
      NOW,
    );
    expect(expiredDecision.allowed).toBe(false);
    expect(expiredDecision.reasonCode).toBe("regulatory_approval_expired");
  });
});

describe("Regulatory handoff — acknowledgement, rejection, and revision paths", () => {
  it("denies execution while awaiting acknowledgement", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition(),
      handoffState({
        status: "submitted",
        statusRecords: statusChain(["submitted"], ["ai_hub"]),
      }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("awaiting_acknowledgement");
  });

  it("denies execution when the handoff is missing", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition(),
      null,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("handoff_missing");
  });

  it("denies execution after regulatory rejection", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition(),
      handoffState({
        status: "rejected",
        statusRecords: statusChain(
          ["submitted", "rejected"],
          ["ai_hub", "regulator"],
        ),
      }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("regulatory_rejected");
  });

  it("denies execution after a revision request and allows resubmission", () => {
    const revision = statusChain(
      ["submitted", "revision_requested"],
      ["ai_hub", "regulator"],
    );
    const denied = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition(),
      handoffState({ status: "revision_requested", statusRecords: revision }),
      NOW,
    );
    expect(denied.allowed).toBe(false);
    expect(denied.reasonCode).toBe("revision_requested");

    // Resubmission after a revision request is a valid transition.
    const resubmitted = buildHandoffStatusRecord({
      id: "handoffstatus-3",
      handoffId: "handoff-test-1",
      fromStatus: "revision_requested",
      toStatus: "submitted",
      actor: { actorType: "service", actorIdentityId: "svc-aihub-test" },
      actorRole: "ai_hub",
      correlationId: CORRELATION_ID,
      occurredAt: "2026-01-05T00:00:00.000Z",
      previousRecordHash: revision[revision.length - 1]!.recordHash,
    });
    expect(resubmitted.toStatus).toBe("submitted");
  });

  it("denies execution after a submission failure", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition(),
      handoffState({
        status: "submission_failed",
        statusRecords: statusChain(
          ["submitted", "submission_failed"],
          ["ai_hub", "regivanta"],
        ),
      }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("submission_failed");
  });

  it("allows execution when acknowledgement is not a required condition", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireAcknowledgement: false }),
      handoffState(),
      NOW,
    );
    expect(decision.allowed).toBe(true);
    expect(decision.reasonCode).toBe("acknowledgement_not_required");
  });

  it("rejects an AI actor asserting an external regulatory status", () => {
    expect(() =>
      buildHandoffStatusRecord({
        id: "handoffstatus-bad",
        handoffId: "handoff-test-1",
        fromStatus: "submitted",
        toStatus: "acknowledged",
        actor: { actorType: "ai", actorIdentityId: "ai-test-1" },
        actorRole: "regulator",
        correlationId: CORRELATION_ID,
        occurredAt: "2026-01-03T00:00:00.000Z",
        previousRecordHash: "GENESIS",
      }),
    ).toThrow(/may not assert a regulatory status/);
  });

  it("rejects the AI Hub acknowledging its own submission", () => {
    expect(() =>
      buildHandoffStatusRecord({
        id: "handoffstatus-bad",
        handoffId: "handoff-test-1",
        fromStatus: "submitted",
        toStatus: "acknowledged",
        actor: { actorType: "service", actorIdentityId: "svc-aihub-test" },
        actorRole: "ai_hub",
        correlationId: CORRELATION_ID,
        occurredAt: "2026-01-03T00:00:00.000Z",
        previousRecordHash: "GENESIS",
      }),
    ).toThrow(/requires an external authority role/);
  });
});

describe("Regulatory handoff — tamper-evident audit trail", () => {
  it("verifies an intact status history", () => {
    const records = statusChain(
      ["submitted", "acknowledged"],
      ["ai_hub", "regivanta"],
    );
    expect(verifyHandoffStatusHistory(records)).toBe(-1);
  });

  it("detects tampering with a status record", () => {
    const records = statusChain(
      ["submitted", "acknowledged"],
      ["ai_hub", "regivanta"],
    );
    const tampered = records.map((record, index) =>
      index === 1 ? { ...record, toStatus: "rejected" as const } : record,
    );
    expect(verifyHandoffStatusHistory(tampered)).toBe(1);
  });

  it("detects removal of a status record from the chain", () => {
    const records = statusChain(
      ["submitted", "acknowledged"],
      ["ai_hub", "regivanta"],
    );
    expect(verifyHandoffStatusHistory([records[1]!])).toBe(0);
  });

  it("fails the execution gate closed when the status history is tampered", () => {
    const records = statusChain(
      ["submitted", "acknowledged"],
      ["ai_hub", "regivanta"],
    );
    const tampered = records.map((record, index) =>
      index === 1 ? { ...record, toStatus: "rejected" as const } : record,
    );
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition(),
      handoffState({ statusRecords: tampered }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("audit_chain_invalid");
  });
});

describe("Regulatory handoff — correlation and audit propagation", () => {
  it("propagates the correlation ID through status records and the execution gate", () => {
    const records = statusChain(
      ["submitted", "acknowledged"],
      ["ai_hub", "regivanta"],
    );
    expect(
      records.every((record) => record.correlationId === CORRELATION_ID),
    ).toBe(true);
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition(),
      handoffState({ statusRecords: records }),
      NOW,
    );
    expect(decision.correlationId).toBe(CORRELATION_ID);
  });

  it("builds a redacted, reference-only audit summary carrying correlation and trace IDs", () => {
    const envelope = buildRegulatoryHandoffEnvelope();
    const summary = buildHandoffAuditSummary(envelope);
    expect(summary.correlationId).toBe(CORRELATION_ID);
    expect(summary.traceId).toBe("trace-test-00000001");
    expect(summary.handoffId).toBe("handoff-test-1");
    expect(Array.isArray(summary.evidence)).toBe(true);
  });

  it("redacts sensitive material in the audit summary", () => {
    const envelope = buildRegulatoryHandoffEnvelope({
      handoffReason: "contains sk-aaaaaaaaaaaaaaaaaaaaaaaa",
    });
    const summary = buildHandoffAuditSummary(envelope);
    expect(JSON.stringify(summary)).not.toContain(
      "sk-aaaaaaaaaaaaaaaaaaaaaaaa",
    );
  });
});

describe("Regulatory handoff — REGIVANTA receipt provenance", () => {
  const TRUST = {
    trustedSignerKeyIds: [TEST_REGIVANTA_SIGNER_KEY_ID],
    verifySignature: testSignatureVerifier,
  };

  function recordReceipt(
    receiptOverrides: Parameters<typeof buildRegulatoryHandoffReceipt>[0] = {},
    trust: typeof TRUST = TRUST,
  ) {
    return recordExternalHandoffStatus({
      id: "handoffstatus-ext-1",
      handoff: buildRegulatoryHandoffEnvelope(),
      fromStatus: "submitted",
      receipt: buildRegulatoryHandoffReceipt(receiptOverrides),
      trust,
      previousRecordHash: "GENESIS",
    });
  }

  it("records an external status from a valid signed receipt", () => {
    const record = recordReceipt();
    expect(record.toStatus).toBe("acknowledged");
    expect(record.actorRole).toBe("regivanta");
    expect(record.correlationId).toBe(CORRELATION_ID);
    expect(record.previousRecordHash).toBe("GENESIS");
    expect(verifyHandoffStatusHistory([record])).toBe(-1);
  });

  it("verifies a well-formed signed receipt from a trusted signer", () => {
    const receipt = buildRegulatoryHandoffReceipt();
    expect(verifyRegivantaReceiptProvenance(receipt, TRUST)).toEqual({
      ok: true,
    });
  });

  it("rejects a receipt from an unknown signer", () => {
    const receipt = buildRegulatoryHandoffReceipt({
      provenance: {
        system: "regivanta",
        signerKeyId: "signerkey-unknown-1",
        signature: "test-sig:signerkey-unknown-1:deadbeef",
        actor: { actorType: "service", actorIdentityId: "svc-regivanta-test" },
      },
    });
    const result = verifyRegivantaReceiptProvenance(receipt, TRUST);
    expect(result.ok).toBe(false);
    expect(result.reasonCode).toBe("receipt_provenance_untrusted");
    expect(() => recordReceipt({ provenance: receipt.provenance })).toThrow(
      /receipt_provenance_untrusted|not trusted/,
    );
  });

  it("rejects a receipt with an invalid signature", () => {
    const valid = buildRegulatoryHandoffReceipt();
    const tampered = {
      ...valid,
      provenance: { ...valid.provenance, signature: "test-sig:tampered" },
    };
    const result = verifyRegivantaReceiptProvenance(tampered, TRUST);
    expect(result.ok).toBe(false);
    expect(result.reasonCode).toBe("receipt_signature_invalid");
    expect(() => recordReceipt({ provenance: tampered.provenance })).toThrow(
      /signature/i,
    );
  });

  it("rejects a receipt whose signed content was modified after signing", () => {
    const signed = buildRegulatoryHandoffReceipt();
    const modified = { ...signed, externalReference: "regivanta-ref-other" };
    expect(verifyRegivantaReceiptProvenance(modified, TRUST).ok).toBe(false);
  });

  it("fails closed when no signature verifier is supplied", () => {
    const receipt = buildRegulatoryHandoffReceipt();
    const result = verifyRegivantaReceiptProvenance(receipt, {
      trustedSignerKeyIds: [TEST_REGIVANTA_SIGNER_KEY_ID],
    });
    expect(result.ok).toBe(false);
    expect(result.reasonCode).toBe("receipt_provenance_untrusted");
  });

  it("rejects a receipt for a different handoff or correlation ID", () => {
    expect(() => recordReceipt({ handoffId: "handoff-other" })).toThrow(
      /receipt_scope_mismatch|does not reference/,
    );
    expect(() =>
      recordReceipt({ correlationId: "corr-other-00000001" }),
    ).toThrow(/receipt_correlation_mismatch|correlation/i);
  });

  it("does not treat a bare received receipt as an external decision", () => {
    const receipt = buildRegulatoryHandoffReceipt({ status: "received" });
    expect(() => recordReceipt({ status: "received" })).toThrow(
      /receipt_not_a_decision|not an external decision/,
    );
    expect(verifyRegivantaReceiptProvenance(receipt, TRUST).ok).toBe(true);
  });

  it("rejects a receipt re-signed by an unknown signer even when the signature matches", () => {
    const unsigned = buildRegulatoryHandoffReceipt({
      provenance: {
        system: "regivanta",
        signerKeyId: "signerkey-unknown-1",
        signature: "placeholder",
        actor: { actorType: "service", actorIdentityId: "svc-regivanta-test" },
      },
    });
    const resigned = signRegivantaReceipt(unsigned);
    expect(verifyRegivantaReceiptProvenance(resigned, TRUST).ok).toBe(false);
  });
});

describe("Regulatory handoff — acknowledgement cannot satisfy an approval-required gate", () => {
  it("denies execution when only an acknowledgement exists and approval is required", () => {
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireApproval: true }),
      handoffState({ status: "acknowledged", approvals: [] }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("qa_pass_is_not_regulatory_approval");
    expect(decision.approvalState).toBe("pending");
  });

  it("still denies after recording an acknowledged receipt when approval is required", () => {
    const handoff = buildRegulatoryHandoffEnvelope();
    const submitted = buildHandoffStatusRecord({
      id: "handoffstatus-submit-1",
      handoffId: handoff.id,
      fromStatus: null,
      toStatus: "submitted",
      actor: { actorType: "service", actorIdentityId: "svc-aihub-test" },
      actorRole: "ai_hub",
      correlationId: CORRELATION_ID,
      occurredAt: "2026-01-02T00:00:00.000Z",
      previousRecordHash: "GENESIS",
    });
    const acknowledged = recordExternalHandoffStatus({
      id: "handoffstatus-ack-1",
      handoff,
      fromStatus: "submitted",
      receipt: buildRegulatoryHandoffReceipt({ status: "acknowledged" }),
      trust: {
        trustedSignerKeyIds: [TEST_REGIVANTA_SIGNER_KEY_ID],
        verifySignature: testSignatureVerifier,
      },
      previousRecordHash: submitted.recordHash,
    });
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireApproval: true }),
      handoffState({
        envelope: handoff,
        status: "acknowledged",
        statusRecords: [submitted, acknowledged],
        approvals: [],
      }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("qa_pass_is_not_regulatory_approval");
    expect(decision.approvalState).toBe("pending");
  });
});

describe("Operational acknowledgement — not regulatory approval", () => {
  it("builds a REGIVANTA operational acknowledgement bound to the handoff", () => {
    const handoff = buildRegulatoryHandoffEnvelope();
    const ack = buildOperationalAcknowledgement({
      id: "operack-test-1",
      handoff,
      actor: REGIVANTA_ACTOR,
      acknowledgedAt: "2026-01-03T00:00:00.000Z",
      correlationId: CORRELATION_ID,
      externalReference: "regivanta-ops-ref-test-1",
    });
    expect(ack.source).toBe("regivanta_operational_monitoring");
    expect(ack.handoffId).toBe(handoff.id);
    expect(ack.tenantId).toBe(handoff.tenantId);
  });

  it("rejects an AI actor recording an operational acknowledgement", () => {
    const handoff = buildRegulatoryHandoffEnvelope();
    expect(() =>
      buildOperationalAcknowledgement({
        id: "operack-ai-1",
        handoff,
        actor: { actorType: "ai", actorIdentityId: "ai-agent-1" },
        acknowledgedAt: "2026-01-03T00:00:00.000Z",
        correlationId: CORRELATION_ID,
      }),
    ).toThrow(/an AI identity may not record an operational acknowledgement/);
  });

  it("never satisfies a regulatory-approval requirement", () => {
    const ack = buildOperationalAckFixture();
    expect(operationalAcknowledgementIsNotRegulatoryApproval).toBe(true);
    expect(canRecordSatisfyRegulatoryApproval(ack)).toBe(false);
    expect(() =>
      assertOperationalAcknowledgementIsNotRegulatoryApproval(ack),
    ).not.toThrow();
  });

  it("leaves the regulatory approval state unchanged and the gate closed", () => {
    const handoff = buildRegulatoryHandoffEnvelope();
    const ack = buildOperationalAcknowledgement({
      id: "operack-test-1",
      handoff,
      actor: REGIVANTA_ACTOR,
      acknowledgedAt: "2026-01-03T00:00:00.000Z",
      correlationId: CORRELATION_ID,
    });
    // An operational acknowledgement is not a RegulatoryApproval and is never
    // added to the approvals list; approval state stays pending.
    expect(canRecordSatisfyRegulatoryApproval(ack)).toBe(false);
    const decision = evaluateRegulatoryExecutionGate(
      buildRegulatoryExecutionCondition({ requireApproval: true }),
      handoffState({
        envelope: handoff,
        status: "acknowledged",
        statusRecords: statusChain(
          ["submitted", "acknowledged"],
          ["ai_hub", "regivanta"],
        ),
        approvals: [],
      }),
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.approvalState).toBe("pending");
  });

  it("only an explicit, approved, non-AI RegulatoryApproval can satisfy approval", () => {
    const approval = buildRegulatoryApproval();
    expect(canRecordSatisfyRegulatoryApproval(approval)).toBe(true);
    const aiApproval = {
      ...approval,
      actor: { actorType: "ai" as const, actorIdentityId: "ai-agent-1" },
    };
    expect(canRecordSatisfyRegulatoryApproval(aiApproval)).toBe(false);
  });
});
