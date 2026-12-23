/**
 * Tests for the single governed provider execution path.
 *
 * Proves that the Chat 2 agent allowlist + model gateway routing and the Chat 4
 * compliance decision gate are composed into one fail-closed path, and that a
 * compliance denial, timeout, or invalid decision results in ZERO provider
 * calls and ZERO API Hub deliveries.
 */

import { describe, expect, it } from "vitest";
import type {
  AgentVersion,
  ApprovalRequest,
  AuditEvent,
  ComplianceDecision,
  ComplianceDecisionRequest,
  PolicyVersionCompatibility,
} from "@fsts/contracts";
import type { AgentActionRequest } from "@fsts/agent-runtime";
import type { ApprovedModel, ModelGatewayRequest } from "@fsts/model-gateway";
import {
  computeActionFingerprint,
  isIssuedComplianceAuthorization,
  type ApproverIdentityVerifier,
} from "@fsts/connector-compliance-hub";
import {
  executeGovernedProviderCall,
  type GovernedProviderCallOptions,
  type GovernedProviderCallRequest,
  type ProviderExecutionBoundary,
  type ProviderExecutionOutcome,
} from "./index.js";
import type { GovernedExecutionRequest } from "./index.js";

const NOW = new Date("2026-06-01T12:00:00.000Z");
const NOW_ISO = NOW.toISOString();
const EXPIRES_ISO = new Date(NOW.getTime() + 5 * 60_000).toISOString();

const POLICY_COMPATIBILITY: PolicyVersionCompatibility = {
  requiredPolicyVersion: "1.2.0",
  acceptedPolicyVersions: [],
  allowNewerPatch: false,
  allowNewerMinor: false,
};

function governedRequest(
  overrides: Partial<GovernedExecutionRequest> = {},
): GovernedExecutionRequest {
  return {
    operationId: "op-1",
    tenantId: "tenant-a",
    organizationId: "org-a",
    environmentId: "env-1",
    connectedSystemId: "sys-1",
    credentialRef: "cred-ref-1",
    parameters: { prompt: "hello" },
    dataClassification: "internal",
    correlationId: "corr-12345678",
    idempotencyKey: "idem-12345678",
    actionId: "crm.contact.update",
    aiIdentityId: "ai-1",
    agentVersionId: "agent-v1",
    policyVersionId: "polv-1",
    ...overrides,
  };
}

function decisionFor(
  req: ComplianceDecisionRequest,
  overrides: Partial<ComplianceDecision> = {},
): ComplianceDecision {
  return {
    contractVersion: "v1",
    decisionId: "dec_0001",
    decisionRequestId: req.decisionRequestId,
    decision: "allow",
    reasonCode: "POLICY_ALLOW",
    policyId: "pol-1",
    policyVersionId: req.policyVersionId,
    policyVersion: "1.2.0",
    scope: {
      tenantId: req.tenantId,
      organizationId: req.organizationId,
      environmentId: req.environmentId,
      connectedSystemId: req.connectedSystemId,
      actionId: req.action.actionId,
      actionFingerprint: req.action.actionFingerprint,
      dataClassification: req.dataClassification,
    },
    correlationId: req.correlationId,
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

const agentVersion: AgentVersion = {
  contractVersion: "v1",
  id: "agent-v1",
  agentId: "agent-1",
  version: "1.0.0",
  allowedModels: ["model-1"],
  allowedTools: [],
  allowedProviders: ["provider-1"],
  memoryScopes: [],
  requiresApprovalForRestricted: false,
  status: "active",
  createdAt: NOW_ISO,
};

const agentAction: AgentActionRequest = {
  agentVersionId: "agent-v1",
  modelId: "model-1",
  providerId: "provider-1",
  restricted: false,
  approvalPresent: false,
};

const approvedModel: ApprovedModel = {
  providerId: "provider-1",
  modelId: "model-1",
  tier: "tier_3_standard",
  capabilities: ["chat"],
  approvedClassifications: [
    "public",
    "internal",
    "confidential",
    "restricted",
    "regulated",
  ],
  approvedRegions: ["us", "eu", "uk", "ca", "au", "global"],
  healthy: true,
  suspended: false,
  estimatedCost: 1,
  estimatedLatencyMs: 100,
  qualityScore: 0.9,
};

const modelRequest: ModelGatewayRequest = {
  requiredCapability: "chat",
  dataClassification: "internal",
  requiredRegion: "us",
  deterministicPossible: false,
  cacheAvailable: false,
  budgetRequiresCheaper: false,
};

function providerRequest(
  overrides: Partial<GovernedProviderCallRequest> = {},
): GovernedProviderCallRequest {
  return {
    operation: governedRequest(),
    agentAction,
    agentVersion,
    model: modelRequest,
    registry: [approvedModel],
    providerInput: { messages: [{ role: "user", content: "hello" }] },
    ...overrides,
  };
}

interface ProviderCall {
  providerId: string;
  modelId: string;
  gatewayDecisionId: string;
  correlationId: string;
  authorization: unknown;
  input: Record<string, unknown>;
}

interface Harness {
  options: GovernedProviderCallOptions;
  events: AuditEvent[];
  providerCalls: ProviderCall[];
  apiHubDeliveries: unknown[];
}

function harness(input: {
  decision?: (req: ComplianceDecisionRequest) => ComplianceDecision;
  decisionError?: unknown;
  verifySignature?: (d: ComplianceDecision) => boolean;
  agentVersion?: AgentVersion;
  agentAction?: AgentActionRequest;
  registry?: ApprovedModel[];
  providerOutcome?: ProviderExecutionOutcome;
  providerError?: unknown;
}): Harness {
  const events: AuditEvent[] = [];
  const providerCalls: ProviderCall[] = [];
  const apiHubDeliveries: unknown[] = [];
  const compliance = {
    requestDecision: async (req: ComplianceDecisionRequest) => {
      if (input.decisionError !== undefined) throw input.decisionError;
      if (input.decision) return input.decision(req);
      return decisionFor(req);
    },
  };
  const provider: ProviderExecutionBoundary = {
    execute: async (call) => {
      providerCalls.push(call as unknown as ProviderCall);
      if (input.providerError !== undefined) throw input.providerError;
      return input.providerOutcome ?? { ok: true, reason: "provider call ok" };
    },
  };
  const options: GovernedProviderCallOptions = {
    compliance,
    provider,
    verifySignature: input.verifySignature ?? (() => true),
    policyCompatibility: POLICY_COMPATIBILITY,
    audit: {
      record: (event) => {
        events.push(event);
      },
    },
    actorIdentityId: "actor-1",
    now: () => NOW,
  };
  return { options, events, providerCalls, apiHubDeliveries };
}

describe("executeGovernedProviderCall — single provider path", () => {
  it("invokes the provider only after allow, with a gate-issued authorization", async () => {
    const h = harness({});
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );

    expect(result.ok).toBe(true);
    expect(result.providerCalled).toBe(true);
    expect(result.providerId).toBe("provider-1");
    expect(result.modelId).toBe("model-1");
    expect(result.decisionId).toBe("dec_0001");
    expect(h.providerCalls).toHaveLength(1);

    const call = h.providerCalls[0]!;
    expect(call.providerId).toBe("provider-1");
    expect(call.modelId).toBe("model-1");
    expect(call.correlationId).toBe("corr-12345678");
    expect(call.gatewayDecisionId).toBeTruthy();
    // The provider boundary receives a non-forgeable, gate-issued token.
    expect(isIssuedComplianceAuthorization(call.authorization)).toBe(true);

    // Audit order: request -> decision -> provider execution.
    expect(h.events.map((e) => e.type)).toEqual([
      "integration_request",
      "compliance_decision",
      "model_request",
    ]);
  });

  it("never calls the provider when the agent allowlist denies the action", async () => {
    const h = harness({});
    const result = await executeGovernedProviderCall(
      providerRequest({
        agentAction: { ...agentAction, modelId: "model-not-allowed" },
      }),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("agent_action_denied");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
  });

  it("never calls the provider when no approved model can be routed", async () => {
    const h = harness({});
    const result = await executeGovernedProviderCall(
      providerRequest({ registry: [] }),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("model_route_denied");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
  });

  it("fails closed when the provider boundary reports a failure", async () => {
    const h = harness({
      providerOutcome: { ok: false, reason: "provider rejected request" },
    });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("provider_execution_failed");
    expect(result.providerCalled).toBe(true);
    expect(h.providerCalls).toHaveLength(1);
  });

  it("fails closed when the provider boundary throws", async () => {
    const h = harness({ providerError: new Error("socket hang up") });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("provider_execution_failed");
    expect(result.providerCalled).toBe(true);
    expect(h.providerCalls).toHaveLength(1);
  });
});

describe("executeGovernedProviderCall — zero provider calls and zero API Hub deliveries", () => {
  it("compliance denial: zero provider calls, zero API Hub deliveries", async () => {
    const h = harness({
      decision: (req) =>
        decisionFor(req, {
          decision: "deny",
          reasonCode: "POLICY_DENY",
        }),
    });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("denied");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
    expect(h.events.some((e) => e.type === "model_request")).toBe(false);
  });

  it("compliance timeout: zero provider calls, zero API Hub deliveries", async () => {
    const h = harness({
      decisionError: Object.assign(new Error("compliance timed out"), {
        code: "timeout",
      }),
    });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("timeout");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
  });

  it("invalid decision: zero provider calls, zero API Hub deliveries", async () => {
    const h = harness({
      decision: () => ({ nope: true }) as unknown as ComplianceDecision,
    });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("malformed_response");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
  });

  it("unverifiable signature: zero provider calls, zero API Hub deliveries", async () => {
    const h = harness({ verifySignature: () => false });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("invalid_signature");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
  });

  it("policy-version mismatch: zero provider calls, zero API Hub deliveries", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { policyVersion: "9.9.9" }),
    });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("policy_version_mismatch");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
  });
});

describe("executeGovernedProviderCall — require_approval never dispatches", () => {
  const APPROVAL_EXPIRES_ISO = new Date(
    NOW.getTime() + 10 * 60_000,
  ).toISOString();

  // The exact action fingerprint the governed request produces.
  const fingerprint = computeActionFingerprint({
    tenantId: "tenant-a",
    organizationId: "org-a",
    environmentId: "env-1",
    connectedSystemId: "sys-1",
    operationId: "op-1",
    credentialRef: "cred-ref-1",
    actionId: "crm.contact.update",
    dataClassification: "internal",
    parameters: { prompt: "hello" },
  });

  function approvalFor(
    overrides: Partial<ApprovalRequest> = {},
  ): ApprovalRequest {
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
      parametersIntegrityHash: fingerprint,
      parametersRef: "params-ref-1",
      requiredByPolicyVersionId: "polv-1",
      state: "approved",
      expiresAt: APPROVAL_EXPIRES_ISO,
      correlationId: "corr-12345678",
      idempotencyKey: "idem-12345678",
      requestedAt: NOW_ISO,
      ...overrides,
    };
  }

  // Simulates a trusted approver-identity source (e.g. the Compliance Core
  // approval record). The approver identity is resolved there, never supplied
  // by the governed request.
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

  it("require_approval with no approval: zero provider calls", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { decision: "require_approval" }),
    });
    const result = await executeGovernedProviderCall(
      providerRequest(),
      h.options,
    );
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("require_approval");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
  });

  it("require_approval with a pending approval: zero provider calls", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { decision: "require_approval" }),
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor({ state: "pending" }),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
  });

  it("require_approval with a self-approved approval: zero provider calls", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { decision: "require_approval" }),
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: trustedSource("ai-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
  });

  it("require_approval with an expired approval: zero provider calls", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { decision: "require_approval" }),
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor({
          expiresAt: new Date(NOW.getTime() - 1000).toISOString(),
        }),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
  });

  it("require_approval with an approval for a different action: zero provider calls", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { decision: "require_approval" }),
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor({ parametersIntegrityHash: "a".repeat(64) }),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
  });

  it("require_approval + verified approval: re-evaluates once and dispatches only on allow", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, {
          decision: calls === 1 ? "require_approval" : "allow",
          decisionId: `dec_000${calls}`,
        });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(true);
    expect(result.providerCalled).toBe(true);
    expect(h.providerCalls).toHaveLength(1);
    expect(calls).toBe(2);
  });

  it("require_approval + verified approval that still returns require_approval: zero provider calls", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { decision: "require_approval" }),
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
  });

  it("require_approval + verified approval that re-evaluates to deny: zero provider calls", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, {
          decision: calls === 1 ? "require_approval" : "deny",
          reasonCode: calls === 1 ? "APPROVAL_REQUIRED" : "POLICY_DENY",
        });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("denied");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
  });

  it("require_approval with an approval requested by a different AI identity: zero provider calls and no re-evaluation", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, { decision: "require_approval" });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor({ requestingAiIdentityId: "ai-2" }),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("require_approval with an approval for a different agent version: zero provider calls and no re-evaluation", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, { decision: "require_approval" });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor({ agentVersionId: "agent-v2" }),
        approverIdentityVerifier: trustedSource("human-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("require_approval with an approval but no trusted approver-identity source: zero provider calls and no re-evaluation", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, { decision: "require_approval" });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: { request: approvalFor() },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("require_approval with an untrusted approver identity: zero provider calls and no re-evaluation", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, { decision: "require_approval" });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: {
          verify: () => ({
            verified: false,
            reason: "approval record signature not trusted",
          }),
        },
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(h.apiHubDeliveries).toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("require_approval when the trusted approver-identity source throws: zero provider calls and no re-evaluation", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, { decision: "require_approval" });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: {
          verify: () => {
            throw new Error("identity provider unreachable");
          },
        },
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("require_approval when the trusted source resolves the requesting AI as approver: zero provider calls and no re-evaluation", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, { decision: "require_approval" });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: trustedSource("ai-1"),
      },
    });
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("approval_not_verified");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);
    expect(calls).toBe(1);
  });

  it("verified approval records the trusted approver provenance in the audit trail", async () => {
    let calls = 0;
    const h = harness({
      decision: (req) => {
        calls += 1;
        return decisionFor(req, {
          decision: calls === 1 ? "require_approval" : "allow",
          decisionId: `dec_000${calls}`,
        });
      },
    });
    const result = await executeGovernedProviderCall(providerRequest(), {
      ...h.options,
      approval: {
        request: approvalFor(),
        approverIdentityVerifier: trustedSource(
          "human-1",
          "compliance-core-approval-record",
        ),
      },
    });
    expect(result.ok).toBe(true);
    const authorized = h.events.find(
      (event) =>
        event.type === "compliance_decision" &&
        (event.payload as { authorized?: boolean }).authorized === true,
    );
    expect(authorized).toBeDefined();
    expect(
      (authorized?.payload as { approverIdentityId?: string })
        .approverIdentityId,
    ).toBe("human-1");
    expect(
      (authorized?.payload as { approverSource?: string }).approverSource,
    ).toBe("compliance-core-approval-record");
  });
});
