/**
 * FSTS AI Hub — Evidence primitives for QA certification and regulatory handoff.
 *
 * Evidence crosses system boundaries as a reference plus an integrity hash.
 * This package provides deterministic canonical hashing, evidence-manifest
 * hashing, reference-only enforcement, and tamper-evident audit chains.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { createHash } from "node:crypto";
import {
  AuditEventSchema,
  canonicalJson,
  type AuditEvent,
  type EvidenceReference,
  type QaRegulatoryAuditEvent,
  type QaRegulatoryAuditEventType,
} from "@fsts/contracts";
import { containsSensitiveData, redact } from "@fsts/redaction";

export class EvidenceError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "EvidenceError";
    this.code = code;
  }
}

/**
 * Deterministic JSON serialization with sorted object keys.
 *
 * Delegates to the shared `canonicalJson` from `@fsts/contracts` (the same
 * serializer used by the Hub integration boundary) so that QA/regulatory
 * evidence hashes and integration hashes are byte-compatible for the same
 * logical value. Kept as an alias for callers that predate the shared module.
 */
export function canonicalize(value: unknown): string {
  return canonicalJson(value);
}

/** Lowercase SHA-256 hex digest of a string or byte array. */
export function sha256Hex(input: string | Uint8Array): string {
  return createHash("sha256").update(input).digest("hex");
}

/** SHA-256 over the canonical serialization of a value. */
export function hashCanonical(value: unknown): string {
  return sha256Hex(canonicalize(value));
}

/**
 * Compute the manifest hash for an evidence set. Evidence order is
 * normalized by `evidenceId` so that reordering cannot change the hash.
 */
export function computeEvidenceManifestHash(
  evidence: EvidenceReference[],
): string {
  const normalized = [...evidence]
    .sort((left, right) => left.evidenceId.localeCompare(right.evidenceId))
    .map((reference) => ({
      evidenceId: reference.evidenceId,
      kind: reference.kind,
      ref: reference.ref,
      integrityHash: reference.integrityHash,
      dataClassification: reference.dataClassification,
      payloadMode: reference.payloadMode,
      recordedAt: reference.recordedAt,
    }));
  return hashCanonical(normalized);
}

const EVIDENCE_REFERENCE_KEYS = new Set([
  "evidenceId",
  "kind",
  "ref",
  "integrityHash",
  "dataClassification",
  "payloadMode",
  "recordedAt",
]);

/**
 * Fail closed when an evidence reference is not reference-only, carries
 * unexpected inline fields, or contains detectable sensitive material.
 */
export function assertReferenceOnlyEvidence(
  reference: EvidenceReference,
): void {
  if (reference.payloadMode !== "reference_only") {
    throw new EvidenceError(
      "evidence_inline_data_prohibited",
      "evidence must be reference-only",
    );
  }
  for (const key of Object.keys(
    reference as unknown as Record<string, unknown>,
  )) {
    if (!EVIDENCE_REFERENCE_KEYS.has(key)) {
      throw new EvidenceError(
        "evidence_inline_data_prohibited",
        `evidence reference contains a prohibited inline field: ${key}`,
      );
    }
  }
  if (containsSensitiveData(reference)) {
    throw new EvidenceError(
      "sensitive_data_detected",
      "evidence reference contains detectable sensitive material",
    );
  }
}

/**
 * Verify that referenced evidence content matches the recorded integrity hash.
 * The content itself never crosses the boundary; this check is used by the
 * owning system or during a controlled verification step.
 */
export function verifyEvidenceContent(
  reference: Pick<EvidenceReference, "integrityHash">,
  content: string | Uint8Array,
): boolean {
  return sha256Hex(content) === reference.integrityHash;
}

/**
 * Returns true when any string VALUE in a value contains detectable sensitive
 * material. Unlike `containsSensitiveData`, this ignores object key names, so
 * a redacted payload whose sensitive keys now hold `[REDACTED]` is accepted.
 */
function containsSensitiveValue(value: unknown): boolean {
  if (typeof value === "string") return containsSensitiveData(value);
  if (Array.isArray(value)) return value.some(containsSensitiveValue);
  if (value && typeof value === "object") {
    return Object.values(value as Record<string, unknown>).some(
      containsSensitiveValue,
    );
  }
  return false;
}

export interface QaRegulatoryAuditEventInput {
  id: string;
  eventType: QaRegulatoryAuditEventType;
  tenantId: string;
  organizationId: string;
  environmentId: string;
  connectedSystemId: string;
  actor: QaRegulatoryAuditEvent["actor"];
  correlationId: string;
  traceId: string;
  dataClassification: QaRegulatoryAuditEvent["dataClassification"];
  evidenceRefs?: EvidenceReference[];
  payload?: Record<string, unknown>;
  occurredAt?: string;
}

/**
 * Build a redacted, reference-only, tamper-evident QA/regulatory audit event.
 * Throws when sensitive material survives redaction or evidence is not
 * reference-only.
 */
export function buildQaRegulatoryAuditEvent(
  input: QaRegulatoryAuditEventInput,
  previousEventHash: string,
): QaRegulatoryAuditEvent {
  const evidenceRefs = input.evidenceRefs ?? [];
  for (const reference of evidenceRefs) {
    assertReferenceOnlyEvidence(reference);
  }

  const redactedPayload = input.payload
    ? (redact(input.payload) as Record<string, unknown>)
    : {};
  if (containsSensitiveValue(redactedPayload)) {
    throw new EvidenceError(
      "sensitive_data_detected",
      "audit payload still contains detectable sensitive material after redaction",
    );
  }

  const base = {
    contractVersion: "v1" as const,
    id: input.id,
    eventType: input.eventType,
    tenantId: input.tenantId,
    organizationId: input.organizationId,
    environmentId: input.environmentId,
    connectedSystemId: input.connectedSystemId,
    actor: input.actor,
    correlationId: input.correlationId,
    traceId: input.traceId,
    dataClassification: input.dataClassification,
    evidenceRefs,
    payload: redactedPayload,
    payloadMode: "reference_only" as const,
    occurredAt: input.occurredAt ?? new Date().toISOString(),
    previousEventHash,
  };

  return {
    ...base,
    integrityHash: hashCanonical(base),
  };
}

/**
 * Verify a QA/regulatory audit chain. Returns the index of the first invalid
 * event, or -1 when the chain is intact.
 */
export function verifyQaRegulatoryAuditChain(
  events: QaRegulatoryAuditEvent[],
): number {
  let previousHash = "GENESIS";
  for (let index = 0; index < events.length; index++) {
    const event = events[index]!;
    if (event.previousEventHash !== previousHash) return index;
    const { integrityHash, ...rest } = event;
    const expected = hashCanonical(rest);
    if (expected !== integrityHash) return index;
    previousHash = integrityHash;
  }
  return -1;
}

/**
 * Map a QA/regulatory audit event onto the shared normalized `AuditEvent`
 * contract from `@fsts/contracts` where the two are compatible.
 *
 * The shared audit contract is the common envelope consumed by the Hub's audit
 * pipeline. QA/regulatory events carry a few additional reference-only fields
 * (eventType, payloadMode, evidenceRefs); those are folded into the shared
 * payload so the event validates against `AuditEventSchema` without losing the
 * QA/regulatory classification. The mapping is deterministic and does not
 * mutate the source event.
 */
export function toSharedAuditEvent(event: QaRegulatoryAuditEvent): AuditEvent {
  return AuditEventSchema.parse({
    contractVersion: event.contractVersion,
    id: event.id,
    type: "security_event",
    tenantId: event.tenantId,
    organizationId: event.organizationId,
    environmentId: event.environmentId,
    connectedSystemId: event.connectedSystemId,
    actorIdentityId: event.actor.actorIdentityId,
    correlationId: event.correlationId,
    traceId: event.traceId,
    dataClassification: event.dataClassification,
    payload: {
      eventType: event.eventType,
      payloadMode: event.payloadMode,
      payload: event.payload,
      evidenceRefs: event.evidenceRefs,
    },
    integrityHash: event.integrityHash,
    retentionClass: "long",
    occurredAt: event.occurredAt,
  });
}
