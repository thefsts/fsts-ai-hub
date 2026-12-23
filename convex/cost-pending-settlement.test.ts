/**
 * FSTS AI Hub — Chat 3 pending-settlement hold tests.
 *
 * These tests exercise the sequence the readiness review asked for:
 *
 *   ambiguous timeout → TTL passes → new request arrives before late usage
 *   → budget denial and zero provider calls → late usage settles exactly once
 *
 * and the operator path:
 *
 *   who can clear an unresolved hold, and how the decision is audited.
 *
 * Everything is MOCKED: a fake provider gateway counts invocations and never
 * touches the network. No live credentials, no live providers.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

const FSTS_PUBLIC_KEY =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE4i6IvJnoYkSEIONuRFGeXHcpjjW_QE8A-QzRsc0Hf74Q1pBsvNqiyp73sGvw8WMWtg8XxZdp-FtE2crfjfwJEQ";
const FSTS_PUBLIC_KEY_FINGERPRINT =
  "c0e5b286381d213a308719bff0c5037d5964d1701d21cfc3c76882bd07bde92f";

const NOW = 1_700_000_000_000;
const VERIFIED_AT = "2023-11-14T22:13:20.000Z";
const KEY_ID = "svc_fsts_prod_01";
const OPS_KEY_ID = "svc_cost_ops_01";
const AI_IDENTITY = "agent_support";
const AGENT_VERSION = "1.0.0";

type TestConvex = ReturnType<typeof convexTest>;

interface Seed {
  orgFsts: Id<"organizations">;
  tenantFsts: Id<"tenants">;
  systemFsts: Id<"connectedSystems">;
  identityFsts: Id<"serviceIdentities">;
  opsIdentity: Id<"serviceIdentities">;
}

async function seed(t: TestConvex): Promise<Seed> {
  return await t.run(async (ctx) => {
    const orgFsts = await ctx.db.insert("organizations", {
      externalKey: "org_fsts",
      name: "Full Stack Tech & Solutions",
      status: "active",
      createdAt: NOW,
      updatedAt: NOW,
    });
    const tenantFsts = await ctx.db.insert("tenants", {
      organizationId: orgFsts,
      externalKey: "tenant_fsts",
      name: "FSTS Tenant",
      ownershipKind: "fsts_owned",
      status: "active",
      createdAt: NOW,
      updatedAt: NOW,
    });
    const systemFsts = await ctx.db.insert("connectedSystems", {
      tenantId: tenantFsts,
      externalKey: "sys_fsts_core",
      displayName: "FSTS Core",
      ownershipKind: "fsts_owned",
      environment: "production",
      status: "active",
      createdAt: NOW,
      updatedAt: NOW,
    });
    const identityFsts = await ctx.db.insert("serviceIdentities", {
      organizationId: orgFsts,
      tenantId: tenantFsts,
      connectedSystemId: systemFsts,
      environment: "production",
      keyId: KEY_ID,
      algorithm: "ecdsa-p256-sha256",
      publicKey: FSTS_PUBLIC_KEY,
      publicKeyFingerprint: FSTS_PUBLIC_KEY_FINGERPRINT,
      secretDigest: "a".repeat(64),
      scopes: ["ai:usage:write", "ai:cost:reconcile"],
      status: "active",
      version: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });
    // Operator identity that holds ONLY the hold-clearing scope.
    const opsIdentity = await ctx.db.insert("serviceIdentities", {
      organizationId: orgFsts,
      tenantId: tenantFsts,
      connectedSystemId: systemFsts,
      environment: "production",
      keyId: OPS_KEY_ID,
      algorithm: "ecdsa-p256-sha256",
      publicKey: FSTS_PUBLIC_KEY,
      publicKeyFingerprint: FSTS_PUBLIC_KEY_FINGERPRINT,
      secretDigest: "b".repeat(64),
      scopes: ["ai:cost:hold:clear"],
      status: "active",
      version: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });
    return { orgFsts, tenantFsts, systemFsts, identityFsts, opsIdentity };
  });
}

function authFor(
  s: Seed,
  overrides: {
    idempotencyKey?: string;
    correlationId?: string;
    keyId?: string;
    scopes?: string[];
  } = {},
) {
  return {
    contractVersion: "v1",
    verification: {
      verifiedBy: "service_request_authenticator" as const,
      signatureVerified: true as const,
      keyId: overrides.keyId ?? KEY_ID,
      requestDigest: "c".repeat(64),
      nonce: "nonce_01JYFSTSAIHUB",
      verifiedAt: VERIFIED_AT,
    },
    organizationId: s.orgFsts,
    tenantId: s.tenantFsts,
    connectedSystemId: s.systemFsts,
    environment: "production" as const,
    scopes: overrides.scopes ?? ["ai:usage:write", "ai:cost:reconcile"],
    correlationId: overrides.correlationId ?? "corr_01JYFSTSAIHUB",
    idempotencyKey: overrides.idempotencyKey ?? "idem_01JYFSTSAIHUB",
  };
}

/** Seed one price version: 2.5 USD/M input, 10 USD/M output. */
async function seedPrice(t: TestConvex) {
  return await t.mutation(internal.cost.pricing.addPriceVersion, {
    actor: {
      actorType: "human",
      actorKey: "admin_1",
      correlationId: "corr_price_setup",
    },
    price: {
      providerKey: "openai",
      modelKey: "gpt-4o",
      currency: "USD",
      inputMicrosPerMillionTokens: 2_500_000,
      outputMicrosPerMillionTokens: 10_000_000,
      effectiveAt: NOW - 60_000,
      source: "provider-pricing-page",
      verifiedAt: NOW - 60_000,
    },
  });
}

async function seedBudget(
  t: TestConvex,
  args: {
    tenantId: Id<"tenants">;
    scopeKey: string;
    limitMicros: number;
    action?: "warn" | "throttle" | "require_approval" | "block";
  },
) {
  return await t.mutation(internal.cost.budgets.setBudgetPolicy, {
    actor: {
      actorType: "human",
      actorKey: "admin_1",
      correlationId: "corr_budget_setup",
    },
    policy: {
      tenantId: args.tenantId,
      scopeKind: "tenant",
      scopeKey: args.scopeKey,
      period: "monthly",
      currency: "USD",
      limitMicros: args.limitMicros,
      warningThresholdBps: 8_000,
      action: args.action ?? "warn",
    },
  });
}

interface AttemptIdentity {
  executionKey: string;
  attemptKey: string;
  attemptKind: "initial" | "retry" | "fallback";
  attemptIndex: number;
}

function reservationRequest(
  attempt: AttemptIdentity,
  overrides: Record<string, unknown> = {},
) {
  return {
    executionKey: attempt.executionKey,
    attemptKey: attempt.attemptKey,
    attemptKind: attempt.attemptKind,
    attemptIndex: attempt.attemptIndex,
    aiIdentityKey: AI_IDENTITY,
    agentVersion: AGENT_VERSION,
    providerKey: "openai",
    modelKey: "gpt-4o",
    routingTier: 1,
    inputTokens: 1_000,
    outputTokens: 500,
    cachedInputTokens: 0,
    occurredAt: NOW,
    ...overrides,
  };
}

function usagePayload(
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
    occurredAt: NOW,
    ...overrides,
  };
}

/** MOCKED provider gateway: counts invocations, never touches the network. */
class MockProviderGateway {
  readonly calls: { executionKey: string; attemptKey: string }[] = [];

  async invoke(attempt: AttemptIdentity) {
    this.calls.push({
      executionKey: attempt.executionKey,
      attemptKey: attempt.attemptKey,
    });
    return { inputTokens: 1_000, outputTokens: 500 };
  }
}

/**
 * Chat 2 dispatcher: reserve before dispatch, mark the attempt dispatched
 * immediately before the provider call, and make zero provider calls unless
 * the reservation was granted.
 */
async function dispatchAttempt(args: {
  t: TestConvex;
  auth: ReturnType<typeof authFor>;
  gateway: MockProviderGateway;
  attempt: AttemptIdentity;
  requestOverrides?: Record<string, unknown>;
}) {
  const { t, auth, gateway, attempt, requestOverrides = {} } = args;
  const reserved = await t.mutation(internal.cost.reservations.reserveBudget, {
    auth,
    request: reservationRequest(attempt, requestOverrides),
  });
  if (reserved.status !== "reserved") {
    return { reserved, dispatched: false as const };
  }
  if (reserved.reservationId === undefined) {
    throw new Error("reserved result must carry a reservationId");
  }
  const marked = await t.mutation(
    internal.cost.reservations.markAttemptDispatched,
    { auth, reservationId: reserved.reservationId },
  );
  if (marked.status !== "dispatched") {
    return { reserved, dispatched: false as const };
  }
  const result = await gateway.invoke(attempt);
  return { reserved, dispatched: true as const, result };
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Chat 3 pending-settlement hold", () => {
  it("holds budget after TTL expiry, denies a new request, then settles late usage exactly once", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    // One reservation is 7,500 micros; the 10,000 limit fits exactly one.
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gateway = new MockProviderGateway();
    const auth = authFor(s, {
      idempotencyKey: "idem_hold_0",
      correlationId: "corr_hold_0",
    });

    // 1. Reserve with a short TTL, then simulate an ambiguous timeout: Chat 2
    //    does NOT release the reservation because it cannot prove the provider
    //    did not charge.
    const first = await dispatchAttempt({
      t,
      auth,
      gateway,
      attempt: {
        executionKey: "exec_hold",
        attemptKey: "attempt_hold_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
      requestOverrides: { reservationTtlMs: 1_000 },
    });
    expect(first.reserved.status).toBe("reserved");
    expect(first.dispatched).toBe(true);
    expect(gateway.calls).toHaveLength(1);
    if (first.reserved.status !== "reserved") return;
    const reservationId = first.reserved.reservationId;

    // 2. TTL passes and the sweep expires the reservation. The pending-
    //    settlement hold keeps its micros counted against the budget.
    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.expiredReservationIds).toContain(reservationId);

    const afterExpiry = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(afterExpiry?.status).toBe("expired");
    expect(afterExpiry?.settlementHold).toBe(true);

    // 3. A new request arrives BEFORE late usage. The hold still occupies the
    //    budget, so the new request is denied and makes zero provider calls.
    const newAuth = authFor(s, {
      idempotencyKey: "idem_hold_1",
      correlationId: "corr_hold_1",
    });
    const second = await dispatchAttempt({
      t,
      auth: newAuth,
      gateway,
      attempt: {
        executionKey: "exec_hold_next",
        attemptKey: "attempt_hold_next_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
    });
    expect(second.reserved.status).toBe("denied");
    expect(second.reserved.reasonCode).toBe("hard_budget_limit_reached");
    expect(second.dispatched).toBe(false);
    // Still only the original provider call.
    expect(gateway.calls).toHaveLength(1);

    // 4. Late usage arrives and settles EXACTLY ONCE.
    const lateUsage = usagePayload(reservationId, {
      attemptKey: "attempt_hold_0",
      occurredAt: expiredAt,
    });
    const settled = await t.mutation(internal.cost.usage.ingestUsage, {
      auth,
      usage: lateUsage,
    });
    expect(settled.status).toBe("ingested");

    const replay = await t.mutation(internal.cost.usage.ingestUsage, {
      auth,
      usage: lateUsage,
    });
    expect(replay.status).toBe("duplicate");
    expect(replay.usageRecordId).toBe(settled.usageRecordId);

    const usageRows = await t.run(async (ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);

    const settledReservation = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(settledReservation?.status).toBe("consumed");
    expect(settledReservation?.consumedMicros).toBe(
      first.reserved.estimatedCostMicros,
    );
    // The hold is released by settlement, not by an operator.
    expect(settledReservation?.settlementHold).toBe(false);

    // Exactly one late-settlement audit event.
    const auditEvents = await t.run(async (ctx) =>
      ctx.db.query("auditEvents").collect(),
    );
    expect(
      auditEvents.filter((e) => e.eventType === "cost.late_usage_settled"),
    ).toHaveLength(1);
  });

  it("only a service identity with ai:cost:hold:clear can clear a hold, and the decision is audited", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const auth = authFor(s, {
      idempotencyKey: "idem_clear_0",
      correlationId: "corr_clear_0",
    });
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth,
        request: reservationRequest(
          {
            executionKey: "exec_clear",
            attemptKey: "attempt_clear_0",
            attemptKind: "initial",
            attemptIndex: 0,
          },
          { reservationTtlMs: 1_000 },
        ),
      },
    );
    expect(reserved.status).toBe("reserved");
    if (reserved.status !== "reserved") return;
    const reservationId = reserved.reservationId;

    // The attempt was dispatched before the TTL elapsed, so expiry places a
    // pending-settlement hold.
    const marked = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      { auth, reservationId },
    );
    expect(marked.status).toBe("dispatched");

    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    await t.mutation(internal.cost.reservations.expireReservations, {
      now: expiredAt,
    });

    // A normal service identity (no hold-clear scope) is denied.
    const denied = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth,
        reservationId,
        reason: "provider confirmed no charge for this request",
        approverKey: "owner_1",
      },
    );
    expect(denied.status).toBe("denied");
    expect(denied.reasonCode).toBe("missing_required_scope");

    // The operator identity holds the scope but must still name an approver
    // and give a real reason.
    const opsAuth = authFor(s, {
      keyId: OPS_KEY_ID,
      scopes: ["ai:cost:hold:clear"],
      idempotencyKey: "idem_clear_1",
      correlationId: "corr_clear_1",
    });
    const noJustification = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: opsAuth,
        reservationId,
        reason: "ok",
        approverKey: "owner_1",
      },
    );
    expect(noJustification.status).toBe("denied");
    expect(noJustification.reasonCode).toBe(
      "hold_clear_justification_required",
    );

    // With scope, approver, and reason the hold is cleared.
    const cleared = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: opsAuth,
        reservationId,
        reason: "provider confirmed no charge for this request",
        approverKey: "owner_1",
      },
    );
    expect(cleared.status).toBe("cleared");

    const after = await t.query(internal.cost.reservations.getReservation, {
      reservationId,
    });
    expect(after?.settlementHold).toBe(false);
    expect(after?.holdClearedBy).toBe(OPS_KEY_ID);
    expect(after?.holdClearedApprover).toBe("owner_1");

    // The clearing decision is audited with the actor, approver, and reason.
    const auditEvents = await t.run(async (ctx) =>
      ctx.db.query("auditEvents").collect(),
    );
    const clearEvents = auditEvents.filter(
      (e) => e.eventType === "cost.settlement_hold_cleared",
    );
    expect(clearEvents).toHaveLength(1);
    expect(clearEvents[0]?.actorKey).toBe(OPS_KEY_ID);
    expect(clearEvents[0]?.metadata?.approverKey).toBe("owner_1");

    // Denials are audited too.
    const deniedEvents = auditEvents.filter(
      (e) => e.eventType === "cost.settlement_hold_denied",
    );
    expect(deniedEvents.length).toBeGreaterThanOrEqual(2);

    // With the hold cleared, the budget is free again and a new request fits.
    const nextAuth = authFor(s, {
      idempotencyKey: "idem_clear_next",
      correlationId: "corr_clear_next",
    });
    const next = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: nextAuth,
      request: reservationRequest({
        executionKey: "exec_clear_next",
        attemptKey: "attempt_clear_next_0",
        attemptKind: "initial",
        attemptIndex: 0,
      }),
    });
    expect(next.status).toBe("reserved");
  });

  it("lists unresolved holds for a tenant", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const auth = authFor(s, {
      idempotencyKey: "idem_list_0",
      correlationId: "corr_list_0",
    });
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth,
        request: reservationRequest(
          {
            executionKey: "exec_list",
            attemptKey: "attempt_list_0",
            attemptKind: "initial",
            attemptIndex: 0,
          },
          { reservationTtlMs: 1_000 },
        ),
      },
    );
    expect(reserved.status).toBe("reserved");
    if (reserved.status !== "reserved") return;

    const marked = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      { auth, reservationId: reserved.reservationId },
    );
    expect(marked.status).toBe("dispatched");

    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    await t.mutation(internal.cost.reservations.expireReservations, {
      now: expiredAt,
    });

    const holds = await t.query(
      internal.cost.reservations.listSettlementHolds,
      { tenantId: s.tenantFsts },
    );
    expect(holds).toHaveLength(1);
    expect(holds[0]?.reservationId).toBe(reserved.reservationId);
    expect(holds[0]?.estimatedCostMicros).toBe(reserved.estimatedCostMicros);
  });
});
