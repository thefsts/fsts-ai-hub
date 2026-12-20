/**
 * FSTS AI Hub — Regulatory Handoff Service.
 *
 * Builds and validates the minimum, reference-only envelope handed to
 * REGIVANTA, enforces tenant/system/environment/jurisdiction scope, models
 * acknowledgement/rejection/revision/submission-failure, records explicit
 * regulatory approvals, preserves a tamper-evident status history, and fails
 * closed when regulatory acknowledgement or approval is a required execution
 * condition.
 *
 * A QA certification pass is never regulatory approval.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  MINIMUM_REGULATORY_EVIDENCE_KINDS,
  OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL,
  OperationalAcknowledgementSchema,
  RegulatoryApprovalSchema,
  RegulatoryHandoffEnvelopeSchema,
  RegulatoryHandoffStatusRecordSchema,
  canSatisfyRegulatoryApproval,
  isOperationalAcknowledgementWellFormed,
  isRegivantaReceiptProvenanceWellFormed,
  isRegivantaReceiptSignerTrusted,
  isRegulatoryApprovalExpired,
  isRegulatoryApprovalPresent,
  isRegulatorySelfApproval,
  isValidHandoffStatusTransition,
  regivantaReceiptSigningPayload,
  type ActorReference,
  type CertificationResult,
  type HandoffActorRole,
  type HandoffCertificationBinding,
  type OperationalAcknowledgement,
  type RegulatoryApproval,
  type RegulatoryApprovalState,
  type RegulatoryEvidenceReference,
  type RegulatoryExecutionCondition,
  type RegulatoryExecutionDecision,
  type RegulatoryHandoffEnvelope,
  type RegulatoryHandoffReceipt,
  type RegulatoryHandoffStatus,
  type RegulatoryHandoffStatusRecord,
} from "@fsts/contracts";
import {
  EvidenceError,
  assertReferenceOnlyEvidence,
  hashCanonical,
} from "@fsts/evidence";
import { containsSensitiveData, redact } from "@fsts/redaction";
import {
  computeArtifactFingerprint,
  evaluateCertification,
  type SignatureVerifier,
} from "@fsts/qa-certification";

export { EvidenceError };

const REGULATORY_EVIDENCE_KEYS = new Set([
  "evidenceId",
  "kind",
  "ref",
  "integrityHash",
  "dataClassification",
  "payloadMode",
  "recordedAt",
]);

/**
 * Enforce minimum-data rules for regulatory evidence:
 * - at least one reference;
 * - reference-only payload mode;
 * - no unexpected inline fields;
 * - no detectable sensitive material;
 * - all minimum required evidence kinds present.
 */
export function assertMinimumRegulatoryEvidence(
  evidence: RegulatoryEvidenceReference[],
): void {
  if (evidence.length === 0) {
    throw new EvidenceError(
      "evidence_missing",
      "regulatory handoff requires at least one evidence reference",
    );
  }
  for (const reference of evidence) {
    if (reference.payloadMode !== "reference_only") {
      throw new EvidenceError(
        "evidence_inline_data_prohibited",
        "regulatory evidence must be reference-only",
      );
    }
    for (const key of Object.keys(
      reference as unknown as Record<string, unknown>,
    )) {
      if (!REGULATORY_EVIDENCE_KEYS.has(key)) {
        throw new EvidenceError(
          "evidence_inline_data_prohibited",
          `regulatory evidence contains a prohibited inline field: ${key}`,
        );
      }
    }
    if (containsSensitiveData(reference)) {
      throw new EvidenceError(
        "sensitive_data_detected",
        "regulatory evidence contains detectable sensitive material",
      );
    }
  }
  for (const kind of MINIMUM_REGULATORY_EVIDENCE_KINDS) {
    if (!evidence.some((reference) => reference.kind === kind)) {
      throw new EvidenceError(
        "evidence_missing",
        `minimum required regulatory evidence kind is missing: ${kind}`,
      );
    }
  }
}

/** Build the certification binding carried by a handoff. */
export function buildHandoffCertificationBinding(
  certification: CertificationResult,
): HandoffCertificationBinding {
  return {
    certificationId: certification.id,
    status: certification.status,
    artifactFingerprint: computeArtifactFingerprint(certification.artifact),
    evidenceManifestHash: certification.evidenceManifestHash,
    issuedAt: certification.issuedAt,
    expiresAt: certification.expiresAt,
  };
}

export interface RegulatoryHandoffInput {
  id: string;
  tenantId: string;
  organizationId: string;
  environmentId: string;
  connectedSystemId: string;
  jurisdiction: string;
  regulatoryFramework?: string;
  policyVersionId: string;
  policyHash: string;
  certification: CertificationResult;
  evidence: RegulatoryEvidenceReference[];
  handoffReason: string;
  requestedBy: ActorReference;
  subjectAiIdentityId?: string;
  correlationId: string;
  traceId: string;
  idempotencyKey: string;
  createdAt: string;
  now?: Date;
}

/**
 * Build a validated regulatory handoff envelope.
 *
 * Fails closed when the bound certification is not a current, passed
 * certification for the same tenant, organization, environment, and connected
 * system, or when minimum-data rules are violated.
 */
export function buildRegulatoryHandoffEnvelope(
  input: RegulatoryHandoffInput,
): RegulatoryHandoffEnvelope {
  const now = input.now ?? new Date();
  const evaluation = evaluateCertification(
    input.certification,
    {
      tenantId: input.tenantId,
      organizationId: input.organizationId,
      environmentId: input.environmentId,
      connectedSystemId: input.connectedSystemId,
      artifact: input.certification.artifact,
      ...(input.subjectAiIdentityId !== undefined
        ? { subjectAiIdentityId: input.subjectAiIdentityId }
        : {}),
    },
    now,
  );
  if (!evaluation.valid) {
    throw new EvidenceError(
      "certification_not_valid",
      `handoff requires a valid certification: ${evaluation.reasons.join("; ")}`,
    );
  }

  assertMinimumRegulatoryEvidence(input.evidence);

  const envelope: RegulatoryHandoffEnvelope = {
    contractVersion: "v1",
    id: input.id,
    tenantId: input.tenantId,
    organizationId: input.organizationId,
    environmentId: input.environmentId,
    connectedSystemId: input.connectedSystemId,
    jurisdiction: input.jurisdiction,
    ...(input.regulatoryFramework !== undefined
      ? { regulatoryFramework: input.regulatoryFramework }
      : {}),
    policyVersionId: input.policyVersionId,
    policyHash: input.policyHash,
    certification: buildHandoffCertificationBinding(input.certification),
    evidence: input.evidence,
    handoffReason: input.handoffReason,
    requestedBy: input.requestedBy,
    ...(input.subjectAiIdentityId !== undefined
      ? { subjectAiIdentityId: input.subjectAiIdentityId }
      : {}),
    correlationId: input.correlationId,
    traceId: input.traceId,
    idempotencyKey: input.idempotencyKey,
    createdAt: input.createdAt,
  };

  return validateRegulatoryHandoffEnvelope(envelope);
}

/**
 * Validate an inbound or outbound handoff envelope. Rejects unknown fields,
 * inline data, sensitive material, non-passed certification bindings, and
 * missing minimum evidence.
 */
export function validateRegulatoryHandoffEnvelope(
  input: unknown,
): RegulatoryHandoffEnvelope {
  const parsed = RegulatoryHandoffEnvelopeSchema.safeParse(input);
  if (!parsed.success) {
    throw new EvidenceError(
      "invalid_handoff_envelope",
      "regulatory handoff envelope failed contract validation",
    );
  }
  const envelope = parsed.data;
  assertMinimumRegulatoryEvidence(envelope.evidence);
  if (envelope.certification.status !== "passed") {
    throw new EvidenceError(
      "certification_not_valid",
      "handoff certification binding must be a passed certification",
    );
  }
  if (containsSensitiveData(envelope)) {
    throw new EvidenceError(
      "sensitive_data_detected",
      "regulatory handoff envelope contains detectable sensitive material",
    );
  }
  return envelope;
}

export interface HandoffScopeExpectation {
  tenantId: string;
  connectedSystemId: string;
  environmentId: string;
  jurisdiction: string;
}

export type HandoffScopeReasonCode =
  | "tenant_mismatch"
  | "system_mismatch"
  | "environment_mismatch"
  | "jurisdiction_mismatch";

export interface HandoffScopeResult {
  ok: boolean;
  reasonCodes: HandoffScopeReasonCode[];
}

/** Enforce exact tenant/system/environment/jurisdiction scope. */
export function evaluateHandoffScope(
  envelope: Pick<
    RegulatoryHandoffEnvelope,
    "tenantId" | "connectedSystemId" | "environmentId" | "jurisdiction"
  >,
  expected: HandoffScopeExpectation,
): HandoffScopeResult {
  const reasonCodes: HandoffScopeReasonCode[] = [];
  if (envelope.tenantId !== expected.tenantId)
    reasonCodes.push("tenant_mismatch");
  if (envelope.connectedSystemId !== expected.connectedSystemId) {
    reasonCodes.push("system_mismatch");
  }
  if (envelope.environmentId !== expected.environmentId) {
    reasonCodes.push("environment_mismatch");
  }
  if (envelope.jurisdiction !== expected.jurisdiction) {
    reasonCodes.push("jurisdiction_mismatch");
  }
  return { ok: reasonCodes.length === 0, reasonCodes };
}

export interface HandoffStatusRecordInput {
  id: string;
  handoffId: string;
  fromStatus: RegulatoryHandoffStatus | null;
  toStatus: RegulatoryHandoffStatus;
  actor: ActorReference;
  actorRole: HandoffActorRole;
  reason?: string;
  externalReference?: string;
  correlationId: string;
  occurredAt: string;
  previousRecordHash: string;
}

const EXTERNAL_STATUS_ROLES: HandoffActorRole[] = [
  "regivanta",
  "human_reviewer",
  "regulator",
];

/**
 * Build a tamper-evident handoff status record.
 *
 * Only an external authority (REGIVANTA, a human reviewer, or a regulator) may
 * acknowledge, reject, or request revision. The AI Hub cannot acknowledge its
 * own submission, and an AI identity cannot assert an external status.
 */
export function buildHandoffStatusRecord(
  input: HandoffStatusRecordInput,
): RegulatoryHandoffStatusRecord {
  if (
    input.fromStatus !== null &&
    !isValidHandoffStatusTransition(input.fromStatus, input.toStatus)
  ) {
    throw new EvidenceError(
      "status_transition_invalid",
      `invalid handoff status transition: ${input.fromStatus} -> ${input.toStatus}`,
    );
  }

  const requiresExternalAuthority =
    input.toStatus === "acknowledged" ||
    input.toStatus === "rejected" ||
    input.toStatus === "revision_requested";

  if (requiresExternalAuthority) {
    if (!EXTERNAL_STATUS_ROLES.includes(input.actorRole)) {
      throw new EvidenceError(
        "status_authority_invalid",
        `status ${input.toStatus} requires an external authority role`,
      );
    }
    if (input.actor.actorType === "ai") {
      throw new EvidenceError(
        "self_approval_prohibited",
        "an AI identity may not assert a regulatory status",
      );
    }
  }

  const base = {
    contractVersion: "v1" as const,
    id: input.id,
    handoffId: input.handoffId,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    actor: input.actor,
    actorRole: input.actorRole,
    ...(input.reason !== undefined ? { reason: input.reason } : {}),
    ...(input.externalReference !== undefined
      ? { externalReference: input.externalReference }
      : {}),
    correlationId: input.correlationId,
    occurredAt: input.occurredAt,
    previousRecordHash: input.previousRecordHash,
  };

  return RegulatoryHandoffStatusRecordSchema.parse({
    ...base,
    recordHash: hashCanonical(base),
  });
}

/**
 * Verify a handoff status history chain. Returns the index of the first
 * invalid record, or -1 when the chain is intact.
 */
export function verifyHandoffStatusHistory(
  records: RegulatoryHandoffStatusRecord[],
): number {
  let previousHash = "GENESIS";
  for (let index = 0; index < records.length; index++) {
    const record = records[index]!;
    if (record.previousRecordHash !== previousHash) return index;
    const { recordHash, ...rest } = record;
    if (hashCanonical(rest) !== recordHash) return index;
    previousHash = recordHash;
  }
  return -1;
}

/** Trust inputs required to accept a REGIVANTA receipt. */
export interface RegivantaTrust {
  trustedSignerKeyIds: readonly string[];
  verifySignature?: SignatureVerifier;
}

export interface ReceiptProvenanceResult {
  ok: boolean;
  reasonCode?: string;
  reason?: string;
}

/**
 * Verify that a REGIVANTA receipt carries valid provenance from a trusted
 * REGIVANTA signer. Fails closed on a malformed provenance, an untrusted
 * signer key, a missing verifier, or an invalid signature.
 */
export function verifyRegivantaReceiptProvenance(
  receipt: RegulatoryHandoffReceipt,
  trust: RegivantaTrust,
): ReceiptProvenanceResult {
  if (!isRegivantaReceiptProvenanceWellFormed(receipt.provenance)) {
    return {
      ok: false,
      reasonCode: "receipt_provenance_untrusted",
      reason: "REGIVANTA receipt provenance is not well-formed",
    };
  }
  if (
    !isRegivantaReceiptSignerTrusted(
      receipt.provenance,
      trust.trustedSignerKeyIds,
    )
  ) {
    return {
      ok: false,
      reasonCode: "receipt_provenance_untrusted",
      reason: `REGIVANTA receipt signer key is not trusted: ${receipt.provenance.signerKeyId}`,
    };
  }
  if (typeof trust.verifySignature !== "function") {
    return {
      ok: false,
      reasonCode: "receipt_provenance_untrusted",
      reason: "no signature verifier was supplied; receipt cannot be verified",
    };
  }
  let verified = false;
  try {
    verified = trust.verifySignature({
      signerKeyId: receipt.provenance.signerKeyId,
      payload: regivantaReceiptSigningPayload(receipt),
      signature: receipt.provenance.signature,
    });
  } catch {
    verified = false;
  }
  if (!verified) {
    return {
      ok: false,
      reasonCode: "receipt_signature_invalid",
      reason: "REGIVANTA receipt signature failed verification",
    };
  }
  return { ok: true };
}

function receiptStatusToHandoffStatus(
  status: RegulatoryHandoffReceipt["status"],
): RegulatoryHandoffStatus {
  switch (status) {
    case "acknowledged":
    case "rejected":
    case "revision_requested":
    case "submission_failed":
      return status;
    case "received":
      throw new EvidenceError(
        "receipt_not_a_decision",
        "REGIVANTA receipt status is not an external decision: received",
      );
  }
}

export interface ExternalHandoffStatusInput {
  id: string;
  handoff: RegulatoryHandoffEnvelope;
  fromStatus: RegulatoryHandoffStatus;
  receipt: RegulatoryHandoffReceipt;
  trust: RegivantaTrust;
  previousRecordHash: string;
  occurredAt?: string;
}

/**
 * Record an external (REGIVANTA) handoff status from a receipt.
 *
 * The receipt's scope, correlation ID, and cryptographic provenance are
 * verified BEFORE any status record is produced. Only a receipt that carries a
 * decision status (acknowledged/rejected/revision_requested/submission_failed)
 * can be recorded; a bare `received` receipt is not an external decision. The
 * status record is then built through the standard tamper-evident path, which
 * also enforces that only an external, non-AI actor may assert the status.
 */
export function recordExternalHandoffStatus(
  input: ExternalHandoffStatusInput,
): RegulatoryHandoffStatusRecord {
  const { receipt, handoff, trust } = input;
  if (receipt.handoffId !== handoff.id) {
    throw new EvidenceError(
      "receipt_scope_mismatch",
      "REGIVANTA receipt does not reference the handoff",
    );
  }
  if (receipt.correlationId !== handoff.correlationId) {
    throw new EvidenceError(
      "receipt_correlation_mismatch",
      "REGIVANTA receipt correlation ID does not match the handoff",
    );
  }
  const provenance = verifyRegivantaReceiptProvenance(receipt, trust);
  if (!provenance.ok) {
    throw new EvidenceError(
      provenance.reasonCode ?? "receipt_provenance_untrusted",
      provenance.reason ?? "REGIVANTA receipt provenance could not be verified",
    );
  }
  const toStatus = receiptStatusToHandoffStatus(receipt.status);
  const actorRole: HandoffActorRole =
    receipt.provenance.actor.actorType === "human"
      ? "human_reviewer"
      : "regivanta";
  return buildHandoffStatusRecord({
    id: input.id,
    handoffId: handoff.id,
    fromStatus: input.fromStatus,
    toStatus,
    actor: receipt.provenance.actor,
    actorRole,
    ...(receipt.reason !== undefined ? { reason: receipt.reason } : {}),
    ...(receipt.externalReference !== undefined
      ? { externalReference: receipt.externalReference }
      : {}),
    correlationId: receipt.correlationId,
    occurredAt: input.occurredAt ?? receipt.receivedAt,
    previousRecordHash: input.previousRecordHash,
  });
}

/**
 * Derive the regulatory approval state from explicit approval records only.
 * A passed QA certification never produces an approved state.
 */
export function deriveRegulatoryApprovalState(
  handoffStatus: RegulatoryHandoffStatus,
  approvals: RegulatoryApproval[],
  now: Date = new Date(),
): RegulatoryApprovalState {
  if (approvals.length === 0) {
    return handoffStatus === "acknowledged" ? "pending" : "not_requested";
  }
  const latest = [...approvals].sort(
    (left, right) =>
      new Date(right.approvedAt).getTime() -
      new Date(left.approvedAt).getTime(),
  )[0]!;
  if (latest.approvalStatus === "rejected") return "rejected";
  if (!isRegulatoryApprovalPresent(latest)) return "pending";
  if (isRegulatoryApprovalExpired(latest, now)) return "expired";
  return "approved";
}

export interface RegulatoryApprovalInput {
  id: string;
  handoff: RegulatoryHandoffEnvelope;
  handoffStatus: RegulatoryHandoffStatus;
  approvalStatus: "approved" | "rejected";
  approvingAuthority: string;
  approvalReference: string;
  actor: ActorReference;
  approvedAt: string;
  expiresAt?: string;
  correlationId: string;
}

/**
 * Record an explicit regulatory approval or rejection.
 *
 * Fails closed when the handoff is not acknowledged, when the actor is an AI
 * identity or the subject AI identity (self-approval), or when the approval
 * scope does not match the handoff.
 */
export function recordRegulatoryApproval(
  input: RegulatoryApprovalInput,
): RegulatoryApproval {
  if (input.handoffStatus !== "acknowledged") {
    throw new EvidenceError(
      "handoff_not_acknowledged",
      "regulatory approval requires an acknowledged handoff",
    );
  }
  if (
    isRegulatorySelfApproval(input.actor, input.handoff.subjectAiIdentityId)
  ) {
    throw new EvidenceError(
      "self_approval_prohibited",
      "an AI identity may not approve its own regulatory submission",
    );
  }
  if (input.actor.actorType === "ai") {
    throw new EvidenceError(
      "self_approval_prohibited",
      "an AI identity may not record regulatory approval",
    );
  }
  if (input.approvingAuthority.trim().length === 0) {
    throw new EvidenceError(
      "approval_authority_missing",
      "regulatory approval requires an approving authority",
    );
  }

  const approval: RegulatoryApproval = {
    contractVersion: "v1",
    id: input.id,
    handoffId: input.handoff.id,
    tenantId: input.handoff.tenantId,
    connectedSystemId: input.handoff.connectedSystemId,
    jurisdiction: input.handoff.jurisdiction,
    approvalStatus: input.approvalStatus,
    approvingAuthority: input.approvingAuthority,
    approvalReference: input.approvalReference,
    actor: input.actor,
    approvedAt: input.approvedAt,
    ...(input.expiresAt !== undefined ? { expiresAt: input.expiresAt } : {}),
    correlationId: input.correlationId,
  };

  return RegulatoryApprovalSchema.parse(approval);
}

export interface RegulatoryHandoffState {
  envelope: RegulatoryHandoffEnvelope;
  status: RegulatoryHandoffStatus;
  statusRecords: RegulatoryHandoffStatusRecord[];
  approvals: RegulatoryApproval[];
}

/**
 * Evaluate whether a regulatory acknowledgement (and optionally an explicit
 * regulatory approval) permits execution.
 *
 * Fails closed on missing handoff, scope mismatch, broken status history,
 * awaiting acknowledgement, rejection, revision request, submission failure,
 * missing/expired/rejected approval, and unknown status.
 */
export function evaluateRegulatoryExecutionGate(
  condition: RegulatoryExecutionCondition,
  handoff: RegulatoryHandoffState | null,
  now: Date = new Date(),
): RegulatoryExecutionDecision {
  const base = {
    contractVersion: "v1" as const,
    evaluatedAt: condition.evaluatedAt,
    correlationId: condition.correlationId,
  };

  if (handoff === null) {
    return {
      ...base,
      allowed: false,
      reasonCode: "handoff_missing",
      reasons: ["no regulatory handoff exists for this execution condition"],
      approvalState: "not_requested",
    };
  }

  const scope = evaluateHandoffScope(handoff.envelope, {
    tenantId: condition.tenantId,
    connectedSystemId: condition.connectedSystemId,
    environmentId: condition.environmentId,
    jurisdiction: condition.jurisdiction,
  });
  if (!scope.ok) {
    return {
      ...base,
      allowed: false,
      reasonCode: "handoff_scope_mismatch",
      reasons: [
        `handoff scope does not match: ${scope.reasonCodes.join(", ")}`,
      ],
      handoffId: handoff.envelope.id,
      handoffStatus: handoff.status,
      approvalState: deriveRegulatoryApprovalState(
        handoff.status,
        handoff.approvals,
        now,
      ),
    };
  }

  if (handoff.statusRecords.length > 0) {
    if (verifyHandoffStatusHistory(handoff.statusRecords) !== -1) {
      return {
        ...base,
        allowed: false,
        reasonCode: "audit_chain_invalid",
        reasons: ["regulatory handoff status history failed integrity check"],
        handoffId: handoff.envelope.id,
        handoffStatus: handoff.status,
        approvalState: deriveRegulatoryApprovalState(
          handoff.status,
          handoff.approvals,
          now,
        ),
      };
    }
    const latest = handoff.statusRecords[handoff.statusRecords.length - 1]!;
    if (latest.toStatus !== handoff.status) {
      return {
        ...base,
        allowed: false,
        reasonCode: "audit_chain_invalid",
        reasons: ["handoff status does not match the latest status record"],
        handoffId: handoff.envelope.id,
        handoffStatus: handoff.status,
        approvalState: deriveRegulatoryApprovalState(
          handoff.status,
          handoff.approvals,
          now,
        ),
      };
    }
  }

  const approvalState = deriveRegulatoryApprovalState(
    handoff.status,
    handoff.approvals,
    now,
  );

  if (condition.requireAcknowledgement) {
    switch (handoff.status) {
      case "acknowledged":
        break;
      case "rejected":
        return {
          ...base,
          allowed: false,
          reasonCode: "regulatory_rejected",
          reasons: ["regulatory submission was rejected"],
          handoffId: handoff.envelope.id,
          handoffStatus: handoff.status,
          approvalState,
        };
      case "revision_requested":
        return {
          ...base,
          allowed: false,
          reasonCode: "revision_requested",
          reasons: ["regulatory authority requested a revision"],
          handoffId: handoff.envelope.id,
          handoffStatus: handoff.status,
          approvalState,
        };
      case "submission_failed":
        return {
          ...base,
          allowed: false,
          reasonCode: "submission_failed",
          reasons: ["regulatory submission failed"],
          handoffId: handoff.envelope.id,
          handoffStatus: handoff.status,
          approvalState,
        };
      case "submitted":
      case "draft":
        return {
          ...base,
          allowed: false,
          reasonCode: "awaiting_acknowledgement",
          reasons: ["regulatory acknowledgement is required but not present"],
          handoffId: handoff.envelope.id,
          handoffStatus: handoff.status,
          approvalState,
        };
      default:
        return {
          ...base,
          allowed: false,
          reasonCode: "unknown_status",
          reasons: ["unknown regulatory handoff status"],
          handoffId: handoff.envelope.id,
          handoffStatus: handoff.status,
          approvalState,
        };
    }
  }

  if (condition.requireApproval && approvalState !== "approved") {
    if (approvalState === "rejected") {
      return {
        ...base,
        allowed: false,
        reasonCode: "regulatory_approval_rejected",
        reasons: ["regulatory approval was rejected"],
        handoffId: handoff.envelope.id,
        handoffStatus: handoff.status,
        approvalState,
      };
    }
    if (approvalState === "expired") {
      return {
        ...base,
        allowed: false,
        reasonCode: "regulatory_approval_expired",
        reasons: ["regulatory approval has expired"],
        handoffId: handoff.envelope.id,
        handoffStatus: handoff.status,
        approvalState,
      };
    }
    if (handoff.envelope.certification.status === "passed") {
      return {
        ...base,
        allowed: false,
        reasonCode: "qa_pass_is_not_regulatory_approval",
        reasons: ["a QA certification pass is not regulatory approval"],
        handoffId: handoff.envelope.id,
        handoffStatus: handoff.status,
        approvalState,
      };
    }
    return {
      ...base,
      allowed: false,
      reasonCode: "regulatory_approval_missing",
      reasons: ["regulatory approval is required but not present"],
      handoffId: handoff.envelope.id,
      handoffStatus: handoff.status,
      approvalState,
    };
  }

  return {
    ...base,
    allowed: true,
    reasonCode: condition.requireAcknowledgement
      ? "acknowledged"
      : "acknowledgement_not_required",
    reasons: [
      condition.requireAcknowledgement
        ? "regulatory acknowledgement is present"
        : "regulatory acknowledgement is not a required execution condition",
    ],
    handoffId: handoff.envelope.id,
    handoffStatus: handoff.status,
    approvalState,
  };
}

/**
 * Build a redacted, reference-only summary of a handoff suitable for audit
 * events. The summary carries identifiers, statuses, and hashes only.
 */
export function buildHandoffAuditSummary(
  envelope: RegulatoryHandoffEnvelope,
): Record<string, unknown> {
  const summary = {
    handoffId: envelope.id,
    tenantId: envelope.tenantId,
    organizationId: envelope.organizationId,
    environmentId: envelope.environmentId,
    connectedSystemId: envelope.connectedSystemId,
    jurisdiction: envelope.jurisdiction,
    policyVersionId: envelope.policyVersionId,
    policyHash: envelope.policyHash,
    certificationId: envelope.certification.certificationId,
    certificationStatus: envelope.certification.status,
    artifactFingerprint: envelope.certification.artifactFingerprint,
    evidenceManifestHash: envelope.certification.evidenceManifestHash,
    evidence: envelope.evidence.map((reference) => ({
      evidenceId: reference.evidenceId,
      kind: reference.kind,
      ref: reference.ref,
      integrityHash: reference.integrityHash,
    })),
    handoffReason: redact(envelope.handoffReason),
    correlationId: envelope.correlationId,
    traceId: envelope.traceId,
    createdAt: envelope.createdAt,
  };
  if (containsSensitiveData(summary)) {
    throw new EvidenceError(
      "sensitive_data_detected",
      "handoff audit summary contains detectable sensitive material",
    );
  }
  return summary;
}

export interface OperationalAcknowledgementInput {
  id: string;
  handoff: RegulatoryHandoffEnvelope;
  actor: ActorReference;
  acknowledgedAt: string;
  correlationId: string;
  externalReference?: string;
}

/**
 * Build a REGIVANTA operational-monitoring acknowledgement for a handoff.
 *
 * An operational acknowledgement records that REGIVANTA's operational
 * monitoring observed the handoff. It is explicitly NOT regulatory approval
 * and can never satisfy a regulatory-approval requirement. This builder fails
 * closed when the actor is an AI identity or when the record is malformed.
 */
export function buildOperationalAcknowledgement(
  input: OperationalAcknowledgementInput,
): OperationalAcknowledgement {
  if (input.actor.actorType === "ai") {
    throw new EvidenceError(
      "operational_acknowledgement_ai_actor",
      "an AI identity may not record an operational acknowledgement",
    );
  }
  const acknowledgement: OperationalAcknowledgement = {
    contractVersion: "v1",
    id: input.id,
    handoffId: input.handoff.id,
    tenantId: input.handoff.tenantId,
    organizationId: input.handoff.organizationId,
    environmentId: input.handoff.environmentId,
    connectedSystemId: input.handoff.connectedSystemId,
    source: "regivanta_operational_monitoring",
    acknowledgedBy: input.actor,
    acknowledgedAt: input.acknowledgedAt,
    correlationId: input.correlationId,
    ...(input.externalReference !== undefined
      ? { externalReference: input.externalReference }
      : {}),
  };
  const parsed = OperationalAcknowledgementSchema.parse(acknowledgement);
  if (!isOperationalAcknowledgementWellFormed(parsed)) {
    throw new EvidenceError(
      "operational_acknowledgement_malformed",
      "operational acknowledgement failed well-formedness guard",
    );
  }
  return parsed;
}

/**
 * Assert that an operational acknowledgement is never treated as regulatory
 * approval. Fails closed if a caller attempts to use one to satisfy a
 * regulatory-approval requirement.
 */
export function assertOperationalAcknowledgementIsNotRegulatoryApproval(
  acknowledgement: OperationalAcknowledgement,
): void {
  if (canSatisfyRegulatoryApproval(acknowledgement)) {
    throw new EvidenceError(
      "operational_acknowledgement_is_not_regulatory_approval",
      "an operational acknowledgement is not regulatory approval",
    );
  }
}

/**
 * Report whether a record can satisfy a regulatory-approval requirement.
 * Only an explicit, approved, non-AI `RegulatoryApproval` can; an operational
 * acknowledgement never can. Exposed so callers do not re-implement the rule.
 */
export function canRecordSatisfyRegulatoryApproval(
  record: RegulatoryApproval | OperationalAcknowledgement,
): boolean {
  return canSatisfyRegulatoryApproval(record);
}

/**
 * The boundary is a compile-time constant as well as a runtime guard: an
 * operational acknowledgement is not regulatory approval.
 */
export const operationalAcknowledgementIsNotRegulatoryApproval =
  OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL;

/** Re-exported for callers that validate QA evidence references directly. */
export { assertReferenceOnlyEvidence };
