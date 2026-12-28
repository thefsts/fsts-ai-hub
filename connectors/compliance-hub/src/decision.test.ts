/**
 * FSTS AI Hub — Compliance Hub decision and gate tests.
 *
 * Proves the fail-closed contract: only a valid, signed, in-scope, fresh,
 * policy-compatible allow decision authorizes execution. Every other path —
 * deny, timeout, unavailability, malformed/unsigned response, wrong scope,
 * stale decision, policy mismatch, missing policy — is a denial.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it, vi } from "vitest";
import type {
  ComplianceDecision,
  ComplianceDecisionRequest,
} from "@fsts/contracts";
import {
  CircuitBreaker,
  CircuitOpenError,
  OperationTimeoutError,
  type RetryPolicy,
} from "@fsts/resilience";
import {
  ComplianceHubConnector,
  ComplianceHubConnectorError,
  type ComplianceHubTransport,
} from "./index.js";
import {
  authorizationMatchesRequest,
  authorizeComplianceDecision,
  computeActionFingerprint,
  isIssuedComplianceAuthorization,
  type ComplianceDecisionClient,
  type ComplianceGateOptions,
} from "./gate.js";

const NOW = "2026-01-01T00:00:00.000Z";
const EXPIRES = "2026-01-01T00:05:00.000Z";
const FINGERPRINT = "a".repeat(64);
const SIGNATURE = "c2lnbmF0dXJlLWRlY2lzaW9uLTEyMzQ1Ng==";

const fixedNow = () => new Date(NOW);

function makeRequest(
  overrides: Partial<ComplianceDecisionRequest> = {},
): ComplianceDecisionRequest {
  return {
    contractVersion: "v1",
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
    dataClassification: "confidential",
    policyVersionId: "polv_1",
    correlationId: "corr_12345678",
    idempotencyKey: "idem_12345678",
    requestedAt: NOW,
    ...overrides,
  };
}

function makeDecision(
  overrides: Partial<ComplianceDecision> = {},
): ComplianceDecision {
  return {
    contractVersion: "v1",
    decisionId: "dec_1",
    decisionRequestId: "dr_1",
    decision: "allow",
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
      dataClassification: "confidential",
    },
    correlationId: "corr_12345678",
    decidedAt: NOW,
    expiresAt: EXPIRES,
    obligations: [],
    evidenceRequirements: [],
    signature: {
      algorithm: "HMAC-SHA256",
      keyId: "key_compliance_1",
      value: SIGNATURE,
    },
    ...overrides,
  };
}

function gateOptions(
  overrides: Partial<ComplianceGateOptions> = {},
): ComplianceGateOptions {
  return {
    client: { requestDecision: async () => makeDecision() },
    verifySignature: () => true,
    policyCompatibility: {
      requiredPolicyVersion: "1.2.0",
      acceptedPolicyVersions: [],
      allowNewerPatch: false,
      allowNewerMinor: false,
    },
    now: fixedNow,
    ...overrides,
  };
}

describe("authorizeComplianceDecision", () => {
  it("authorizes an allow decision and issues a non-forgeable authorization", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions(),
    );
    expect(outcome.authorized).toBe(true);
    if (outcome.authorized) {
      expect(isIssuedComplianceAuthorization(outcome.authorization)).toBe(true);
      expect(outcome.authorization.decisionId).toBe("dec_1");
      expect(outcome.authorization.outcome).toBe("allow");
      expect(outcome.receipt.decisionHash).toMatch(/^[a-f0-9]{64}$/);
      expect(outcome.receipt.issuer).toBe("fsts-ai-hub");
    }
  });

  it("records a receipt without any action payload", async () => {
    const receipts: unknown[] = [];
    await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({ onReceipt: (r) => receipts.push(r) }),
    );
    expect(receipts).toHaveLength(1);
    expect(JSON.stringify(receipts[0])).not.toContain("parameters");
  });

  it("fails closed on a deny decision and still preserves a receipt", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({ decision: "deny", reasonCode: "POLICY_DENIED" }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) {
      expect(outcome.code).toBe("denied");
      expect(outcome.receipt).toBeDefined();
    }
  });

  it("fails closed on require_approval", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({
              decision: "require_approval",
              reasonCode: "APPROVAL_REQUIRED",
            }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("require_approval");
  });

  it("fails closed on a missing-policy deny", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({
              decision: "deny",
              reasonCode: "NO_APPLICABLE_POLICY",
            }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("missing_policy");
  });

  it("fails closed when the decision times out", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () => {
            throw new OperationTimeoutError("timed out");
          },
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("timeout");
  });

  it("fails closed when the Compliance Hub is unavailable", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () => {
            throw new Error("connection refused");
          },
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("unavailable");
  });

  it("fails closed when the circuit is open", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () => {
            throw new CircuitOpenError("circuit open", 5_000);
          },
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("unavailable");
  });

  it("fails closed on a malformed response", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () => ({ nope: true }) as never,
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("malformed_response");
  });

  it("fails closed on an unsigned decision", async () => {
    const { signature: _signature, ...unsigned } = makeDecision();
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: { requestDecision: async () => unsigned as never },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("malformed_response");
  });

  it("fails closed when signature verification returns false", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({ verifySignature: () => false }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("invalid_signature");
  });

  it("fails closed when no signature verifier is configured", async () => {
    const options = gateOptions();
    delete (options as { verifySignature?: unknown }).verifySignature;
    const outcome = await authorizeComplianceDecision(makeRequest(), options);
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("invalid_signature");
  });

  it("fails closed when the verifier throws", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        verifySignature: () => {
          throw new Error("verifier failure");
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("invalid_signature");
  });

  it("rejects a decision bound to the wrong tenant", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({
              scope: { ...makeDecision().scope, tenantId: "tenant_other" },
            }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("scope_mismatch");
  });

  it("rejects a decision bound to the wrong system", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({
              scope: {
                ...makeDecision().scope,
                connectedSystemId: "sys_other",
              },
            }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("scope_mismatch");
  });

  it("rejects a decision bound to the wrong environment", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({
              scope: { ...makeDecision().scope, environmentId: "env_other" },
            }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("scope_mismatch");
  });

  it("rejects a decision bound to a different action fingerprint", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({
              scope: {
                ...makeDecision().scope,
                actionFingerprint: "b".repeat(64),
              },
            }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("scope_mismatch");
  });

  it("rejects a stale (expired) decision", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        now: () => new Date("2026-01-01T00:10:00.000Z"),
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("stale_decision");
  });

  it("rejects a future-dated decision", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        now: () => new Date("2025-12-31T23:00:00.000Z"),
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("stale_decision");
  });

  it("rejects a policy-version mismatch", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () => makeDecision({ policyVersion: "2.0.0" }),
        },
      }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized)
      expect(outcome.code).toBe("policy_version_mismatch");
  });

  it("rejects an invalid decision request without calling the hub", async () => {
    const requestDecision = vi.fn(async () => makeDecision());
    const outcome = await authorizeComplianceDecision(
      makeRequest({ tenantId: "" }),
      gateOptions({ client: { requestDecision } }),
    );
    expect(outcome.authorized).toBe(false);
    if (!outcome.authorized) expect(outcome.code).toBe("invalid_request");
    expect(requestDecision).not.toHaveBeenCalled();
  });

  it("authorizes allow_with_redaction and carries obligations", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions({
        client: {
          requestDecision: async () =>
            makeDecision({
              decision: "allow_with_redaction",
              obligations: ["redact_pii"],
            }),
        },
      }),
    );
    expect(outcome.authorized).toBe(true);
    if (outcome.authorized) {
      expect(outcome.authorization.outcome).toBe("allow_with_redaction");
      expect(outcome.authorization.obligations).toContain("redact_pii");
    }
  });
});

describe("non-forgeable authorization", () => {
  it("rejects a hand-crafted authorization object", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions(),
    );
    expect(outcome.authorized).toBe(true);
    if (!outcome.authorized) return;
    const forged = { ...outcome.authorization };
    expect(isIssuedComplianceAuthorization(forged)).toBe(false);
    expect(authorizationMatchesRequest(forged, makeRequest())).toBe(false);
  });

  it("cannot be mutated (frozen)", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions(),
    );
    expect(outcome.authorized).toBe(true);
    if (!outcome.authorized) return;
    expect(Object.isFrozen(outcome.authorization)).toBe(true);
    expect(Object.isFrozen(outcome.authorization.scope)).toBe(true);
  });

  it("matches the exact request and rejects a materially different action", async () => {
    const outcome = await authorizeComplianceDecision(
      makeRequest(),
      gateOptions(),
    );
    expect(outcome.authorized).toBe(true);
    if (!outcome.authorized) return;
    expect(
      authorizationMatchesRequest(outcome.authorization, makeRequest()),
    ).toBe(true);
    const differentAction = makeRequest({
      action: {
        actionId: "crm.contact.update",
        actionFingerprint: "b".repeat(64),
        operationId: "op_1",
      },
    });
    expect(
      authorizationMatchesRequest(outcome.authorization, differentAction),
    ).toBe(false);
  });
});

describe("computeActionFingerprint", () => {
  const base = {
    tenantId: "tenant_1",
    organizationId: "org_1",
    environmentId: "env_1",
    connectedSystemId: "sys_1",
    operationId: "op_1",
    credentialRef: "credref_1",
    actionId: "crm.contact.update",
    dataClassification: "confidential",
    parameters: { email: "a@example.com" },
  };

  it("is deterministic and hex sha256", () => {
    expect(computeActionFingerprint(base)).toBe(computeActionFingerprint(base));
    expect(computeActionFingerprint(base)).toMatch(/^[a-f0-9]{64}$/);
  });

  it("changes when parameters, credential reference, or scope change", () => {
    const fp = computeActionFingerprint(base);
    expect(
      computeActionFingerprint({
        ...base,
        parameters: { email: "b@example.com" },
      }),
    ).not.toBe(fp);
    expect(
      computeActionFingerprint({ ...base, credentialRef: "credref_2" }),
    ).not.toBe(fp);
    expect(
      computeActionFingerprint({ ...base, tenantId: "tenant_2" }),
    ).not.toBe(fp);
    expect(
      computeActionFingerprint({ ...base, environmentId: "env_2" }),
    ).not.toBe(fp);
  });
});

describe("ComplianceHubConnector.requestDecision", () => {
  function makeConnector(
    transport: ComplianceHubTransport,
    extra: {
      timeoutMs?: number;
      retry?: RetryPolicy;
      breaker?: CircuitBreaker;
      getServiceToken?: () => Promise<string>;
    } = {},
  ) {
    return new ComplianceHubConnector({
      baseUrl: "https://compliance-hub.internal",
      transport,
      getServiceToken: extra.getServiceToken ?? (async () => "service-token"),
      timeoutMs: extra.timeoutMs,
      retry: extra.retry,
      breaker: extra.breaker,
      sleep: async () => undefined,
      random: () => 0,
    });
  }

  it("sends a validated decision request and returns a validated decision", async () => {
    const post = vi.fn(async () => ({ status: 200, body: makeDecision() }));
    const connector = makeConnector({ get: vi.fn(), post });
    const decision = await connector.requestDecision(makeRequest());
    expect(decision.decisionId).toBe("dec_1");
    const [path, body, headers] = post.mock.calls[0]!;
    expect(path).toBe("/v1/decisions");
    expect((body as ComplianceDecisionRequest).decisionRequestId).toBe("dr_1");
    expect(headers["x-correlation-id"]).toBe("corr_12345678");
    expect(headers.authorization).toBe("Bearer service-token");
  });

  it("fails closed on an invalid request without calling the hub", async () => {
    const post = vi.fn(async () => ({ status: 200, body: makeDecision() }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.requestDecision(makeRequest({ tenantId: "" })),
    ).rejects.toMatchObject({ code: "invalid_request" });
    expect(post).not.toHaveBeenCalled();
  });

  it("fails closed on a non-2xx response", async () => {
    const post = vi.fn(async () => ({ status: 403, body: {} }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.requestDecision(makeRequest()),
    ).rejects.toMatchObject({
      code: "upstream_error",
    });
  });

  it("fails closed on an unsigned or malformed response", async () => {
    const post = vi.fn(async () => ({ status: 200, body: { nope: true } }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.requestDecision(makeRequest()),
    ).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("bounds retries on a retryable upstream error", async () => {
    const post = vi.fn(async () => ({ status: 503, body: {} }));
    const connector = makeConnector(
      { get: vi.fn(), post },
      {
        retry: {
          maxAttempts: 3,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(
      connector.requestDecision(makeRequest()),
    ).rejects.toBeInstanceOf(ComplianceHubConnectorError);
    expect(post).toHaveBeenCalledTimes(3);
  });

  it("does not retry a non-retryable 4xx error", async () => {
    const post = vi.fn(async () => ({ status: 400, body: {} }));
    const connector = makeConnector(
      { get: vi.fn(), post },
      {
        retry: {
          maxAttempts: 4,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(
      connector.requestDecision(makeRequest()),
    ).rejects.toMatchObject({
      code: "upstream_error",
    });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("opens the circuit breaker after repeated failures and then short-circuits", async () => {
    const post = vi.fn(async () => ({ status: 503, body: {} }));
    const breaker = new CircuitBreaker({
      name: "compliance-hub",
      failureThreshold: 2,
      cooldownMs: 10_000,
    });
    const connector = makeConnector(
      { get: vi.fn(), post },
      {
        retry: {
          maxAttempts: 2,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
        breaker,
      },
    );
    await expect(
      connector.requestDecision(makeRequest()),
    ).rejects.toBeInstanceOf(Error);
    expect(breaker.snapshot().state).toBe("open");
    const callsBefore = post.mock.calls.length;
    await expect(
      connector.requestDecision(makeRequest()),
    ).rejects.toMatchObject({
      code: "circuit_open",
    });
    expect(post.mock.calls.length).toBe(callsBefore);
  });

  it("times out a slow decision request", async () => {
    const post = vi.fn(
      async () =>
        new Promise<{ status: number; body: unknown }>((resolve) =>
          setTimeout(() => resolve({ status: 200, body: makeDecision() }), 100),
        ),
    );
    const connector = makeConnector(
      { get: vi.fn(), post },
      {
        timeoutMs: 5,
        retry: {
          maxAttempts: 1,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(
      connector.requestDecision(makeRequest()),
    ).rejects.toMatchObject({
      code: "timeout",
    });
  });
});
