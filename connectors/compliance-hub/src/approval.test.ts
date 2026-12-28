/**
 * Tests for `require_approval` verification.
 *
 * Proves that a `require_approval` decision never authorizes execution, that
 * an approval is verified only when it is approved, independent, fresh, and
 * bound to the exact action fingerprint, scope, and policy version, and that
 * the approver identity is resolved from a trusted source rather than supplied
 * by the caller.
 */

import { describe, expect, it } from "vitest";
import type { ApprovalRequest, ComplianceDecision } from "@fsts/contracts";
import {
  verifyApprovalForRequireApproval,
  type ApproverIdentityVerifier,
  type TrustedApproverIdentityResult,
} from "./approval.js";

const NOW = new Date("2026-06-01T12:00:00.000Z");
const NOW_ISO = NOW.toISOString();
const EXPIRES_ISO = new Date(NOW.getTime() + 10 * 60_000).toISOString();
const FINGERPRINT = "a".repeat(64);

function decision(
  overrides: Partial<ComplianceDecision> = {},
): ComplianceDecision {
  return {
    contractVersion: "v1",
    decisionId: "dec_0001",
    decisionRequestId: "dr_1",
    decision: "require_approval",
    reasonCode: "APPROVAL_REQUIRED",
    policyId: "pol-1",
    policyVersionId: "polv-1",
    policyVersion: "1.2.0",
    scope: {
      tenantId: "tenant-a",
      organizationId: "org-a",
      environmentId: "env-1",
      connectedSystemId: "sys-1",
      actionId: "crm.contact.update",
      actionFingerprint: FINGERPRINT,
      dataClassification: "internal",
    },
    correlationId: "corr-12345678",
    decidedAt: NOW_ISO,
    expiresAt: EXPIRES_ISO,
    obligations: [],
    evidenceRequirements: [],
    signature: {
      algorithm: "HMAC-SHA256",
      keyId: "key-1",
      value: "c2lnbmF0dXJlLXZhbHVlLTAwMDE=",
    },
    ...overrides,
  };
}

function approval(overrides: Partial<ApprovalRequest> = {}): ApprovalRequest {
  return {
    contractVersion: "v1",
    id: "appr-0001",
    tenantId: "tenant-a",
    organizationId: "org-a",
    environmentId: "env-1",
    connectedSystemId: "sys-1",
    requestingAiIdentityId: "ai-1",
    agentVersionId: "agent-v1",
    category: "high_risk_tool_execution",
    riskLevel: "high",
    requestedAction: "crm.contact.update on tenant-a",
    parametersIntegrityHash: FINGERPRINT,
    parametersRef: "params-ref-1",
    requiredByPolicyVersionId: "polv-1",
    state: "approved",
    expiresAt: EXPIRES_ISO,
    correlationId: "corr-12345678",
    idempotencyKey: "idem-12345678",
    requestedAt: NOW_ISO,
    ...overrides,
  };
}

/** A trusted source that resolves `human-1` for the presented approval. */
function trustedSource(
  identity: string = "human-1",
  source: string = "compliance-core-approval-record",
): ApproverIdentityVerifier {
  return {
    verify: () => ({
      verified: true,
      approverIdentityId: identity,
      source,
    }),
  };
}

function baseInput(
  verifier: ApproverIdentityVerifier = trustedSource(),
  overrides: Partial<
    Parameters<typeof verifyApprovalForRequireApproval>[0]
  > = {},
) {
  return {
    decision: decision(),
    approval: approval(),
    approverIdentityVerifier: verifier,
    expectedAiIdentityId: "ai-1",
    expectedAgentVersionId: "agent-v1",
    now: NOW,
    ...overrides,
  };
}

describe("verifyApprovalForRequireApproval", () => {
  it("verifies a fully bound, approved, independent, fresh approval", async () => {
    const result = await verifyApprovalForRequireApproval(baseInput());
    expect(result.verified).toBe(true);
    expect(result.code).toBe("verified");
    expect(result.approverIdentityId).toBe("human-1");
    expect(result.approverSource).toBe("compliance-core-approval-record");
  });

  it("rejects a decision that is not require_approval", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), { decision: decision({ decision: "allow" }) }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("decision_not_require_approval");
  });

  it("rejects a pending approval", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), { approval: approval({ state: "pending" }) }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_not_approved");
  });

  it("rejects a rejected approval", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), { approval: approval({ state: "rejected" }) }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_not_approved");
  });

  it("rejects self-approval by the requesting AI", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource("ai-1")),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_self_approved");
  });

  it("rejects an expired approval", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), {
        now: new Date(NOW.getTime() + 20 * 60_000),
      }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_expired");
  });

  it("rejects an approval bound to a different action fingerprint", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), {
        approval: approval({ parametersIntegrityHash: "b".repeat(64) }),
      }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_scope_mismatch");
  });

  it("rejects an approval for a different tenant", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), {
        approval: approval({ tenantId: "tenant-b" }),
      }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_scope_mismatch");
  });

  it("rejects an approval for a different environment", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), {
        approval: approval({ environmentId: "env-2" }),
      }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_scope_mismatch");
  });

  it("rejects an approval required by a different policy version", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), {
        approval: approval({ requiredByPolicyVersionId: "polv-2" }),
      }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_policy_mismatch");
  });

  it("rejects an approval requested by a different AI identity", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), {
        approval: approval({ requestingAiIdentityId: "ai-2" }),
      }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_identity_mismatch");
  });

  it("rejects an approval requested for a different agent version", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource(), {
        approval: approval({ agentVersionId: "agent-v2" }),
      }),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_agent_version_mismatch");
  });
});

describe("verifyApprovalForRequireApproval — trusted approver identity", () => {
  it("fails closed when the trusted source reports the identity as unverified", async () => {
    const verifier: ApproverIdentityVerifier = {
      verify: (): TrustedApproverIdentityResult => ({
        verified: false,
        reason: "approval record not signed by a trusted authority",
      }),
    };
    const result = await verifyApprovalForRequireApproval(baseInput(verifier));
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approver_identity_untrusted");
    expect(result.approverIdentityId).toBeUndefined();
  });

  it("fails closed when the trusted source throws", async () => {
    const verifier: ApproverIdentityVerifier = {
      verify: () => {
        throw new Error("identity provider unreachable");
      },
    };
    const result = await verifyApprovalForRequireApproval(baseInput(verifier));
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approver_identity_untrusted");
  });

  it("fails closed when the trusted source returns an empty identity", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource("")),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approver_identity_untrusted");
  });

  it("fails closed when the trusted source returns no source identifier", async () => {
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource("human-1", "")),
    );
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approver_identity_untrusted");
  });

  it("fails closed when the trusted source returns a malformed result", async () => {
    const verifier = {
      verify: () => null,
    } as unknown as ApproverIdentityVerifier;
    const result = await verifyApprovalForRequireApproval(baseInput(verifier));
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approver_identity_untrusted");
  });

  it("uses the identity resolved by the trusted source, never one smuggled onto the approval payload", async () => {
    // Even if a caller injects an `approverIdentityId` onto the approval
    // object, the verifier result is authoritative.
    const tamperedApproval = {
      ...approval(),
      approverIdentityId: "human-spoofed",
    } as ApprovalRequest;
    const result = await verifyApprovalForRequireApproval(
      baseInput(trustedSource("human-1"), { approval: tamperedApproval }),
    );
    expect(result.verified).toBe(true);
    expect(result.approverIdentityId).toBe("human-1");
    expect(result.approverIdentityId).not.toBe("human-spoofed");
  });

  it("passes the approval and decision to the trusted source", async () => {
    let seenApprovalId: string | undefined;
    let seenDecisionId: string | undefined;
    const verifier: ApproverIdentityVerifier = {
      verify: ({ approval: a, decision: d }) => {
        seenApprovalId = a.id;
        seenDecisionId = d.decisionId;
        return {
          verified: true,
          approverIdentityId: "human-1",
          source: "compliance-core-approval-record",
        };
      },
    };
    const result = await verifyApprovalForRequireApproval(baseInput(verifier));
    expect(result.verified).toBe(true);
    expect(seenApprovalId).toBe("appr-0001");
    expect(seenDecisionId).toBe("dec_0001");
  });

  it("supports an asynchronous trusted source", async () => {
    const verifier: ApproverIdentityVerifier = {
      verify: async () => ({
        verified: true,
        approverIdentityId: "human-1",
        source: "identity-provider",
      }),
    };
    const result = await verifyApprovalForRequireApproval(baseInput(verifier));
    expect(result.verified).toBe(true);
    expect(result.approverSource).toBe("identity-provider");
  });
});
