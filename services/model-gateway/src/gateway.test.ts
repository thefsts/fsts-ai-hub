/**
 * Tests for the provider-neutral Model Gateway execution path.
 *
 * All provider calls are mocked. No live provider connectivity is exercised
 * and no real credentials are used anywhere in this file.
 */

import { describe, expect, it, vi } from "vitest";
import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
  AiUsageRecordSchema,
  type AttemptDispatchAuthorization,
  type AttemptIdentity,
  type ExecutionContext,
} from "@fsts/contracts";
import {
  EnvSecretResolver,
  ModelGateway,
  ModelRegistry,
  ProviderInvocationError,
  type AttemptDispatchGate,
  type AttemptGateRequest,
  type AttemptGateReservation,
  type AttemptSettlementRequest,
  type AttemptSettlementResult,
  type FallbackPolicyRegistration,
  type ModelExecutionRequest,
  type ModelRegistration,
  type ProviderAdapter,
  type ProviderCallRequest,
  type ProviderCallResponse,
  type ProviderInvocationContext,
  type ProviderRegistration,
} from "./index.js";

const FAKE_SECRET = "unit-test-fake-credential-not-a-real-key";
const SENSITIVE_PROMPT = "confidential customer prompt text";
const SENSITIVE_CUSTOMER = "customer-private-record";

type Handler = (
  request: ProviderCallRequest,
  credential: string,
  callIndex: number,
) => Promise<ProviderCallResponse>;

class FakeAdapter implements ProviderAdapter {
  readonly adapterId: string;
  readonly calls: Array<{ request: ProviderCallRequest; credential: string }> =
    [];
  private readonly handler: Handler;

  constructor(handler: Handler, adapterId = "fake") {
    this.handler = handler;
    this.adapterId = adapterId;
  }

  supports(provider: { adapter: string }): boolean {
    return provider.adapter === this.adapterId;
  }

  async complete(
    request: ProviderCallRequest,
    context: ProviderInvocationContext,
  ): Promise<ProviderCallResponse> {
    this.calls.push({ request, credential: context.credential });
    return this.handler(request, context.credential, this.calls.length - 1);
  }
}

/**
 * Mock of the Chat 3 durable cost pipeline (reserveBudget +
 * markAttemptDispatched). The gateway calls this gate itself; the test never
 * reserves budget on the gateway's behalf.
 */
class FakeDispatchGate implements AttemptDispatchGate {
  readonly reservations: AttemptGateRequest[] = [];
  readonly dispatches: Array<{
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
  }> = [];
  private counter = 0;

  async reserveAttempt(
    request: AttemptGateRequest,
  ): Promise<AttemptGateReservation> {
    this.reservations.push(request);
    this.counter += 1;
    return {
      authorized: true,
      authorization: {
        contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
        executionKey: request.identity.executionKey,
        attemptKey: request.identity.attemptKey,
        attemptKind: request.identity.attemptKind,
        attemptIndex: request.identity.attemptIndex,
        reservationId: `res_fake_${this.counter}`,
        decision: "allowed",
        estimatedCostMicros: 1_000,
        priceVersionId: "price_fake_v1",
        expiresAt: Date.now() + 60_000,
      },
    };
  }

  async markDispatched(request: {
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
  }): Promise<{ ok: boolean; reason?: string }> {
    this.dispatches.push(request);
    return { ok: true };
  }

  readonly settlements: AttemptSettlementRequest[] = [];

  async settleAttempt(
    request: AttemptSettlementRequest,
  ): Promise<AttemptSettlementResult> {
    this.settlements.push(request);
    return { settled: true, status: "ingested", usageRecordId: "usage_fake_1" };
  }
}

function provider(
  overrides: Partial<ProviderRegistration> = {},
): ProviderRegistration {
  return {
    providerId: "provider-a",
    displayName: "Provider A",
    adapter: "fake",
    baseUrl: "https://provider-a.example/v1",
    credentialRef: "env:MODEL_GATEWAY_TEST_KEY",
    approved: true,
    status: "active",
    healthStatus: "healthy",
    approvedRegions: ["us", "eu"],
    maxDataClassification: "regulated",
    ...overrides,
  };
}

function model(overrides: Partial<ModelRegistration> = {}): ModelRegistration {
  return {
    modelId: "model-a",
    providerId: "provider-a",
    tier: "tier_3_standard",
    approved: true,
    status: "active",
    capabilities: ["chat"],
    approvedClassifications: ["public", "internal", "confidential"],
    approvedRegions: ["us", "eu"],
    dataRegion: "us",
    qualityScore: 0.9,
    estimatedCost: 1,
    estimatedLatencyMs: 500,
    healthy: true,
    suspended: false,
    ...overrides,
  };
}

function context(overrides: Partial<ExecutionContext> = {}): ExecutionContext {
  return {
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    environmentKind: "test",
    connectedSystemId: "sys-test-1",
    aiIdentityId: "ai-test-1",
    agentVersionId: "agentver-test-1",
    policyVersionId: "policyver-test-1",
    correlationId: "corr-test-00000001",
    actorIdentityId: "actor-test-1",
    dataClassification: "internal",
    timestamp: "2026-01-01T00:00:00.000Z",
    ...overrides,
  };
}

function request(
  overrides: Partial<ModelExecutionRequest> = {},
): ModelExecutionRequest {
  return {
    context: context(),
    requiredCapability: "chat",
    requiredRegion: "us",
    messages: [{ role: "user", content: "hello" }],
    ...overrides,
  };
}

function setup(
  options: {
    providers?: ProviderRegistration[];
    models?: ModelRegistration[];
    fallbackPolicies?: FallbackPolicyRegistration[];
    adapter?: ProviderAdapter;
    env?: Record<string, string | undefined>;
    dispatchGate?: AttemptDispatchGate;
    gatewayOptions?: Partial<ConstructorParameters<typeof ModelGateway>[0]>;
  } = {},
) {
  const registry = new ModelRegistry({
    providers: options.providers ?? [provider()],
    models: options.models ?? [model()],
    fallbackPolicies: options.fallbackPolicies ?? [],
  });
  const adapter =
    options.adapter ??
    new FakeAdapter(async () => ({
      content: "ok",
      usage: { inputTokens: 4, outputTokens: 2 },
    }));
  const dispatchGate = options.dispatchGate ?? new FakeDispatchGate();
  const gateway = new ModelGateway({
    registry,
    adapters: [adapter],
    secretResolver: new EnvSecretResolver(
      options.env ?? { MODEL_GATEWAY_TEST_KEY: FAKE_SECRET },
    ),
    dispatchGate,
    ...options.gatewayOptions,
  });
  return { registry, adapter, gateway, dispatchGate };
}

describe("ModelGateway execution", () => {
  it("executes an approved model and returns normalized output and usage", async () => {
    const adapter = new FakeAdapter(async () => ({
      content: "hello world",
      finishReason: "stop",
      usage: {
        inputTokens: 12,
        outputTokens: 3,
        cachedInputTokens: 1,
        raw: {
          prompt_tokens: 12,
          completion_tokens: 3,
          prompt_tokens_details: { cached_tokens: 1 },
        },
      },
    }));
    const { gateway } = setup({ adapter });

    const result = await gateway.execute(
      request({
        usageAttribution: {
          agentId: "agent-1",
          systemOwnership: "fsts_first_party",
        },
        usageRecordId: "usage-1",
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.status).toBe("succeeded");
    expect(result.executed).toBe(true);
    expect(result.content).toBe("hello world");
    expect(result.finishReason).toBe("stop");
    expect(result.providerId).toBe("provider-a");
    expect(result.modelId).toBe("model-a");
    expect(result.usage.inputTokens).toBe(12);
    expect(result.usage.outputTokens).toBe(3);
    expect(result.usage.cachedInputTokens).toBe(1);
    expect(result.usage.tokenSource).toBe("reported");
    expect(result.attempts).toHaveLength(1);
    expect(adapter.calls).toHaveLength(1);
    expect(adapter.calls[0]?.credential).toBe(FAKE_SECRET);
    expect(result.usageRecord).toBeDefined();
    expect(() => AiUsageRecordSchema.parse(result.usageRecord)).not.toThrow();
    expect(result.usageRecord?.providerId).toBe("provider-a");
  });

  it("rejects an unapproved provider", async () => {
    const { gateway, adapter } = setup({
      providers: [provider({ approved: false })],
    });
    const result = await gateway.execute(request());
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.error?.code).toBe("no_approved_model");
    expect(adapter.calls).toHaveLength(0);
  });

  it("rejects an unapproved model", async () => {
    const { gateway, adapter } = setup({
      models: [model({ approved: false })],
    });
    const result = await gateway.execute(request());
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("no_approved_model");
    expect(adapter.calls).toHaveLength(0);
  });

  it("enforces classification restrictions", async () => {
    const { gateway, adapter } = setup({
      models: [model({ approvedClassifications: ["public"] })],
    });
    const result = await gateway.execute(
      request({ context: context({ dataClassification: "confidential" }) }),
    );
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("no_approved_model");
    expect(adapter.calls).toHaveLength(0);
  });

  it("enforces data residency restrictions", async () => {
    const { gateway, adapter } = setup({
      models: [model({ approvedRegions: ["us"] })],
    });
    const result = await gateway.execute(request({ requiredRegion: "eu" }));
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("no_approved_model");
    expect(adapter.calls).toHaveLength(0);
  });

  it("rejects when the required capability is unavailable", async () => {
    const { gateway, adapter } = setup({
      models: [model({ capabilities: ["chat"] })],
    });
    const result = await gateway.execute(
      request({ requiredCapability: "vision" }),
    );
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("no_approved_model");
    expect(adapter.calls).toHaveLength(0);
  });

  it("enforces the quality floor", async () => {
    const { gateway, adapter } = setup({
      models: [model({ qualityScore: 0.4 })],
    });
    const blocked = await gateway.execute(request({ qualityFloor: 0.8 }));
    expect(blocked.ok).toBe(false);
    expect(blocked.status).toBe("blocked");
    expect(adapter.calls).toHaveLength(0);

    const allowed = await gateway.execute(request({ qualityFloor: 0.3 }));
    expect(allowed.ok).toBe(true);
  });

  it("uses an explicitly allowlisted fallback when the primary fails", async () => {
    const adapter = new FakeAdapter(async (req) => {
      if (req.modelId === "model-a") {
        throw new ProviderInvocationError("provider unavailable", {
          statusCode: 503,
        });
      }
      return {
        content: "fallback response",
        usage: { inputTokens: 5, outputTokens: 2 },
      };
    });
    const { gateway } = setup({
      providers: [
        provider({ providerId: "provider-a" }),
        provider({
          providerId: "provider-b",
          baseUrl: "https://provider-b.example/v1",
        }),
      ],
      models: [
        model({ providerId: "provider-a", modelId: "model-a" }),
        model({ providerId: "provider-b", modelId: "model-b" }),
      ],
      fallbackPolicies: [
        {
          policyId: "fallback-1",
          fallbackOrder: ["provider-b:model-b"],
          allowCrossProvider: true,
          allowCrossRegion: false,
          maxAttempts: 2,
        },
      ],
      adapter,
    });

    const result = await gateway.execute(
      request({ fallbackPolicyId: "fallback-1" }),
    );
    expect(result.ok).toBe(true);
    expect(result.status).toBe("succeeded");
    expect(result.modelId).toBe("model-b");
    expect(result.providerId).toBe("provider-b");
    expect(result.fallbackUsed).toBe(true);
    expect(result.routingReason).toBe("fallback_provider");
    expect(result.attempts).toHaveLength(2);
    expect(adapter.calls).toHaveLength(2);
  });

  it("rejects an unapproved fallback model", async () => {
    const adapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError("provider error", { statusCode: 500 });
    });
    const { gateway } = setup({
      providers: [
        provider({ providerId: "provider-a" }),
        provider({
          providerId: "provider-b",
          baseUrl: "https://provider-b.example/v1",
        }),
      ],
      models: [
        model({ providerId: "provider-a", modelId: "model-a" }),
        model({
          providerId: "provider-b",
          modelId: "model-b",
          approved: false,
        }),
      ],
      fallbackPolicies: [
        {
          policyId: "fallback-1",
          fallbackOrder: ["provider-b:model-b"],
          allowCrossProvider: true,
          allowCrossRegion: false,
          maxAttempts: 2,
        },
      ],
      adapter,
    });

    const result = await gateway.execute(
      request({ fallbackPolicyId: "fallback-1" }),
    );
    expect(result.ok).toBe(false);
    expect(result.status).toBe("failed");
    expect(result.error?.code).toBe("provider_error");
    expect(result.fallbackUsed).toBe(false);
    expect(result.attempts).toHaveLength(1);
    expect(adapter.calls).toHaveLength(1);
    expect(result.fallbackRejections).toHaveLength(1);
  });

  it("prevents fallback loops and duplicate attempts", async () => {
    const adapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError("provider error", { statusCode: 500 });
    });
    const { gateway } = setup({
      providers: [
        provider({ providerId: "provider-a" }),
        provider({
          providerId: "provider-b",
          baseUrl: "https://provider-b.example/v1",
        }),
      ],
      models: [
        model({ providerId: "provider-a", modelId: "model-a" }),
        model({ providerId: "provider-b", modelId: "model-b" }),
      ],
      fallbackPolicies: [
        {
          policyId: "fallback-1",
          fallbackOrder: [
            "provider-a:model-a",
            "provider-b:model-b",
            "provider-b:model-b",
          ],
          allowCrossProvider: true,
          allowCrossRegion: false,
          maxAttempts: 4,
        },
      ],
      adapter,
    });

    const result = await gateway.execute(
      request({ fallbackPolicyId: "fallback-1" }),
    );
    expect(result.ok).toBe(false);
    expect(result.status).toBe("failed");
    expect(adapter.calls).toHaveLength(2);
    expect(result.attempts).toHaveLength(2);
    expect(result.attempts.filter((a) => a.modelId === "model-a")).toHaveLength(
      1,
    );
    expect(result.attempts.filter((a) => a.modelId === "model-b")).toHaveLength(
      1,
    );
  });

  it("times out a slow provider", async () => {
    const adapter = new FakeAdapter(
      (req) =>
        new Promise((_, reject) => {
          req.signal.addEventListener("abort", () => {
            reject(
              new ProviderInvocationError("aborted", {
                errorCode: "cancelled",
              }),
            );
          });
        }),
    );
    const { gateway } = setup({ adapter });

    const result = await gateway.execute(request({ timeoutMs: 20 }));
    expect(result.ok).toBe(false);
    expect(result.status).toBe("timeout");
    expect(result.error?.code).toBe("timeout");
    expect(result.error?.retryable).toBe(true);
    expect(result.attempts).toHaveLength(1);
    expect(result.attempts[0]?.result).toBe("timed_out_unknown");
  });

  it("honors caller cancellation before and during a call", async () => {
    const preAborted = new AbortController();
    preAborted.abort();
    const { gateway: gatewayA, adapter: adapterA } = setup();
    const beforeResult = await gatewayA.execute(
      request({ signal: preAborted.signal }),
    );
    expect(beforeResult.status).toBe("cancelled");
    expect(beforeResult.error?.code).toBe("cancelled");
    expect(adapterA.calls).toHaveLength(0);

    const controller = new AbortController();
    const adapter = new FakeAdapter(
      (req) =>
        new Promise((_, reject) => {
          req.signal.addEventListener("abort", () => {
            reject(
              new ProviderInvocationError("aborted", {
                errorCode: "cancelled",
              }),
            );
          });
        }),
    );
    const { gateway } = setup({ adapter });
    const pending = gateway.execute(
      request({ signal: controller.signal, timeoutMs: 1000 }),
    );
    setTimeout(() => controller.abort(), 5);
    const duringResult = await pending;
    expect(duringResult.status).toBe("cancelled");
    expect(duringResult.error?.code).toBe("cancelled");
    expect(adapter.calls).toHaveLength(1);
    expect(duringResult.attempts[0]?.result).toBe("cancelled");
  });

  it("retries retryable failures and does not retry non-retryable failures", async () => {
    const retryableAdapter = new FakeAdapter(async (_req, _cred, callIndex) => {
      if (callIndex === 0) {
        throw new ProviderInvocationError("rate limited", { statusCode: 429 });
      }
      return {
        content: "recovered",
        usage: { inputTokens: 3, outputTokens: 1 },
      };
    });
    const { gateway: retryGateway } = setup({
      adapter: retryableAdapter,
      gatewayOptions: {
        retryPolicy: { allowRetries: true, maxRetriesPerModel: 1 },
      },
    });
    const retried = await retryGateway.execute(
      request({ maxRetries: 1, maxAttempts: 2 }),
    );
    expect(retried.ok).toBe(true);
    expect(retried.attempts).toHaveLength(2);
    expect(retried.usage.retries).toBe(1);
    expect(retryableAdapter.calls).toHaveLength(2);

    const nonRetryableAdapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError("bad request", { statusCode: 400 });
    });
    const { gateway: nonRetryGateway } = setup({
      providers: [
        provider({ providerId: "provider-a" }),
        provider({
          providerId: "provider-b",
          baseUrl: "https://provider-b.example/v1",
        }),
      ],
      models: [
        model({ providerId: "provider-a", modelId: "model-a" }),
        model({ providerId: "provider-b", modelId: "model-b" }),
      ],
      fallbackPolicies: [
        {
          policyId: "fallback-1",
          fallbackOrder: ["provider-b:model-b"],
          allowCrossProvider: true,
          allowCrossRegion: false,
          maxAttempts: 3,
        },
      ],
      adapter: nonRetryableAdapter,
    });
    const notRetried = await nonRetryGateway.execute(
      request({
        maxRetries: 2,
        maxAttempts: 3,
        fallbackPolicyId: "fallback-1",
      }),
    );
    expect(notRetried.ok).toBe(false);
    expect(notRetried.error?.code).toBe("invalid_request");
    expect(notRetried.error?.retryable).toBe(false);
    expect(notRetried.attempts).toHaveLength(1);
    expect(nonRetryableAdapter.calls).toHaveLength(1);
  });

  it("redacts provider errors and never leaks prompts, credentials, or customer data", async () => {
    const consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
    const consoleWarn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const adapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError(
        `upstream failure key=${FAKE_SECRET} prompt=${SENSITIVE_PROMPT} customer=${SENSITIVE_CUSTOMER}`,
        { statusCode: 500 },
      );
    });
    const { gateway } = setup({ adapter });

    const result = await gateway.execute(
      request({
        messages: [{ role: "user", content: SENSITIVE_PROMPT }],
      }),
    );
    expect(result.ok).toBe(false);
    expect(result.error?.code).toBe("provider_error");
    expect(result.error?.message).toBe("provider returned an error");
    const serialized = JSON.stringify(result);
    expect(serialized).not.toContain(FAKE_SECRET);
    expect(serialized).not.toContain(SENSITIVE_PROMPT);
    expect(serialized).not.toContain(SENSITIVE_CUSTOMER);
    expect(consoleLog).not.toHaveBeenCalled();
    expect(consoleWarn).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    consoleLog.mockRestore();
    consoleWarn.mockRestore();
    consoleError.mockRestore();
  });

  it("normalizes reported, estimated, and sanitized usage", async () => {
    const adapter = new FakeAdapter(async () => ({
      content: "abcdefgh",
      usage: {
        raw: {
          prompt_tokens: 10,
          completion_tokens: 5,
          prompt: SENSITIVE_PROMPT,
          nested: { text: SENSITIVE_CUSTOMER },
        },
      },
    }));
    const { gateway } = setup({ adapter });
    const result = await gateway.execute(
      request({ messages: [{ role: "user", content: "hello" }] }),
    );
    expect(result.ok).toBe(true);
    expect(result.usage.tokenSource).toBe("estimated");
    expect(result.usage.estimatedInputTokens).toBeGreaterThan(0);
    expect(result.usage.estimatedOutputTokens).toBe(2);
    expect(result.usage.inputTokens).toBe(result.usage.estimatedInputTokens);
    expect(result.usage.providerReportedUsage).toEqual({
      prompt_tokens: 10,
      completion_tokens: 5,
    });
    expect(JSON.stringify(result.usage.providerReportedUsage)).not.toContain(
      SENSITIVE_PROMPT,
    );

    const reportedAdapter = new FakeAdapter(async () => ({
      content: "abc",
      usage: { inputTokens: 9, outputTokens: 4 },
    }));
    const { gateway: reportedGateway } = setup({ adapter: reportedAdapter });
    const reported = await reportedGateway.execute(request());
    expect(reported.usage.tokenSource).toBe("reported");
    expect(reported.usage.inputTokens).toBe(9);
    expect(reported.usage.outputTokens).toBe(4);
  });

  it("enforces tenant, system, and environment isolation", async () => {
    const tenantScoped = setup({
      models: [model({ scope: { tenantIds: ["tenant-other"] } })],
    });
    const tenantResult = await tenantScoped.gateway.execute(request());
    expect(tenantResult.status).toBe("blocked");
    expect(tenantResult.error?.code).toBe("no_approved_model");

    const systemScoped = setup({
      providers: [provider({ scope: { connectedSystemIds: ["sys-other"] } })],
    });
    const systemResult = await systemScoped.gateway.execute(request());
    expect(systemResult.status).toBe("blocked");

    const envScoped = setup({
      models: [model({ scope: { environmentIds: ["env-other"] } })],
    });
    const envResult = await envScoped.gateway.execute(request());
    expect(envResult.status).toBe("blocked");

    const { gateway, adapter } = setup();
    const mismatch = await gateway.execute(
      request({ requestedScope: { tenantId: "tenant-other" } }),
    );
    expect(mismatch.status).toBe("blocked");
    expect(mismatch.error?.code).toBe("isolation_violation");
    expect(adapter.calls).toHaveLength(0);
  });

  it("fails closed on missing configuration", async () => {
    const empty = setup({ providers: [], models: [] });
    const emptyResult = await empty.gateway.execute(request());
    expect(emptyResult.status).toBe("blocked");
    expect(emptyResult.error?.code).toBe("no_approved_model");

    const noCredential = setup({ env: {} });
    const credentialResult = await noCredential.gateway.execute(request());
    expect(credentialResult.ok).toBe(false);
    expect(credentialResult.status).toBe("failed");
    expect(credentialResult.error?.code).toBe("missing_configuration");
    expect(credentialResult.executed).toBe(false);
    expect(noCredential.adapter.calls).toHaveLength(0);

    const invalidModel = setup({
      models: [
        {
          ...model(),
          capabilities: [],
        } as unknown as ModelRegistration,
      ],
    });
    expect(invalidModel.registry.rejections.length).toBeGreaterThan(0);
    const invalidResult = await invalidModel.gateway.execute(request());
    expect(invalidResult.status).toBe("blocked");

    const missingPolicy = setup();
    const policyResult = await missingPolicy.gateway.execute(
      request({ fallbackPolicyId: "does-not-exist" }),
    );
    expect(policyResult.status).toBe("blocked");
    expect(policyResult.error?.code).toBe("missing_configuration");

    const noAdapter = setup({
      adapter: new FakeAdapter(async () => ({ content: "ok" }), "other"),
    });
    const adapterResult = await noAdapter.gateway.execute(request());
    expect(adapterResult.status).toBe("failed");
    expect(adapterResult.error?.code).toBe("configuration_error");
  });

  it("never exposes the credential in results or logs", async () => {
    const consoleLog = vi.spyOn(console, "log").mockImplementation(() => {});
    const consoleError = vi
      .spyOn(console, "error")
      .mockImplementation(() => {});
    const adapter = new FakeAdapter(async () => ({
      content: "ok",
      usage: { inputTokens: 1, outputTokens: 1, raw: { token: FAKE_SECRET } },
    }));
    const { gateway } = setup({ adapter });
    const result = await gateway.execute(
      request({
        usageAttribution: {
          agentId: "agent-1",
          systemOwnership: "fsts_first_party",
        },
        usageRecordId: "usage-1",
      }),
    );
    expect(JSON.stringify(result)).not.toContain(FAKE_SECRET);
    expect(consoleLog).not.toHaveBeenCalled();
    expect(consoleError).not.toHaveBeenCalled();
    consoleLog.mockRestore();
    consoleError.mockRestore();
  });

  it("does not retry by default even when the request asks for retries", async () => {
    const adapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError("rate limited", { statusCode: 429 });
    });
    const { gateway } = setup({ adapter });
    const result = await gateway.execute(
      request({ maxRetries: 3, maxAttempts: 4 }),
    );
    expect(result.ok).toBe(false);
    expect(result.attempts).toHaveLength(1);
    expect(adapter.calls).toHaveLength(1);
    expect(result.usage.retries).toBe(0);
  });

  it("rejects untrusted retry elevation and only honors a trusted retry policy", async () => {
    const adapter = new FakeAdapter(async (_req, _cred, callIndex) => {
      if (callIndex < 2) {
        throw new ProviderInvocationError("rate limited", { statusCode: 429 });
      }
      return {
        content: "recovered",
        usage: { inputTokens: 2, outputTokens: 1 },
      };
    });

    // Trusted policy authorizes up to 2 retries.
    const trusted = setup({
      adapter,
      gatewayOptions: {
        retryPolicy: { allowRetries: true, maxRetriesPerModel: 2 },
      },
    });
    const trustedResult = await trusted.gateway.execute(request());
    expect(trustedResult.ok).toBe(true);
    expect(trustedResult.attempts).toHaveLength(3);

    // An untrusted request cannot elevate beyond the trusted budget.
    const capped = setup({
      adapter: new FakeAdapter(async (_req, _cred, callIndex) => {
        if (callIndex < 2) {
          throw new ProviderInvocationError("rate limited", {
            statusCode: 429,
          });
        }
        return { content: "recovered" };
      }),
      gatewayOptions: {
        retryPolicy: { allowRetries: true, maxRetriesPerModel: 1 },
      },
    });
    const cappedResult = await capped.gateway.execute(
      request({ maxRetries: 5, maxAttempts: 5 }),
    );
    expect(cappedResult.attempts).toHaveLength(2);
  });

  it("allows a request to reduce but never expand the trusted retry budget", async () => {
    const adapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError("rate limited", { statusCode: 429 });
    });
    const { gateway } = setup({
      adapter,
      gatewayOptions: {
        retryPolicy: { allowRetries: true, maxRetriesPerModel: 2 },
      },
    });
    const result = await gateway.execute(request({ maxRetries: 0 }));
    expect(result.attempts).toHaveLength(1);
    expect(adapter.calls).toHaveLength(1);
  });

  it("classifies ambiguous outcomes separately from confirmed failures", async () => {
    const networkAdapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError("socket hang up", {
        errorCode: "network_error",
      });
    });
    const network = await setup({ adapter: networkAdapter }).gateway.execute(
      request(),
    );
    expect(network.attempts[0]?.result).toBe("network_unknown");

    const confirmedAdapter = new FakeAdapter(async () => {
      throw new ProviderInvocationError("bad request", { statusCode: 400 });
    });
    const confirmed = await setup({
      adapter: confirmedAdapter,
    }).gateway.execute(request());
    expect(confirmed.attempts[0]?.result).toBe("confirmed_failed");
  });

  it("enforces request bounds before resolving credentials or calling the adapter", async () => {
    const adapter = new FakeAdapter(async () => ({ content: "ok" }));
    const { gateway } = setup({
      adapter,
      env: {}, // no credential available
    });

    const cases: Array<[string, ModelExecutionRequest]> = [
      [
        "too many messages",
        request({
          messages: Array.from({ length: 65 }, () => ({
            role: "user" as const,
            content: "hi",
          })),
        }),
      ],
      [
        "message too large",
        request({ messages: [{ role: "user", content: "a".repeat(32_001) }] }),
      ],
      [
        "total characters too large",
        request({
          messages: Array.from({ length: 5 }, () => ({
            role: "user" as const,
            content: "a".repeat(30_000),
          })),
        }),
      ],
      [
        "total bytes too large",
        request({
          messages: Array.from({ length: 4 }, () => ({
            role: "user" as const,
            content: "€".repeat(30_000),
          })),
        }),
      ],
      ["max output tokens too large", request({ maxOutputTokens: 16_001 })],
      ["max output tokens non-positive", request({ maxOutputTokens: 0 })],
      ["temperature too high", request({ temperature: 2.1 })],
      ["temperature too low", request({ temperature: -0.1 })],
      [
        "correlation id too long",
        request({ context: context({ correlationId: "x".repeat(129) }) }),
      ],
    ];

    for (const [label, req] of cases) {
      const result = await gateway.execute(req);
      expect(result.status, label).toBe("blocked");
      expect(result.error?.code, label).toBe("invalid_request");
      expect(result.executed, label).toBe(false);
    }
    expect(adapter.calls).toHaveLength(0);
  });

  it("clamps output tokens to the registered model ceiling and applies a safe default", async () => {
    const adapter = new FakeAdapter(async () => ({ content: "ok" }));

    const capped = setup({
      adapter,
      models: [model({ maxOutputTokens: 100 })],
    });
    await capped.gateway.execute(request({ maxOutputTokens: 500 }));
    expect(adapter.calls[0]?.request.maxOutputTokens).toBe(100);

    // Boundary: exactly equal to the ceiling is allowed unchanged.
    await capped.gateway.execute(request({ maxOutputTokens: 100 }));
    expect(adapter.calls[1]?.request.maxOutputTokens).toBe(100);

    // Omitted request value falls back to the safe default, clamped by ceiling.
    await capped.gateway.execute(request());
    expect(adapter.calls[2]?.request.maxOutputTokens).toBe(100);

    // With no model ceiling, the safe default is applied.
    const uncapped = setup({ adapter });
    await uncapped.gateway.execute(request());
    expect(adapter.calls[3]?.request.maxOutputTokens).toBe(1_024);
  });

  it("emits stable, non-secret attempt identifiers for cost reconciliation", async () => {
    const adapter = new FakeAdapter(async () => ({
      content: SENSITIVE_CUSTOMER,
      providerRequestId: "req_provider_42",
      usage: { inputTokens: 1, outputTokens: 1 },
    }));
    const { gateway } = setup({ adapter });
    const result = await gateway.execute(
      request({
        messages: [{ role: "user", content: SENSITIVE_PROMPT }],
      }),
    );

    expect(result.ok).toBe(true);
    expect(result.executionId).toMatch(/^exec_/);
    const attempt = result.attempts[0]!;
    expect(attempt.executionId).toBe(result.executionId);
    expect(attempt.attemptId).toMatch(/^att_/);
    expect(attempt.correlationId).toBe("corr-test-00000001");
    expect(attempt.attempt).toBe(1);
    expect(attempt.providerId).toBe("provider-a");
    expect(attempt.modelId).toBe("model-a");
    expect(attempt.result).toBe("succeeded");
    expect(attempt.providerRequestId).toBe("req_provider_42");
    expect(Number.isNaN(Date.parse(attempt.startedAt))).toBe(false);
    expect(Number.isNaN(Date.parse(attempt.completedAt))).toBe(false);
    expect(attempt.latencyMs).toBeGreaterThanOrEqual(0);

    const serialized = JSON.stringify(attempt);
    expect(serialized).not.toContain(SENSITIVE_PROMPT);
    expect(serialized).not.toContain(SENSITIVE_CUSTOMER);
    expect(serialized).not.toContain(FAKE_SECRET);
  });
});
