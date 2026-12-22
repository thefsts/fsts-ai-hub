/**
 * FSTS AI Hub — QA and operations ownership contract tests (Phase 2 P0).
 *
 * Asserts the ownership boundary between the AI Hub, QUALIVANTA, and REGIVANTA:
 * GOLD is QUALIVANTA-owned, REGIVANTA may request authorized QUALIVANTA
 * retesting, an operational acknowledgement is never regulatory approval, and
 * the Bridge V1 reconciliation blocker is recorded rather than invented.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  BRIDGE_V1_RECONCILIATION_BLOCKER,
  BRIDGE_V1_REQUESTED_ARTIFACTS,
  OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL,
  QA_OPERATIONS_CONTRACT_VERSION,
  QUALIVANTA_OWNED_CAPABILITIES,
  REGIVANTA_OWNED_CAPABILITIES,
  REGIVANTA_REQUESTABLE_CAPABILITIES,
  REGULATORY_HANDOFF_FROZEN_VERSION,
  assertGoldDesignationOwnedByQualivanta,
  assertRegulatoryHandoffFrozenAtV1,
  canSatisfyRegulatoryApproval,
  evaluateQualivantaRetestRequest,
  isGoldDesignationOwnedByQualivanta,
  isOperationalAcknowledgement,
  isOperationalAcknowledgementWellFormed,
  isRegulatoryHandoffFrozenAtV1,
  type OperationalAcknowledgement,
  type QualivantaRetestRequest,
} from "./index.js";

const ARTIFACT = {
  artifactId: "artifact-test-1",
  artifactVersion: "1.0.0",
  commitSha: "a".repeat(40),
  modelProvider: {
    providerKey: "provider-test-1",
    modelKey: "model-test-1",
    configurationHash: "1".repeat(64),
    configurationRef: "configref-test-1",
  },
  promptVersion: {
    promptVersionId: "promptver-test-1",
    contentHash: "2".repeat(64),
  },
  workflowVersion: {
    workflowVersionId: "workflowver-test-1",
    contentHash: "3".repeat(64),
  },
  toolPermissions: {
    toolPermissionSetId: "toolperms-test-1",
    permissionsHash: "4".repeat(64),
  },
  policyVersion: {
    policyVersionId: "policyver-test-1",
    policyHash: "5".repeat(64),
  },
  evaluationSuite: {
    evaluationSuiteId: "evalsuite-test-1",
    evaluationSuiteVersion: "1.0.0",
    manifestHash: "6".repeat(64),
  },
  dataClassificationScope: ["internal"],
};

function retestRequest(
  overrides: Partial<QualivantaRetestRequest> = {},
): QualivantaRetestRequest {
  return {
    contractVersion: QA_OPERATIONS_CONTRACT_VERSION,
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
    authorization: {
      authorizedBy: { actorType: "human", actorIdentityId: "qa-owner-test-1" },
      authorizationReference: "retest-auth-test-1",
      scope: "qualivanta_retest",
      authorizedAt: "2026-01-01T00:00:00.000Z",
    },
    targetCertificationId: "certres-test-1",
    artifact: ARTIFACT,
    reason: "post-release operational monitoring requested retesting",
    correlationId: "corr-test-00000001",
    traceId: "trace-test-00000001",
    idempotencyKey: "idem-retest-00000001",
    requestedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

const EXPECTED = {
  tenantId: "tenant-test-a",
  organizationId: "org-test-a",
  environmentId: "env-test-1",
  connectedSystemId: "sys-test-1",
  artifact: ARTIFACT,
};

function operationalAck(
  overrides: Partial<OperationalAcknowledgement> = {},
): OperationalAcknowledgement {
  return {
    contractVersion: QA_OPERATIONS_CONTRACT_VERSION,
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
    acknowledgedAt: "2026-01-01T00:00:00.000Z",
    correlationId: "corr-test-00000001",
    externalReference: "regivanta-ops-ref-test-1",
    ...overrides,
  };
}

describe("QA operations ownership boundary", () => {
  it("records QUALIVANTA as owner of QA evidence, release assurance, and GOLD", () => {
    expect(QUALIVANTA_OWNED_CAPABILITIES).toEqual([
      "qa_evidence",
      "release_assurance",
      "gold",
    ]);
  });

  it("records REGIVANTA as owner of operational monitoring and requester of retesting", () => {
    expect(REGIVANTA_OWNED_CAPABILITIES).toEqual(["operational_monitoring"]);
    expect(REGIVANTA_REQUESTABLE_CAPABILITIES).toEqual([
      "authorized_qualivanta_retesting",
    ]);
  });

  it("records the Bridge V1 reconciliation blocker without inventing a contract", () => {
    expect(BRIDGE_V1_RECONCILIATION_BLOCKER.code).toBe("bridge_v1_unavailable");
    expect(BRIDGE_V1_RECONCILIATION_BLOCKER.status).toBe("unreconciled");
    expect(BRIDGE_V1_RECONCILIATION_BLOCKER.reason).toContain("Bridge V1");
  });

  it("requests the versioned Bridge V1 contract and fixtures from the owners", () => {
    expect(BRIDGE_V1_REQUESTED_ARTIFACTS.length).toBeGreaterThan(0);
    expect(
      BRIDGE_V1_REQUESTED_ARTIFACTS.some((artifact) =>
        artifact.includes("versioned Bridge V1 producer contract"),
      ),
    ).toBe(true);
    expect(
      BRIDGE_V1_REQUESTED_ARTIFACTS.some((artifact) =>
        artifact.includes("producer-owned fixtures"),
      ),
    ).toBe(true);
  });
});

describe("Regulatory handoff frozen at v1", () => {
  it("accepts v1 as the frozen handoff version", () => {
    expect(REGULATORY_HANDOFF_FROZEN_VERSION).toBe("v1");
    expect(isRegulatoryHandoffFrozenAtV1("v1")).toBe(true);
    expect(() => assertRegulatoryHandoffFrozenAtV1("v1")).not.toThrow();
  });

  it("fails closed when a caller tries to advance past v1", () => {
    expect(isRegulatoryHandoffFrozenAtV1("v2")).toBe(false);
    expect(() => assertRegulatoryHandoffFrozenAtV1("v2")).toThrow(
      /frozen at v1 until Bridge V1 is reconciled/,
    );
  });
});

describe("GOLD ownership guard", () => {
  it("accepts only QUALIVANTA as the GOLD source", () => {
    expect(isGoldDesignationOwnedByQualivanta("qualivanta")).toBe(true);
    expect(() =>
      assertGoldDesignationOwnedByQualivanta("qualivanta"),
    ).not.toThrow();
  });

  it("rejects any non-QUALIVANTA GOLD source", () => {
    expect(isGoldDesignationOwnedByQualivanta("ai_hub")).toBe(false);
    expect(() => assertGoldDesignationOwnedByQualivanta("regivanta")).toThrow();
  });
});

describe("QUALIVANTA retest request contract", () => {
  it("accepts an explicitly authorized, non-AI REGIVANTA retest request", () => {
    const evaluation = evaluateQualivantaRetestRequest(
      retestRequest(),
      EXPECTED,
    );
    expect(evaluation.ok).toBe(true);
    expect(evaluation.reasonCodes).toEqual([]);
  });

  it("rejects an AI requester", () => {
    const evaluation = evaluateQualivantaRetestRequest(
      retestRequest({
        requestedBy: { actorType: "ai", actorIdentityId: "ai-agent-1" },
      }),
      EXPECTED,
    );
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_requester_untrusted");
  });

  it("rejects an AI authorizer", () => {
    const evaluation = evaluateQualivantaRetestRequest(
      retestRequest({
        authorization: {
          authorizedBy: { actorType: "ai", actorIdentityId: "ai-agent-1" },
          authorizationReference: "retest-auth-test-1",
          scope: "qualivanta_retest",
          authorizedAt: "2026-01-01T00:00:00.000Z",
        },
      }),
      EXPECTED,
    );
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_authorization_untrusted");
  });

  it("rejects a self-authorized retest request", () => {
    const evaluation = evaluateQualivantaRetestRequest(
      retestRequest({
        authorization: {
          authorizedBy: {
            actorType: "service",
            actorIdentityId: "svc-regivanta-test",
          },
          authorizationReference: "retest-auth-test-1",
          scope: "qualivanta_retest",
          authorizedAt: "2026-01-01T00:00:00.000Z",
        },
      }),
      EXPECTED,
    );
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_self_authorized");
  });

  it("rejects an artifact mismatch", () => {
    const evaluation = evaluateQualivantaRetestRequest(
      retestRequest({ artifact: { ...ARTIFACT, commitSha: "b".repeat(40) } }),
      EXPECTED,
    );
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_artifact_mismatch");
  });

  it("rejects a scope mismatch", () => {
    const evaluation = evaluateQualivantaRetestRequest(retestRequest(), {
      ...EXPECTED,
      tenantId: "tenant-other",
    });
    expect(evaluation.ok).toBe(false);
    expect(evaluation.reasonCodes).toContain("retest_scope_mismatch");
  });
});

describe("Operational acknowledgement is not regulatory approval", () => {
  it("declares the boundary explicitly", () => {
    expect(OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL).toBe(true);
  });

  it("recognizes a well-formed, non-AI operational acknowledgement", () => {
    const ack = operationalAck();
    expect(isOperationalAcknowledgement(ack)).toBe(true);
    expect(isOperationalAcknowledgementWellFormed(ack)).toBe(true);
  });

  it("rejects an AI actor in an operational acknowledgement", () => {
    const ack = operationalAck({
      acknowledgedBy: { actorType: "ai", actorIdentityId: "ai-agent-1" },
    });
    expect(isOperationalAcknowledgementWellFormed(ack)).toBe(false);
  });

  it("can never satisfy a regulatory-approval requirement", () => {
    expect(canSatisfyRegulatoryApproval(operationalAck())).toBe(false);
  });
});
