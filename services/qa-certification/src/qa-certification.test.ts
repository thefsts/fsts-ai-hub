/**
 * Tests for the QA Certification Service.
 *
 * Covers the QUALIVANTA boundary behaviors required by Phase 2 Chat 5:
 * valid certification, missing/expired/revoked rejection, artifact version
 * mismatch, evidence integrity mismatch, self-certification rejection,
 * regression-triggered recertification, ownership/expiry rules, and the
 * tamper-evident status history.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  buildCertificationRequest,
  buildCertificationResult,
  buildEvidenceReference,
  buildGovernedArtifact,
  buildQualivantaRetestRequest as buildRetestRequestFixture,
  buildReleaseGateRequirement,
  buildRetestAuthorization,
  signCertificationResult,
  testSignatureVerifier,
} from "@fsts/testing";
import {
  assertGoldDesignationOwnedByQualivanta,
  isGoldDesignationOwnedByQualivanta,
} from "@fsts/contracts";
import {
  applyCertificationStatusChange,
  buildCertificationStatusRecord,
  buildQualivantaRetestRequest,
  createRecertificationRequest,
  evaluateCertification,
  evaluateQualivantaRetestRequest,
  evaluateRecertificationTrigger,
  evaluateReleaseGate,
  isCertificationResultUnmodified,
  parseCertificationRequest,
  parseCertificationResult,
  verifyCertificationEvidenceIntegrity,
  verifyCertificationStatusHistory,
} from "./index.js";

const NOW = new Date("2026-01-15T00:00:00.000Z");

function expectation(overrides: Record<string, unknown> = {}) {
  return {
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    artifact: buildGovernedArtifact(),
    ...overrides,
  };
}

describe("QA certification — valid certification", () => {
  it("allows a release when a current, passed certification matches the artifact", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      buildCertificationResult(),
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(true);
    expect(decision.reasonCode).toBe("certification_valid");
    expect(decision.certificationId).toBe("certres-test-1");
    expect(decision.certificationStatus).toBe("passed");
  });

  it("allows a release when certification is not required", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement({ requireCertification: false }),
      null,
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(true);
    expect(decision.reasonCode).toBe("certification_not_required");
  });

  it("validates a well-formed certification request and result", () => {
    expect(parseCertificationRequest(buildCertificationRequest()).id).toBe(
      "certreq-test-1",
    );
    expect(parseCertificationResult(buildCertificationResult()).status).toBe(
      "passed",
    );
  });

  it("fails closed on a malformed certification request", () => {
    expect(() => parseCertificationRequest({ id: "x" })).toThrow(
      /failed contract validation/,
    );
  });
});

describe("QA certification — missing, expired, and revoked", () => {
  it("rejects a release when certification is required but missing", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      null,
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_missing");
  });

  it("rejects an expired certification", () => {
    const expired = buildCertificationResult({
      expiresAt: "2026-01-10T00:00:00.000Z",
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      expired,
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_expired");
  });

  it("rejects a revoked certification", () => {
    const revoked = buildCertificationResult({
      status: "revoked",
      revokedAt: "2026-01-05T00:00:00.000Z",
      revokedReason: "defect found",
      statusChangedAt: "2026-01-05T00:00:00.000Z",
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      revoked,
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_revoked");
  });

  it("rejects a pending or failed certification", () => {
    const pending = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      buildCertificationResult({ status: "pending" }),
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(pending.allowed).toBe(false);
    expect(pending.reasonCode).toBe("certification_pending");

    const failed = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      buildCertificationResult({ status: "failed" }),
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(failed.allowed).toBe(false);
    expect(failed.reasonCode).toBe("certification_failed");
  });

  it("rejects a superseded certification", () => {
    const superseded = buildCertificationResult({
      status: "superseded",
      supersededByCertificationId: "certres-test-2",
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      superseded,
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_superseded");
  });

  it("rejects a certification that lacks required remaining validity", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement({
        minimumRemainingValiditySeconds: 60 * 60 * 24 * 30,
      }),
      buildCertificationResult(),
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_expired");
  });
});

describe("QA certification — artifact version binding", () => {
  it("rejects a certification for a different model/provider configuration", () => {
    const result = buildCertificationResult({
      artifact: buildGovernedArtifact({
        modelProvider: {
          providerKey: "provider-test-2",
          modelKey: "model-test-2",
          configurationHash: "1".repeat(64),
          configurationRef: "configref-test-2",
        },
      }),
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      result,
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("artifact_mismatch");
  });

  it("rejects a certification for a different prompt version", () => {
    const result = buildCertificationResult({
      artifact: buildGovernedArtifact({
        promptVersion: {
          promptVersionId: "promptver-test-2",
          contentHash: "2".repeat(64),
        },
      }),
    });
    const evaluation = evaluateCertification(result, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("artifact_mismatch");
  });

  it("rejects a certification for a different workflow version", () => {
    const result = buildCertificationResult({
      artifact: buildGovernedArtifact({
        workflowVersion: {
          workflowVersionId: "workflowver-test-2",
          contentHash: "3".repeat(64),
        },
      }),
    });
    const evaluation = evaluateCertification(result, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("artifact_mismatch");
  });

  it("rejects a certification for a different policy version or tool permissions", () => {
    const policyChanged = buildCertificationResult({
      artifact: buildGovernedArtifact({
        policyVersion: {
          policyVersionId: "policyver-test-2",
          policyHash: "4".repeat(64),
        },
      }),
    });
    expect(
      evaluateCertification(policyChanged, expectation(), NOW).reasonCodes,
    ).toContain("artifact_mismatch");

    const toolsChanged = buildCertificationResult({
      artifact: buildGovernedArtifact({
        toolPermissions: {
          toolPermissionSetId: "toolperms-test-2",
          permissionsHash: "5".repeat(64),
        },
      }),
    });
    expect(
      evaluateCertification(toolsChanged, expectation(), NOW).reasonCodes,
    ).toContain("artifact_mismatch");
  });

  it("rejects a certification from a different tenant or environment", () => {
    const wrongTenant = buildCertificationResult({ tenantId: "tenant-test-b" });
    const evaluation = evaluateCertification(wrongTenant, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("tenant_mismatch");
  });
});

describe("QA certification — evidence integrity", () => {
  it("rejects a certification whose evidence manifest hash does not match", () => {
    const result = buildCertificationResult({
      evidenceManifestHash: "f".repeat(64),
    });
    const integrity = verifyCertificationEvidenceIntegrity(result);
    expect(integrity.ok).toBe(false);
    expect(integrity.reasonCode).toBe("evidence_integrity_mismatch");

    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      result,
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("evidence_integrity_mismatch");
  });

  it("rejects evidence that is not reference-only", () => {
    const inline = buildCertificationResult({
      evidence: [
        {
          ...buildEvidenceReference(),
          payloadMode: "inline",
        } as unknown as ReturnType<typeof buildEvidenceReference>,
      ],
    });
    const integrity = verifyCertificationEvidenceIntegrity(inline);
    expect(integrity.ok).toBe(false);
    expect(integrity.reasonCode).toBe("evidence_inline_data_prohibited");
  });

  it("rejects evidence carrying sensitive data", () => {
    const sensitive = buildCertificationResult({
      evidence: [
        buildEvidenceReference({
          ref: "qualivanta://evidence/test-run-1?apiKey=sk-aaaaaaaaaaaaaaaaaaaaaaaa",
        }),
      ],
    });
    const integrity = verifyCertificationEvidenceIntegrity(sensitive);
    expect(integrity.ok).toBe(false);
    expect(integrity.reasonCode).toBe("evidence_integrity_mismatch");
  });

  it("rejects a certification missing a required evidence kind", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement({ requiredEvidenceKinds: ["security_scan"] }),
      buildCertificationResult(),
      { verifySignature: testSignatureVerifier },
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("evidence_missing");
  });
});

describe("QA certification — no self-certification", () => {
  it("rejects a certification issued by an AI actor", () => {
    const selfCertified = buildCertificationResult({
      certifier: {
        system: "qualivanta",
        signerKeyId: "signerkey-test-1",
        signature: "test-signature-not-a-real-signature",
        actor: { actorType: "ai", actorIdentityId: "ai-test-1" },
      },
    });
    const evaluation = evaluateCertification(selfCertified, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("self_certification");
    expect(evaluation.reasonCodes).toContain("certifier_untrusted");
  });

  it("rejects a certification where the certifying actor is the subject AI identity", () => {
    const selfCertified = buildCertificationResult({
      subjectAiIdentityId: "ai-test-1",
      certifier: {
        system: "qualivanta",
        signerKeyId: "signerkey-test-1",
        signature: "test-signature-not-a-real-signature",
        actor: { actorType: "service", actorIdentityId: "ai-test-1" },
      },
    });
    const evaluation = evaluateCertification(selfCertified, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("self_certification");
  });

  it("rejects an untrusted issuer that is not QUALIVANTA", () => {
    const untrusted = buildCertificationResult({
      certifier: {
        system: "qualivanta",
        signerKeyId: "signerkey-test-1",
        signature: "",
        actor: { actorType: "service", actorIdentityId: "svc-other-test" },
      } as unknown as ReturnType<typeof buildCertificationResult>["certifier"],
    });
    const evaluation = evaluateCertification(untrusted, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("certifier_untrusted");
  });

  it("detects alteration of a certification result", () => {
    const original = buildCertificationResult();
    const altered = { ...original, status: "passed" as const, evidence: [] };
    expect(
      isCertificationResultUnmodified(
        original,
        altered as unknown as typeof original,
      ),
    ).toBe(false);
    expect(isCertificationResultUnmodified(original, original)).toBe(true);
  });
});

describe("QA certification — ownership and expiry rules", () => {
  it("rejects a validity window longer than the maximum", () => {
    const longLived = buildCertificationResult({
      issuedAt: "2026-01-01T00:00:00.000Z",
      expiresAt: "2026-12-31T00:00:00.000Z",
    });
    const evaluation = evaluateCertification(longLived, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("expiry_invalid");
  });

  it("rejects an expiry that is not after the issue time", () => {
    const inverted = buildCertificationResult({
      issuedAt: "2026-01-10T00:00:00.000Z",
      expiresAt: "2026-01-05T00:00:00.000Z",
    });
    const evaluation = evaluateCertification(inverted, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("expiry_invalid");
  });

  it("rejects ownership with an empty owner identity", () => {
    const ownerless = buildCertificationResult({
      ownership: {
        ownerType: "team",
        ownerIdentityId: " ",
        accountableFunction: "quality_assurance",
      },
    });
    const evaluation = evaluateCertification(ownerless, expectation(), NOW);
    expect(evaluation.valid).toBe(false);
    expect(evaluation.reasonCodes).toContain("ownership_invalid");
  });
});

describe("QA certification — regression-triggered recertification", () => {
  it("triggers recertification when a regression is detected", () => {
    const trigger = evaluateRecertificationTrigger({
      certification: buildCertificationResult(),
      currentArtifact: buildGovernedArtifact(),
      regressionEvidenceRefs: [
        buildEvidenceReference({
          evidenceId: "evidence-regression-1",
          kind: "regression_suite",
          ref: "qualivanta://evidence/regression-1",
        }),
      ],
      now: NOW,
    });
    expect(trigger.required).toBe(true);
    expect(trigger.reasonCodes).toContain("regression_detected");
  });

  it("triggers recertification when the governed artifact changes", () => {
    const trigger = evaluateRecertificationTrigger({
      certification: buildCertificationResult(),
      currentArtifact: buildGovernedArtifact({
        promptVersion: {
          promptVersionId: "promptver-test-2",
          contentHash: "6".repeat(64),
        },
      }),
      now: NOW,
    });
    expect(trigger.required).toBe(true);
    expect(trigger.reasonCodes).toContain("artifact_mismatch");
  });

  it("does not trigger recertification for an unchanged, current certification", () => {
    const trigger = evaluateRecertificationTrigger({
      certification: buildCertificationResult(),
      currentArtifact: buildGovernedArtifact(),
      now: NOW,
    });
    expect(trigger.required).toBe(false);
  });

  it("builds a regression recertification request carrying regression evidence", () => {
    const previousRequest = buildCertificationRequest();
    const regressionRef = buildEvidenceReference({
      evidenceId: "evidence-regression-1",
      kind: "regression_suite",
      ref: "qualivanta://evidence/regression-1",
    });
    const request = createRecertificationRequest({
      previousRequest,
      newId: "certreq-test-2",
      newIdempotencyKey: "idem-test-00000002",
      regressionEvidenceRefs: [regressionRef],
      requestedAt: "2026-01-20T00:00:00.000Z",
    });
    expect(request.id).toBe("certreq-test-2");
    expect(request.reason).toBe("regression");
    expect(request.regressionEvidenceRefs).toHaveLength(1);
    expect(request.artifact).toEqual(previousRequest.artifact);
  });

  it("requires regression evidence for a regression recertification request", () => {
    expect(() =>
      createRecertificationRequest({
        previousRequest: buildCertificationRequest(),
        newId: "certreq-test-2",
        newIdempotencyKey: "idem-test-00000002",
        regressionEvidenceRefs: [],
        requestedAt: "2026-01-20T00:00:00.000Z",
      }),
    ).toThrow(/regression recertification requires/);
  });
});

describe("QA certification — tamper-evident status history", () => {
  const actor = {
    actorType: "service" as const,
    actorIdentityId: "svc-qualivanta-test",
  };

  it("chains status records and verifies an intact history", () => {
    const first = buildCertificationStatusRecord({
      id: "certstatus-1",
      certificationId: "certres-test-1",
      fromStatus: null,
      toStatus: "pending",
      actor,
      occurredAt: "2026-01-01T00:00:00.000Z",
      correlationId: "corr-test-00000001",
      previousRecordHash: "GENESIS",
    });
    const second = buildCertificationStatusRecord({
      id: "certstatus-2",
      certificationId: "certres-test-1",
      fromStatus: "pending",
      toStatus: "passed",
      actor,
      occurredAt: "2026-01-02T00:00:00.000Z",
      correlationId: "corr-test-00000001",
      previousRecordHash: first.recordHash,
    });
    expect(verifyCertificationStatusHistory([first, second])).toBe(-1);
  });

  it("detects tampering with a status record", () => {
    const first = buildCertificationStatusRecord({
      id: "certstatus-1",
      certificationId: "certres-test-1",
      fromStatus: null,
      toStatus: "pending",
      actor,
      occurredAt: "2026-01-01T00:00:00.000Z",
      correlationId: "corr-test-00000001",
      previousRecordHash: "GENESIS",
    });
    const tampered = { ...first, toStatus: "passed" as const };
    expect(verifyCertificationStatusHistory([tampered])).toBe(0);
  });

  it("rejects an invalid status transition", () => {
    expect(() =>
      buildCertificationStatusRecord({
        id: "certstatus-3",
        certificationId: "certres-test-1",
        fromStatus: "passed",
        toStatus: "pending",
        actor,
        occurredAt: "2026-01-03T00:00:00.000Z",
        correlationId: "corr-test-00000001",
        previousRecordHash: "GENESIS",
      }),
    ).toThrow(/invalid certification status transition/);
  });

  it("applies a valid revocation and records the revocation time", () => {
    const revoked = applyCertificationStatusChange(
      buildCertificationResult(),
      "revoked",
      {
        actor,
        reason: "defect found",
        occurredAt: "2026-01-05T00:00:00.000Z",
        correlationId: "corr-test-00000001",
      },
    );
    expect(revoked.status).toBe("revoked");
    expect(revoked.revokedAt).toBe("2026-01-05T00:00:00.000Z");
    expect(revoked.revokedReason).toBe("defect found");
  });
});

describe("QA certification \u2014 verified decision from a trusted signer", () => {
  const trust = { verifySignature: testSignatureVerifier };

  it("allows promotion only for a valid decision signed by a trusted signer", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      buildCertificationResult(),
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(true);
    expect(decision.reasonCode).toBe("certification_valid");
  });

  it("blocks promotion for an unknown signer even with a valid signature", () => {
    const unknownSigner = signCertificationResult(
      buildCertificationResult({
        certifier: {
          system: "qualivanta",
          signerKeyId: "signerkey-unknown-1",
          signature: "placeholder",
          actor: {
            actorType: "service",
            actorIdentityId: "svc-qualivanta-test",
          },
        },
      }),
    );
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      unknownSigner,
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certifier_untrusted");
    expect(decision.reasons.join(" ")).toContain("not trusted");
  });

  it("blocks promotion when the signer key is trusted but the signature is invalid", () => {
    const tampered = buildCertificationResult();
    const invalid = {
      ...tampered,
      certifier: { ...tampered.certifier, signature: "forged-signature" },
    };
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      invalid,
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_signature_invalid");
  });

  it("fails closed when no signature verifier is supplied", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      buildCertificationResult(),
      {},
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certifier_untrusted");
  });

  it("blocks promotion for a revoked certification", () => {
    const revoked = buildCertificationResult({
      status: "revoked",
      revokedAt: "2026-01-05T00:00:00.000Z",
      revokedReason: "defect found",
      statusChangedAt: "2026-01-05T00:00:00.000Z",
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      revoked,
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_revoked");
  });

  it("blocks promotion for a superseded certification", () => {
    const superseded = buildCertificationResult({
      status: "superseded",
      supersededByCertificationId: "certres-test-2",
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      superseded,
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certification_superseded");
  });

  it("blocks promotion for a wrong-release result (different commit)", () => {
    const wrongRelease = buildCertificationResult({
      artifact: buildGovernedArtifact({ commitSha: "f".repeat(40) }),
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      wrongRelease,
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("commit_mismatch");
    expect(decision.reasons.join(" ")).toContain("commit");
  });

  it("blocks promotion for a wrong-release result (different artifact version)", () => {
    const wrongRelease = buildCertificationResult({
      artifact: buildGovernedArtifact({ artifactVersion: "2.0.0" }),
    });
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement(),
      wrongRelease,
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("artifact_mismatch");
  });

  it("blocks promotion when the release gate trusts a different signer key", () => {
    const decision = evaluateReleaseGate(
      buildReleaseGateRequirement({
        trustedSignerKeyIds: ["signerkey-other-1"],
      }),
      buildCertificationResult(),
      trust,
      NOW,
    );
    expect(decision.allowed).toBe(false);
    expect(decision.reasonCode).toBe("certifier_untrusted");
  });
});

describe("QA certification — GOLD ownership boundary", () => {
  it("accepts GOLD designation only from QUALIVANTA", () => {
    expect(isGoldDesignationOwnedByQualivanta("qualivanta")).toBe(true);
    expect(() =>
      assertGoldDesignationOwnedByQualivanta("qualivanta"),
    ).not.toThrow();
  });

  it("rejects GOLD designation from any non-QUALIVANTA source", () => {
    expect(isGoldDesignationOwnedByQualivanta("ai_hub")).toBe(false);
    expect(isGoldDesignationOwnedByQualivanta("regivanta")).toBe(false);
    expect(() => assertGoldDesignationOwnedByQualivanta("ai_hub")).toThrow(
      /QUALIVANTA/,
    );
  });
});

describe("QUALIVANTA retest request — authorization and scope guards", () => {
  it("accepts an explicitly authorized, non-AI REGIVANTA retest request", () => {
    const request = buildQualivantaRetestRequest({
      id: "retestreq-test-1",
      tenantId: "tenant-test-a",
      organizationId: "org-test-a",
      environmentId: "env-test-1",
      connectedSystemId: "sys-test-1",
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
      requestedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(request.requestingSystem).toBe("regivanta");
    const evaluation = evaluateQualivantaRetestRequest(request, expectation());
    expect(evaluation.ok).toBe(true);
    expect(evaluation.reasonCodes).toEqual([]);
  });

  it("rejects an AI requester", () => {
    expect(() =>
      buildQualivantaRetestRequest({
        id: "retestreq-ai-1",
        tenantId: "tenant-test-a",
        organizationId: "org-test-a",
        environmentId: "env-test-1",
        connectedSystemId: "sys-test-1",
        requestedBy: { actorType: "ai", actorIdentityId: "ai-agent-1" },
        authorization: buildRetestAuthorization(),
        targetCertificationId: "certres-test-1",
        artifact: buildGovernedArtifact(),
        reason: "ai requested retest",
        correlationId: "corr-test-00000001",
        traceId: "trace-test-00000001",
        idempotencyKey: "idem-retest-ai-1",
        requestedAt: "2026-01-01T00:00:00.000Z",
      }),
    ).toThrow(/retest_requester_untrusted/);
  });

  it("rejects a self-authorized retest request (requester is the authorizer)", () => {
    const request = buildRetestRequestFixture({
      requestedBy: {
        actorType: "service",
        actorIdentityId: "svc-regivanta-test",
      },
      authorization: buildRetestAuthorization({
        authorizedBy: {
          actorType: "service",
          actorIdentityId: "svc-regivanta-test",
        },
      }),
    });
    const evaluation = evaluateQualivantaRetestRequest(request, expectation());
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_self_authorized");
  });

  it("rejects an AI authorizer", () => {
    const request = buildRetestRequestFixture({
      authorization: buildRetestAuthorization({
        authorizedBy: { actorType: "ai", actorIdentityId: "ai-agent-1" },
      }),
    });
    const evaluation = evaluateQualivantaRetestRequest(request, expectation());
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_authorization_untrusted");
  });

  it("rejects a retest request whose artifact does not match the target", () => {
    const request = buildRetestRequestFixture({
      artifact: buildGovernedArtifact({ commitSha: "a".repeat(40) }),
    });
    const evaluation = evaluateQualivantaRetestRequest(request, expectation());
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_artifact_mismatch");
  });

  it("rejects a retest request whose scope does not match", () => {
    const request = buildRetestRequestFixture();
    const evaluation = evaluateQualivantaRetestRequest(
      request,
      expectation({ tenantId: "tenant-other" }),
    );
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_scope_mismatch");
  });
});
