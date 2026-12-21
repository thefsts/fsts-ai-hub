/**
 * FSTS AI Hub — Phase 2 combined integration proof:
 * provider timeout → reservation TTL passes → new attempt requests budget
 * BEFORE late usage arrives.
 *
 * This suite composes the Chat 2 Model Gateway (mocked provider adapter) with
 * the Chat 3 durable cost pipeline on the Chat 1 integration candidate. It
 * answers the question the architecture update explicitly asks:
 *
 *   When an ambiguous provider timeout leaves a dispatched attempt with an
 *   unknown outcome, and then the reservation TTL elapses, is a NEW attempt
 *   blocked from spending budget that the still-unknown charge may already
 *   have consumed?
 *
 * History / gap evidence. The ORIGINAL version of this test proved the
 * opposite: once the reservation TTL passed, the expired reservation stopped
 * counting toward policy spend, so a new attempt was GRANTED budget while the
 * prior charge was still unknown — over-committing the hard limit
 * (7_500 + 7_500 = 15_000 against a 10_000 limit). That gap is preserved in
 * commit fe48b1e3ad2a2005a4ceb567226c4b22378f48b0 (CI run 50570140074) and in
 * docs/architecture/COST-ENFORCEMENT.md §7.8, which records it as the staging
 * blocker that this change fixes.
 *
 * Fix under test. A reservation that was actually DISPATCHED to the provider
 * (`dispatched`) is moved by the expiry sweep to a durable
 * `pending_settlement` hold instead of `expired`. A hold keeps consuming
 * budget regardless of `expiresAt`, so a new attempt after TTL is DENIED with
 * zero additional provider calls. The hold is resolved exactly once, either
 * by real late usage (→ `consumed`, one charge) or by an authorized, audited
 * reconciliation decision (`ai:cost:reconcile` scope + reason). Ordinary
 * expiry still applies to reservations that NEVER reached the provider.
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
/** Second identity: may ingest usage, may NOT reconcile cost. */
const USAGE_ONLY_KEY_ID = "svc_ttl_usage_only_0001";
const SECRET_DIGEST = "b".repeat(64);
const AI_IDENTITY = "agent_support";
const AGENT_VERSION = "1.0.0";
const FIXED_NOW_MS = 1_700_000_000_000;
const FIXED_NOW_ISO = "2023-11-14T22:13:20.000Z";
const SCOPES = ["execution:authorize", "ai:usage:write", "ai:cost:reconcile"];
const USAGE_ONLY_SCOPES = ["execution:authorize", "ai:usage:write"];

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
  overrides: {
    correlationId: string;
    idempotencyKey: string;
    keyId?: string;
    scopes?: string[];
  },
) {
  return {
    contractVersion: "v1" as const,
    verification: {
      verifiedBy: "service_request_authenticator" as const,
      signatureVerified: true as const,
      keyId: overrides.keyId ?? KEY_ID,
      requestDigest: "d".repeat(64),
      nonce: newNonce(),
      verifiedAt: new Date(Date.now()).toISOString(),
    },
    organizationId: seed.orgId,
    tenantId: seed.tenantId,
    connectedSystemId: seed.systemId,
    environment: "production" as const,
    scopes: overrides.scopes ?? SCOPES,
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
  usageOnlyIdentityId: Id<"serviceIdentities">;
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

  const usageOnlyKeys = await generateServiceKeyPair();
  const usageOnlyIdentityId = await registerIdentity(t, {
    seed,
    keyId: USAGE_ONLY_KEY_ID,
    publicKey: usageOnlyKeys.publicKey,
    publicKeyFingerprint: usageOnlyKeys.publicKeyFingerprint,
    scopes: USAGE_ONLY_SCOPES,
    secretDigest: "c".repeat(64),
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

  return { seed, keys, identityId, usageOnlyIdentityId };
}

async function readSpend(
  t: TestConvex,
  seed: TenantSeed,
): Promise<{ spentMicros: number; remainingMicros: number }> {
  const status = await t.query(internal.cost.budgets.getBudgetStatus, {
    tenantId: seed.tenantId,
    scopeKind: "tenant",
    scopeKey: "tenant_fsts",
    at: Date.now(),
  });
  expect(status).not.toBeNull();
  return {
    spentMicros: status!.spentMicros,
    remainingMicros: status!.remainingMicros,
  };
}

async function reservationsForAttempt(
  t: TestConvex,
  seed: TenantSeed,
  attemptKey: string,
): Promise<Doc<"budgetReservations">[]> {
  return await t.run((ctx) =>
    ctx.db
      .query("budgetReservations")
      .withIndex("by_tenant_id_and_attempt_key", (q) =>
        q.eq("tenantId", seed.tenantId).eq("attemptKey", attemptKey),
      )
      .collect(),
  );
}

async function auditEventsOfType(
  t: TestConvex,
  eventType: string,
): Promise<Doc<"auditEvents">[]> {
  const rows = await t.run((ctx) => ctx.db.query("auditEvents").collect());
  return rows.filter((row: Doc<"auditEvents">) => row.eventType === eventType);
}

/**
 * Reserve attempt 0, dispatch it, let an ambiguous provider timeout occur, and
 * mark the attempt as dispatched — the state Chat 2 must reach at the moment
 * the provider call is actually sent.
 */
async function dispatchTimedOutAttempt(
  t: TestConvex,
  harness: Harness,
  adapter: MockAdapter,
  gateway: ModelGateway,
): Promise<Id<"budgetReservations">> {
  const reserved0 = await t.mutation(internal.cost.reservations.reserveBudget, {
    auth: costAuth(harness.seed, {
      correlationId: "corr_ttl_reserve_0",
      idempotencyKey: "idem_ttl_reserve_0",
    }),
    request: reservationRequest({ reservationTtlMs: RESERVATION_TTL_MS }),
  });
  expect(reserved0.status).toBe("reserved");
  expect(reserved0.estimatedCostMicros).toBe(RESERVATION_MICROS);
  const reservation0Id = reserved0.reservationId!;

  // The attempt is about to be sent to the provider.
  const dispatched = await t.mutation(
    internal.cost.reservations.markAttemptDispatched,
    {
      auth: costAuth(harness.seed, {
        correlationId: "corr_ttl_dispatch_0",
        idempotencyKey: "idem_ttl_dispatch_0",
      }),
      reservationId: reservation0Id,
    },
  );
  expect(dispatched.status).toBe("dispatched");

  // Provider timeout — the provider WAS called, outcome is unknown.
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

  return reservation0Id;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW_MS);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Phase 2 combined: dispatched attempt with unknown outcome holds budget past TTL", () => {
  it("denies a new attempt after TTL with zero additional provider calls, replaces the hold with one charge, and never charges twice", async () => {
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

    // 1-2. Reserve attempt 0, mark it dispatched, and hit the ambiguous
    //      provider timeout.
    const reservation0Id = await dispatchTimedOutAttempt(
      t,
      harness,
      adapter,
      gateway,
    );

    // The reservation must NOT be released on an ambiguous timeout: the
    // provider may have charged us, so the reserved spend stays committed.
    const afterTimeout = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: reservation0Id },
    );
    expect(afterTimeout?.status).toBe("dispatched");
    expect(afterTimeout?.dispatchedAt).toBe(FIXED_NOW_MS);
    expect(afterTimeout?.finalizedAt).toBeUndefined();

    expect((await readSpend(t, harness.seed)).spentMicros).toBe(
      RESERVATION_MICROS,
    );

    // 3. While the attempt is still inside TTL, a retry is correctly BLOCKED:
    //    7_500 committed + 7_500 requested > 10_000 limit.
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

    // 4. Reservation TTL passes. The expiry sweep must NOT expire a dispatched
    //    attempt: it moves it to a durable `pending_settlement` hold.
    vi.setSystemTime(FIXED_NOW_MS + RESERVATION_TTL_MS + 1_000);
    const sweep = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: Date.now() },
    );
    expect(sweep.expiredCount).toBe(0);
    expect(sweep.expiredReservationIds).toHaveLength(0);
    expect(sweep.heldCount).toBe(1);
    expect(sweep.heldReservationIds).toContain(reservation0Id);

    const held = await t.query(internal.cost.reservations.getReservation, {
      reservationId: reservation0Id,
    });
    expect(held?.status).toBe("pending_settlement");
    expect(held?.heldAt).toBe(FIXED_NOW_MS + RESERVATION_TTL_MS + 1_000);
    expect(held?.releasedMicros).toBeUndefined();

    // The hold KEEPS consuming budget even though expiresAt has passed.
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(
      RESERVATION_MICROS,
    );

    // 5. A new attempt (retry) requests budget BEFORE late usage arrives.
    //    It must be DENIED: the unresolved hold still consumes the budget.
    const deniedRetry = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_retry_after_hold",
          idempotencyKey: "idem_ttl_retry_after_hold",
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
    expect(deniedRetry.status).toBe("denied");
    expect(deniedRetry.reasonCode).toBe("hard_budget_limit_reached");
    expect(deniedRetry.reservationId).toBeUndefined();

    // ZERO additional provider calls: no reservation was granted, so the
    // gateway was never invoked for the retry.
    expect(adapter.calls).toHaveLength(1);
    expect(
      await reservationsForAttempt(t, harness.seed, "attempt_ttl_0001_1"),
    ).toHaveLength(0);

    // 6. Late usage for attempt 0 arrives. It REPLACES the hold with exactly
    //    one charge and emits one `cost.late_usage_settled` audit event.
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
    expect(settled0?.heldAt).toBe(FIXED_NOW_MS + RESERVATION_TTL_MS + 1_000);

    // A second, different-key settlement of the same reservation is a
    // conflict — the hold settles exactly once, never a second charge.
    const duplicateSettlement = await t.mutation(
      internal.cost.usage.ingestUsage,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_late_duplicate",
          idempotencyKey: "idem_ttl_late_duplicate",
        }),
        usage: settlementPayload(reservation0Id, { occurredAt: Date.now() }),
      },
    );
    expect(duplicateSettlement.status).toBe("conflict");
    expect(duplicateSettlement.reasonCode).toBe(
      "reservation_already_finalized",
    );

    const usageRows = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);

    const lateEvents = await auditEventsOfType(t, "cost.late_usage_settled");
    expect(lateEvents).toHaveLength(1);
    expect(lateEvents[0]?.reasonCode).toBe("late_usage_after_hold");

    // 7. Spend accounting: the hold was replaced by ONE charge, never two.
    const finalStatus = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: Date.now(),
    });
    expect(finalStatus?.spentMicros).toBe(RESERVATION_MICROS);
    expect(finalStatus?.limitMicros).toBe(BUDGET_LIMIT_MICROS);
    expect(finalStatus?.hardLimitReached).toBe(false);
    expect(finalStatus?.remainingMicros).toBe(
      BUDGET_LIMIT_MICROS - RESERVATION_MICROS,
    );

    // A consumed reservation cannot be released afterwards.
    const releaseConsumed = await t.mutation(
      internal.cost.reservations.releaseReservation,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_release_consumed",
          idempotencyKey: "idem_ttl_release_consumed",
        }),
        reservationId: reservation0Id,
        reason: "late release attempt",
      },
    );
    expect(releaseConsumed.status).toBe("denied");
    expect(releaseConsumed.reasonCode).toBe("reservation_already_consumed");
  });

  it("keeps ordinary expiry for reservations that never reached the provider", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);

    // Reserve attempt 0 but never dispatch it: the provider was never called.
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_reserve_never_dispatched",
          idempotencyKey: "idem_ttl_reserve_never_dispatched",
        }),
        request: reservationRequest({ reservationTtlMs: RESERVATION_TTL_MS }),
      },
    );
    expect(reserved.status).toBe("reserved");
    const reservationId = reserved.reservationId!;

    vi.setSystemTime(FIXED_NOW_MS + RESERVATION_TTL_MS + 1_000);
    const sweep = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: Date.now() },
    );
    expect(sweep.expiredCount).toBe(1);
    expect(sweep.expiredReservationIds).toContain(reservationId);
    expect(sweep.heldCount).toBe(0);

    const expired = await t.query(internal.cost.reservations.getReservation, {
      reservationId,
    });
    expect(expired?.status).toBe("expired");
    expect(expired?.releasedMicros).toBe(RESERVATION_MICROS);
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(0);

    // Because the provider was never reached, the budget is genuinely free: a
    // new attempt is GRANTED.
    const grantedRetry = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_retry_after_expiry",
          idempotencyKey: "idem_ttl_retry_after_expiry",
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
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(
      RESERVATION_MICROS,
    );
  });

  it("requires an authorized, audited reconciliation decision to release an unresolved hold", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);

    const adapter = new MockAdapter(
      (request) =>
        new Promise<ProviderCallResponse>((_resolve, reject) => {
          request.signal.addEventListener("abort", () => {
            reject(new Error("provider timeout (ambiguous)"));
          });
        }),
    );
    const gateway = buildGateway(adapter);

    const reservationId = await dispatchTimedOutAttempt(
      t,
      harness,
      adapter,
      gateway,
    );

    vi.setSystemTime(FIXED_NOW_MS + RESERVATION_TTL_MS + 1_000);
    const sweep = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: Date.now() },
    );
    expect(sweep.heldCount).toBe(1);
    expect(sweep.heldReservationIds).toContain(reservationId);

    // 1. The ordinary release path refuses to release a hold.
    const releaseAttempt = await t.mutation(
      internal.cost.reservations.releaseReservation,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_release_held",
          idempotencyKey: "idem_ttl_release_held",
        }),
        reservationId,
        reason: "operator tried to release a hold",
      },
    );
    expect(releaseAttempt.status).toBe("denied");
    expect(releaseAttempt.reasonCode).toBe(
      "pending_settlement_requires_reconciliation",
    );
    expect(
      (
        await t.query(internal.cost.reservations.getReservation, {
          reservationId,
        })
      )?.status,
    ).toBe("pending_settlement");
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(
      RESERVATION_MICROS,
    );

    // 2. A reconciliation decision with no reason is denied and audited.
    const noReason = await t.mutation(
      internal.cost.reservations.resolveHeldReservation,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_reconcile_no_reason",
          idempotencyKey: "idem_ttl_reconcile_no_reason",
        }),
        reservationId,
        decision: "release",
        reason: "  ",
      },
    );
    expect(noReason.status).toBe("denied");
    expect(noReason.reasonCode).toBe("reconciliation_reason_required");

    // 3. A caller without the `ai:cost:reconcile` grant cannot release a hold,
    //    even when the handoff claims the scope. Caller-asserted scopes are
    //    never authority.
    const unauthorized = await t.mutation(
      internal.cost.reservations.resolveHeldReservation,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_reconcile_unauthorized",
          idempotencyKey: "idem_ttl_reconcile_unauthorized",
          keyId: USAGE_ONLY_KEY_ID,
          scopes: SCOPES,
        }),
        reservationId,
        decision: "release",
        reason: "usage-only identity tried to release",
      },
    );
    expect(unauthorized.status).toBe("denied");
    expect(unauthorized.reasonCode).toBe("service_identity_missing_scope");
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(
      RESERVATION_MICROS,
    );

    // 4. An authorized, reasoned reconciliation decision releases the hold and
    //    is audited with the decision, reason, evidence reference, and actor.
    const released = await t.mutation(
      internal.cost.reservations.resolveHeldReservation,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_reconcile_release",
          idempotencyKey: "idem_ttl_reconcile_release",
        }),
        reservationId,
        decision: "release",
        reason: "provider invoice shows no charge for this attempt",
        evidenceRef: "invoice:2023-11:line-0042",
      },
    );
    expect(released.status).toBe("released");
    expect(released.reasonCode).toBe("reconciliation_release");

    const resolved = await t.query(internal.cost.reservations.getReservation, {
      reservationId,
    });
    expect(resolved?.status).toBe("released");
    expect(resolved?.releasedMicros).toBe(RESERVATION_MICROS);
    expect(resolved?.reconciliationDecision).toBe("release");
    expect(resolved?.reconciliationReason).toBe(
      "provider invoice shows no charge for this attempt",
    );
    expect(resolved?.reconciliationEvidenceRef).toBe(
      "invoice:2023-11:line-0042",
    );
    expect(resolved?.reconciledBy).toBe(KEY_ID);
    expect(resolved?.reconciledAt).toBe(Date.now());

    const holdEvents = await auditEventsOfType(t, "cost.hold_released");
    expect(holdEvents).toHaveLength(1);
    expect(holdEvents[0]?.reasonCode).toBe("reconciliation_release");
    expect(holdEvents[0]?.actorKey).toBe(KEY_ID);
    expect(holdEvents[0]?.metadata).toMatchObject({
      reservationId,
      reconciliationDecision: "release",
      reconciliationReason: "provider invoice shows no charge for this attempt",
      evidenceRef: "invoice:2023-11:line-0042",
    });

    // The authorized decision freed the budget: a new attempt is now granted.
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(0);
    const grantedRetry = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_retry_after_reconcile",
          idempotencyKey: "idem_ttl_retry_after_reconcile",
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

    // 5. A second reconciliation decision on the resolved hold is a duplicate,
    //    not a second state change.
    const secondDecision = await t.mutation(
      internal.cost.reservations.resolveHeldReservation,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_reconcile_duplicate",
          idempotencyKey: "idem_ttl_reconcile_duplicate",
        }),
        reservationId,
        decision: "release",
        reason: "second reconciliation attempt",
      },
    );
    expect(secondDecision.status).toBe("duplicate");
    expect(secondDecision.reasonCode).toBe("reservation_already_resolved");
  });

  it("lets an authorized reconciliation decision confirm the charge instead of releasing it", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);

    const adapter = new MockAdapter(
      (request) =>
        new Promise<ProviderCallResponse>((_resolve, reject) => {
          request.signal.addEventListener("abort", () => {
            reject(new Error("provider timeout (ambiguous)"));
          });
        }),
    );
    const gateway = buildGateway(adapter);

    const reservationId = await dispatchTimedOutAttempt(
      t,
      harness,
      adapter,
      gateway,
    );

    vi.setSystemTime(FIXED_NOW_MS + RESERVATION_TTL_MS + 1_000);
    await t.mutation(internal.cost.reservations.expireReservations, {
      now: Date.now(),
    });

    const confirmed = await t.mutation(
      internal.cost.reservations.resolveHeldReservation,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_ttl_reconcile_confirm",
          idempotencyKey: "idem_ttl_reconcile_confirm",
        }),
        reservationId,
        decision: "confirm_charge",
        reason: "provider invoice confirms the estimated charge",
        evidenceRef: "invoice:2023-11:line-0099",
      },
    );
    expect(confirmed.status).toBe("consumed");
    expect(confirmed.reasonCode).toBe("reconciliation_confirm_charge");

    const row = await t.query(internal.cost.reservations.getReservation, {
      reservationId,
    });
    expect(row?.status).toBe("consumed");
    expect(row?.consumedMicros).toBe(RESERVATION_MICROS);
    expect(row?.reconciliationDecision).toBe("confirm_charge");
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(
      RESERVATION_MICROS,
    );

    // A late usage record after a confirmed charge is a conflict, never a
    // second charge.
    const lateAfterConfirm = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: costAuth(harness.seed, {
        correlationId: "corr_ttl_late_after_confirm",
        idempotencyKey: "idem_ttl_late_after_confirm",
      }),
      usage: settlementPayload(reservationId, { occurredAt: Date.now() }),
    });
    expect(lateAfterConfirm.status).toBe("conflict");
    expect(lateAfterConfirm.reasonCode).toBe("reservation_already_finalized");
    expect((await readSpend(t, harness.seed)).spentMicros).toBe(
      RESERVATION_MICROS,
    );
  });
});
