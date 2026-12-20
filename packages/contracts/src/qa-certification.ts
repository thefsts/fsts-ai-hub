/**
 * FSTS AI Hub — QUALIVANTA QA certification contracts.
 *
 * These contracts define the AI Hub side of the QUALIVANTA boundary: what the
 * Hub asks QUALIVANTA to certify, what a certification result must contain,
 * how evidence is referenced without copying sensitive test data, and how the
 * release gate decides whether a governed configuration may be promoted.
 *
 * Ownership: Full Stack Tech & Solutions LLC
 *
 * Important boundary note: QUALIVANTA owns test plans, test runs, defects,
 * evidence, browser matrices, and release certification. The AI Hub never
 * certifies itself. These contracts describe the AI Hub's request and
 * verification boundary only. They do not claim that a live QUALIVANTA
 * connection exists.
 */

import { z } from "zod";
import { canonicalJson } from "./canonical.js";
import {
  ContractVersionSchema,
  CorrelationIdSchema,
  DataClassificationSchema,
  IdempotencyKeySchema,
  IdSchema,
  SemVerSchema,
  TimestampSchema,
} from "./primitives.js";

export const QA_CERTIFICATION_CONTRACT_VERSION = "v1" as const;

/** Lowercase SHA-256 hex digest. */
export const Sha256HashSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, "must be a lowercase SHA-256 hex digest");
export type Sha256Hash = z.infer<typeof Sha256HashSchema>;

/**
 * Full git commit SHA (40 lowercase hex characters). A certification is bound
 * to the exact commit it was issued against, so a decision for one release can
 * never authorize promotion of another.
 */
export const CommitShaSchema = z
  .string()
  .regex(/^[a-f0-9]{40}$/, "must be a lowercase 40-character git commit SHA");
export type CommitSha = z.infer<typeof CommitShaSchema>;

/** Actor types that may appear on certification and regulatory records. */
export const ActorTypeSchema = z.enum(["human", "service", "ai", "system"]);
export type ActorType = z.infer<typeof ActorTypeSchema>;

/** A reference to the actor that performed an action. */
export const ActorReferenceSchema = z
  .object({
    actorType: ActorTypeSchema,
    actorIdentityId: IdSchema,
  })
  .strict();
export type ActorReference = z.infer<typeof ActorReferenceSchema>;

/**
 * Evidence is always a reference plus an integrity hash. The referenced
 * content lives in the owning system (QUALIVANTA for test evidence). The AI
 * Hub must never embed raw test data, fixtures, customer records, or
 * regulated information in a certification or audit event.
 */
export const EvidenceKindSchema = z.enum([
  "test_run",
  "test_manifest",
  "coverage_report",
  "security_scan",
  "isolation_suite",
  "cost_suite",
  "failure_mode_suite",
  "deployment_check",
  "regression_suite",
  "other",
]);
export type EvidenceKind = z.infer<typeof EvidenceKindSchema>;

export const EvidenceReferenceSchema = z
  .object({
    evidenceId: IdSchema,
    kind: EvidenceKindSchema,
    /** Protected reference to evidence held by the owning system. */
    ref: z.string().min(1).max(512),
    /** SHA-256 of the referenced evidence content. */
    integrityHash: Sha256HashSchema,
    dataClassification: DataClassificationSchema,
    /** Only reference-mode evidence is permitted across this boundary. */
    payloadMode: z.literal("reference_only"),
    recordedAt: TimestampSchema,
  })
  .strict();
export type EvidenceReference = z.infer<typeof EvidenceReferenceSchema>;

/** Model/provider configuration binding for a governed artifact. */
export const ModelProviderConfigurationSchema = z
  .object({
    providerKey: IdSchema,
    modelKey: IdSchema,
    configurationHash: Sha256HashSchema,
    configurationRef: z.string().min(1).max(256),
  })
  .strict();
export type ModelProviderConfiguration = z.infer<
  typeof ModelProviderConfigurationSchema
>;

/** Prompt version binding for a governed artifact. */
export const PromptVersionBindingSchema = z
  .object({
    promptVersionId: IdSchema,
    contentHash: Sha256HashSchema,
  })
  .strict();
export type PromptVersionBinding = z.infer<typeof PromptVersionBindingSchema>;

/** Workflow version binding for a governed artifact. */
export const WorkflowVersionBindingSchema = z
  .object({
    workflowVersionId: IdSchema,
    contentHash: Sha256HashSchema,
  })
  .strict();
export type WorkflowVersionBinding = z.infer<
  typeof WorkflowVersionBindingSchema
>;

/** Tool permission set binding for a governed artifact. */
export const ToolPermissionBindingSchema = z
  .object({
    toolPermissionSetId: IdSchema,
    permissionsHash: Sha256HashSchema,
  })
  .strict();
export type ToolPermissionBinding = z.infer<typeof ToolPermissionBindingSchema>;

/** Policy version binding for a governed artifact. */
export const PolicyVersionBindingSchema = z
  .object({
    policyVersionId: IdSchema,
    policyHash: Sha256HashSchema,
  })
  .strict();
export type PolicyVersionBinding = z.infer<typeof PolicyVersionBindingSchema>;

/** Evaluation suite reference for a governed artifact. */
export const EvaluationSuiteReferenceSchema = z
  .object({
    evaluationSuiteId: IdSchema,
    evaluationSuiteVersion: SemVerSchema,
    manifestHash: Sha256HashSchema,
  })
  .strict();
export type EvaluationSuiteReference = z.infer<
  typeof EvaluationSuiteReferenceSchema
>;

/**
 * The exact governed configuration a certification applies to.
 *
 * A certification is bound to every field below. Changing the model/provider
 * configuration, prompt version, workflow version, tool permissions, policy
 * version, evaluation suite, or data-classification scope produces a different
 * artifact and invalidates the prior certification.
 */
export const GovernedArtifactSchema = z
  .object({
    artifactId: IdSchema,
    artifactVersion: SemVerSchema,
    /** Exact git commit the governed configuration is built from. */
    commitSha: CommitShaSchema,
    modelProvider: ModelProviderConfigurationSchema,
    promptVersion: PromptVersionBindingSchema,
    workflowVersion: WorkflowVersionBindingSchema,
    toolPermissions: ToolPermissionBindingSchema,
    policyVersion: PolicyVersionBindingSchema,
    evaluationSuite: EvaluationSuiteReferenceSchema,
    dataClassificationScope: z.array(DataClassificationSchema).min(1).max(5),
  })
  .strict();
export type GovernedArtifact = z.infer<typeof GovernedArtifactSchema>;

/** Certification lifecycle states. */
export const CertificationStatusSchema = z.enum([
  "pending",
  "passed",
  "failed",
  "expired",
  "revoked",
  "superseded",
]);
export type CertificationStatus = z.infer<typeof CertificationStatusSchema>;

/** Why a certification was requested. */
export const CertificationRequestReasonSchema = z.enum([
  "initial",
  "release",
  "regression",
  "scheduled_recertification",
  "policy_change",
  "manual",
]);
export type CertificationRequestReason = z.infer<
  typeof CertificationRequestReasonSchema
>;

/**
 * Ownership of a certification. A human or team owns it; an AI identity may
 * never own or issue a certification.
 */
export const CertificationOwnershipSchema = z
  .object({
    ownerType: z.enum(["human", "team"]),
    ownerIdentityId: IdSchema,
    accountableFunction: z.string().min(1).max(128),
  })
  .strict();
export type CertificationOwnership = z.infer<
  typeof CertificationOwnershipSchema
>;

/**
 * A versioned certification request submitted to QUALIVANTA.
 */
export const CertificationRequestSchema = z
  .object({
    contractVersion: z.literal(QA_CERTIFICATION_CONTRACT_VERSION),
    id: IdSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    artifact: GovernedArtifactSchema,
    /** The AI identity the governed artifact belongs to, when applicable. */
    subjectAiIdentityId: IdSchema.optional(),
    requestedBy: ActorReferenceSchema,
    reason: CertificationRequestReasonSchema,
    /** Evidence references that triggered a regression recertification. */
    regressionEvidenceRefs: z
      .array(EvidenceReferenceSchema)
      .max(64)
      .default([]),
    ownership: CertificationOwnershipSchema,
    /** Optional requested validity end. Enforced by ownership/expiry rules. */
    requestedExpiresAt: TimestampSchema.optional(),
    correlationId: CorrelationIdSchema,
    idempotencyKey: IdempotencyKeySchema,
    requestedAt: TimestampSchema,
  })
  .strict();
export type CertificationRequest = z.infer<typeof CertificationRequestSchema>;

/**
 * The certifier of a result. Only QUALIVANTA may issue a certification
 * decision, and the issuing actor may never be an AI identity.
 */
export const CertificationCertifierSchema = z
  .object({
    system: z.literal("qualivanta"),
    signerKeyId: IdSchema,
    signature: z.string().min(1).max(2048),
    actor: ActorReferenceSchema,
  })
  .strict();
export type CertificationCertifier = z.infer<
  typeof CertificationCertifierSchema
>;

/**
 * A certification result returned by QUALIVANTA.
 *
 * Evidence is reference-only and the manifest hash binds the exact evidence
 * set. The AI Hub verifies the manifest hash, scope, artifact binding, status,
 * expiry, revocation, ownership, and issuer before trusting the result.
 */
export const CertificationResultSchema = z
  .object({
    contractVersion: z.literal(QA_CERTIFICATION_CONTRACT_VERSION),
    id: IdSchema,
    requestId: IdSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    artifact: GovernedArtifactSchema,
    subjectAiIdentityId: IdSchema.optional(),
    status: CertificationStatusSchema,
    evidence: z.array(EvidenceReferenceSchema).min(1).max(256),
    evidenceManifestHash: Sha256HashSchema,
    certifier: CertificationCertifierSchema,
    ownership: CertificationOwnershipSchema,
    regressionTriggered: z.boolean(),
    issuedAt: TimestampSchema,
    expiresAt: TimestampSchema,
    statusChangedAt: TimestampSchema,
    revokedAt: TimestampSchema.optional(),
    revokedReason: z.string().min(1).max(1024).optional(),
    supersededByCertificationId: IdSchema.optional(),
    correlationId: CorrelationIdSchema,
    traceId: z.string().min(8).max(128),
  })
  .strict();
export type CertificationResult = z.infer<typeof CertificationResultSchema>;

/**
 * A tamper-evident status history entry for a certification.
 */
export const CertificationStatusRecordSchema = z
  .object({
    contractVersion: z.literal(QA_CERTIFICATION_CONTRACT_VERSION),
    id: IdSchema,
    certificationId: IdSchema,
    fromStatus: CertificationStatusSchema.nullable(),
    toStatus: CertificationStatusSchema,
    actor: ActorReferenceSchema,
    reason: z.string().min(1).max(1024).optional(),
    occurredAt: TimestampSchema,
    correlationId: CorrelationIdSchema,
    previousRecordHash: z.union([z.literal("GENESIS"), Sha256HashSchema]),
    recordHash: Sha256HashSchema,
  })
  .strict();
export type CertificationStatusRecord = z.infer<
  typeof CertificationStatusRecordSchema
>;

/**
 * A release gate requirement for a governed configuration.
 *
 * `requireCertification` is the explicit switch. When true, promotion fails
 * closed unless a current, passed certification exists for the exact artifact
 * and scope.
 */
export const ReleaseGateRequirementSchema = z
  .object({
    contractVersion: z.literal(QA_CERTIFICATION_CONTRACT_VERSION),
    id: IdSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    artifact: GovernedArtifactSchema,
    requireCertification: z.boolean(),
    /**
     * Signer key IDs trusted to issue a QUALIVANTA certification decision for
     * this gate. A certification signed by any other key is never trusted, even
     * if its signature is internally consistent.
     */
    trustedSignerKeyIds: z.array(IdSchema).min(1).max(64),
    requiredEvidenceKinds: z.array(EvidenceKindSchema).max(32).default([]),
    /** Require this much remaining validity at evaluation time. */
    minimumRemainingValiditySeconds: z.number().int().nonnegative().default(0),
    evaluatedAt: TimestampSchema,
    correlationId: CorrelationIdSchema,
  })
  .strict();
export type ReleaseGateRequirement = z.infer<
  typeof ReleaseGateRequirementSchema
>;

/** Reason codes produced by certification verification and release gates. */
export const CertificationReasonCodeSchema = z.enum([
  "certification_not_required",
  "certification_valid",
  "certification_missing",
  "certification_pending",
  "certification_failed",
  "certification_expired",
  "certification_revoked",
  "certification_superseded",
  "certification_not_yet_valid",
  "tenant_mismatch",
  "organization_mismatch",
  "system_mismatch",
  "environment_mismatch",
  "artifact_mismatch",
  "commit_mismatch",
  "evidence_missing",
  "evidence_integrity_mismatch",
  "evidence_inline_data_prohibited",
  "self_certification",
  "certifier_untrusted",
  "certification_signature_invalid",
  "ownership_invalid",
  "expiry_invalid",
  "status_transition_invalid",
  "regression_detected",
]);
export type CertificationReasonCode = z.infer<
  typeof CertificationReasonCodeSchema
>;

/** The release gate decision. `allowed` is true only on an explicit pass. */
export const ReleaseGateDecisionSchema = z
  .object({
    contractVersion: z.literal(QA_CERTIFICATION_CONTRACT_VERSION),
    allowed: z.boolean(),
    reasonCode: CertificationReasonCodeSchema,
    reasons: z.array(z.string().min(1).max(512)).max(64),
    certificationId: IdSchema.optional(),
    certificationStatus: CertificationStatusSchema.optional(),
    artifactFingerprint: Sha256HashSchema,
    evaluatedAt: TimestampSchema,
    correlationId: CorrelationIdSchema,
  })
  .strict();
export type ReleaseGateDecision = z.infer<typeof ReleaseGateDecisionSchema>;

/** Maximum validity window for a certification, in days. */
export const MAX_CERTIFICATION_VALIDITY_DAYS = 90;
/** Default validity window for a certification, in days. */
export const DEFAULT_CERTIFICATION_VALIDITY_DAYS = 30;

const MS_PER_DAY = 86_400_000;

/** Returns true when a certification status is a passing status. */
export function isCertificationStatusPassed(
  status: CertificationStatus,
): boolean {
  return status === "passed";
}

/** Returns true when the certification is expired at `now`. */
export function isCertificationExpired(
  expiresAt: string,
  now: Date = new Date(),
): boolean {
  return new Date(expiresAt).getTime() <= now.getTime();
}

/** Returns true when the certification has been revoked. */
export function isCertificationRevoked(result: CertificationResult): boolean {
  return result.status === "revoked" || result.revokedAt !== undefined;
}

/** Returns true when the certification has been superseded. */
export function isCertificationSuperseded(
  result: CertificationResult,
): boolean {
  return (
    result.status === "superseded" ||
    result.supersededByCertificationId !== undefined
  );
}

/**
 * Guard: an AI identity may never certify itself or any artifact it owns.
 * A certification is self-certification when the certifying actor is an AI, or
 * when the certifying actor is the subject AI identity.
 */
export function isSelfCertification(input: {
  subjectAiIdentityId?: string;
  certifier: CertificationCertifier;
}): boolean {
  if (input.certifier.actor.actorType === "ai") return true;
  if (
    input.subjectAiIdentityId !== undefined &&
    input.certifier.actor.actorIdentityId === input.subjectAiIdentityId
  ) {
    return true;
  }
  return false;
}

/**
 * Guard: only a QUALIVANTA-signed, non-AI certification is trusted.
 *
 * This is a structural check only. It confirms the issuer claims to be
 * QUALIVANTA and carries a non-empty key id and signature. Cryptographic
 * signature verification and trusted-signer membership are enforced separately
 * by `verifyCertificationSignature` in `@fsts/qa-certification`, because
 * signature verification requires an injected verifier and a trust policy.
 */
export function isCertificationIssuerTrusted(
  certifier: CertificationCertifier,
): boolean {
  return (
    certifier.system === "qualivanta" &&
    certifier.actor.actorType !== "ai" &&
    certifier.signerKeyId.trim().length > 0 &&
    certifier.signature.trim().length > 0
  );
}

/** A trust policy listing the signer keys trusted for a certification. */
export const CertificationTrustPolicySchema = z
  .object({
    trustedSignerKeyIds: z.array(IdSchema).min(1).max(64),
  })
  .strict();
export type CertificationTrustPolicy = z.infer<
  typeof CertificationTrustPolicySchema
>;

/** Guard: the certifier's key id is a member of the trusted signer set. */
export function isCertificationSignerTrusted(
  certifier: Pick<CertificationCertifier, "signerKeyId">,
  trustedSignerKeyIds: readonly string[],
): boolean {
  return (
    trustedSignerKeyIds.length > 0 &&
    trustedSignerKeyIds.includes(certifier.signerKeyId)
  );
}

/**
 * Compute the deterministic bytes a QUALIVANTA certifier signs for a
 * certification decision. The payload is the canonical JSON of the full result
 * with `certifier.signature` removed, so any change to the artifact, commit,
 * scope, status, evidence, expiry, or signer key id invalidates the signature.
 */
export function certificationSigningPayload(
  result: CertificationResult,
): string {
  const { certifier, ...rest } = result;
  const { signature: _signature, ...certifierWithoutSignature } = certifier;
  return canonicalJson({ ...rest, certifier: certifierWithoutSignature });
}

/** Guard: a certification must match the exact tenant/system/environment scope. */
export function isCertificationScopeMatch(
  result: Pick<
    CertificationResult,
    "tenantId" | "organizationId" | "environmentId" | "connectedSystemId"
  >,
  expected: {
    tenantId: string;
    organizationId: string;
    environmentId: string;
    connectedSystemId: string;
  },
): boolean {
  return (
    result.tenantId === expected.tenantId &&
    result.organizationId === expected.organizationId &&
    result.environmentId === expected.environmentId &&
    result.connectedSystemId === expected.connectedSystemId
  );
}

/** Guard: two governed artifacts must be field-for-field identical. */
export function areArtifactsEquivalent(
  left: GovernedArtifact,
  right: GovernedArtifact,
): boolean {
  return (
    left.artifactId === right.artifactId &&
    left.artifactVersion === right.artifactVersion &&
    left.commitSha === right.commitSha &&
    left.modelProvider.providerKey === right.modelProvider.providerKey &&
    left.modelProvider.modelKey === right.modelProvider.modelKey &&
    left.modelProvider.configurationHash ===
      right.modelProvider.configurationHash &&
    left.modelProvider.configurationRef ===
      right.modelProvider.configurationRef &&
    left.promptVersion.promptVersionId ===
      right.promptVersion.promptVersionId &&
    left.promptVersion.contentHash === right.promptVersion.contentHash &&
    left.workflowVersion.workflowVersionId ===
      right.workflowVersion.workflowVersionId &&
    left.workflowVersion.contentHash === right.workflowVersion.contentHash &&
    left.toolPermissions.toolPermissionSetId ===
      right.toolPermissions.toolPermissionSetId &&
    left.toolPermissions.permissionsHash ===
      right.toolPermissions.permissionsHash &&
    left.policyVersion.policyVersionId ===
      right.policyVersion.policyVersionId &&
    left.policyVersion.policyHash === right.policyVersion.policyHash &&
    left.evaluationSuite.evaluationSuiteId ===
      right.evaluationSuite.evaluationSuiteId &&
    left.evaluationSuite.evaluationSuiteVersion ===
      right.evaluationSuite.evaluationSuiteVersion &&
    left.evaluationSuite.manifestHash === right.evaluationSuite.manifestHash &&
    left.dataClassificationScope.length ===
      right.dataClassificationScope.length &&
    left.dataClassificationScope.every(
      (value, index) => value === right.dataClassificationScope[index],
    )
  );
}

/**
 * Guard: ownership and expiry rules.
 *
 * - The owner must be a human or team, never an AI identity.
 * - The expiry must be after the issue time.
 * - The validity window must not exceed MAX_CERTIFICATION_VALIDITY_DAYS.
 */
export function isValidCertificationOwnershipAndExpiry(input: {
  ownership: CertificationOwnership;
  issuedAt: string;
  expiresAt: string;
}): boolean {
  if ((input.ownership.ownerType as string) === "ai") return false;
  if (input.ownership.ownerIdentityId.trim().length === 0) return false;
  const issued = new Date(input.issuedAt).getTime();
  const expires = new Date(input.expiresAt).getTime();
  if (Number.isNaN(issued) || Number.isNaN(expires)) return false;
  if (expires <= issued) return false;
  return expires - issued <= MAX_CERTIFICATION_VALIDITY_DAYS * MS_PER_DAY;
}

/** Guard: certification status transitions. */
export function isValidCertificationStatusTransition(
  from: CertificationStatus,
  to: CertificationStatus,
): boolean {
  if (from === to) return false;
  switch (from) {
    case "pending":
      return (
        to === "passed" ||
        to === "failed" ||
        to === "expired" ||
        to === "revoked"
      );
    case "passed":
      return to === "expired" || to === "revoked" || to === "superseded";
    case "failed":
      return to === "superseded";
    case "expired":
      return to === "superseded";
    case "revoked":
      return to === "superseded";
    case "superseded":
      return false;
  }
}

/** Guard: a contract version must be the supported certification version. */
export function isSupportedQaCertificationContractVersion(
  version: string,
): boolean {
  return version === QA_CERTIFICATION_CONTRACT_VERSION;
}

/** Re-exported for callers that validate generic contract versions. */
export const QaCertificationContractVersionSchema =
  ContractVersionSchema.refine(
    (value) => value === QA_CERTIFICATION_CONTRACT_VERSION,
    `must be ${QA_CERTIFICATION_CONTRACT_VERSION}`,
  );
