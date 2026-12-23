/**
 * Production Chat 3-backed dispatch gate tests.
 *
 * Every test drives the REAL governed ModelGateway (`gateway.execute`) through
 * the PRODUCTION `CostPipelineDispatchGate`, with a SIMULATED provider adapter
 * and a simulated Chat 3 cost pipeline client. No test helper reserves budget
 * or records dispatch on the gateway's behalf: the gateway calls the gate, and
 * the gate calls the (simulated) Chat 3 `reserveBudget` and
 * `markAttemptDispatched` mutations.
 *
 * The three required denial modes are proven to stop the attempt with ZERO
 * provider calls:
 *   - missing authorization (Chat 1 handoff absent or throwing),
 *   - a denied budget (reserveBudget returns denied/conflict),
 *   - a failed durable dispatch record (markAttemptDispatched returns denied).
 *
 * No live provider, no live credentials, no Convex deployment, and no network
 * access are exercised.
 */

import { describe, expect, it } from "vitest";
import type {
  AttemptIdentity,
  AuthenticatedUsageContext,
  ExecutionContext,
} from "@fsts/contracts";
import {
  CostPipelineDispatchGate,
  EnvSecretResolver,
  ModelGateway,
  ModelRegistry,
  ProviderInvocationError,
  createGovernedModelGateway,
  type AttemptDispatchGate,
  type CostPipelineClient,
  type CostPipelineDispatchResult,
  type CostPipelineReserveRequest,
  type CostPipelineReserveResult,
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

type EventLog = string[];

/* ------------------------------------------------------------------------- */
/* Simulated provider adapter                                                */
/* ------------------------------------------------------------------------- */

type Handler = (
  request: ProviderCallRequest,
  credential: string,
  callIndex: number,
) => Promise<ProviderCallResponse>;

class FakeAdapter implements ProviderAdapter {
  readonly adapterId = "fake";
  readonly calls: Array<{ request: ProviderCallRequest; credential: string }> =
    [];
  private readonly handler: Handler;
  private readonly log?: EventLog;

  constructor(handler: Handler, log?: EventLog) {
    this.handler = handler;
    this.log = log;
  }

  supports(provider: { adapter: string }): boolean {
    return provider.adapter === this.adapterId;
  }

  async complete(
    request: ProviderCallRequest,
    context: ProviderInvocationContext,
  ): Promise<ProviderCallResponse> {
    this.calls.push({ request, credential: context.credential });
    this.log?.push(`provider:${request.modelId}`);
    return this.handler(request, context.credential, this.calls.length - 1);
  }
}

/* ------------------------------------------------------------------------- */
/* Simulated Chat 3 cost pipeline client                                     */
/* ------------------------------------------------------------------------- */

interface CostScript {
  reserve?: (
    request: CostPipelineReserveRequest,
  ) =>
    CostPipelineReserveResult | Promise<CostPipelineReserveResult> | undefined;
  dispatch?: (args: {
    reservationId: string;
  }) =>
    | CostPipelineDispatchResult
    | Promise<CostPipelineDispatchResult>
    | undefined;
}

class FakeCostPipelineClient implements CostPipelineClient {
  readonly reserveRequests: CostPipelineReserveRequest[] = [];
  readonly dispatchRequests: Array<{ reservationId: string }> = [];
  private counter = 0;
  private readonly script: CostScript;
  private readonly log: EventLog;

  constructor(script: CostScript = {}, log: EventLog = []) {
    this.script = script;
    this.log = log;
  }

  async reserveBudget(args: {
    auth: AuthenticatedUsageContext;
    request: CostPipelineReserveRequest;
  }): Promise<CostPipelineReserveResult> {
    const request = args.request;
    this.reserveRequests.push(request);
    this.log.push(`reserve:${request.attemptKind}:${request.attemptIndex}`);
    const scripted = this.script.reserve?.(request);
    if (scripted !== undefined) return scripted;
    this.counter += 1;
    return {
      status: "reserved",
      reasonCode: "budget_reserved",
      reservationId: `res_fake_${this.counter}`,
      estimatedCostMicros: 7_500,
      priceVersionId: "price_fake_v1",
      softLimitWarning: false,
      expiresAt: Date.now() + 60_000,
    };
  }

  async markAttemptDispatched(args: {
    auth: AuthenticatedUsageContext;
    reservationId: string;
  }): Promise<CostPipelineDispatchResult> {
    this.dispatchRequests.push({ reservationId: args.reservationId });
    this.log.push(`dispatch:${args.reservationId}`);
    return (
      this.script.dispatch?.({ reservationId: args.reservationId }) ?? {
        status: "dispatched",
        reasonCode: "attempt_dispatched",
      }
    );
  }
}

/* ------------------------------------------------------------------------- */
/* Trusted Chat 1 auth handoff (simulated)                                   */
/* ------------------------------------------------------------------------- */

const VALID_AUTH: AuthenticatedUsageContext = {
  contractVersion: "v1",
  verification: {
    verifiedBy: "service_request_authenticator",
    signatureVerified: true,
    keyId: "svc_test_key_0001",
    requestDigest: "c".repeat(64),
    nonce: "nonce_0000000000000001",
    verifiedAt: "2026-01-01T00:00:00.000Z",
  },
  organizationId: "org_1",
  tenantId: "tenant_1",
  connectedSystemId: "system_1",
  environment: "production",
  scopes: ["ai:usage:write", "ai:cost:reconcile"],
  correlationId: "corr-cost-gate-1",
  idempotencyKey: "idem_0000000000000001",
};

/* ------------------------------------------------------------------------- */
/* Gateway fixtures                                                          */
/* ------------------------------------------------------------------------- */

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
    correlationId: "corr-cost-gate-1",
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
  client?: FakeCostPipelineClient;
  authorize?: (params: {
    identity: AttemptIdentity;
    correlationId: string;
  }) =>
    | AuthenticatedUsageContext
    | undefined
    | Promise<AuthenticatedUsageContext | undefined>;
  adapter?: FakeAdapter;
  providers?: ProviderRegistration[];
  models?: ModelRegistration[];
  fallbackPolicies?: FallbackPolicyRegistration[];
  retryPolicy?: ConstructorParameters<typeof ModelGateway>[0]["retryPolicy"];
}): {
  gateway: ModelGateway;
  adapter: FakeAdapter;
  client: FakeCostPipelineClient;
  gate: AttemptDispatchGate;
} {
  const client = options.client ?? new FakeCostPipelineClient();
  const gate = new CostPipelineDispatchGate({
    client,
    authorize: options.authorize ?? (() => VALID_AUTH),
  });
  const adapter =
    options.adapter ??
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
    dispatchGate: gate,
    ...(options.retryPolicy !== undefined
      ? { retryPolicy: options.retryPolicy }
      : {}),
  });
  return { gateway, adapter, client, gate };
}

const failingAdapter = (log?: EventLog) =>
  new FakeAdapter(async () => {
    throw new ProviderInvocationError("provider error", { statusCode: 500 });
  }, log);

const fallbackPolicy: FallbackPolicyRegistration = {
  policyId: "fallback-1",
  fallbackOrder: ["provider-b:model-b"],
  allowCrossProvider: true,
  allowCrossRegion: false,
  maxAttempts: 2,
};

const fallbackProviders = [provider(), provider({ providerId: "provider-b" })];
const fallbackModels = [
  model(),
  model({ providerId: "provider-b", modelId: "model-b" }),
];

describe("production Chat 3-backed dispatch gate (real gateway, simulated provider)", () => {
  it("allows the initial call only after reserve + durable dispatch", async () => {
    const log: EventLog = [];
    const client = new FakeCostPipelineClient({}, log);
    const adapter = new FakeAdapter(async () => {
      return { content: "hello", usage: { inputTokens: 4, outputTokens: 2 } };
    }, log);
    const { gateway } = buildGateway({ client, adapter });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(result.status).toBe("succeeded");
    expect(result.executed).toBe(true);
    expect(result.dispatchDenial).toBeUndefined();
    expect(adapter.calls).toHaveLength(1);

    // Ordering: reserve -> durable dispatch -> provider invocation.
    expect(log).toEqual([
      "reserve:initial:0",
      "dispatch:res_fake_1",
      "provider:model-a",
    ]);

    // The gate forwarded the attempt identity and pricing inputs to Chat 3.
    expect(client.reserveRequests).toHaveLength(1);
    const reserved = client.reserveRequests[0]!;
    expect(reserved.executionKey).toBe(result.executionId);
    expect(reserved.attemptKey).toBe(`${result.executionId}:attempt:0`);
    expect(reserved.attemptKind).toBe("initial");
    expect(reserved.attemptIndex).toBe(0);
    expect(reserved.providerKey).toBe("provider-a");
    expect(reserved.modelKey).toBe("model-a");
    expect(reserved.routingTier).toBe(3);
    expect(reserved.aiIdentityKey).toBe("identity-1");
    expect(reserved.agentVersion).toBe("agent-version-1");

    // The durable dispatch marker was written for the reserved attempt.
    expect(client.dispatchRequests).toEqual([{ reservationId: "res_fake_1" }]);
  });

  it("treats allowed_with_warning as authorized", async () => {
    const client = new FakeCostPipelineClient({
      reserve: () => ({
        status: "reserved",
        reasonCode: "budget_reserved",
        reservationId: "res_soft_limit",
        estimatedCostMicros: 7_500,
        priceVersionId: "price_fake_v1",
        softLimitWarning: true,
        expiresAt: Date.now() + 60_000,
      }),
    });
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(adapter.calls).toHaveLength(1);
  });

  it("makes ZERO provider calls when the trusted authorization is missing", async () => {
    const client = new FakeCostPipelineClient();
    const { gateway, adapter } = buildGateway({
      client,
      authorize: () => undefined,
    });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(adapter.calls).toHaveLength(0);
    // No reservation was requested and no dispatch was written.
    expect(client.reserveRequests).toHaveLength(0);
    expect(client.dispatchRequests).toHaveLength(0);
  });

  it("makes ZERO provider calls when the authorization factory throws", async () => {
    const client = new FakeCostPipelineClient();
    const { gateway, adapter } = buildGateway({
      client,
      authorize: () => {
        throw new Error("authenticator unavailable");
      },
    });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(adapter.calls).toHaveLength(0);
    expect(client.reserveRequests).toHaveLength(0);
  });

  it("makes ZERO provider calls when the budget is denied", async () => {
    const client = new FakeCostPipelineClient({
      reserve: () => ({
        status: "denied",
        reasonCode: "hard_budget_limit_reached",
      }),
    });
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(result.attempts).toHaveLength(0);
    expect(adapter.calls).toHaveLength(0);
    expect(client.dispatchRequests).toHaveLength(0);
  });

  it("makes ZERO provider calls when the reservation conflicts", async () => {
    const client = new FakeCostPipelineClient({
      reserve: () => ({
        status: "conflict",
        reasonCode: "attempt_index_conflict",
      }),
    });
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(adapter.calls).toHaveLength(0);
    expect(client.dispatchRequests).toHaveLength(0);
  });

  it("makes ZERO provider calls when the reservation result is incomplete", async () => {
    const client = new FakeCostPipelineClient({
      reserve: () => ({
        status: "reserved",
        reasonCode: "budget_reserved",
        reservationId: "res_incomplete",
        // Missing estimatedCostMicros / priceVersionId / expiresAt.
      }),
    });
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(adapter.calls).toHaveLength(0);
    expect(client.dispatchRequests).toHaveLength(0);
  });

  it("makes ZERO provider calls when the reservation call throws", async () => {
    const client = new FakeCostPipelineClient({
      reserve: () => {
        throw new Error("cost pipeline unavailable");
      },
    });
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(adapter.calls).toHaveLength(0);
  });

  it("makes ZERO provider calls when the durable dispatch record fails", async () => {
    const client = new FakeCostPipelineClient({
      dispatch: () => ({
        status: "denied",
        reasonCode: "reservation_expired",
      }),
    });
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.error?.code).toBe("dispatch_not_recorded");
    expect(result.dispatchDenial?.reason).toBe("dispatch_not_recorded");
    expect(result.attempts).toHaveLength(0);
    expect(adapter.calls).toHaveLength(0);
    // The reservation was requested, but the dispatch marker was refused.
    expect(client.reserveRequests).toHaveLength(1);
  });

  it("makes ZERO provider calls when the durable dispatch write throws", async () => {
    const client = new FakeCostPipelineClient({
      dispatch: () => {
        throw new Error("dispatch write unavailable");
      },
    });
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_recorded");
    expect(adapter.calls).toHaveLength(0);
  });

  it("requires a separate reservation and dispatch write for a retry", async () => {
    const log: EventLog = [];
    const client = new FakeCostPipelineClient({}, log);
    const adapter = new FakeAdapter(async (_req, _cred, callIndex) => {
      if (callIndex === 0) {
        throw new ProviderInvocationError("provider error", {
          statusCode: 500,
        });
      }
      return {
        content: "recovered",
        usage: { inputTokens: 4, outputTokens: 2 },
      };
    }, log);
    const { gateway } = buildGateway({
      client,
      adapter,
      retryPolicy: {
        allowRetries: true,
        maxRetriesPerModel: 1,
        maxTotalAttempts: 2,
      },
    });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(result.attempts).toHaveLength(2);
    expect(adapter.calls).toHaveLength(2);

    expect(log).toEqual([
      "reserve:initial:0",
      "dispatch:res_fake_1",
      "provider:model-a",
      "reserve:retry:1",
      "dispatch:res_fake_2",
      "provider:model-a",
    ]);

    const [initial, retry] = client.reserveRequests;
    expect(initial!.attemptKind).toBe("initial");
    expect(initial!.attemptIndex).toBe(0);
    expect(retry!.attemptKind).toBe("retry");
    expect(retry!.attemptIndex).toBe(1);
    // A reservation is bound to exactly one attempt and never reused.
    expect(retry!.attemptKey).not.toBe(initial!.attemptKey);
    expect(client.dispatchRequests).toEqual([
      { reservationId: "res_fake_1" },
      { reservationId: "res_fake_2" },
    ]);
  });

  it("makes ZERO additional provider calls when a retry is denied", async () => {
    const client = new FakeCostPipelineClient({
      reserve: (r) =>
        r.attemptIndex === 0
          ? undefined
          : { status: "denied", reasonCode: "hard_budget_limit_reached" },
    });
    const adapter = failingAdapter();
    const { gateway } = buildGateway({
      client,
      adapter,
      retryPolicy: {
        allowRetries: true,
        maxRetriesPerModel: 1,
        maxTotalAttempts: 2,
      },
    });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    // Exactly one provider call (the initial attempt); the retry never fired.
    expect(adapter.calls).toHaveLength(1);
    expect(result.attempts).toHaveLength(1);
    expect(client.reserveRequests).toHaveLength(2);
    expect(client.reserveRequests[1]!.attemptKind).toBe("retry");
    expect(client.dispatchRequests).toHaveLength(1);
  });

  it("makes ZERO additional provider calls when the retry dispatch write fails", async () => {
    const client = new FakeCostPipelineClient({
      dispatch: ({ reservationId }) =>
        reservationId === "res_fake_1"
          ? undefined
          : { status: "denied", reasonCode: "reservation_expired" },
    });
    const adapter = failingAdapter();
    const { gateway } = buildGateway({
      client,
      adapter,
      retryPolicy: {
        allowRetries: true,
        maxRetriesPerModel: 1,
        maxTotalAttempts: 2,
      },
    });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_recorded");
    expect(adapter.calls).toHaveLength(1);
  });

  it("requires a separate reservation and dispatch write for a fallback", async () => {
    const log: EventLog = [];
    const client = new FakeCostPipelineClient({}, log);
    const adapter = new FakeAdapter(async (_req, _cred, callIndex) => {
      if (callIndex === 0) {
        throw new ProviderInvocationError("provider error", {
          statusCode: 500,
        });
      }
      return {
        content: "fallback ok",
        usage: { inputTokens: 4, outputTokens: 2 },
      };
    }, log);
    const { gateway } = buildGateway({
      client,
      adapter,
      providers: fallbackProviders,
      models: fallbackModels,
      fallbackPolicies: [fallbackPolicy],
    });

    const result = await gateway.execute(
      request({ fallbackPolicyId: "fallback-1" }),
    );

    expect(result.ok).toBe(true);
    expect(result.fallbackUsed).toBe(true);
    expect(result.providerId).toBe("provider-b");
    expect(result.modelId).toBe("model-b");
    expect(adapter.calls).toHaveLength(2);

    expect(log).toEqual([
      "reserve:initial:0",
      "dispatch:res_fake_1",
      "provider:model-a",
      "reserve:fallback:1",
      "dispatch:res_fake_2",
      "provider:model-b",
    ]);

    const [initial, fallback] = client.reserveRequests;
    expect(initial!.attemptKind).toBe("initial");
    expect(fallback!.attemptKind).toBe("fallback");
    expect(fallback!.attemptIndex).toBe(1);
    expect(fallback!.providerKey).toBe("provider-b");
    expect(fallback!.modelKey).toBe("model-b");
    expect(fallback!.attemptKey).not.toBe(initial!.attemptKey);
    expect(client.dispatchRequests).toHaveLength(2);
  });

  it("makes ZERO additional provider calls when a fallback is denied", async () => {
    const client = new FakeCostPipelineClient({
      reserve: (r) =>
        r.attemptIndex === 0
          ? undefined
          : { status: "denied", reasonCode: "hard_budget_limit_reached" },
    });
    const adapter = failingAdapter();
    const { gateway } = buildGateway({
      client,
      adapter,
      providers: fallbackProviders,
      models: fallbackModels,
      fallbackPolicies: [fallbackPolicy],
    });

    const result = await gateway.execute(
      request({ fallbackPolicyId: "fallback-1" }),
    );

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    // Only the initial attempt reached the provider.
    expect(adapter.calls).toHaveLength(1);
    expect(adapter.calls[0]!.request.modelId).toBe("model-a");
    expect(client.reserveRequests).toHaveLength(2);
    expect(client.reserveRequests[1]!.attemptKind).toBe("fallback");
    expect(client.dispatchRequests).toHaveLength(1);
  });

  it("does not require a reservation when no provider call is made", async () => {
    const client = new FakeCostPipelineClient();
    const { gateway, adapter } = buildGateway({ client });

    const result = await gateway.execute(
      request({ deterministicPossible: true }),
    );

    expect(result.ok).toBe(true);
    expect(result.executed).toBe(false);
    expect(adapter.calls).toHaveLength(0);
    expect(client.reserveRequests).toHaveLength(0);
    expect(client.dispatchRequests).toHaveLength(0);
  });
});

describe("runtime composition root (createGovernedModelGateway)", () => {
  it("wires the production Chat 3 gate into the constructed gateway", async () => {
    const log: EventLog = [];
    const client = new FakeCostPipelineClient({}, log);
    const adapter = new FakeAdapter(
      async () => ({
        content: "hello",
        usage: { inputTokens: 4, outputTokens: 2 },
      }),
      log,
    );
    const gateway = createGovernedModelGateway({
      registry: new ModelRegistry({
        providers: [provider()],
        models: [model()],
        fallbackPolicies: [],
      }),
      adapters: [adapter],
      secretResolver: new EnvSecretResolver({
        MODEL_GATEWAY_TEST_KEY: FAKE_SECRET,
      }),
      costClient: client,
      authorize: () => VALID_AUTH,
    });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(adapter.calls).toHaveLength(1);
    expect(log).toEqual([
      "reserve:initial:0",
      "dispatch:res_fake_1",
      "provider:model-a",
    ]);
  });

  it("fails closed with zero provider calls when the budget is denied", async () => {
    const client = new FakeCostPipelineClient({
      reserve: () => ({
        status: "denied",
        reasonCode: "hard_budget_limit_reached",
      }),
    });
    const adapter = new FakeAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 4, outputTokens: 2 },
    }));
    const gateway = createGovernedModelGateway({
      registry: new ModelRegistry({
        providers: [provider()],
        models: [model()],
        fallbackPolicies: [],
      }),
      adapters: [adapter],
      secretResolver: new EnvSecretResolver({
        MODEL_GATEWAY_TEST_KEY: FAKE_SECRET,
      }),
      costClient: client,
      authorize: () => VALID_AUTH,
    });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(adapter.calls).toHaveLength(0);
  });
});
