/**
 * FSTS AI Hub — QA certification and regulatory handoff fixtures.
 *
 * Deterministic, tenant-scoped fixtures for QUALIVANTA certification and
 * REGIVANTA regulatory handoff tests. All values are synthetic test data. No
 * real credentials, customer records, or regulated information are present.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  certificationSigningPayload,
  regivantaReceiptSigningPayload,
  type CertificationRequest,
  type CertificationResult,
  type EvidenceReference,
  type GovernedArtifact,
  type RegulatoryApproval,
  type RegulatoryEvidenceReference,
  type RegulatoryExecutionCondition,
  type OperationalAcknowledgement,
  type QualivantaRetestRequest,
  type RegulatoryHandoffEnvelope,
  type RegulatoryHandoffReceipt,
  type ReleaseGateRequirement,
  type RetestAuthorization,
} from "@fsts/contracts";
import { computeEvidenceManifestHash, sha256Hex } from "@fsts/evidence";

const FIXED_TIMESTAMP = "2026-01-01T00:00:00.000Z";

/** Deterministic synthetic commit SHA used by governed artifact fixtures. */
export const TEST_COMMIT_SHA = "0123456789abcdef0123456789abcdef01234567";

/** Default signer key id trusted by QA certification fixtures. */
export const TEST_QUALIVANTA_SIGNER_KEY_ID = "signerkey-test-1";

/** Default signer key id trusted by REGIVANTA receipt fixtures. */
export const TEST_REGIVANTA_SIGNER_KEY_ID = "signerkey-regivanta-test-1";

/**
 * Deterministic, non-cryptographic test signature. This is a stand-in for a
 * real signature verifier in mocked tests only; it is never a production
 * signing primitive.
 */
export function testSignature(payload: string, signerKeyId: string): string {
  return `test-sig:${signerKeyId}:${sha256Hex(`${signerKeyId}:${payload}`)}`;
}

/** Mocked signature verifier matching `testSignature`. */
export function testSignatureVerifier(input: {
  signerKeyId: string;
  payload: string;
  signature: string;
}): boolean {
  return input.signature === testSignature(input.payload, input.signerKeyId);
}

/** A deterministic, well-formed lowercase SHA-256 hex digest. */
function hashOf(seed: string): string {
  const normalized = seed.replace(/[^a-f0-9]/g, "0");
  return normalized.padEnd(64, "0").slice(0, 64);
}

/** Build a governed artifact fixture (the exact configuration being certified). */
export function buildGovernedArtifact(
  overrides: Partial<GovernedArtifact> = {},
): GovernedArtifact {
  return {
    artifactId: "artifact-test-1",
    artifactVersion: "1.0.0",
    commitSha: TEST_COMMIT_SHA,
    modelProvider: {
      providerKey: "provider-test-1",
      modelKey: "model-test-1",
      configurationHash: hashOf("a1b2c3d4"),
      configurationRef: "configref-test-1",
    },
    promptVersion: {
      promptVersionId: "promptver-test-1",
      contentHash: hashOf("b2c3d4e5"),
    },
    workflowVersion: {
      workflowVersionId: "workflowver-test-1",
      contentHash: hashOf("c3d4e5f6"),
    },
    toolPermissions: {
      toolPermissionSetId: "toolperms-test-1",
      permissionsHash: hashOf("d4e5f6a7"),
    },
    policyVersion: {
      policyVersionId: "policyver-test-1",
      policyHash: hashOf("e5f6a7b8"),
    },
    evaluationSuite: {
      evaluationSuiteId: "evalsuite-test-1",
      evaluationSuiteVersion: "1.0.0",
      manifestHash: hashOf("f6a7b8c9"),
    },
    dataClassificationScope: ["internal"],
    ...overrides,
  };
}

/** Build a reference-only QA evidence fixture. */
export function buildEvidenceReference(
  overrides: Partial<EvidenceReference> = {},
): EvidenceReference {
  return {
    evidenceId: "evidence-test-1",
    kind: "test_run",
    ref: "qualivanta://evidence/test-run-1",
    integrityHash: hashOf("1234abcd"),
    dataClassification: "internal",
    payloadMode: "reference_only",
    recordedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/** Build a certification request fixture. */
export function buildCertificationRequest(
  overrides: Partial<CertificationRequest> = {},
): CertificationRequest {
  return {
    contractVersion: "v1",
    id: "certreq-test-1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    artifact: buildGovernedArtifact(),
    subjectAiIdentityId: "ai-test-1",
    requestedBy: { actorType: "human", actorIdentityId: "actor-test-1" },
    reason: "release",
    regressionEvidenceRefs: [],
    ownership: {
      ownerType: "team",
      ownerIdentityId: "team-test-qa",
      accountableFunction: "quality_assurance",
    },
    correlationId: "corr-test-00000001",
    idempotencyKey: "idem-test-00000001",
    requestedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/**
 * Re-sign a certification result with the deterministic test signature. Used by
 * mocked tests to produce a result whose signature matches its contents.
 */
export function signCertificationResult(
  result: CertificationResult,
): CertificationResult {
  const payload = certificationSigningPayload(result);
  return {
    ...result,
    certifier: {
      ...result.certifier,
      signature: testSignature(payload, result.certifier.signerKeyId),
    },
  };
}

/**
 * Build a passed certification result fixture. The evidence manifest hash is
 * computed from the evidence set unless explicitly overridden. Unless the
 * caller supplies a custom certifier, the result is signed with the
 * deterministic test signature so it verifies against `testSignatureVerifier`.
 */
export function buildCertificationResult(
  overrides: Partial<CertificationResult> = {},
): CertificationResult {
  const evidence = overrides.evidence ?? [buildEvidenceReference()];
  const base: CertificationResult = {
    contractVersion: "v1",
    id: "certres-test-1",
    requestId: "certreq-test-1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    artifact: buildGovernedArtifact(),
    subjectAiIdentityId: "ai-test-1",
    status: "passed",
    evidence,
    evidenceManifestHash: computeEvidenceManifestHash(evidence),
    certifier: {
      system: "qualivanta",
      signerKeyId: TEST_QUALIVANTA_SIGNER_KEY_ID,
      signature: "test-signature-not-a-real-signature",
      actor: { actorType: "service", actorIdentityId: "svc-qualivanta-test" },
    },
    ownership: {
      ownerType: "team",
      ownerIdentityId: "team-test-qa",
      accountableFunction: "quality_assurance",
    },
    regressionTriggered: false,
    issuedAt: FIXED_TIMESTAMP,
    expiresAt: "2026-01-31T00:00:00.000Z",
    statusChangedAt: FIXED_TIMESTAMP,
    correlationId: "corr-test-00000001",
    traceId: "trace-test-00000001",
    ...overrides,
  };
  if (overrides.certifier === undefined) {
    return signCertificationResult(base);
  }
  return base;
}

/** Build a release gate requirement fixture. */
export function buildReleaseGateRequirement(
  overrides: Partial<ReleaseGateRequirement> = {},
): ReleaseGateRequirement {
  return {
    contractVersion: "v1",
    id: "gate-test-1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    artifact: buildGovernedArtifact(),
    requireCertification: true,
    trustedSignerKeyIds: [TEST_QUALIVANTA_SIGNER_KEY_ID],
    requiredEvidenceKinds: [],
    minimumRemainingValiditySeconds: 0,
    evaluatedAt: FIXED_TIMESTAMP,
    correlationId: "corr-test-00000001",
    ...overrides,
  };
}

/** Build a reference-only regulatory evidence fixture. */
export function buildRegulatoryEvidenceReference(
  overrides: Partial<RegulatoryEvidenceReference> = {},
): RegulatoryEvidenceReference {
  return {
    evidenceId: "regevidence-test-1",
    kind: "certification_result",
    ref: "qualivanta://certifications/certres-test-1",
    integrityHash: hashOf("abcd1234"),
    dataClassification: "internal",
    payloadMode: "reference_only",
    recordedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/** Build a regulatory handoff envelope fixture carrying minimum evidence. */
export function buildRegulatoryHandoffEnvelope(
  overrides: Partial<RegulatoryHandoffEnvelope> = {},
): RegulatoryHandoffEnvelope {
  const certification = buildCertificationResult();
  return {
    contractVersion: "v1",
    id: "handoff-test-1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    jurisdiction: "US",
    regulatoryFramework: "test_framework",
    policyVersionId: "policyver-test-1",
    policyHash: hashOf("e5f6a7b8"),
    certification: {
      certificationId: certification.id,
      status: certification.status,
      artifactFingerprint: hashOf("cafebabe"),
      evidenceManifestHash: certification.evidenceManifestHash,
      issuedAt: certification.issuedAt,
      expiresAt: certification.expiresAt,
    },
    evidence: [
      buildRegulatoryEvidenceReference(),
      buildRegulatoryEvidenceReference({
        evidenceId: "regevidence-test-2",
        kind: "policy_reference",
        ref: "aihub://policies/policyver-test-1",
      }),
    ],
    handoffReason: "test regulatory handoff",
    requestedBy: { actorType: "human", actorIdentityId: "actor-test-1" },
    subjectAiIdentityId: "ai-test-1",
    correlationId: "corr-test-00000001",
    traceId: "trace-test-00000001",
    idempotencyKey: "idem-handoff-00000001",
    createdAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/** Build an explicit regulatory approval fixture (external authority only). */
export function buildRegulatoryApproval(
  overrides: Partial<RegulatoryApproval> = {},
): RegulatoryApproval {
  return {
    contractVersion: "v1",
    id: "regapproval-test-1",
    handoffId: "handoff-test-1",
    tenantId: "tenant-test-a",
    connectedSystemId: "sys-test-1",
    jurisdiction: "US",
    approvalStatus: "approved",
    approvingAuthority: "test_regulator",
    approvalReference: "approval-ref-test-1",
    actor: { actorType: "human", actorIdentityId: "regulator-test-1" },
    approvedAt: FIXED_TIMESTAMP,
    correlationId: "corr-test-00000001",
    ...overrides,
  };
}

/** Build a regulatory execution condition fixture. */
export function buildRegulatoryExecutionCondition(
  overrides: Partial<RegulatoryExecutionCondition> = {},
): RegulatoryExecutionCondition {
  return {
    contractVersion: "v1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    jurisdiction: "US",
    handoffId: "handoff-test-1",
    requireAcknowledgement: true,
    requireApproval: false,
    correlationId: "corr-test-00000001",
    evaluatedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/**
 * Re-sign a REGIVANTA receipt with the deterministic test signature. Used by
 * mocked tests to produce a receipt whose provenance matches its contents.
 */
export function signRegivantaReceipt(
  receipt: RegulatoryHandoffReceipt,
): RegulatoryHandoffReceipt {
  const payload = regivantaReceiptSigningPayload(receipt);
  return {
    ...receipt,
    provenance: {
      ...receipt.provenance,
      signature: testSignature(payload, receipt.provenance.signerKeyId),
    },
  };
}

/**
 * Build a signed REGIVANTA receipt fixture. Unless the caller supplies custom
 * provenance, the receipt is signed with the deterministic test signature so
 * it verifies against `testSignatureVerifier`.
 */
export function buildRegulatoryHandoffReceipt(
  overrides: Partial<RegulatoryHandoffReceipt> = {},
): RegulatoryHandoffReceipt {
  const base: RegulatoryHandoffReceipt = {
    contractVersion: "v1",
    handoffId: "handoff-test-1",
    status: "acknowledged",
    externalReference: "regivanta-ref-test-1",
    correlationId: "corr-test-00000001",
    receivedAt: FIXED_TIMESTAMP,
    provenance: {
      system: "regivanta",
      signerKeyId: TEST_REGIVANTA_SIGNER_KEY_ID,
      signature: "test-signature-not-a-real-signature",
      actor: { actorType: "service", actorIdentityId: "svc-regivanta-test" },
    },
    ...overrides,
  };
  if (overrides.provenance === undefined) {
    return signRegivantaReceipt(base);
  }
  return base;
}

/** Build an explicit, non-AI retest authorization fixture. */
export function buildRetestAuthorization(
  overrides: Partial<RetestAuthorization> = {},
): RetestAuthorization {
  return {
    authorizedBy: { actorType: "human", actorIdentityId: "qa-owner-test-1" },
    authorizationReference: "retest-auth-test-1",
    scope: "qualivanta_retest",
    authorizedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/**
 * Build a REGIVANTA-requested, explicitly authorized QUALIVANTA retest request
 * fixture, bound to the exact governed artifact (commit SHA + versions).
 */
export function buildQualivantaRetestRequest(
  overrides: Partial<QualivantaRetestRequest> = {},
): QualivantaRetestRequest {
  return {
    contractVersion: "v1",
    id: "retestreq-test-1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    requestingSystem: "regivanta",
    requestedBy: {
      actorType: "service",
      actorIdentityId: "svc-regivanta-test",
    },
    authorization: buildRetestAuthorization(),
    targetCertificationId: "certres-test-1",
    artifact: buildGovernedArtifact(),
    reason: "post-release operational monitoring requested retesting",
    correlationId: "corr-test-00000001",
    traceId: "trace-test-00000001",
    idempotencyKey: "idem-retest-00000001",
    requestedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/**
 * Build a REGIVANTA operational acknowledgement fixture. This is explicitly NOT
 * regulatory approval.
 */
export function buildOperationalAcknowledgement(
  overrides: Partial<OperationalAcknowledgement> = {},
): OperationalAcknowledgement {
  return {
    contractVersion: "v1",
    id: "operack-test-1",
    handoffId: "handoff-test-1",
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    source: "regivanta_operational_monitoring",
    acknowledgedBy: {
      actorType: "service",
      actorIdentityId: "svc-regivanta-test",
    },
    acknowledgedAt: FIXED_TIMESTAMP,
    correlationId: "corr-test-00000001",
    externalReference: "regivanta-ops-ref-test-1",
    ...overrides,
  };
}
