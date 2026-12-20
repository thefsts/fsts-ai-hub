/**
 * FSTS AI Hub — Phase 2 combined integration proof:
 * provider timeout → reservation TTL passes → new attempt requests budget
 * BEFORE late usage arrives.
 *
 * This suite composes the Chat 2 Model Gateway (mocked provider adapter) with
 * the Chat 3 durable cost pipeline on the Chat 1 integration candidate. It
 * answers one question the architecture update explicitly asks:
 *
 *   When an ambiguous provider timeout leaves a reservation `reserved`, and
 *   then the reservation TTL elapses, is a NEW attempt blocked from spending
 *   budget that the still-unknown charge may already have consumed?
 *
 * The observed answer is NO: once the reservation TTL passes, the expired
 * reservation stops counting toward policy spend, so a new attempt is granted
 * budget while the prior charge is still unknown. This is recorded as a
 * STAGING BLOCKER in docs/architecture/COST-ENFORCEMENT.md (§7.8). The test
 * asserts the current behaviour so the blocker is provable and cannot silently
 * regress into a false "guaranteed hard spend cap" claim.
 *
 * Every provider call is mocked. No live credentials, no live provider, no
 * live external connectivity. QUALIVANTA / REGIVANTA are not involved here.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import type { ExecutionContext } from "@fsts/contracts";
import {
  ModelGateway,
  ModelRegistry,
  type ModelExecutionRequest,
  type ProviderAdapter,
  type ProviderCallRequest,
  type ProviderCallResponse,
  type ProviderInvocationContext,
  type ProviderRegistration,
  type ModelRegistration,
} from "@fsts/model-gateway";
import schema from "./schema";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import {
  generateServiceKeyPair,
  newNonce,
  registerIdentity,
  seedTenant,
  type ServiceKeyPair,
  type TenantSeed,
  type TestConvex,
} from "./ingressTestSupport";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

const KEY_ID = "svc_ttl_prod_0001";
const SECRET_DIGEST = "b".repeat(64);
const AI_IDENTITY = "agent_support";
const AGENT_VERSION = "1.0.0";
const FIXED_NOW_MS = 1_700_000_000_000;
const FIXED_NOW_ISO = "2023-11-14T22:13:20.000Z";
const SCOPES = ["execution:authorize", "ai:usage:write", "ai:cost:reconcile"];

/** 1_000 input tokens @ 2.5M/M + 500 output tokens @ 10M/M = 7_500 micros. */
const RESERVATION_MICROS = 7_500;
/** Room for exactly ONE 7_500 micro reservation, never two. */
const BUDGET_LIMIT_MICROS = 10_000;
const RESERVATION_TTL_MS = 60_000;

type Handler = (
  request: ProviderCallRequest,
  credential: string,
) => Promise<ProviderCallResponse>;

/** Mocked provider adapter that records every call and honors abort. */
class MockAdapter implements ProviderAdapter {
  readonly adapterId = "mock";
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
    return await this.handler(request, context.credential);
  }
}

function providerRegistration(): ProviderRegistration {
  return {
    providerId: "openai",
    displayName: "OpenAI (mocked)",
    adapter: "mock",
    baseUrl: "https://provider.example/v1",
    credentialRef: "env:MODEL_GATEWAY_TTL_KEY",
    approved: true,
    status: "active",
    healthStatus: "healthy",
    approvedRegions: ["us", "eu"],
    maxDataClassification: "regulated",
  };
}

function modelRegistration(): ModelRegistration {
  return {
    modelId: "gpt-4o",
    providerId: "openai",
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
  };
}

function buildGateway(adapter: ProviderAdapter): ModelGateway {
  const registry = new ModelRegistry({
    providers: [providerRegistration()],
    models: [modelRegistration()],
    fallbackPolicies: [],
  });
  return new ModelGateway({
    registry,
    adapters: [adapter],
    secretResolver: {
      resolve: (ref: string) =>
        ref === "env:MODEL_GATEWAY_TTL_KEY" ? "ttl-fake-credential" : undefined,
    },
  });
}

function executionContext(seed: TenantSeed): ExecutionContext {
  return {
    tenantId: seed.tenantId,
    organizationId: seed.orgId,
    environmentId: "production",
    environmentKind: "production",
    connectedSystemId: seed.systemId,
    aiIdentityId: AI_IDENTITY,
    agentVersionId: AGENT_VERSION,
    policyVersionId: "polv_ttl_1",
    correlationId: "corr_ttl_00000001",
    actorIdentityId: "actor_ttl_1",
    dataClassification: "internal",
    timestamp: FIXED_NOW_ISO,
  };
}

function modelRequest(seed: TenantSeed): ModelExecutionRequest {
  return {
    context: executionContext(seed),
    requiredCapability: "chat",
    requiredRegion: "us",
    messages: [{ role: "user", content: "Summarize the ticket." }],
  };
}

function costAuth(
  seed: TenantSeed,
  overrides: { correlationId: string; idempotencyKey: string },
) {
  return {
    contractVersion: "v1" as const,
    verification: {
      verifiedBy: "service_request_authenticator" as const,
      signatureVerified: true as const,
      keyId: KEY_ID,
      requestDigest: "d".repeat(64),
      nonce: newNonce(),
      verifiedAt: new Date(Date.now()).toISOString(),
    },
    organizationId: seed.orgId,
    tenantId: seed.tenantId,
    connectedSystemId: seed.systemId,
    environment: "production" as const,
    scopes: SCOPES,
    correlationId: overrides.correlationId,
    idempotencyKey: overrides.idempotencyKey,
  };
}

function reservationRequest(overrides: Record<string, unknown> = {}) {
  return {
    executionKey: "exec_ttl_0001",
    attemptKey: "attempt_ttl_0001_0",
    attemptKind: "initial" as const,
    attemptIndex: 0,
    aiIdentityKey: AI_IDENTITY,
    agentVersion: AGENT_VERSION,
    providerKey: "openai",
    modelKey: "gpt-4o",
    routingTier: 1,
    inputTokens: 1_000,
    outputTokens: 500,
    cachedInputTokens: 0,
    occurredAt: Date.now(),
    ...overrides,
  };
}

function settlementPayload(
  reservationId: Id<"budgetReservations">,
  overrides: Record<string, unknown> = {},
) {
  return {
    reservationId,
    aiIdentityKey: AI_IDENTITY,
    agentVersion: AGENT_VERSION,
    providerKey: "openai",
    modelKey: "gpt-4o",
    inputTokens: 1_000,
    outputTokens: 500,
    cachedInputTokens: 0,
    retryCount: 0,
    toolCallCount: 0,
    outcome: "succeeded" as const,
    occurredAt: Date.now(),
    ...overrides,
  };
}

interface Harness {
  seed: TenantSeed;
  keys: ServiceKeyPair;
  identityId: Id<"serviceIdentities">;
}

async function setupHarness(t: TestConvex): Promise<Harness> {
  const seed = await seedTenant(t, {
    orgKey: "org_fsts",
    orgName: "Full Stack Tech & Solutions",
    tenantKey: "tenant_fsts",
    tenantName: "FSTS Tenant",
    ownershipKind: "fsts_owned",
    systemKey: "sys_fsts_core",
    systemName: "FSTS Core",
    environment: "production",
  });
  const keys = await generateServiceKeyPair();
  const identityId = await registerIdentity(t, {
    seed,
    keyId: KEY_ID,
    publicKey: keys.publicKey,
    publicKeyFingerprint: keys.publicKeyFingerprint,
    scopes: SCOPES,
    secretDigest: SECRET_DIGEST,
  });

  const now = Date.now();
  await t.mutation(internal.cost.pricing.addPriceVersion, {
    actor: {
      actorType: "human",
      actorKey: "admin_1",
      correlationId: "corr_ttl_price_setup",
    },
    price: {
      providerKey: "openai",
      modelKey: "gpt-4o",
      currency: "USD",
      inputMicrosPerMillionTokens: 2_500_000,
      outputMicrosPerMillionTokens: 10_000_000,
      cachedInputMicrosPerMillionTokens: 1_250_000,
      effectiveAt: now - 60_000,
      source: "provider-pricing-page",
      verifiedAt: now - 60_000,
    },
  });

  await t.mutation(internal.cost.budgets.setBudgetPolicy, {
    actor: {
      actorType: "human",
      actorKey: "admin_1",
      correlationId: "corr_ttl_budget_setup",
    },
    policy: {
      tenantId: seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      period: "monthly",
      currency: "USD",
      limitMicros: BUDGET_LIMIT_MICROS,
      warningThresholdBps: 8_000,
      action: "block",
    },
  });

  return { seed, keys, identityId };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW_MS);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Phase 2 combined: timeout → TTL expiry → new attempt before late usage", () => {
  it("shows whether the new attempt is blocked and how unresolved spend is accounted for", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);

    // A provider adapter that never resolves on its own and rejects when the
    // gateway's timeout aborts the attempt. This models an AMBIGUOUS timeout:
    // the provider was called and may have processed the request.
    const adapter = new MockAdapter(
      (request) =>
        new Promise<ProviderCallResponse>((_resolve, reject) => {
          request.signal.addEventListener("abort", () => {
            reject(new Error("provider timeout (ambiguous)"));
          });
        }),
    );
    const gateway = buildGateway(adapter);

    // 1. Reserve attempt 0 (initial) with a 60s TTL.
    const reserved0 = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_reserve_0",
          idempotencyKey: "idem_ttl_reserve_0",
        }),
        request: reservationRequest({ reservationTtlMs: RESERVATION_TTL_MS }),
      },
    );
    expect(reserved0.status).toBe("reserved");
    expect(reserved0.estimatedCostMicros).toBe(RESERVATION_MICROS);
    const reservation0Id = reserved0.reservationId!;

    // 2. Provider timeout — the provider WAS called, outcome is unknown.
    const executePromise = gateway.execute({
      ...modelRequest(harness.seed),
      timeoutMs: 25,
      maxRetries: 0,
      maxAttempts: 1,
    });
    // With fake timers, advance just past the gateway timeout so its abort
    // timer fires and the adapter rejects.
    await vi.advanceTimersByTimeAsync(25);
    const result = await executePromise;
    expect(result.status).toBe("timeout");
    expect(result.ok).toBe(false);
    expect(result.executed).toBe(true);
    expect(adapter.calls).toHaveLength(1);

    // The reservation must NOT be released on an ambiguous timeout: the
    // provider may have charged us, so the reserved spend stays committed.
    const afterTimeout = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: reservation0Id },
    );
    expect(afterTimeout?.status).toBe("reserved");
    expect(afterTimeout?.finalizedAt).toBeUndefined();

    const spendBeforeExpiry = await t.query(
      internal.cost.budgets.getBudgetStatus,
      {
        tenantId: harness.seed.tenantId,
        scopeKind: "tenant",
        scopeKey: "tenant_fsts",
        at: Date.now(),
      },
    );
    expect(spendBeforeExpiry?.spentMicros).toBe(RESERVATION_MICROS);

    // 3. While the reservation is still active (inside TTL), a retry attempt
    //    is correctly BLOCKED: 7_500 reserved + 7_500 requested > 10_000 limit.
    const blockedRetry = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_retry_blocked",
          idempotencyKey: "idem_ttl_retry_blocked",
        }),
        request: reservationRequest({
          attemptKey: "attempt_ttl_0001_1",
          attemptKind: "retry",
          attemptIndex: 1,
          occurredAt: Date.now(),
          reservationTtlMs: RESERVATION_TTL_MS,
        }),
      },
    );
    expect(blockedRetry.status).toBe("denied");
    expect(blockedRetry.reasonCode).toBe("hard_budget_limit_reached");

    // 4. Reservation TTL passes. Advance the clock past expiresAt and run the
    //    durable expiry sweep so the reservation transitions to `expired`.
    vi.setSystemTime(FIXED_NOW_MS + RESERVATION_TTL_MS + 1_000);
    const sweep = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: Date.now() },
    );
    expect(sweep.expiredCount).toBe(1);
    expect(sweep.expiredReservationIds).toContain(reservation0Id);

    // Spend accounting now excludes the expired reservation even though the
    // real charge for attempt 0 is STILL UNKNOWN.
    const spendAfterExpiry = await t.query(
      internal.cost.budgets.getBudgetStatus,
      {
        tenantId: harness.seed.tenantId,
        scopeKind: "tenant",
        scopeKey: "tenant_fsts",
        at: Date.now(),
      },
    );
    expect(spendAfterExpiry?.spentMicros).toBe(0);

    // 5. A new attempt (retry) requests budget BEFORE late usage arrives.
    //    Because expiry freed the reserved spend, this attempt is GRANTED.
    //    THIS IS THE STAGING BLOCKER: the same retry that was denied inside
    //    the TTL is now allowed while the prior charge is still unknown.
    const grantedRetry = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_retry_granted",
          idempotencyKey: "idem_ttl_retry_granted",
        }),
        request: reservationRequest({
          attemptKey: "attempt_ttl_0001_1",
          attemptKind: "retry",
          attemptIndex: 1,
          occurredAt: Date.now(),
          reservationTtlMs: RESERVATION_TTL_MS,
        }),
      },
    );
    expect(grantedRetry.status).toBe("reserved");
    const reservation1Id = grantedRetry.reservationId!;

    // 6. Late usage for attempt 0 arrives AFTER the retry was granted. It
    //    settles the expired reservation exactly once and emits one
    //    `cost.late_usage_settled` audit event.
    const late = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: costAuth(harness.seed, {
        correlationId: "corr_ttl_late_settle",
        idempotencyKey: "idem_ttl_late_settle",
      }),
      usage: settlementPayload(reservation0Id, { occurredAt: Date.now() }),
    });
    expect(late.status).toBe("ingested");

    const settled0 = await t.query(internal.cost.reservations.getReservation, {
      reservationId: reservation0Id,
    });
    expect(settled0?.status).toBe("consumed");
    expect(settled0?.consumedMicros).toBe(RESERVATION_MICROS);

    // A second, different-key settlement of the same reservation is a
    // conflict — late usage settles exactly once, never a second charge.
    const secondSettlement = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: costAuth(harness.seed, {
        correlationId: "corr_ttl_late_duplicate",
        idempotencyKey: "idem_ttl_late_duplicate",
      }),
      usage: settlementPayload(reservation0Id, { occurredAt: Date.now() }),
    });
    expect(secondSettlement.status).toBe("conflict");
    expect(secondSettlement.reasonCode).toBe("reservation_already_finalized");

    const usageRows = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);

    const auditRows = await t.run((ctx) =>
      ctx.db.query("auditEvents").collect(),
    );
    const lateEvents = auditRows.filter(
      (row: Doc<"auditEvents">) => row.eventType === "cost.late_usage_settled",
    );
    expect(lateEvents).toHaveLength(1);
    expect(lateEvents[0]?.reasonCode).toBe("late_usage_after_expiry");

    // 7. How unresolved spend is accounted for: the late charge is now counted
    //    ONCE (consumed), and the granted retry reservation is still active, so
    //    total committed spend is 7_500 + 7_500 = 15_000 — ABOVE the 10_000
    //    hard limit. The hard budget was exceeded because expiry freed budget
    //    while the charge was still unknown.
    const finalStatus = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: Date.now(),
    });
    expect(finalStatus?.spentMicros).toBe(RESERVATION_MICROS * 2);
    expect(finalStatus?.limitMicros).toBe(BUDGET_LIMIT_MICROS);
    expect(finalStatus?.hardLimitReached).toBe(true);
    expect(finalStatus?.remainingMicros).toBe(0);

    // The retry reservation is still reserved (its own provider call has not
    // been settled yet), so the over-commit is durable, not transient.
    const retryRow = await t.query(internal.cost.reservations.getReservation, {
      reservationId: reservation1Id,
    });
    expect(retryRow?.status).toBe("reserved");
  });
});
