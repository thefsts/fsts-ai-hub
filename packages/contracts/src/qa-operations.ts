/**
 * FSTS AI Hub — QA and operations ownership contracts (Phase 2 P0).
 *
 * These contracts record the ownership boundary between the AI Hub, QUALIVANTA,
 * and REGIVANTA, plus the two AI Hub-side surfaces that cross that boundary:
 *
 * - QUALIVANTA owns QA evidence, release assurance, and GOLD.
 * - REGIVANTA owns operational monitoring and may request authorized QUALIVANTA
 *   retesting.
 * - An operational acknowledgement is NOT regulatory approval.
 * - The regulatory handoff contract is frozen at v1 until Bridge V1 is
 *   reconciled (see `BRIDGE_V1_RECONCILIATION_BLOCKER`).
 *
 * All wire formats here are AI Hub-side contracts. The counterpart contracts
 * (QUALIVANTA, REGIVANTA, Bridge V1) are unverified/unavailable and must not be
 * assumed to match until access is granted.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";
import {
  CorrelationIdSchema,
  IdempotencyKeySchema,
  IdSchema,
  TimestampSchema,
} from "./primitives.js";
import {
  ActorReferenceSchema,
  GovernedArtifactSchema,
  areArtifactsEquivalent,
  type GovernedArtifact,
} from "./qa-certification.js";
import type { RegulatoryApproval } from "./regulatory-handoff.js";

export const QA_OPERATIONS_CONTRACT_VERSION = "v1" as const;

/**
 * Capabilities owned by QUALIVANTA. The AI Hub never claims to own, compute, or
 * grant these; it only consumes QUALIVANTA decisions.
 */
export const QUALIVANTA_OWNED_CAPABILITIES = [
  "qa_evidence",
  "release_assurance",
  "gold",
] as const;
export type QualivantaOwnedCapability =
  (typeof QUALIVANTA_OWNED_CAPABILITIES)[number];

/** Capabilities owned by REGIVANTA. */
export const REGIVANTA_OWNED_CAPABILITIES = ["operational_monitoring"] as const;
export type RegivantaOwnedCapability =
  (typeof REGIVANTA_OWNED_CAPABILITIES)[number];

/**
 * Capabilities REGIVANTA may request from QUALIVANTA (through the AI Hub) but
 * never owns or performs itself.
 */
export const REGIVANTA_REQUESTABLE_CAPABILITIES = [
  "authorized_qualivanta_retesting",
] as const;
export type RegivantaRequestableCapability =
  (typeof REGIVANTA_REQUESTABLE_CAPABILITIES)[number];

/**
 * Recorded blocker for the Bridge V1 reconciliation.
 *
 * Bridge V1 is the counterpart contract the regulatory handoff must be
 * reconciled against before any handoff change. It is not present in this
 * repository and cannot be read with scoped access, so the handoff contract is
 * frozen at v1 and no handoff field or state change is made.
 */
export const BRIDGE_V1_RECONCILIATION_BLOCKER = {
  code: "bridge_v1_unavailable",
  status: "unreconciled",
  reason:
    "Bridge V1 counterpart contract is unavailable: no Bridge V1 document or contract exists in thefsts/fsts-ai-hub and the Bridge V1 repository is not resolvable with scoped read-only access. The regulatory handoff contract is frozen at v1 until Bridge V1 is reconciled.",
} as const;

/**
 * The regulatory handoff contract version is frozen at v1 while Bridge V1 is
 * unreconciled. No handoff field or state change may be made until the
 * versioned Bridge V1 contract and producer-owned fixtures have been received
 * and compared against the PR #9 handoff surface.
 */
export const REGULATORY_HANDOFF_FROZEN_VERSION = "v1" as const;

/**
 * Artifacts requested from the QUALIVANTA and REGIVANTA owners so the Bridge V1
 * comparison can be completed. Until every item is received, the handoff stays
 * frozen at v1 and no counterpart contract is invented.
 */
export const BRIDGE_V1_REQUESTED_ARTIFACTS = [
  "versioned Bridge V1 producer contract (version identifier and change history)",
  "supported operations and operation identifiers",
  "handoff envelope field semantics and required/optional fields",
  "handoff status states and allowed transitions",
  "receipt shape, provenance, signing payload, and trusted signer keys",
  "regulatory approval semantics and expiry rules",
  "identity and scope requirements (tenant/organization/environment/system/jurisdiction)",
  "version negotiation rules (supported versions and failure behavior)",
  "failure mapping (producer failure codes to AI Hub denials)",
  "producer-owned fixtures (valid, invalid, and boundary cases)",
] as const;

/** Error raised when an ownership boundary is violated. */
export class QaOperationsOwnershipError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "QaOperationsOwnershipError";
    this.code = code;
  }
}

/** Guard: the regulatory handoff is frozen at v1 while Bridge V1 is unreconciled. */
export function isRegulatoryHandoffFrozenAtV1(version: string): boolean {
  return version === REGULATORY_HANDOFF_FROZEN_VERSION;
}

/**
 * Fail closed if a caller tries to advance the regulatory handoff contract
 * version past v1 while Bridge V1 is unreconciled.
 */
export function assertRegulatoryHandoffFrozenAtV1(version: string): void {
  if (!isRegulatoryHandoffFrozenAtV1(version)) {
    throw new QaOperationsOwnershipError(
      "regulatory_handoff_frozen_at_v1",
      `The regulatory handoff contract is frozen at v1 until Bridge V1 is reconciled; refusing version "${version}"`,
    );
  }
}

/**
 * GOLD is a QUALIVANTA-owned release-assurance designation. The AI Hub must
 * never grant or assert GOLD itself; only a QUALIVANTA decision may carry it.
 */
export const GoldDesignationSourceSchema = z.literal("qualivanta");
export type GoldDesignationSource = z.infer<typeof GoldDesignationSourceSchema>;

/** Guard: only QUALIVANTA may be the source of a GOLD designation. */
export function isGoldDesignationOwnedByQualivanta(source: string): boolean {
  return source === "qualivanta";
}

/** Fail closed when a non-QUALIVANTA source tries to assert GOLD. */
export function assertGoldDesignationOwnedByQualivanta(source: string): void {
  if (!isGoldDesignationOwnedByQualivanta(source)) {
    throw new QaOperationsOwnershipError(
      "gold_designation_not_qualivanta_owned",
      `GOLD is owned by QUALIVANTA; source "${source}" cannot assert it`,
    );
  }
}

/** Explicit authorization for a REGIVANTA-requested QUALIVANTA retest. */
export const RetestAuthorizationSchema = z
  .object({
    authorizedBy: ActorReferenceSchema,
    authorizationReference: z.string().min(1).max(256),
    scope: z.literal("qualivanta_retest"),
    authorizedAt: TimestampSchema,
  })
  .strict();
export type RetestAuthorization = z.infer<typeof RetestAuthorizationSchema>;

/**
 * A REGIVANTA request for authorized QUALIVANTA retesting. REGIVANTA may
 * request retesting; QUALIVANTA owns and performs the retest. The request is
 * bound to the exact tenant/system/environment and the exact governed artifact
 * (commit SHA + versions), and requires explicit non-AI authorization.
 */
export const QualivantaRetestRequestSchema = z
  .object({
    contractVersion: z.literal(QA_OPERATIONS_CONTRACT_VERSION),
    id: IdSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    requestingSystem: z.literal("regivanta"),
    requestedBy: ActorReferenceSchema,
    authorization: RetestAuthorizationSchema,
    targetCertificationId: IdSchema,
    artifact: GovernedArtifactSchema,
    reason: z.string().min(1).max(1024),
    correlationId: CorrelationIdSchema,
    traceId: z.string().min(8).max(128),
    idempotencyKey: IdempotencyKeySchema,
    requestedAt: TimestampSchema,
  })
  .strict();
export type QualivantaRetestRequest = z.infer<
  typeof QualivantaRetestRequestSchema
>;

/** Reason codes produced when evaluating a QUALIVANTA retest request. */
export const RetestRequestReasonCodeSchema = z.enum([
  "retest_request_authorized",
  "retest_requester_untrusted",
  "retest_authorization_missing",
  "retest_authorization_untrusted",
  "retest_self_authorized",
  "retest_scope_mismatch",
  "retest_artifact_mismatch",
]);
export type RetestRequestReasonCode = z.infer<
  typeof RetestRequestReasonCodeSchema
>;

export interface RetestRequestEvaluation {
  ok: boolean;
  reasonCodes: RetestRequestReasonCode[];
}

/** Guard: only a non-AI REGIVANTA actor may request a retest. */
export function isRetestRequesterTrusted(
  request: Pick<QualivantaRetestRequest, "requestingSystem" | "requestedBy">,
): boolean {
  return (
    request.requestingSystem === "regivanta" &&
    request.requestedBy.actorType !== "ai" &&
    request.requestedBy.actorIdentityId.trim().length > 0
  );
}

/** Guard: an explicit, non-AI, non-empty retest authorization is present. */
export function isRetestAuthorizationPresent(
  request: Pick<QualivantaRetestRequest, "authorization">,
): boolean {
  const { authorization } = request;
  return (
    authorization.scope === "qualivanta_retest" &&
    authorization.authorizationReference.trim().length > 0 &&
    authorization.authorizedBy.actorType !== "ai" &&
    authorization.authorizedBy.actorIdentityId.trim().length > 0
  );
}

/** Guard: the requester may not authorize its own retest request. */
export function isRetestRequestSelfAuthorized(
  request: Pick<QualivantaRetestRequest, "requestedBy" | "authorization">,
): boolean {
  return (
    request.requestedBy.actorIdentityId ===
    request.authorization.authorizedBy.actorIdentityId
  );
}

/**
 * Evaluate a QUALIVANTA retest request against the expected scope and exact
 * governed artifact. Fails closed on an untrusted requester, missing or
 * untrusted authorization, self-authorization, or a scope/artifact mismatch.
 */
export function evaluateQualivantaRetestRequest(
  request: QualivantaRetestRequest,
  expected: {
    tenantId: string;
    organizationId: string;
    environmentId: string;
    connectedSystemId: string;
    artifact: GovernedArtifact;
  },
): RetestRequestEvaluation {
  const reasonCodes: RetestRequestReasonCode[] = [];
  if (!isRetestRequesterTrusted(request)) {
    reasonCodes.push("retest_requester_untrusted");
  }
  if (!isRetestAuthorizationPresent(request)) {
    reasonCodes.push("retest_authorization_missing");
  }
  if (isRetestRequestSelfAuthorized(request)) {
    reasonCodes.push("retest_self_authorized");
  }
  if (request.authorization.authorizedBy.actorType === "ai") {
    reasonCodes.push("retest_authorization_untrusted");
  }
  const scopeMatches =
    request.tenantId === expected.tenantId &&
    request.organizationId === expected.organizationId &&
    request.environmentId === expected.environmentId &&
    request.connectedSystemId === expected.connectedSystemId;
  if (!scopeMatches) {
    reasonCodes.push("retest_scope_mismatch");
  }
  if (!areArtifactsEquivalent(request.artifact, expected.artifact)) {
    reasonCodes.push("retest_artifact_mismatch");
  }
  return { ok: reasonCodes.length === 0, reasonCodes };
}

/**
 * An operational acknowledgement from REGIVANTA operational monitoring. This
 * record is explicitly NOT regulatory approval and can never satisfy a
 * regulatory-approval requirement.
 */
export const OperationalAcknowledgementSchema = z
  .object({
    contractVersion: z.literal(QA_OPERATIONS_CONTRACT_VERSION),
    id: IdSchema,
    handoffId: IdSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    source: z.literal("regivanta_operational_monitoring"),
    acknowledgedBy: ActorReferenceSchema,
    acknowledgedAt: TimestampSchema,
    correlationId: CorrelationIdSchema,
    externalReference: z.string().min(1).max(256).optional(),
  })
  .strict();
export type OperationalAcknowledgement = z.infer<
  typeof OperationalAcknowledgementSchema
>;

/** Explicit, type-level statement of the boundary. */
export const OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL =
  true as const;

/** Guard: an operational acknowledgement is well-formed and non-AI. */
export function isOperationalAcknowledgementWellFormed(
  acknowledgement: OperationalAcknowledgement,
): boolean {
  return (
    acknowledgement.source === "regivanta_operational_monitoring" &&
    acknowledgement.acknowledgedBy.actorType !== "ai" &&
    acknowledgement.id.trim().length > 0
  );
}

/** Structural guard: does this value look like an operational acknowledgement? */
export function isOperationalAcknowledgement(
  value: unknown,
): value is OperationalAcknowledgement {
  return OperationalAcknowledgementSchema.safeParse(value).success;
}

/**
 * Guard: only an explicit, approved, non-AI `RegulatoryApproval` record can
 * satisfy a regulatory-approval requirement. An operational acknowledgement
 * from REGIVANTA operational monitoring never can.
 */
export function canSatisfyRegulatoryApproval(
  record: RegulatoryApproval | OperationalAcknowledgement,
): boolean {
  if (!("approvalStatus" in record)) return false;
  return (
    record.approvalStatus === "approved" && record.actor.actorType !== "ai"
  );
}
