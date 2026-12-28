/**
 * FSTS AI Hub — Hub integration contract tests.
 *
 * Covers the Compliance Hub decision contract, the API Hub envelope mirror, the
 * canonical JSON serializer, and the policy-version compatibility rules.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  API_HUB_ACCEPTED_SCHEMA_VERSIONS,
  API_HUB_ENVELOPE_SCHEMA_VERSION,
  ApiHubConnectorHealthReportSchema,
  ApiHubErrorSchema,
  ApiHubServiceRequestEnvelopeSchema,
  ApiHubSignedReceiptSchema,
  CanonicalJsonError,
  ComplianceDecisionRequestSchema,
  ComplianceDecisionSchema,
  checkPolicyVersionCompatibility,
  canonicalJson,
  fromApiHubClassification,
  isAcceptedApiHubSchemaVersion,
  toApiHubClassification,
} from "./index.js";

const NOW = "2026-01-01T00:00:00.000Z";
const LATER = "2026-01-01T00:05:00.000Z";
const FINGERPRINT = "a".repeat(64);
const BODY_HASH = "b".repeat(64);
const RECEIPT_HASH = "c".repeat(64);
const SIGNATURE = "c2lnbmF0dXJlLWRlY2lzaW9uLTEyMzQ1Ng==";

const validDecisionRequest = {
  contractVersion: "v1" as const,
  decisionRequestId: "dr_1",
  tenantId: "tenant_1",
  organizationId: "org_1",
  environmentId: "env_1",
  connectedSystemId: "sys_1",
  aiIdentityId: "ai_leone",
  agentVersionId: "agentv_1",
  action: {
    actionId: "crm.contact.update",
    actionFingerprint: FINGERPRINT,
    operationId: "op_1",
  },
  dataClassification: "confidential" as const,
  policyVersionId: "polv_1",
  correlationId: "corr_12345678",
  idempotencyKey: "idem_12345678",
  requestedAt: NOW,
};

const validDecision = {
  contractVersion: "v1" as const,
  decisionId: "dec_1",
  decisionRequestId: "dr_1",
  decision: "allow" as const,
  reasonCode: "POLICY_ALLOWED",
  policyId: "pol_1",
  policyVersionId: "polv_1",
  policyVersion: "1.2.0",
  scope: {
    tenantId: "tenant_1",
    organizationId: "org_1",
    environmentId: "env_1",
    connectedSystemId: "sys_1",
    actionId: "crm.contact.update",
    actionFingerprint: FINGERPRINT,
    dataClassification: "confidential" as const,
  },
  correlationId: "corr_12345678",
  decidedAt: NOW,
  expiresAt: LATER,
  obligations: ["redact_pii"],
  evidenceRequirements: ["ev_decision"],
  signature: {
    algorithm: "HMAC-SHA256" as const,
    keyId: "key_compliance_1",
    value: SIGNATURE,
  },
};

describe("canonicalJson", () => {
  it("sorts object keys deterministically", () => {
    const a = canonicalJson({ b: 1, a: 2, nested: { z: true, y: false } });
    const b = canonicalJson({ nested: { y: false, z: true }, a: 2, b: 1 });
    expect(a).toBe(b);
    expect(a).toBe('{"a":2,"b":1,"nested":{"y":false,"z":true}}');
  });

  it("preserves array order and omits undefined members", () => {
    expect(canonicalJson({ list: [3, 1, 2], maybe: undefined })).toBe(
      '{"list":[3,1,2]}',
    );
  });

  it("rejects values that cannot be represented unambiguously", () => {
    expect(() => canonicalJson({ n: Number.NaN })).toThrow(CanonicalJsonError);
    expect(() => canonicalJson({ n: Infinity })).toThrow(CanonicalJsonError);
    expect(() => canonicalJson({ big: 10n })).toThrow(CanonicalJsonError);
    expect(() => canonicalJson({ fn: () => undefined })).toThrow(
      CanonicalJsonError,
    );
  });

  it("rejects excessive nesting", () => {
    let deep: Record<string, unknown> = { leaf: true };
    for (let i = 0; i < 40; i += 1) deep = { next: deep };
    expect(() => canonicalJson(deep)).toThrow(CanonicalJsonError);
  });
});

describe("ComplianceDecisionRequestSchema", () => {
  it("accepts a well-formed decision request", () => {
    expect(
      ComplianceDecisionRequestSchema.safeParse(validDecisionRequest).success,
    ).toBe(true);
  });

  it("rejects an unknown contract version", () => {
    const result = ComplianceDecisionRequestSchema.safeParse({
      ...validDecisionRequest,
      contractVersion: "v2",
    });
    expect(result.success).toBe(false);
  });

  it("rejects unknown fields (strict contract)", () => {
    const result = ComplianceDecisionRequestSchema.safeParse({
      ...validDecisionRequest,
      unexpected: "field",
    });
    expect(result.success).toBe(false);
  });

  it("rejects a non-dotted action id and a malformed fingerprint", () => {
    expect(
      ComplianceDecisionRequestSchema.safeParse({
        ...validDecisionRequest,
        action: { ...validDecisionRequest.action, actionId: "UpdateContact" },
      }).success,
    ).toBe(false);
    expect(
      ComplianceDecisionRequestSchema.safeParse({
        ...validDecisionRequest,
        action: {
          ...validDecisionRequest.action,
          actionFingerprint: "not-a-hash",
        },
      }).success,
    ).toBe(false);
  });
});

describe("ComplianceDecisionSchema", () => {
  it("accepts a signed allow decision", () => {
    expect(ComplianceDecisionSchema.safeParse(validDecision).success).toBe(
      true,
    );
  });

  it("rejects an unsigned decision", () => {
    const { signature: _signature, ...unsigned } = validDecision;
    expect(ComplianceDecisionSchema.safeParse(unsigned).success).toBe(false);
  });

  it("rejects a malformed signature", () => {
    expect(
      ComplianceDecisionSchema.safeParse({
        ...validDecision,
        signature: { ...validDecision.signature, value: "short" },
      }).success,
    ).toBe(false);
  });

  it("rejects a malformed reason code", () => {
    expect(
      ComplianceDecisionSchema.safeParse({
        ...validDecision,
        reasonCode: "allowed by policy",
      }).success,
    ).toBe(false);
  });

  it("rejects an unknown decision outcome", () => {
    expect(
      ComplianceDecisionSchema.safeParse({
        ...validDecision,
        decision: "maybe",
      }).success,
    ).toBe(false);
  });

  it("rejects unknown fields (strict contract)", () => {
    expect(
      ComplianceDecisionSchema.safeParse({ ...validDecision, extra: true })
        .success,
    ).toBe(false);
  });

  it("defaults obligations and evidenceRequirements when absent", () => {
    const {
      obligations: _o,
      evidenceRequirements: _e,
      ...minimal
    } = validDecision;
    const parsed = ComplianceDecisionSchema.safeParse(minimal);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.obligations).toEqual([]);
      expect(parsed.data.evidenceRequirements).toEqual([]);
    }
  });
});

describe("checkPolicyVersionCompatibility", () => {
  const exact = {
    requiredPolicyVersion: "1.2.0",
    acceptedPolicyVersions: [],
    allowNewerPatch: false,
    allowNewerMinor: false,
  };

  it("accepts an exact match", () => {
    expect(checkPolicyVersionCompatibility("1.2.0", exact).compatible).toBe(
      true,
    );
  });

  it("rejects any drift by default", () => {
    expect(checkPolicyVersionCompatibility("1.2.1", exact).compatible).toBe(
      false,
    );
    expect(checkPolicyVersionCompatibility("1.3.0", exact).compatible).toBe(
      false,
    );
    expect(checkPolicyVersionCompatibility("2.0.0", exact).compatible).toBe(
      false,
    );
  });

  it("accepts a version explicitly listed", () => {
    expect(
      checkPolicyVersionCompatibility("1.1.0", {
        ...exact,
        acceptedPolicyVersions: ["1.1.0"],
      }).compatible,
    ).toBe(true);
  });

  it("accepts a newer patch only when explicitly allowed", () => {
    expect(
      checkPolicyVersionCompatibility("1.2.1", {
        ...exact,
        allowNewerPatch: true,
      }).compatible,
    ).toBe(true);
    expect(
      checkPolicyVersionCompatibility("1.2.0", {
        ...exact,
        allowNewerPatch: true,
      }).compatible,
    ).toBe(true);
  });

  it("rejects an older patch even when newer patches are allowed", () => {
    expect(
      checkPolicyVersionCompatibility("1.2.0", {
        requiredPolicyVersion: "1.2.5",
        acceptedPolicyVersions: [],
        allowNewerPatch: true,
        allowNewerMinor: false,
      }).compatible,
    ).toBe(false);
  });

  it("accepts a newer minor only when explicitly allowed", () => {
    expect(
      checkPolicyVersionCompatibility("1.3.0", {
        ...exact,
        allowNewerMinor: true,
      }).compatible,
    ).toBe(true);
  });

  it("never accepts a major drift", () => {
    expect(
      checkPolicyVersionCompatibility("2.0.0", {
        ...exact,
        allowNewerMinor: true,
        allowNewerPatch: true,
      }).compatible,
    ).toBe(false);
  });

  it("fails closed on an unparseable version", () => {
    expect(checkPolicyVersionCompatibility("1.2", exact).compatible).toBe(
      false,
    );
    expect(checkPolicyVersionCompatibility("latest", exact).compatible).toBe(
      false,
    );
  });
});

describe("API Hub envelope contracts", () => {
  const validEnvelope = {
    schemaVersion: API_HUB_ENVELOPE_SCHEMA_VERSION,
    requestId: "req_12345678",
    serviceId: "fsts-ai-hub",
    keyId: "key_api_hub_1",
    timestamp: "1767225600000",
    nonce: "nonce_abcdefghijklmnopqrstuvwxyz",
    bodyHash: BODY_HASH,
    signature: {
      algorithm: "HMAC-SHA256" as const,
      keyId: "key_api_hub_1",
      value: SIGNATURE,
    },
    correlation: { correlationId: "corr_12345678" },
    idempotency: { key: "idem_12345678", requestHash: BODY_HASH },
    routing: { source: "fsts-ai-hub", destination: "fsts-api-hub" },
    tenant: { tenantId: "tenant_1", organizationId: "org_1" },
    classification: "CONFIDENTIAL" as const,
    operation: "crm.contact.update",
  };

  it("accepts a well-formed service request envelope", () => {
    expect(
      ApiHubServiceRequestEnvelopeSchema.safeParse(validEnvelope).success,
    ).toBe(true);
  });

  it("rejects unknown fields (strict contract)", () => {
    expect(
      ApiHubServiceRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        extra: "field",
      }).success,
    ).toBe(false);
  });

  it("rejects a malformed body hash and nonce", () => {
    expect(
      ApiHubServiceRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        bodyHash: "not-a-hash",
      }).success,
    ).toBe(false);
    expect(
      ApiHubServiceRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        nonce: "short",
      }).success,
    ).toBe(false);
  });

  it("only accepts declared schema versions", () => {
    expect(isAcceptedApiHubSchemaVersion("1.0.0")).toBe(true);
    expect(isAcceptedApiHubSchemaVersion("1.1.0")).toBe(false);
    expect(isAcceptedApiHubSchemaVersion("2.0.0")).toBe(false);
    expect(API_HUB_ACCEPTED_SCHEMA_VERSIONS).toContain("1.0.0");
  });

  it("validates a signed receipt and rejects a malformed one", () => {
    const receipt = {
      schemaVersion: "1.0.0",
      receiptId: "rcpt_12345678",
      subjectId: "req_12345678",
      subjectType: "SERVICE_REQUEST" as const,
      status: "ACCEPTED" as const,
      accepted: true,
      receivedBodyHash: BODY_HASH,
      receiptHash: RECEIPT_HASH,
      acceptedAt: "1767225600000",
      issuer: "fsts-api-hub",
      signature: {
        algorithm: "HMAC-SHA256" as const,
        keyId: "key_api_hub_1",
        value: SIGNATURE,
      },
      correlation: { correlationId: "corr_12345678" },
    };
    expect(ApiHubSignedReceiptSchema.safeParse(receipt).success).toBe(true);
    expect(
      ApiHubSignedReceiptSchema.safeParse({ ...receipt, status: "MAYBE" })
        .success,
    ).toBe(false);
  });

  it("validates an API error and rejects a malformed one", () => {
    const error = {
      schemaVersion: "1.0.0",
      error: "IDEMPOTENCY_CONFLICT",
      errorClass: "IDEMPOTENCY" as const,
      message: "idempotency key reused with a different body",
      retryable: false,
    };
    expect(ApiHubErrorSchema.safeParse(error).success).toBe(true);
    expect(
      ApiHubErrorSchema.safeParse({ ...error, errorClass: "UNKNOWN" }).success,
    ).toBe(false);
  });

  it("validates a connector health report", () => {
    const report = {
      schemaVersion: "1.0.0",
      connectorId: "fsts-ai-hub",
      status: "AVAILABLE" as const,
      checkedAt: "1767225600000",
      killSwitchEngaged: false,
      dependencies: [
        {
          name: "compliance-hub",
          criticality: "REQUIRED" as const,
          status: "AVAILABLE" as const,
          latencyMs: 12,
        },
      ],
    };
    expect(ApiHubConnectorHealthReportSchema.safeParse(report).success).toBe(
      true,
    );
  });
});

describe("classification mapping", () => {
  it("maps AI Hub classifications to the API Hub vocabulary", () => {
    expect(toApiHubClassification("public")).toBe("PUBLIC");
    expect(toApiHubClassification("internal")).toBe("INTERNAL");
    expect(toApiHubClassification("confidential")).toBe("CONFIDENTIAL");
    expect(toApiHubClassification("restricted")).toBe("PROTECTED");
    expect(toApiHubClassification("regulated")).toBe("REGULATED");
  });

  it("maps the API Hub vocabulary back", () => {
    expect(fromApiHubClassification("PROTECTED")).toBe("restricted");
    expect(fromApiHubClassification("REGULATED")).toBe("regulated");
  });

  it("throws on an unknown classification rather than downgrading", () => {
    expect(() => toApiHubClassification("secret")).toThrow();
    expect(() => fromApiHubClassification("SECRET")).toThrow();
  });
});
