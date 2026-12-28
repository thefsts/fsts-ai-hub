/**
 * Tests for `require_approval` verification.
 *
 * Proves that a `require_approval` decision never authorizes execution and that
 * an approval is verified only when it is approved, independent, fresh, and
 * bound to the exact action fingerprint, scope, and policy version.
 */

import { describe, expect, it } from "vitest";
import type { ApprovalRequest, ComplianceDecision } from "@fsts/contracts";
import { verifyApprovalForRequireApproval } from "./approval.js";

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

describe("verifyApprovalForRequireApproval", () => {
  it("verifies a fully bound, approved, independent, fresh approval", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval(),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(true);
    expect(result.code).toBe("verified");
  });

  it("rejects a decision that is not require_approval", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision({ decision: "allow" }),
      approval: approval(),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("decision_not_require_approval");
  });

  it("rejects a pending approval", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ state: "pending" }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_not_approved");
  });

  it("rejects a rejected approval", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ state: "rejected" }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_not_approved");
  });

  it("rejects self-approval by the requesting AI", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval(),
      approverIdentityId: "ai-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_self_approved");
  });

  it("rejects an expired approval", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval(),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: new Date(NOW.getTime() + 20 * 60_000),
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_expired");
  });

  it("rejects an approval bound to a different action fingerprint", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ parametersIntegrityHash: "b".repeat(64) }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_scope_mismatch");
  });

  it("rejects an approval for a different tenant", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ tenantId: "tenant-b" }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_scope_mismatch");
  });

  it("rejects an approval for a different environment", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ environmentId: "env-2" }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_scope_mismatch");
  });

  it("rejects an approval required by a different policy version", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ requiredByPolicyVersionId: "polv-2" }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_policy_mismatch");
  });

  it("rejects an approval requested by a different AI identity", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ requestingAiIdentityId: "ai-2" }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_identity_mismatch");
  });

  it("rejects an approval requested for a different agent version", () => {
    const result = verifyApprovalForRequireApproval({
      decision: decision(),
      approval: approval({ agentVersionId: "agent-v2" }),
      approverIdentityId: "human-1",
      expectedAiIdentityId: "ai-1",
      expectedAgentVersionId: "agent-v1",
      now: NOW,
    });
    expect(result.verified).toBe(false);
    expect(result.code).toBe("approval_agent_version_mismatch");
  });
});
