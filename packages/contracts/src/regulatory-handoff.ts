/**
 * FSTS AI Hub — REGIVANTA regulatory handoff contracts.
 *
 * These contracts define the minimum, reference-only envelope the AI Hub hands
 * to REGIVANTA for regulatory review and post-release assurance. The envelope
 * binds the handoff to tenant, system, environment, jurisdiction, policy
 * version, certification result, and correlation ID.
 *
 * Ownership: Full Stack Tech & Solutions LLC
 *
 * Important boundary note: a QA pass from QUALIVANTA is not regulatory
 * approval. Regulatory approval is a separate, explicit record issued by an
 * authorized external authority. The AI Hub never represents a QA pass as
 * regulatory approval, and an AI identity may never mark its own submission
 * approved.
 */

import { z } from "zod";
import { canonicalJson } from "./canonical.js";
import {
  CorrelationIdSchema,
  DataClassificationSchema,
  IdempotencyKeySchema,
  IdSchema,
  TimestampSchema,
} from "./primitives.js";
import {
  ActorReferenceSchema,
  CertificationStatusSchema,
  Sha256HashSchema,
} from "./qa-certification.js";

export const REGULATORY_HANDOFF_CONTRACT_VERSION = "v1" as const;

/** Jurisdiction code, e.g. "US", "US-CA", "GB", "EU". */
export const JurisdictionSchema = z
  .string()
  .regex(
    /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/,
    "must be an uppercase jurisdiction code (e.g. US, US-CA, GB)",
  );
export type Jurisdiction = z.infer<typeof JurisdictionSchema>;

/** Evidence kinds that may be referenced in a regulatory handoff. */
export const RegulatoryEvidenceKindSchema = z.enum([
  "certification_result",
  "test_evidence_manifest",
  "policy_reference",
  "control_mapping",
  "audit_export",
  "release_manifest",
  "other",
]);
export type RegulatoryEvidenceKind = z.infer<
  typeof RegulatoryEvidenceKindSchema
>;

/**
 * Minimum evidence kinds a handoff must reference. The handoff never copies
 * the evidence content; it carries references and integrity hashes only.
 */
export const MINIMUM_REGULATORY_EVIDENCE_KINDS = [
  "certification_result",
  "policy_reference",
] as const;

/**
 * A reference-only regulatory evidence pointer. No inline content, documents,
 * customer records, or regulated information are permitted.
 */
export const RegulatoryEvidenceReferenceSchema = z
  .object({
    evidenceId: IdSchema,
    kind: RegulatoryEvidenceKindSchema,
    ref: z.string().min(1).max(512),
    integrityHash: Sha256HashSchema,
    dataClassification: DataClassificationSchema,
    payloadMode: z.literal("reference_only"),
    recordedAt: TimestampSchema,
  })
  .strict();
export type RegulatoryEvidenceReference = z.infer<
  typeof RegulatoryEvidenceReferenceSchema
>;

/** The certification result binding carried by a handoff. */
export const HandoffCertificationBindingSchema = z
  .object({
    certificationId: IdSchema,
    status: CertificationStatusSchema,
    artifactFingerprint: Sha256HashSchema,
    evidenceManifestHash: Sha256HashSchema,
    issuedAt: TimestampSchema,
    expiresAt: TimestampSchema,
  })
  .strict();
export type HandoffCertificationBinding = z.infer<
  typeof HandoffCertificationBindingSchema
>;

/**
 * The regulatory handoff envelope.
 *
 * This is deliberately strict: unknown fields are rejected so that a caller
 * cannot smuggle raw regulated data, duplicate customer information, or a
 * fabricated regulatory approval into the envelope.
 */
export const RegulatoryHandoffEnvelopeSchema = z
  .object({
    contractVersion: z.literal(REGULATORY_HANDOFF_CONTRACT_VERSION),
    id: IdSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    jurisdiction: JurisdictionSchema,
    regulatoryFramework: z.string().min(1).max(128).optional(),
    policyVersionId: IdSchema,
    policyHash: Sha256HashSchema,
    certification: HandoffCertificationBindingSchema,
    evidence: z.array(RegulatoryEvidenceReferenceSchema).min(1).max(64),
    handoffReason: z.string().min(1).max(1024),
    requestedBy: ActorReferenceSchema,
    subjectAiIdentityId: IdSchema.optional(),
    correlationId: CorrelationIdSchema,
    traceId: z.string().min(8).max(128),
    idempotencyKey: IdempotencyKeySchema,
    createdAt: TimestampSchema,
  })
  .strict();
export type RegulatoryHandoffEnvelope = z.infer<
  typeof RegulatoryHandoffEnvelopeSchema
>;

/** Handoff lifecycle states. */
export const RegulatoryHandoffStatusSchema = z.enum([
  "draft",
  "submitted",
  "acknowledged",
  "rejected",
  "revision_requested",
  "submission_failed",
]);
export type RegulatoryHandoffStatus = z.infer<
  typeof RegulatoryHandoffStatusSchema
>;

/** Who performed a handoff status change. */
export const HandoffActorRoleSchema = z.enum([
  "ai_hub",
  "regivanta",
  "human_reviewer",
  "regulator",
]);
export type HandoffActorRole = z.infer<typeof HandoffActorRoleSchema>;

/**
 * A tamper-evident status history record. `recordHash` chains to the previous
 * record so that removal, reordering, or editing of history is detectable.
 */
export const RegulatoryHandoffStatusRecordSchema = z
  .object({
    contractVersion: z.literal(REGULATORY_HANDOFF_CONTRACT_VERSION),
    id: IdSchema,
    handoffId: IdSchema,
    fromStatus: RegulatoryHandoffStatusSchema.nullable(),
    toStatus: RegulatoryHandoffStatusSchema,
    actor: ActorReferenceSchema,
    actorRole: HandoffActorRoleSchema,
    reason: z.string().min(1).max(2048).optional(),
    externalReference: z.string().min(1).max(256).optional(),
    correlationId: CorrelationIdSchema,
    occurredAt: TimestampSchema,
    previousRecordHash: z.union([z.literal("GENESIS"), Sha256HashSchema]),
    recordHash: Sha256HashSchema,
  })
  .strict();
export type RegulatoryHandoffStatusRecord = z.infer<
  typeof RegulatoryHandoffStatusRecordSchema
>;

/**
 * Provenance attached to a REGIVANTA receipt. Only REGIVANTA may sign a
 * receipt, and the signing actor may never be an AI identity. The AI Hub
 * verifies this provenance before recording any external handoff status.
 */
export const RegivantaReceiptProvenanceSchema = z
  .object({
    system: z.literal("regivanta"),
    signerKeyId: IdSchema,
    signature: z.string().min(1).max(2048),
    actor: ActorReferenceSchema,
  })
  .strict();
export type RegivantaReceiptProvenance = z.infer<
  typeof RegivantaReceiptProvenanceSchema
>;

/** Receipt returned by REGIVANTA for a submitted handoff. */
export const RegulatoryHandoffReceiptSchema = z
  .object({
    contractVersion: z.literal(REGULATORY_HANDOFF_CONTRACT_VERSION),
    handoffId: IdSchema,
    status: z.enum([
      "received",
      "acknowledged",
      "rejected",
      "revision_requested",
      "submission_failed",
    ]),
    externalReference: z.string().min(1).max(256).optional(),
    reason: z.string().min(1).max(2048).optional(),
    correlationId: CorrelationIdSchema,
    receivedAt: TimestampSchema,
    provenance: RegivantaReceiptProvenanceSchema,
  })
  .strict();
export type RegulatoryHandoffReceipt = z.infer<
  typeof RegulatoryHandoffReceiptSchema
>;

/**
 * Compute the deterministic bytes REGIVANTA signs for a receipt. The payload is
 * the canonical JSON of the receipt with `provenance.signature` removed, so any
 * change to the handoff, status, correlation id, external reference, or signer
 * key id invalidates the signature.
 */
export function regivantaReceiptSigningPayload(
  receipt: RegulatoryHandoffReceipt,
): string {
  const { provenance, ...rest } = receipt;
  const { signature: _signature, ...provenanceWithoutSignature } = provenance;
  return canonicalJson({ ...rest, provenance: provenanceWithoutSignature });
}

/** Guard: the receipt provenance claims REGIVANTA and a non-AI actor. */
export function isRegivantaReceiptProvenanceWellFormed(
  provenance: RegivantaReceiptProvenance,
): boolean {
  return (
    provenance.system === "regivanta" &&
    provenance.actor.actorType !== "ai" &&
    provenance.signerKeyId.trim().length > 0 &&
    provenance.signature.trim().length > 0
  );
}

/** Guard: the receipt signer key id is a member of the trusted signer set. */
export function isRegivantaReceiptSignerTrusted(
  provenance: Pick<RegivantaReceiptProvenance, "signerKeyId">,
  trustedSignerKeyIds: readonly string[],
): boolean {
  return (
    trustedSignerKeyIds.length > 0 &&
    trustedSignerKeyIds.includes(provenance.signerKeyId)
  );
}

/**
 * An explicit regulatory approval record. Only an authorized external
 * authority (regulator or human reviewer) may issue one. A QA certification
 * pass is never a substitute for this record.
 */
export const RegulatoryApprovalSchema = z
  .object({
    contractVersion: z.literal(REGULATORY_HANDOFF_CONTRACT_VERSION),
    id: IdSchema,
    handoffId: IdSchema,
    tenantId: IdSchema,
    connectedSystemId: IdSchema,
    jurisdiction: JurisdictionSchema,
    approvalStatus: z.enum(["approved", "rejected"]),
    approvingAuthority: z.string().min(1).max(128),
    approvalReference: z.string().min(1).max(256),
    actor: ActorReferenceSchema,
    approvedAt: TimestampSchema,
    expiresAt: TimestampSchema.optional(),
    correlationId: CorrelationIdSchema,
  })
  .strict();
export type RegulatoryApproval = z.infer<typeof RegulatoryApprovalSchema>;

/** Derived regulatory approval state. Never inferred from QA status. */
export const RegulatoryApprovalStateSchema = z.enum([
  "not_requested",
  "pending",
  "approved",
  "rejected",
  "expired",
]);
export type RegulatoryApprovalState = z.infer<
  typeof RegulatoryApprovalStateSchema
>;

/**
 * An execution condition that makes regulatory acknowledgement (and optionally
 * explicit regulatory approval) a prerequisite for execution.
 */
export const RegulatoryExecutionConditionSchema = z
  .object({
    contractVersion: z.literal(REGULATORY_HANDOFF_CONTRACT_VERSION),
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    jurisdiction: JurisdictionSchema,
    handoffId: IdSchema,
    requireAcknowledgement: z.boolean(),
    requireApproval: z.boolean().default(false),
    correlationId: CorrelationIdSchema,
    evaluatedAt: TimestampSchema,
  })
  .strict();
export type RegulatoryExecutionCondition = z.infer<
  typeof RegulatoryExecutionConditionSchema
>;

/** Reason codes produced by the regulatory execution gate. */
export const RegulatoryExecutionReasonCodeSchema = z.enum([
  "acknowledgement_not_required",
  "acknowledged",
  "handoff_missing",
  "handoff_scope_mismatch",
  "awaiting_acknowledgement",
  "regulatory_rejected",
  "revision_requested",
  "submission_failed",
  "audit_chain_invalid",
  "regulatory_approval_missing",
  "regulatory_approval_rejected",
  "regulatory_approval_expired",
  "qa_pass_is_not_regulatory_approval",
  "unknown_status",
]);
export type RegulatoryExecutionReasonCode = z.infer<
  typeof RegulatoryExecutionReasonCodeSchema
>;

/** The regulatory execution gate decision. */
export const RegulatoryExecutionDecisionSchema = z
  .object({
    contractVersion: z.literal(REGULATORY_HANDOFF_CONTRACT_VERSION),
    allowed: z.boolean(),
    reasonCode: RegulatoryExecutionReasonCodeSchema,
    reasons: z.array(z.string().min(1).max(512)).max(64),
    handoffId: IdSchema.optional(),
    handoffStatus: RegulatoryHandoffStatusSchema.optional(),
    approvalState: RegulatoryApprovalStateSchema,
    evaluatedAt: TimestampSchema,
    correlationId: CorrelationIdSchema,
  })
  .strict();
export type RegulatoryExecutionDecision = z.infer<
  typeof RegulatoryExecutionDecisionSchema
>;

/** Guard: valid handoff status transitions. */
export function isValidHandoffStatusTransition(
  from: RegulatoryHandoffStatus,
  to: RegulatoryHandoffStatus,
): boolean {
  if (from === to) return false;
  switch (from) {
    case "draft":
      return to === "submitted" || to === "submission_failed";
    case "submitted":
      return (
        to === "acknowledged" ||
        to === "rejected" ||
        to === "revision_requested" ||
        to === "submission_failed"
      );
    case "revision_requested":
      return to === "submitted";
    case "submission_failed":
      return to === "submitted";
    case "acknowledged":
      return false;
    case "rejected":
      return false;
  }
}

/**
 * Guard: an AI identity may never approve its own regulatory submission.
 * Self-approval is any approval where the actor is an AI, or where the actor
 * is the subject AI identity of the handoff.
 */
export function isRegulatorySelfApproval(
  actor: { actorType: string; actorIdentityId: string },
  subjectAiIdentityId?: string,
): boolean {
  if (actor.actorType === "ai") return true;
  if (
    subjectAiIdentityId !== undefined &&
    actor.actorIdentityId === subjectAiIdentityId
  ) {
    return true;
  }
  return false;
}

/** Guard: the handoff must match the exact tenant/system/environment/jurisdiction. */
export function isHandoffScopeMatch(
  envelope: Pick<
    RegulatoryHandoffEnvelope,
    "tenantId" | "connectedSystemId" | "environmentId" | "jurisdiction"
  >,
  expected: {
    tenantId: string;
    connectedSystemId: string;
    environmentId: string;
    jurisdiction: string;
  },
): boolean {
  return (
    envelope.tenantId === expected.tenantId &&
    envelope.connectedSystemId === expected.connectedSystemId &&
    envelope.environmentId === expected.environmentId &&
    envelope.jurisdiction === expected.jurisdiction
  );
}

/**
 * Guard: a QA pass is not regulatory approval.
 *
 * Returns true only when an explicit, non-AI regulatory approval record is
 * present and marked approved. A passed QA certification never satisfies this
 * guard by itself.
 */
export function isRegulatoryApprovalPresent(
  approval: RegulatoryApproval | undefined,
): boolean {
  if (approval === undefined) return false;
  if (approval.approvalStatus !== "approved") return false;
  if (approval.actor.actorType === "ai") return false;
  return true;
}

/** Guard: regulatory approval expiry. */
export function isRegulatoryApprovalExpired(
  approval: RegulatoryApproval,
  now: Date = new Date(),
): boolean {
  if (approval.expiresAt === undefined) return false;
  return new Date(approval.expiresAt).getTime() <= now.getTime();
}

/** Guard: supported handoff contract version. */
export function isSupportedRegulatoryHandoffContractVersion(
  version: string,
): boolean {
  return version === REGULATORY_HANDOFF_CONTRACT_VERSION;
}
