/**
 * Per-attempt dispatch gate tests (Chat 2 <-> Chat 3 handoff).
 *
 * Every test drives the REAL governed ModelGateway (`gateway.execute`) with a
 * MOCKED provider adapter. The gateway itself calls the injected dispatch gate;
 * no test helper reserves budget or records dispatch on the gateway's behalf.
 *
 * The gate here is a mock of the Chat 3 durable cost pipeline
 * (`reserveBudget` + `markAttemptDispatched`). No live provider, no live
 * credentials, and no network access are exercised.
 */

import { describe, expect, it } from "vitest";
import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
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

  constructor(handler: Handler) {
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
    return this.handler(request, context.credential, this.calls.length - 1);
  }
}

/**
 * Ordered event log shared by the gate and the adapter so tests can prove the
 * gate completes BEFORE the provider is invoked.
 */
type EventLog = string[];

/**
 * Mock of the Chat 3 durable cost pipeline. Behaviour is scripted per attempt
 * index so a test can allow the initial attempt and deny a retry/fallback.
 */
interface GateScript {
  /** Decision returned for a reservation, per attempt index. */
  reserve?: (
    request: AttemptGateRequest,
  ) => AttemptGateReservation | Promise<AttemptGateReservation> | undefined;
  /** Dispatch write result, per attempt index. */
  dispatch?: (request: {
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
  }) => { ok: boolean; reason?: string } | undefined;
}

class ScriptedDispatchGate implements AttemptDispatchGate {
  readonly reservations: AttemptGateRequest[] = [];
  readonly dispatches: Array<{
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
  }> = [];
  private counter = 0;
  private readonly script: GateScript;
  private readonly log: EventLog;

  constructor(script: GateScript = {}, log: EventLog = []) {
    this.script = script;
    this.log = log;
  }

  async reserveAttempt(
    request: AttemptGateRequest,
  ): Promise<AttemptGateReservation> {
    this.reservations.push(request);
    this.log.push(
      `reserve:${request.identity.attemptKind}:${request.identity.attemptIndex}`,
    );
    const scripted = this.script.reserve?.(request);
    if (scripted !== undefined) return scripted;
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
    this.log.push(
      `dispatch:${request.identity.attemptKind}:${request.identity.attemptIndex}`,
    );
    return this.script.dispatch?.(request) ?? { ok: true };
  }

  readonly settlements: AttemptSettlementRequest[] = [];

  async settleAttempt(
    request: AttemptSettlementRequest,
  ): Promise<AttemptSettlementResult> {
    this.settlements.push(request);
    this.log.push(
      `settle:${request.identity.attemptKind}:${request.identity.attemptIndex}`,
    );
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
    tenantId: "tenant-1",
    organizationId: "org-1",
    environmentId: "env-1",
    environmentKind: "production",
    connectedSystemId: "system-1",
    aiIdentityId: "identity-1",
    agentVersionId: "agent-version-1",
    policyVersionId: "policy-1",
    correlationId: "corr-dispatch-gate-1",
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
  gate?: AttemptDispatchGate | undefined;
  adapter?: ProviderAdapter;
  providers?: ProviderRegistration[];
  models?: ModelRegistration[];
  fallbackPolicies?: FallbackPolicyRegistration[];
  retryPolicy?: ConstructorParameters<typeof ModelGateway>[0]["retryPolicy"];
  now?: () => Date;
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
    dispatchGate: options.gate as AttemptDispatchGate,
    ...(options.retryPolicy !== undefined
      ? { retryPolicy: options.retryPolicy }
      : {}),
    ...(options.now !== undefined ? { now: options.now } : {}),
  });
  return { gateway, adapter };
}

const failingAdapter = () =>
  new FakeAdapter(async () => {
    throw new ProviderInvocationError("provider error", { statusCode: 500 });
  });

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

describe("per-attempt dispatch gate", () => {
  it("allows the initial call only after reserve + durable dispatch", async () => {
    const log: EventLog = [];
    const gate = new ScriptedDispatchGate({}, log);
    const adapter = new FakeAdapter(async () => {
      log.push("provider");
      return { content: "hello", usage: { inputTokens: 4, outputTokens: 2 } };
    });
    const { gateway } = buildGateway({ gate, adapter });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(result.status).toBe("succeeded");
    expect(result.executed).toBe(true);
    expect(result.dispatchDenial).toBeUndefined();
    expect(adapter.calls).toHaveLength(1);

    // Ordering: reservation -> durable dispatch -> provider invocation.
    expect(log).toEqual([
      "reserve:initial:0",
      "dispatch:initial:0",
      "provider",
      "settle:initial:0",
    ]);

    // The gate saw exactly one attempt, bound to the gateway's execution id.
    expect(gate.reservations).toHaveLength(1);
    const reservation = gate.reservations[0]!;
    expect(reservation.identity.attemptKind).toBe("initial");
    expect(reservation.identity.attemptIndex).toBe(0);
    expect(reservation.identity.executionKey).toBe(result.executionId);
    expect(reservation.identity.attemptKey).toBe(
      `${result.executionId}:attempt:0`,
    );
    expect(reservation.providerId).toBe("provider-a");
    expect(reservation.modelId).toBe("model-a");
    expect(reservation.routingTier).toBe(3);
    expect(gate.dispatches).toHaveLength(1);
    expect(gate.dispatches[0]!.authorization.reservationId).toBe("res_fake_1");
  });

  it("treats allowed_with_warning as authorized", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: (r) => ({
        authorized: true,
        authorization: {
          contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
          executionKey: r.identity.executionKey,
          attemptKey: r.identity.attemptKey,
          attemptKind: r.identity.attemptKind,
          attemptIndex: r.identity.attemptIndex,
          reservationId: "res_soft_limit",
          decision: "allowed_with_warning",
          estimatedCostMicros: 1_000,
          priceVersionId: "price_fake_v1",
          expiresAt: Date.now() + 60_000,
        },
      }),
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(true);
    expect(adapter.calls).toHaveLength(1);
  });

  it("makes ZERO provider calls when the reservation is denied", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: () => ({
        authorized: false,
        reason: "hard_budget_limit_reached",
      }),
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(result.attempts).toHaveLength(0);
    expect(adapter.calls).toHaveLength(0);
    expect(gate.dispatches).toHaveLength(0);
  });

  it("makes ZERO provider calls when the authorization decision is denied", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: (r) => ({
        authorized: true,
        authorization: {
          contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
          executionKey: r.identity.executionKey,
          attemptKey: r.identity.attemptKey,
          attemptKind: r.identity.attemptKind,
          attemptIndex: r.identity.attemptIndex,
          reservationId: "res_denied",
          decision: "denied",
          estimatedCostMicros: 1_000,
          priceVersionId: "price_fake_v1",
          expiresAt: Date.now() + 60_000,
        },
      }),
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("authorization_denied");
    expect(adapter.calls).toHaveLength(0);
    expect(gate.dispatches).toHaveLength(0);
  });

  it("rejects an authorization bound to a different attempt", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: (r) => ({
        authorized: true,
        authorization: {
          contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
          executionKey: r.identity.executionKey,
          // Authorization for attempt 1 presented for attempt 0.
          attemptKey: `${r.identity.executionKey}:attempt:1`,
          attemptKind: "retry",
          attemptIndex: 1,
          reservationId: "res_wrong_attempt",
          decision: "allowed",
          estimatedCostMicros: 1_000,
          priceVersionId: "price_fake_v1",
          expiresAt: Date.now() + 60_000,
        },
      }),
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.dispatchDenial?.reason).toBe(
      "authorization_attempt_mismatch",
    );
    expect(adapter.calls).toHaveLength(0);
    expect(gate.dispatches).toHaveLength(0);
  });

  it("rejects a malformed authorization", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: () => ({
        authorized: true,
        authorization: {
          decision: "allowed",
        } as unknown as AttemptDispatchAuthorization,
      }),
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.dispatchDenial?.reason).toBe("authorization_malformed");
    expect(adapter.calls).toHaveLength(0);
  });

  it("makes ZERO provider calls when the durable dispatch write fails", async () => {
    const gate = new ScriptedDispatchGate({
      dispatch: () => ({ ok: false, reason: "reservation_not_reserved" }),
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.error?.code).toBe("dispatch_not_recorded");
    expect(result.dispatchDenial?.reason).toBe("dispatch_not_recorded");
    expect(result.attempts).toHaveLength(0);
    expect(adapter.calls).toHaveLength(0);
    // The reservation was requested, but dispatch was never recorded.
    expect(gate.reservations).toHaveLength(1);
  });

  it("fails closed when the gate throws", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: () => {
        throw new Error("cost pipeline unavailable");
      },
    });
    const { gateway, adapter } = buildGateway({ gate });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("gate_error");
    expect(adapter.calls).toHaveLength(0);
  });

  it("fails closed when no dispatch gate is configured", async () => {
    const { gateway, adapter } = buildGateway({ gate: undefined });

    const result = await gateway.execute(request());

    expect(result.status).toBe("blocked");
    expect(result.error?.code).toBe("dispatch_not_authorized");
    expect(result.dispatchDenial?.reason).toBe("gate_missing");
    expect(adapter.calls).toHaveLength(0);
  });

  it("requires a separate reservation and dispatch write for a retry", async () => {
    const log: EventLog = [];
    const gate = new ScriptedDispatchGate({}, log);
    const adapter = new FakeAdapter(async (_req, _cred, callIndex) => {
      log.push(`provider:${callIndex}`);
      if (callIndex === 0) {
        throw new ProviderInvocationError("provider error", {
          statusCode: 500,
        });
      }
      return {
        content: "recovered",
        usage: { inputTokens: 4, outputTokens: 2 },
      };
    });
    const { gateway } = buildGateway({
      gate,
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

    // Each attempt is gated independently, in order, before its provider call.
    expect(log).toEqual([
      "reserve:initial:0",
      "dispatch:initial:0",
      "provider:0",
      "reserve:retry:1",
      "dispatch:retry:1",
      "provider:1",
      "settle:retry:1",
    ]);

    const [initial, retry] = gate.reservations;
    expect(initial!.identity.attemptKind).toBe("initial");
    expect(initial!.identity.attemptIndex).toBe(0);
    expect(retry!.identity.attemptKind).toBe("retry");
    expect(retry!.identity.attemptIndex).toBe(1);
    // A reservation is bound to exactly one attempt and never reused.
    expect(retry!.identity.attemptKey).not.toBe(initial!.identity.attemptKey);
    expect(gate.dispatches).toHaveLength(2);
    expect(gate.dispatches[1]!.authorization.reservationId).toBe("res_fake_2");
  });

  it("makes ZERO additional provider calls when a retry is denied", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: (r) =>
        r.identity.attemptIndex === 0
          ? undefined
          : { authorized: false, reason: "hard_budget_limit_reached" },
    });
    const adapter = failingAdapter();
    const { gateway } = buildGateway({
      gate,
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
    expect(gate.reservations).toHaveLength(2);
    expect(gate.reservations[1]!.identity.attemptKind).toBe("retry");
    expect(gate.dispatches).toHaveLength(1);
  });

  it("makes ZERO additional provider calls when the retry dispatch write fails", async () => {
    const gate = new ScriptedDispatchGate({
      dispatch: (r) =>
        r.identity.attemptIndex === 0
          ? undefined
          : { ok: false, reason: "ttl_expired" },
    });
    const adapter = failingAdapter();
    const { gateway } = buildGateway({
      gate,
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
    const gate = new ScriptedDispatchGate({}, log);
    const adapter = new FakeAdapter(async (req, _cred, callIndex) => {
      log.push(`provider:${req.modelId}`);
      if (callIndex === 0) {
        throw new ProviderInvocationError("provider error", {
          statusCode: 500,
        });
      }
      return {
        content: "fallback ok",
        usage: { inputTokens: 4, outputTokens: 2 },
      };
    });
    const { gateway } = buildGateway({
      gate,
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
      "dispatch:initial:0",
      "provider:model-a",
      "reserve:fallback:1",
      "dispatch:fallback:1",
      "provider:model-b",
      "settle:fallback:1",
    ]);

    const [initial, fallback] = gate.reservations;
    expect(initial!.identity.attemptKind).toBe("initial");
    expect(fallback!.identity.attemptKind).toBe("fallback");
    expect(fallback!.identity.attemptIndex).toBe(1);
    expect(fallback!.modelId).toBe("model-b");
    expect(fallback!.providerId).toBe("provider-b");
    expect(fallback!.identity.attemptKey).not.toBe(
      initial!.identity.attemptKey,
    );
    expect(gate.dispatches).toHaveLength(2);
  });

  it("makes ZERO additional provider calls when a fallback is denied", async () => {
    const gate = new ScriptedDispatchGate({
      reserve: (r) =>
        r.identity.attemptIndex === 0
          ? undefined
          : { authorized: false, reason: "hard_budget_limit_reached" },
    });
    const adapter = failingAdapter();
    const { gateway } = buildGateway({
      gate,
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
    expect(gate.reservations).toHaveLength(2);
    expect(gate.reservations[1]!.identity.attemptKind).toBe("fallback");
    expect(gate.dispatches).toHaveLength(1);
  });

  it("does not require a reservation when no provider call is made", async () => {
    const gate = new ScriptedDispatchGate();
    const { gateway, adapter } = buildGateway({ gate });

    // Deterministic path: routing selects no provider, so no provider call and
    // no reservation are needed.
    const result = await gateway.execute(
      request({ deterministicPossible: true }),
    );

    expect(result.ok).toBe(true);
    expect(result.executed).toBe(false);
    expect(adapter.calls).toHaveLength(0);
    expect(gate.reservations).toHaveLength(0);
  });
});
