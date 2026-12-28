/**
 * FSTS AI Hub — QA certification and regulatory handoff audit events.
 *
 * These events record certification, release-gate, handoff, and regulatory
 * decision activity. They carry references and integrity hashes only; raw test
 * data, customer information, and regulated content must never be placed in an
 * audit event.
 *
 * Ownership: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";
import {
  CorrelationIdSchema,
  DataClassificationSchema,
  IdSchema,
  TimestampSchema,
} from "./primitives.js";
import {
  ActorReferenceSchema,
  EvidenceReferenceSchema,
  Sha256HashSchema,
} from "./qa-certification.js";

export const QA_REGULATORY_AUDIT_CONTRACT_VERSION = "v1" as const;

/** Audit event types owned by the QA certification and regulatory boundary. */
export const QA_REGULATORY_AUDIT_EVENT_TYPES = [
  "qa_certification_requested",
  "qa_certification_issued",
  "qa_certification_failed",
  "qa_certification_expired",
  "qa_certification_revoked",
  "qa_certification_superseded",
  "qa_recertification_triggered",
  "release_gate_evaluated",
  "regulatory_handoff_created",
  "regulatory_handoff_submitted",
  "regulatory_handoff_acknowledged",
  "regulatory_handoff_rejected",
  "regulatory_handoff_revision_requested",
  "regulatory_handoff_submission_failed",
  "regulatory_approval_recorded",
  "regulatory_execution_gate_evaluated",
] as const;

export const QaRegulatoryAuditEventTypeSchema = z.enum(
  QA_REGULATORY_AUDIT_EVENT_TYPES,
);
export type QaRegulatoryAuditEventType = z.infer<
  typeof QaRegulatoryAuditEventTypeSchema
>;

/**
 * A tamper-evident QA/regulatory audit event.
 *
 * `payload` is a redacted, structured summary (identifiers, statuses, reason
 * codes). `evidenceRefs` are reference-only pointers. `integrityHash` chains to
 * `previousEventHash` so that tampering or removal is detectable.
 */
export const QaRegulatoryAuditEventSchema = z
  .object({
    contractVersion: z.literal(QA_REGULATORY_AUDIT_CONTRACT_VERSION),
    id: IdSchema,
    eventType: QaRegulatoryAuditEventTypeSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    actor: ActorReferenceSchema,
    correlationId: CorrelationIdSchema,
    traceId: z.string().min(8).max(128),
    dataClassification: DataClassificationSchema,
    evidenceRefs: z.array(EvidenceReferenceSchema).max(64),
    payload: z.record(z.string(), z.unknown()),
    payloadMode: z.literal("reference_only"),
    occurredAt: TimestampSchema,
    previousEventHash: z.union([z.literal("GENESIS"), Sha256HashSchema]),
    integrityHash: Sha256HashSchema,
  })
  .strict();
export type QaRegulatoryAuditEvent = z.infer<
  typeof QaRegulatoryAuditEventSchema
>;

/** Guard: supported QA/regulatory audit contract version. */
export function isSupportedQaRegulatoryAuditContractVersion(
  version: string,
): boolean {
  return version === QA_REGULATORY_AUDIT_CONTRACT_VERSION;
}
