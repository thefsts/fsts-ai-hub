/**
 * Tests for the Integration Gateway.
 *
 * Phase 1 tests prove fail-closed policy resolution and credential-reference
 * enforcement. Phase 2 tests prove the governed execution path:
 *
 *   request -> compliance decision gate -> (allow only) -> API Hub delivery
 *
 * Every failure path must fail closed and must never reach delivery.
 */

import { describe, expect, it } from "vitest";
import {
  AuditEventSchema,
  canonicalJson,
  type AuditEvent,
  type ComplianceDecision,
  type ComplianceDecisionRequest,
} from "@fsts/contracts";
import { sha256Hex } from "@fsts/security";
import type { ApiHubDeliverySuccess } from "@fsts/connector-api-hub";
import {
  assertCredentialReferenceOnly,
  executeGovernedOperation,
  invokeExternalOperation,
  type ApiHubClient,
  type ApiHubDeliveryBoundary,
  type AuditSink,
  type ComplianceHubClient,
  type GovernedExecutionOptions,
  type GovernedExecutionRequest,
  type IntegrationRequest,
} from "./index.js";

const NOW = new Date("2026-06-01T12:00:00.000Z");
const NOW_ISO = NOW.toISOString();
const EXPIRES_ISO = new Date(NOW.getTime() + 5 * 60_000).toISOString();

function request(
  overrides: Partial<IntegrationRequest> = {},
): IntegrationRequest {
  return {
    operationId: "op-1",
    tenantId: "tenant-a",
    organizationId: "org-a",
    environmentId: "env-1",
    connectedSystemId: "sys-1",
    credentialRef: "cred-ref-1",
    parameters: {},
    dataClassification: "internal",
    correlationId: "corr-12345678",
    idempotencyKey: "idem-12345678",
    ...overrides,
  };
}

const okApiHub: ApiHubClient = {
  invoke: async (req) => ({
    contractVersion: "v1",
    correlationId: req.correlationId,
    outcome: "success",
    retryable: false,
    completedAt: "2026-01-01T00:00:01.000Z",
  }),
};

const okComplianceHub: ComplianceHubClient = {
  getApplicablePolicies: async () => [],
};

describe("invokeExternalOperation", () => {
  it("fails closed when policy resolution fails", async () => {
    const failing: ComplianceHubClient = {
      getApplicablePolicies: async () => {
        throw new Error("compliance hub down");
      },
    };
    const result = await invokeExternalOperation(request(), okApiHub, failing);
    expect(result.ok).toBe(false);
    expect(result.reason).toContain("fail closed");
  });

  it("reports success and applied policies", async () => {
    const withPolicy: ComplianceHubClient = {
      getApplicablePolicies: async () => [
        {
          contractVersion: "v1",
          policyId: "pol-1",
          policyVersionId: "polv-1",
          controlIds: ["ctrl-1"],
          appliesTo: { tenantIds: [], systemIds: [], dataClassifications: [] },
          evidenceRequirements: [],
          effectiveFrom: "2026-01-01T00:00:00.000Z",
        },
      ],
    };
    const result = await invokeExternalOperation(
      request(),
      okApiHub,
      withPolicy,
    );
    expect(result.ok).toBe(true);
    expect(result.appliedPolicies).toContain("polv-1");
  });
});

describe("assertCredentialReferenceOnly", () => {
  it("rejects raw credentials", () => {
    const result = assertCredentialReferenceOnly({
      rawCredential: "sk-live-xxx",
    });
    expect(result.ok).toBe(false);
  });

  it("accepts a credential reference", () => {
    const result = assertCredentialReferenceOnly({
      credentialRef: "cred-ref-1",
    });
    expect(result.ok).toBe(true);
  });

  it("rejects a missing reference", () => {
    expect(assertCredentialReferenceOnly({}).ok).toBe(false);
  });
});

/* ------------------------------------------------------------------------- */
/* Governed execution (Phase 2)                                               */
/* ------------------------------------------------------------------------- */

function governedRequest(
  overrides: Partial<GovernedExecutionRequest> = {},
): GovernedExecutionRequest {
  return {
    ...request(),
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

interface Harness {
  options: GovernedExecutionOptions;
  events: AuditEvent[];
  deliveries: Parameters<ApiHubDeliveryBoundary["deliver"]>[0][];
  decisionRequests: ComplianceDecisionRequest[];
  deliveryCalls: () => number;
}

function harness(input: {
  decision?: (req: ComplianceDecisionRequest) => ComplianceDecision;
  decisionError?: unknown;
  delivery?: (req: { correlationId: string }) => ApiHubDeliverySuccess;
  deliveryError?: unknown;
  verifySignature?: (d: ComplianceDecision) => boolean;
  policyCompatibility?: GovernedExecutionOptions["policyCompatibility"];
}): Harness {
  const events: AuditEvent[] = [];
  const deliveries: Parameters<ApiHubDeliveryBoundary["deliver"]>[0][] = [];
  const decisionRequests: ComplianceDecisionRequest[] = [];
  const audit: AuditSink = {
    record: (event) => {
      events.push(event);
    },
  };
  const compliance = {
    requestDecision: async (req: ComplianceDecisionRequest) => {
      decisionRequests.push(req);
      if (input.decisionError !== undefined) throw input.decisionError;
      if (input.decision) return input.decision(req);
      return decisionFor(req);
    },
  };
  const apiHub: ApiHubDeliveryBoundary = {
    deliver: async (req) => {
      deliveries.push(req);
      if (input.deliveryError !== undefined) throw input.deliveryError;
      if (input.delivery) return input.delivery(req);
      return {
        accepted: true,
        completed: false,
        deliveryState: "accepted",
        duplicate: false,
        status: 202,
        correlationId: req.correlationId,
        receiptVerified: true,
      };
    },
  };
  const options: GovernedExecutionOptions = {
    compliance,
    apiHub,
    verifySignature: input.verifySignature ?? (() => true),
    policyCompatibility: input.policyCompatibility ?? {
      requiredPolicyVersion: "1.2.0",
      acceptedPolicyVersions: [],
      allowNewerPatch: false,
      allowNewerMinor: false,
    },
    audit,
    actorIdentityId: "actor-1",
    now: () => NOW,
  };
  return {
    options,
    events,
    deliveries,
    decisionRequests,
    deliveryCalls: () => deliveries.length,
  };
}

describe("executeGovernedOperation — compliance gate", () => {
  it("delivers only after an allow decision and records full audit evidence", async () => {
    const h = harness({});
    const result = await executeGovernedOperation(governedRequest(), h.options);

    expect(result.ok).toBe(true);
    expect(result.decisionId).toBe("dec_0001");
    expect(result.receipt?.policyVersionId).toBe("polv-1");
    expect(result.delivery?.accepted).toBe(true);
    expect(result.delivery?.completed).toBe(false);
    expect(result.deliveryState).toBe("accepted");
    expect(result.completed).toBe(false);
    expect(h.deliveryCalls()).toBe(1);

    // Compliance decision was requested before delivery, with the bound scope.
    expect(h.decisionRequests).toHaveLength(1);
    const dr = h.decisionRequests[0]!;
    expect(dr.tenantId).toBe("tenant-a");
    expect(dr.action.actionId).toBe("crm.contact.update");
    expect(dr.action.actionFingerprint).toMatch(/^[a-f0-9]{64}$/);

    // Audit evidence: request -> decision -> delivery, in order.
    expect(h.events.map((e) => e.type)).toEqual([
      "integration_request",
      "compliance_decision",
      "integration_delivery",
    ]);
    for (const event of h.events) {
      expect(() => AuditEventSchema.parse(event)).not.toThrow();
      expect(event.correlationId).toBe("corr-12345678");
      const { integrityHash, ...base } = event;
      expect(integrityHash).toBe(sha256Hex(canonicalJson(base)));
    }
  });

  it("does not deliver when the decision is deny", async () => {
    const h = harness({
      decision: (req) =>
        decisionFor(req, { decision: "deny", reasonCode: "POLICY_DENY" }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);

    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("denied");
    expect(h.deliveryCalls()).toBe(0);
    expect(result.receipt?.decision).toBe("deny");
    expect(h.events.map((e) => e.type)).toEqual([
      "integration_request",
      "compliance_decision",
      "integration_failure",
    ]);
  });

  it("maps a missing-policy denial to missing_policy", async () => {
    const h = harness({
      decision: (req) =>
        decisionFor(req, {
          decision: "deny",
          reasonCode: "NO_APPLICABLE_POLICY",
        }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("missing_policy");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("fails closed on require_approval", async () => {
    const h = harness({
      decision: (req) =>
        decisionFor(req, {
          decision: "require_approval",
          reasonCode: "HUMAN_APPROVAL_REQUIRED",
        }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("require_approval");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("fails closed when the Compliance Hub times out", async () => {
    const timeout = Object.assign(new Error("timed out"), { code: "timeout" });
    const h = harness({ decisionError: timeout });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("timeout");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("fails closed when the Compliance Hub is unavailable (no bypass)", async () => {
    const h = harness({ decisionError: new Error("connection refused") });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("unavailable");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("fails closed when the circuit is open (no bypass)", async () => {
    const open = Object.assign(new Error("circuit open"), {
      code: "circuit_open",
    });
    const h = harness({ decisionError: open });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("unavailable");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects a malformed decision response", async () => {
    const h = harness({
      decision: () => ({ decision: "allow" }) as unknown as ComplianceDecision,
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("malformed_response");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects an unsigned decision response", async () => {
    const h = harness({
      decision: (req) => {
        const { signature: _sig, ...unsigned } = decisionFor(req);
        return unsigned as unknown as ComplianceDecision;
      },
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("malformed_response");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects a decision whose signature cannot be verified", async () => {
    const h = harness({ verifySignature: () => false });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("invalid_signature");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("fails closed when no signature verifier is configured", async () => {
    const h = harness({});
    delete (h.options as { verifySignature?: unknown }).verifySignature;
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("invalid_signature");
    expect(h.deliveryCalls()).toBe(0);
  });

  it.each([
    ["tenant", { tenantId: "tenant-other" }],
    ["system", { connectedSystemId: "sys-other" }],
    ["environment", { environmentId: "env-other" }],
  ])("rejects a decision bound to the wrong %s", async (_label, scope) => {
    const h = harness({
      decision: (req) =>
        decisionFor(req, { scope: { ...decisionFor(req).scope, ...scope } }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("scope_mismatch");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects an approval issued for a materially different action", async () => {
    // The decision echoes a fingerprint for different parameters than requested.
    const h = harness({
      decision: (req) =>
        decisionFor(req, {
          scope: {
            ...decisionFor(req).scope,
            actionFingerprint: "f".repeat(64),
          },
        }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("scope_mismatch");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects an expired decision", async () => {
    const h = harness({
      decision: (req) =>
        decisionFor(req, {
          decidedAt: new Date(NOW.getTime() - 10 * 60_000).toISOString(),
          expiresAt: new Date(NOW.getTime() - 60_000).toISOString(),
        }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("stale_decision");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects a decision that is older than the allowed age", async () => {
    const h = harness({
      decision: (req) =>
        decisionFor(req, {
          decidedAt: new Date(NOW.getTime() - 30 * 60_000).toISOString(),
          expiresAt: new Date(NOW.getTime() + 60 * 60_000).toISOString(),
        }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("stale_decision");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects a policy-version mismatch", async () => {
    const h = harness({
      decision: (req) => decisionFor(req, { policyVersion: "2.0.0" }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("policy_version_mismatch");
    expect(h.deliveryCalls()).toBe(0);
  });

  it("rejects raw credentials at preflight before any compliance call", async () => {
    const h = harness({});
    const req = governedRequest();
    delete (req as { credentialRef?: string }).credentialRef;
    const result = await executeGovernedOperation(req, h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("credential_not_reference");
    expect(h.decisionRequests).toHaveLength(0);
    expect(h.deliveryCalls()).toBe(0);
  });
});

describe("executeGovernedOperation — API Hub delivery", () => {
  it("propagates correlation id to the decision request, delivery and audit", async () => {
    const h = harness({});
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(true);
    expect(h.decisionRequests[0]!.correlationId).toBe("corr-12345678");
    expect(h.deliveries[0]!.correlationId).toBe("corr-12345678");
    expect(h.deliveries[0]!.idempotencyKey).toBe("idem-12345678");
    expect(h.deliveries[0]!.tenantId).toBe("tenant-a");
    expect(h.deliveries[0]!.operation).toBe("crm.contact.update");
    expect(h.deliveries[0]!.classification).toBe("internal");
    for (const event of h.events) {
      expect(event.correlationId).toBe("corr-12345678");
    }
  });

  it("reports an idempotent duplicate delivery as success", async () => {
    const h = harness({
      delivery: (req) => ({
        accepted: true,
        completed: false,
        deliveryState: "accepted",
        duplicate: true,
        status: 200,
        correlationId: req.correlationId,
        receiptVerified: true,
      }),
    });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(true);
    expect(result.delivery?.duplicate).toBe(true);
    expect(result.deliveryState).toBe("accepted");
    expect(result.completed).toBe(false);
    expect(result.reason).toContain("idempotent duplicate");
  });

  it("distinguishes an accepted delivery request from completed delivery", async () => {
    const h = harness({});
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(true);
    expect(result.deliveryState).toBe("accepted");
    expect(result.completed).toBe(false);
    expect(result.reason).toContain("accepted");
    expect(result.reason).toContain("not confirmed");

    const deliveryEvent = h.events.find(
      (e) => e.type === "integration_delivery",
    );
    expect(deliveryEvent?.payload.accepted).toBe(true);
    expect(deliveryEvent?.payload.deliveryState).toBe("accepted");
    expect(deliveryEvent?.payload.completed).toBe(false);
    expect(deliveryEvent?.payload.receiptVerified).toBe(true);
    // The audit record must never claim the operation was delivered/completed.
    expect(deliveryEvent?.payload.delivered).toBeUndefined();
  });

  it("fails closed when delivery reports a conflicting duplicate", async () => {
    const conflict = Object.assign(new Error("idempotency conflict"), {
      code: "idempotency_conflict",
    });
    const h = harness({ deliveryError: conflict });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("delivery_failed");
    expect(result.reason).toContain("idempotency conflict");
    expect(h.events.at(-1)?.type).toBe("integration_failure");
    expect(h.events.at(-1)?.payload.stage).toBe("delivery");
  });

  it("fails closed on a non-2xx delivery failure", async () => {
    const upstream = Object.assign(new Error("API Hub returned 503"), {
      code: "upstream_error",
    });
    const h = harness({ deliveryError: upstream });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("delivery_failed");
    expect(result.decisionId).toBe("dec_0001");
    expect(h.events.map((e) => e.type)).toEqual([
      "integration_request",
      "compliance_decision",
      "integration_failure",
    ]);
  });

  it("fails closed when outbound delivery is disabled", async () => {
    const disabled = Object.assign(new Error("outbound disabled"), {
      code: "outbound_disabled",
    });
    const h = harness({ deliveryError: disabled });
    const result = await executeGovernedOperation(governedRequest(), h.options);
    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("delivery_failed");
    expect(h.events.at(-1)?.payload.failureCode).toBe("outbound_disabled");
  });
});

describe("executeGovernedOperation — redaction and receipts", () => {
  it("redacts sensitive parameters in audit evidence but keeps the delivery body intact", async () => {
    const h = harness({});
    const parameters = {
      email: "person@example.com",
      password: "hunter2-super-secret",
      apiKey: "sk-live-1234567890abcdefghij",
      note: "safe value",
    };
    const result = await executeGovernedOperation(
      governedRequest({ parameters }),
      h.options,
    );
    expect(result.ok).toBe(true);

    // The delivery body is the real action payload (API Hub signs the body).
    expect(h.deliveries[0]!.body).toEqual(parameters);

    // No audit event may contain the sensitive values.
    const serialized = JSON.stringify(h.events);
    expect(serialized).not.toContain("hunter2-super-secret");
    expect(serialized).not.toContain("sk-live-1234567890abcdefghij");

    const requestEvent = h.events.find((e) => e.type === "integration_request");
    const auditedParams = requestEvent?.payload.parameters as Record<
      string,
      unknown
    >;
    expect(auditedParams.password).toBe("[REDACTED]");
    expect(auditedParams.apiKey).toBe("[REDACTED]");
    expect(auditedParams.email).toBe("person@example.com");
  });

  it("stores a decision receipt without the action payload", async () => {
    const h = harness({});
    const result = await executeGovernedOperation(
      governedRequest({ parameters: { password: "hunter2-super-secret" } }),
      h.options,
    );
    expect(result.ok).toBe(true);
    const receipt = result.receipt!;
    expect(receipt.decisionId).toBe("dec_0001");
    expect(receipt.decisionHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(receipt)).not.toContain("hunter2-super-secret");
    expect(JSON.stringify(receipt)).not.toContain("password");
  });
});
