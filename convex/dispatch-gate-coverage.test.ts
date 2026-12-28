/**
 * FSTS AI Hub — Production dispatch-gate coverage (Chat 2 lane).
 *
 * These tests exercise the PRODUCTION Convex-backed gate
 * (`convex/lib/dispatchGate.ts`) through the REAL governed `ModelGateway`
 * (`gateway.execute`) with a MOCKED provider adapter and a fake Convex
 * mutation runner that simulates Chat 3's durable cost pipeline.
 *
 * They close the branches of the production gate that were not covered by the
 * existing suites:
 *   - a `conflict` reservation status,
 *   - an incomplete reservation (missing reservation fields),
 *   - a durable dispatch write that throws,
 *   - a missing or throwing trusted-authorization factory (fail closed with
 *     `authorization_missing` BEFORE any cost mutation), and
 *   - retry / fallback attempts each going through the production gate.
 *
 * Every failing gate must leave the provider call count at ZERO.
 *
 * No live provider, no live credentials, no network access.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import type { ExecutionContext } from "@fsts/contracts";
import {
  EnvSecretResolver,
  ModelGateway,
  ModelRegistry,
  ProviderInvocationError,
  type AttemptDispatchGate,
  type FallbackPolicyRegistration,
  type ModelExecutionRequest,
  type ModelRegistration,
  type ProviderAdapter,
  type ProviderCallRequest,
  type ProviderCallResponse,
  type ProviderInvocationContext,
  type ProviderRegistration,
} from "@fsts/model-gateway";
import {
  createConvexDispatchGate,
  type InternalMutationRunner,
} from "./lib/dispatchGate";
import type { AuthContextInput } from "./cost/lib";

const FAKE_SECRET = "unit-test-fake-credential-not-a-real-key";

const VALID_AUTH = {
  contractVersion: "1.0",
  verification: {
    verifiedBy: "service_request_authenticator",
    signatureVerified: true,
    keyId: "svc_test_0001",
    requestDigest: "a".repeat(64),
    nonce: "nonce_0000000000000001",
    verifiedAt: "2026-01-01T00:00:00.000Z",
  },
  organizationId: "org_1",
  tenantId: "tenant_1",
  connectedSystemId: "system_1",
  environment: "production",
  scopes: ["execution:authorize"],
  correlationId: "corr_1",
  idempotencyKey: "idem_1",
} as unknown as AuthContextInput;

class FakeAdapter implements ProviderAdapter {
  readonly adapterId = "fake";
  readonly calls: Array<{ request: ProviderCallRequest; credential: string }> =
    [];
  private readonly handler: (
    request: ProviderCallRequest,
    callIndex: number,
  ) => Promise<ProviderCallResponse>;

  constructor(
    handler: (
      request: ProviderCallRequest,
      callIndex: number,
    ) => Promise<ProviderCallResponse>,
  ) {
    this.handler = handler;
  }

  supports(provider: { adapter: string }): boolean {
    return provider.adapter === this.adapterId;
  }

  async complete(
    request: ProviderCallRequest,
    context: ProviderInvocationContext,
  ): Promise<ProviderCallResponse> {
    this.calls.push({ request, credential: context.credential });
    return this.handler(request, this.calls.length - 1);
  }
}

/** Scripted responses for the simulated Chat 3 cost pipeline. */
interface PipelineScript {
  reserve: () => unknown | Promise<unknown>;
  dispatch: () => unknown | Promise<unknown>;
  settle?: () => unknown | Promise<unknown>;
}

/**
 * Fake Convex mutation runner. It distinguishes reserve / dispatch / settle by
 * the argument shape the production gate sends, records each call in `log`,
 * and returns the scripted response.
 */
function makeRunner(
  script: PipelineScript,
  log: string[],
): InternalMutationRunner {
  return (async (_reference: unknown, args: unknown) => {
    const record = args as Record<string, unknown>;
    if ("request" in record) {
      log.push("reserve");
      return await script.reserve();
    }
    if ("reservationId" in record) {
      log.push("dispatch");
      return await script.dispatch();
    }
    if ("usage" in record) {
      log.push("settle");
      return script.settle
        ? await script.settle()
        : { status: "ingested", usageRecordId: "usage_1" };
    }
    throw new Error("unexpected cost mutation");
  }) as unknown as InternalMutationRunner;
}

function reservedOk(): Record<string, unknown> {
  return {
    status: "reserved",
    reasonCode: "reserved",
    reservationId: "res_1",
    estimatedCostMicros: 1_000,
    priceVersionId: "price_v1",
    expiresAt: Date.now() + 60_000,
  };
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
    tenantId: "tenant-1",
    organizationId: "org-1",
    environmentId: "env-1",
    environmentKind: "production",
    connectedSystemId: "system-1",
    aiIdentityId: "identity-1",
    agentVersionId: "agent-version-1",
    policyVersionId: "policy-1",
    correlationId: "corr-dispatch-gate-coverage-1",
    actorIdentityId: "actor-1",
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

function buildGateway(options: {
  gate: AttemptDispatchGate;
  adapter?: ProviderAdapter;
  providers?: ProviderRegistration[];
  models?: ModelRegistration[];
  fallbackPolicies?: FallbackPolicyRegistration[];
  retryPolicy?: { allowRetries?: boolean; maxRetriesPerModel?: number };
}): { gateway: ModelGateway; adapter: FakeAdapter } {
  const adapter =
    (options.adapter as FakeAdapter | undefined) ??
    new FakeAdapter(async () => ({
      content: "ok",
      usage: { inputTokens: 4, outputTokens: 2 },
    }));
  const registry = new ModelRegistry({
    providers: options.providers ?? [provider()],
    models: options.models ?? [model()],
    fallbackPolicies: options.fallbackPolicies ?? [],
  });
  const gateway = new ModelGateway({
    registry,
    adapters: [adapter],
    secretResolver: new EnvSecretResolver({
      MODEL_GATEWAY_TEST_KEY: FAKE_SECRET,
    }),
    dispatchGate: options.gate,
    ...(options.retryPolicy !== undefined
      ? { retryPolicy: options.retryPolicy }
      : {}),
  });
  return { gateway, adapter };
}

function productionGate(options: {
  script: PipelineScript;
  log?: string[];
  auth?: () => AuthContextInput | undefined;
}): { gate: AttemptDispatchGate; log: string[] } {
  const log = options.log ?? [];
  const gate = createConvexDispatchGate({
    runMutation: makeRunner(options.script, log),
    auth: options.auth ?? (() => VALID_AUTH),
  });
  return { gate, log };
}

describe("production Convex dispatch gate — missing coverage", () => {
  it("allows the initial call only after reserve + durable dispatch (production gate)", async () => {
    const log: string[] = [];
    const { gate } = productionGate({
      log,
      script: {
        reserve: () => reservedOk(),
        dispatch: () => ({ status: "dispatched", reasonCode: "dispatched" }),
      },
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(adapter.calls).toHaveLength(1);
    // The gate completed BEFORE the provider was invoked.
    expect(log).toEqual(["reserve", "dispatch", "settle"]);
  });

  it("makes ZERO provider calls when the reservation is a conflict", async () => {
    const log: string[] = [];
    const { gate } = productionGate({
      log,
      script: {
        reserve: () => ({
          status: "conflict",
          reasonCode: "attempt_key_conflict",
        }),
        dispatch: () => ({ status: "dispatched" }),
      },
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(adapter.calls).toHaveLength(0);
    expect(log).toEqual(["reserve"]);
  });

  it("makes ZERO provider calls when the reservation is incomplete", async () => {
    const log: string[] = [];
    const { gate } = productionGate({
      log,
      script: {
        // Reserved status but missing reservationId / cost / price / expiry.
        reserve: () => ({ status: "reserved", reasonCode: "reserved" }),
        dispatch: () => ({ status: "dispatched" }),
      },
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(adapter.calls).toHaveLength(0);
    expect(log).toEqual(["reserve"]);
  });

  it("makes ZERO provider calls when the durable dispatch write throws", async () => {
    const log: string[] = [];
    const { gate } = productionGate({
      log,
      script: {
        reserve: () => reservedOk(),
        dispatch: () => {
          throw new Error("convex dispatch mutation unavailable");
        },
      },
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_recorded");
    expect(result.dispatchDenial?.reason).toBe("gate_error");
    expect(adapter.calls).toHaveLength(0);
    // The reservation was requested and a dispatch write was attempted, but it
    // threw and was never confirmed, so the provider was never invoked.
    expect(log).toEqual(["reserve", "dispatch"]);
  });

  it("makes ZERO provider calls and ZERO cost mutations when no verified authorization is available", async () => {
    const log: string[] = [];
    const { gate } = productionGate({
      log,
      auth: () => undefined,
      script: {
        reserve: () => reservedOk(),
        dispatch: () => ({ status: "dispatched" }),
      },
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(adapter.calls).toHaveLength(0);
    expect(log).toHaveLength(0);
  });

  it("makes ZERO provider calls when the authorization factory throws", async () => {
    const log: string[] = [];
    const { gate } = productionGate({
      log,
      auth: () => {
        throw new Error("ingress verification context unavailable");
      },
      script: {
        reserve: () => reservedOk(),
        dispatch: () => ({ status: "dispatched" }),
      },
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(adapter.calls).toHaveLength(0);
    expect(log).toHaveLength(0);
  });

  it("routes each retry through the production gate (separate reserve + dispatch)", async () => {
    const log: string[] = [];
    let reservations = 0;
    const { gate } = productionGate({
      log,
      script: {
        reserve: () => {
          reservations += 1;
          return { ...reservedOk(), reservationId: `res_${reservations}` };
        },
        dispatch: () => ({ status: "dispatched" }),
      },
    });
    const adapter = new FakeAdapter(async (_request, callIndex) => {
      if (callIndex === 0) {
        throw new ProviderInvocationError("provider error", {
          statusCode: 500,
        });
      }
      return { content: "ok", usage: { inputTokens: 4, outputTokens: 2 } };
    });
    const { gateway } = buildGateway({
      gate,
      adapter,
      retryPolicy: { allowRetries: true, maxRetriesPerModel: 1 },
    });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(adapter.calls).toHaveLength(2);
    // Two attempts => two reservations and two dispatch writes.
    expect(log.filter((entry) => entry === "reserve")).toHaveLength(2);
    expect(log.filter((entry) => entry === "dispatch")).toHaveLength(2);
  });

  it("routes a fallback through the production gate (separate reserve + dispatch)", async () => {
    const log: string[] = [];
    let reservations = 0;
    const { gate } = productionGate({
      log,
      script: {
        reserve: () => {
          reservations += 1;
          return { ...reservedOk(), reservationId: `res_${reservations}` };
        },
        dispatch: () => ({ status: "dispatched" }),
      },
    });
    const adapter = new FakeAdapter(async (_request, callIndex) => {
      if (callIndex === 0) {
        throw new ProviderInvocationError("provider error", {
          statusCode: 500,
        });
      }
      return { content: "ok", usage: { inputTokens: 4, outputTokens: 2 } };
    });
    const fallbackPolicy: FallbackPolicyRegistration = {
      policyId: "fallback-1",
      fallbackOrder: ["provider-b:model-b"],
      allowCrossProvider: true,
      allowCrossRegion: false,
      maxAttempts: 2,
    };
    const { gateway } = buildGateway({
      gate,
      adapter,
      providers: [provider(), provider({ providerId: "provider-b" })],
      models: [
        model(),
        model({ providerId: "provider-b", modelId: "model-b" }),
      ],
      fallbackPolicies: [fallbackPolicy],
    });

    const result = await gateway.execute(
      request({ fallbackPolicyId: "fallback-1" }),
    );

    expect(result.ok).toBe(true);
    expect(result.fallbackUsed).toBe(true);
    expect(adapter.calls).toHaveLength(2);
    expect(log.filter((entry) => entry === "reserve")).toHaveLength(2);
    expect(log.filter((entry) => entry === "dispatch")).toHaveLength(2);
  });
});
