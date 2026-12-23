/**
 * FSTS AI Hub — QA Certification Service.
 *
 * Verifies QUALIVANTA certification results, evaluates release gates, enforces
 * ownership and expiry rules, and supports regression-triggered recertification.
 *
 * Fail-closed rules:
 * - A governed configuration that requires certification is denied unless a
 *   current, passed certification exists for the exact artifact and scope.
 * - Missing, pending, failed, expired, revoked, or superseded certifications
 *   are rejected.
 * - Artifact, tenant, organization, environment, or system mismatches are
 *   rejected.
 * - Evidence integrity mismatches, inline evidence, self-certification, and
 *   untrusted issuers are rejected.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  CertificationRequestSchema,
  CertificationResultSchema,
  CertificationStatusRecordSchema,
  MAX_CERTIFICATION_VALIDITY_DAYS,
  QA_OPERATIONS_CONTRACT_VERSION,
  QualivantaRetestRequestSchema,
  areArtifactsEquivalent,
  certificationSigningPayload,
  evaluateQualivantaRetestRequest as evaluateRetestRequestContract,
  isCertificationExpired,
  isCertificationIssuerTrusted,
  isCertificationRevoked,
  isCertificationScopeMatch,
  isCertificationSignerTrusted,
  isCertificationStatusPassed,
  isCertificationSuperseded,
  isSelfCertification,
  isValidCertificationStatusTransition,
  type CertificationReasonCode,
  type CertificationRequest,
  type CertificationResult,
  type CertificationStatus,
  type CertificationStatusRecord,
  type EvidenceKind,
  type EvidenceReference,
  type ActorReference,
  type GovernedArtifact,
  type QualivantaRetestRequest,
  type ReleaseGateDecision,
  type ReleaseGateRequirement,
  type RetestAuthorization,
  type RetestRequestEvaluation,
} from "@fsts/contracts";
import {
  EvidenceError,
  assertReferenceOnlyEvidence,
  computeEvidenceManifestHash,
  hashCanonical,
} from "@fsts/evidence";

export { EvidenceError };

const MS_PER_SECOND = 1000;
const MS_PER_DAY = 86_400_000;

/** SHA-256 fingerprint of the exact governed artifact. */
export function computeArtifactFingerprint(artifact: GovernedArtifact): string {
  return hashCanonical(artifact);
}

/** Parse and validate a certification request. Fails closed on any violation. */
export function parseCertificationRequest(
  input: unknown,
): CertificationRequest {
  const parsed = CertificationRequestSchema.safeParse(input);
  if (!parsed.success) {
    throw new EvidenceError(
      "invalid_certification_request",
      "certification request failed contract validation",
    );
  }
  return parsed.data;
}

/** Parse and validate a certification result. Fails closed on any violation. */
export function parseCertificationResult(input: unknown): CertificationResult {
  const parsed = CertificationResultSchema.safeParse(input);
  if (!parsed.success) {
    throw new EvidenceError(
      "invalid_certification_result",
      "certification result failed contract validation",
    );
  }
  return parsed.data;
}

/**
 * Injected signature verifier. The service never holds private keys; the
 * deployment supplies a verifier bound to the trusted QUALIVANTA key set. It
 * must return true only when `signature` is a valid signature over `payload`
 * produced by `signerKeyId`.
 */
export type SignatureVerifier = (input: {
  signerKeyId: string;
  payload: string;
  signature: string;
}) => boolean;

/** Trust inputs required to accept a QUALIVANTA certification decision. */
export interface CertificationTrust {
  verifySignature?: SignatureVerifier;
}

export interface CertificationSignatureResult {
  ok: boolean;
  reasonCode?: CertificationReasonCode;
  reason?: string;
}

/**
 * Verify that a certification decision was issued by a trusted QUALIVANTA
 * signer and that its signature is valid over the canonical decision payload.
 *
 * Fails closed when the issuer is structurally untrusted, when the signer key
 * id is not in the trusted set, when no verifier is supplied, or when the
 * verifier rejects the signature.
 */
export function verifyCertificationSignature(
  result: CertificationResult,
  trust: {
    trustedSignerKeyIds: readonly string[];
    verifySignature?: SignatureVerifier;
  },
): CertificationSignatureResult {
  if (!isCertificationIssuerTrusted(result.certifier)) {
    return {
      ok: false,
      reasonCode: "certifier_untrusted",
      reason: "certification issuer is not a trusted QUALIVANTA signer",
    };
  }
  if (
    !isCertificationSignerTrusted(result.certifier, trust.trustedSignerKeyIds)
  ) {
    return {
      ok: false,
      reasonCode: "certifier_untrusted",
      reason: `certification signer key is not trusted: ${result.certifier.signerKeyId}`,
    };
  }
  if (typeof trust.verifySignature !== "function") {
    return {
      ok: false,
      reasonCode: "certifier_untrusted",
      reason:
        "no signature verifier was supplied; certification cannot be verified",
    };
  }
  let verified = false;
  try {
    verified = trust.verifySignature({
      signerKeyId: result.certifier.signerKeyId,
      payload: certificationSigningPayload(result),
      signature: result.certifier.signature,
    });
  } catch {
    verified = false;
  }
  if (!verified) {
    return {
      ok: false,
      reasonCode: "certification_signature_invalid",
      reason: "certification signature failed verification",
    };
  }
  return { ok: true };
}

export interface EvidenceIntegrityResult {
  ok: boolean;
  reasonCode?: CertificationReasonCode;
  reason?: string;
}

/**
 * Verify that every evidence reference is reference-only and that the evidence
 * manifest hash matches the recorded manifest hash.
 */
export function verifyCertificationEvidenceIntegrity(
  result: Pick<CertificationResult, "evidence" | "evidenceManifestHash">,
): EvidenceIntegrityResult {
  for (const reference of result.evidence) {
    try {
      assertReferenceOnlyEvidence(reference);
    } catch (error) {
      if (error instanceof EvidenceError) {
        return {
          ok: false,
          reasonCode:
            error.code === "evidence_inline_data_prohibited"
              ? "evidence_inline_data_prohibited"
              : "evidence_integrity_mismatch",
          reason: error.message,
        };
      }
      return {
        ok: false,
        reasonCode: "evidence_integrity_mismatch",
        reason: "evidence verification failed",
      };
    }
  }
  const expected = computeEvidenceManifestHash(result.evidence);
  if (expected !== result.evidenceManifestHash) {
    return {
      ok: false,
      reasonCode: "evidence_integrity_mismatch",
      reason: "evidence manifest hash does not match the evidence set",
    };
  }
  return { ok: true };
}

export interface CertificationExpectation {
  tenantId: string;
  organizationId: string;
  environmentId: string;
  connectedSystemId: string;
  artifact: GovernedArtifact;
  subjectAiIdentityId?: string;
  requiredEvidenceKinds?: EvidenceKind[];
  /** Require this much remaining validity at evaluation time. */
  minimumRemainingValiditySeconds?: number;
  /**
   * Trusted signer key ids. When provided (or when `verifySignature` is
   * provided), the certification signature is verified and any untrusted signer
   * or invalid signature fails evaluation closed.
   */
  trustedSignerKeyIds?: readonly string[];
  /** Injected signature verifier used with `trustedSignerKeyIds`. */
  verifySignature?: SignatureVerifier;
}

export interface CertificationEvaluation {
  valid: boolean;
  reasonCodes: CertificationReasonCode[];
  reasons: string[];
  artifactFingerprint: string;
}

/**
 * Evaluate a certification result against the expected scope, artifact, and
 * current time. Every failure is collected; `valid` is true only when there
 * are no failures.
 */
export function evaluateCertification(
  result: CertificationResult,
  expectation: CertificationExpectation,
  now: Date = new Date(),
): CertificationEvaluation {
  const reasonCodes: CertificationReasonCode[] = [];
  const reasons: string[] = [];

  const fail = (code: CertificationReasonCode, reason: string): void => {
    if (!reasonCodes.includes(code)) reasonCodes.push(code);
    reasons.push(reason);
  };

  if (!isCertificationStatusPassed(result.status)) {
    switch (result.status) {
      case "pending":
        fail("certification_pending", "certification is still pending");
        break;
      case "failed":
        fail("certification_failed", "certification failed");
        break;
      case "expired":
        fail("certification_expired", "certification is expired");
        break;
      case "revoked":
        fail("certification_revoked", "certification is revoked");
        break;
      case "superseded":
        fail("certification_superseded", "certification is superseded");
        break;
      case "passed":
        break;
    }
  }

  if (isCertificationRevoked(result)) {
    fail("certification_revoked", "certification has been revoked");
  }
  if (isCertificationSuperseded(result)) {
    fail("certification_superseded", "certification has been superseded");
  }

  if (!isCertificationScopeMatch(result, expectation)) {
    if (result.tenantId !== expectation.tenantId) {
      fail("tenant_mismatch", "certification tenant does not match");
    }
    if (result.organizationId !== expectation.organizationId) {
      fail(
        "organization_mismatch",
        "certification organization does not match",
      );
    }
    if (result.environmentId !== expectation.environmentId) {
      fail("environment_mismatch", "certification environment does not match");
    }
    if (result.connectedSystemId !== expectation.connectedSystemId) {
      fail("system_mismatch", "certification connected system does not match");
    }
  }

  if (result.artifact.commitSha !== expectation.artifact.commitSha) {
    fail(
      "commit_mismatch",
      "certification commit does not match the release commit",
    );
  }

  if (!areArtifactsEquivalent(result.artifact, expectation.artifact)) {
    fail(
      "artifact_mismatch",
      "certification artifact does not match the governed configuration",
    );
  }

  if (!isCertificationIssuerTrusted(result.certifier)) {
    fail(
      "certifier_untrusted",
      "certification issuer is not a trusted QUALIVANTA signer",
    );
  } else if (
    expectation.trustedSignerKeyIds !== undefined ||
    expectation.verifySignature !== undefined
  ) {
    const signature = verifyCertificationSignature(result, {
      trustedSignerKeyIds: expectation.trustedSignerKeyIds ?? [],
      ...(expectation.verifySignature !== undefined
        ? { verifySignature: expectation.verifySignature }
        : {}),
    });
    if (!signature.ok) {
      fail(
        signature.reasonCode ?? "certifier_untrusted",
        signature.reason ?? "certification signature could not be verified",
      );
    }
  }

  if (
    isSelfCertification({
      ...(result.subjectAiIdentityId !== undefined
        ? { subjectAiIdentityId: result.subjectAiIdentityId }
        : {}),
      certifier: result.certifier,
    })
  ) {
    fail("self_certification", "an AI identity may not certify itself");
  }

  if (
    expectation.subjectAiIdentityId !== undefined &&
    result.subjectAiIdentityId !== undefined &&
    expectation.subjectAiIdentityId !== result.subjectAiIdentityId
  ) {
    fail(
      "self_certification",
      "certification subject AI identity does not match",
    );
  }

  if (
    result.ownership.ownerType !== "human" &&
    result.ownership.ownerType !== "team"
  ) {
    fail("ownership_invalid", "certification ownership must be human or team");
  }
  if (result.ownership.ownerIdentityId.trim().length === 0) {
    fail("ownership_invalid", "certification owner identity is missing");
  }

  const issued = new Date(result.issuedAt).getTime();
  const expires = new Date(result.expiresAt).getTime();
  if (Number.isNaN(issued) || Number.isNaN(expires) || expires <= issued) {
    fail("expiry_invalid", "certification expiry must be after issue time");
  } else if (expires - issued > MAX_CERTIFICATION_VALIDITY_DAYS * MS_PER_DAY) {
    fail(
      "expiry_invalid",
      `certification validity may not exceed ${MAX_CERTIFICATION_VALIDITY_DAYS} days`,
    );
  }

  if (isCertificationExpired(result.expiresAt, now)) {
    fail("certification_expired", "certification has expired");
  } else if (expectation.minimumRemainingValiditySeconds !== undefined) {
    const remainingMs = expires - now.getTime();
    if (
      remainingMs <
      expectation.minimumRemainingValiditySeconds * MS_PER_SECOND
    ) {
      fail(
        "certification_expired",
        "certification does not have the required remaining validity",
      );
    }
  }

  const requiredKinds = expectation.requiredEvidenceKinds ?? [];
  for (const kind of requiredKinds) {
    if (!result.evidence.some((reference) => reference.kind === kind)) {
      fail("evidence_missing", `required evidence kind is missing: ${kind}`);
    }
  }

  const integrity = verifyCertificationEvidenceIntegrity(result);
  if (!integrity.ok) {
    fail(
      integrity.reasonCode ?? "evidence_integrity_mismatch",
      integrity.reason ?? "evidence integrity verification failed",
    );
  }

  return {
    valid: reasonCodes.length === 0,
    reasonCodes:
      reasonCodes.length === 0 ? ["certification_valid"] : reasonCodes,
    reasons: reasonCodes.length === 0 ? ["certification is valid"] : reasons,
    artifactFingerprint: computeArtifactFingerprint(result.artifact),
  };
}

/**
 * Evaluate the release gate for a governed configuration.
 *
 * When `requireCertification` is true, promotion is denied unless a current,
 * passed certification exists for the exact artifact and scope.
 */
export function evaluateReleaseGate(
  requirement: ReleaseGateRequirement,
  certification: CertificationResult | null,
  trust: CertificationTrust,
  now: Date = new Date(),
): ReleaseGateDecision {
  const artifactFingerprint = computeArtifactFingerprint(requirement.artifact);

  if (!requirement.requireCertification) {
    return {
      contractVersion: "v1",
      allowed: true,
      reasonCode: "certification_not_required",
      reasons: [
        "certification is not required for this governed configuration",
      ],
      artifactFingerprint,
      evaluatedAt: requirement.evaluatedAt,
      correlationId: requirement.correlationId,
    };
  }

  if (certification === null) {
    return {
      contractVersion: "v1",
      allowed: false,
      reasonCode: "certification_missing",
      reasons: ["certification is required but none was supplied"],
      artifactFingerprint,
      evaluatedAt: requirement.evaluatedAt,
      correlationId: requirement.correlationId,
    };
  }

  const evaluation = evaluateCertification(
    certification,
    {
      tenantId: requirement.tenantId,
      organizationId: requirement.organizationId,
      environmentId: requirement.environmentId,
      connectedSystemId: requirement.connectedSystemId,
      artifact: requirement.artifact,
      requiredEvidenceKinds: requirement.requiredEvidenceKinds,
      minimumRemainingValiditySeconds:
        requirement.minimumRemainingValiditySeconds,
      trustedSignerKeyIds: requirement.trustedSignerKeyIds,
      ...(trust?.verifySignature !== undefined
        ? { verifySignature: trust.verifySignature }
        : {}),
    },
    now,
  );

  const reasonCode: CertificationReasonCode = evaluation.valid
    ? "certification_valid"
    : (evaluation.reasonCodes[0] ?? "certification_missing");

  return {
    contractVersion: "v1",
    allowed: evaluation.valid,
    reasonCode,
    reasons: evaluation.reasons,
    certificationId: certification.id,
    certificationStatus: certification.status,
    artifactFingerprint,
    evaluatedAt: requirement.evaluatedAt,
    correlationId: requirement.correlationId,
  };
}

export interface CertificationStatusRecordInput {
  id: string;
  certificationId: string;
  fromStatus: CertificationStatus | null;
  toStatus: CertificationStatus;
  actor: CertificationStatusRecord["actor"];
  reason?: string;
  occurredAt: string;
  correlationId: string;
  previousRecordHash: string;
}

/**
 * Build a tamper-evident certification status history record.
 */
export function buildCertificationStatusRecord(
  input: CertificationStatusRecordInput,
): CertificationStatusRecord {
  if (
    input.fromStatus !== null &&
    !isValidCertificationStatusTransition(input.fromStatus, input.toStatus)
  ) {
    throw new EvidenceError(
      "status_transition_invalid",
      `invalid certification status transition: ${input.fromStatus} -> ${input.toStatus}`,
    );
  }

  const base = {
    contractVersion: "v1" as const,
    id: input.id,
    certificationId: input.certificationId,
    fromStatus: input.fromStatus,
    toStatus: input.toStatus,
    actor: input.actor,
    ...(input.reason !== undefined ? { reason: input.reason } : {}),
    occurredAt: input.occurredAt,
    correlationId: input.correlationId,
    previousRecordHash: input.previousRecordHash,
  };

  return CertificationStatusRecordSchema.parse({
    ...base,
    recordHash: hashCanonical(base),
  });
}

/**
 * Verify a certification status history chain. Returns the index of the first
 * invalid record, or -1 when the chain is intact.
 */
export function verifyCertificationStatusHistory(
  records: CertificationStatusRecord[],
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

export interface CertificationStatusChange {
  actor: CertificationStatusRecord["actor"];
  reason?: string;
  occurredAt: string;
  correlationId: string;
  supersededByCertificationId?: string;
}

/**
 * Apply a validated status change to a certification result. Invalid
 * transitions fail closed.
 */
export function applyCertificationStatusChange(
  result: CertificationResult,
  toStatus: CertificationStatus,
  change: CertificationStatusChange,
): CertificationResult {
  if (!isValidCertificationStatusTransition(result.status, toStatus)) {
    throw new EvidenceError(
      "status_transition_invalid",
      `invalid certification status transition: ${result.status} -> ${toStatus}`,
    );
  }

  const updated: CertificationResult = {
    ...result,
    status: toStatus,
    statusChangedAt: change.occurredAt,
    ...(toStatus === "revoked"
      ? {
          revokedAt: change.occurredAt,
          ...(change.reason !== undefined
            ? { revokedReason: change.reason }
            : {}),
        }
      : {}),
    ...(toStatus === "superseded" &&
    change.supersededByCertificationId !== undefined
      ? { supersededByCertificationId: change.supersededByCertificationId }
      : {}),
  };

  return CertificationResultSchema.parse(updated);
}

/**
 * Returns true only when the candidate is byte-for-byte equivalent to the
 * original certification result. Any alteration of evidence, status, scope, or
 * artifact returns false.
 */
export function isCertificationResultUnmodified(
  original: CertificationResult,
  candidate: CertificationResult,
): boolean {
  return hashCanonical(original) === hashCanonical(candidate);
}

export interface RecertificationTriggerInput {
  certification: CertificationResult | null;
  currentArtifact: GovernedArtifact;
  regressionEvidenceRefs?: EvidenceReference[];
  regressionDetected?: boolean;
  now?: Date;
}

export interface RecertificationTriggerResult {
  required: boolean;
  reasonCodes: CertificationReasonCode[];
  reasons: string[];
}

/**
 * Decide whether recertification is required. A regression signal, a missing
 * certification, an artifact change, or an expired/revoked/superseded
 * certification triggers recertification.
 */
export function evaluateRecertificationTrigger(
  input: RecertificationTriggerInput,
): RecertificationTriggerResult {
  const now = input.now ?? new Date();
  const reasonCodes: CertificationReasonCode[] = [];
  const reasons: string[] = [];
  const add = (code: CertificationReasonCode, reason: string): void => {
    if (!reasonCodes.includes(code)) reasonCodes.push(code);
    reasons.push(reason);
  };

  if (
    input.regressionDetected === true ||
    (input.regressionEvidenceRefs !== undefined &&
      input.regressionEvidenceRefs.length > 0)
  ) {
    add("regression_detected", "regression evidence requires recertification");
  }

  if (input.certification === null) {
    add("certification_missing", "no certification exists for the artifact");
  } else {
    if (
      !areArtifactsEquivalent(
        input.certification.artifact,
        input.currentArtifact,
      )
    ) {
      add("artifact_mismatch", "governed artifact changed since certification");
    }
    if (isCertificationExpired(input.certification.expiresAt, now)) {
      add("certification_expired", "certification has expired");
    }
    if (isCertificationRevoked(input.certification)) {
      add("certification_revoked", "certification has been revoked");
    }
    if (isCertificationSuperseded(input.certification)) {
      add("certification_superseded", "certification has been superseded");
    }
    if (!isCertificationStatusPassed(input.certification.status)) {
      switch (input.certification.status) {
        case "pending":
          add("certification_pending", "certification is still pending");
          break;
        case "failed":
          add("certification_failed", "certification failed");
          break;
        case "expired":
          add("certification_expired", "certification is expired");
          break;
        case "revoked":
          add("certification_revoked", "certification is revoked");
          break;
        case "superseded":
          add("certification_superseded", "certification is superseded");
          break;
        case "passed":
          break;
      }
    }
  }

  return {
    required: reasonCodes.length > 0,
    reasonCodes,
    reasons,
  };
}

export interface RecertificationRequestInput {
  previousRequest: CertificationRequest;
  newId: string;
  newIdempotencyKey: string;
  regressionEvidenceRefs: EvidenceReference[];
  requestedAt: string;
  correlationId?: string;
  reason?: "regression" | "scheduled_recertification";
}

/**
 * Build a new certification request triggered by a regression or scheduled
 * recertification. The previous artifact and ownership are preserved; the new
 * request carries the regression evidence references.
 */
export function createRecertificationRequest(
  input: RecertificationRequestInput,
): CertificationRequest {
  const reason = input.reason ?? "regression";
  if (reason === "regression" && input.regressionEvidenceRefs.length === 0) {
    throw new EvidenceError(
      "evidence_missing",
      "regression recertification requires at least one regression evidence reference",
    );
  }
  for (const reference of input.regressionEvidenceRefs) {
    assertReferenceOnlyEvidence(reference);
  }

  const request: CertificationRequest = {
    contractVersion: "v1",
    id: input.newId,
    tenantId: input.previousRequest.tenantId,
    organizationId: input.previousRequest.organizationId,
    environmentId: input.previousRequest.environmentId,
    connectedSystemId: input.previousRequest.connectedSystemId,
    artifact: input.previousRequest.artifact,
    ...(input.previousRequest.subjectAiIdentityId !== undefined
      ? { subjectAiIdentityId: input.previousRequest.subjectAiIdentityId }
      : {}),
    requestedBy: input.previousRequest.requestedBy,
    reason,
    regressionEvidenceRefs: input.regressionEvidenceRefs,
    ownership: input.previousRequest.ownership,
    correlationId: input.correlationId ?? input.previousRequest.correlationId,
    idempotencyKey: input.newIdempotencyKey,
    requestedAt: input.requestedAt,
  };

  return CertificationRequestSchema.parse(request);
}

/**
 * Input to build a REGIVANTA-requested, explicitly authorized QUALIVANTA retest
 * request. The request is bound to the exact governed artifact (commit SHA +
 * versions) and requires explicit non-AI authorization.
 */
export interface RetestRequestInput {
  id: string;
  tenantId: string;
  organizationId: string;
  environmentId: string;
  connectedSystemId: string;
  requestedBy: ActorReference;
  authorization: RetestAuthorization;
  targetCertificationId: string;
  artifact: GovernedArtifact;
  reason: string;
  correlationId: string;
  traceId: string;
  idempotencyKey: string;
  requestedAt: string;
}

/**
 * Build a QUALIVANTA retest request requested by REGIVANTA. Fails closed when
 * the requester is an AI identity, the authorization is missing or untrusted,
 * the request is self-authorized, or the scope/artifact is invalid.
 */
export function buildQualivantaRetestRequest(
  input: RetestRequestInput,
): QualivantaRetestRequest {
  const parsed = QualivantaRetestRequestSchema.safeParse({
    contractVersion: QA_OPERATIONS_CONTRACT_VERSION,
    requestingSystem: "regivanta",
    ...input,
  });
  if (!parsed.success) {
    throw new EvidenceError(
      "invalid_retest_request",
      "QUALIVANTA retest request failed contract validation",
    );
  }
  const evaluation = evaluateRetestRequestContract(parsed.data, {
    tenantId: parsed.data.tenantId,
    organizationId: parsed.data.organizationId,
    environmentId: parsed.data.environmentId,
    connectedSystemId: parsed.data.connectedSystemId,
    artifact: parsed.data.artifact,
  });
  if (!evaluation.ok) {
    throw new EvidenceError(
      evaluation.reasonCodes[0] ?? "retest_request_not_authorized",
      `QUALIVANTA retest request is not authorized: ${evaluation.reasonCodes.join(", ")}`,
    );
  }
  return parsed.data;
}

/**
 * Evaluate a QUALIVANTA retest request against the expected scope and exact
 * governed artifact. Delegates to the shared contract guard so the AI Hub and
 * any future adapter apply the same fail-closed rules.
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
  return evaluateRetestRequestContract(request, expected);
}
