/**
 * FSTS AI Hub — Chat 3 dispatch-aware expiry and pending-settlement hold tests.
 *
 * These tests prove the dispatch-marker behaviour on top of the integration
 * candidate:
 *
 *   1. An undispatched reservation expires normally and frees its budget.
 *   2. A dispatched attempt with an unknown outcome still holds budget after
 *      its TTL elapses, and no additional provider call occurs when that hold
 *      exhausts the budget.
 *   3. Late usage settles a held reservation exactly once.
 *   4. Clearing an unresolved hold requires an authorized, audited
 *      reconciliation decision.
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

async function budgetSpent(
  t: TestConvex,
  s: Seed,
  at: number,
): Promise<number> {
  const status = await t.query(internal.cost.budgets.getBudgetStatus, {
    tenantId: s.tenantFsts,
    scopeKind: "tenant",
    scopeKey: "tenant_fsts",
    at,
  });
  return status?.spentMicros ?? -1;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Chat 3 dispatch-aware expiry and pending-settlement hold", () => {
  it("expires an undispatched reservation normally and frees its budget", async () => {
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
      idempotencyKey: "idem_undispatched_0",
      correlationId: "corr_undispatched_0",
    });
    // Reserve with a short TTL and NEVER mark the attempt dispatched: the
    // provider was never called, so the reservation is simply abandoned.
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth,
        request: reservationRequest(
          {
            executionKey: "exec_undispatched",
            attemptKey: "attempt_undispatched_0",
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

    const beforeExpiry = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(beforeExpiry?.dispatchedAt).toBeUndefined();

    // Inside the TTL the reservation holds its reserved micros.
    expect(await budgetSpent(t, s, NOW)).toBe(7_500);

    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);

    // Past the TTL an UNDISPATCHED reservation frees its budget immediately,
    // even before the sweep runs.
    expect(await budgetSpent(t, s, expiredAt)).toBe(0);

    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.expiredReservationIds).toContain(reservationId);
    expect(swept.heldCount).toBe(0);
    expect(swept.heldReservationIds).toHaveLength(0);

    const afterExpiry = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(afterExpiry?.status).toBe("expired");
    // No pending-settlement hold: the attempt never reached the provider.
    expect(afterExpiry?.settlementHold).not.toBe(true);
    expect(afterExpiry?.dispatchedAt).toBeUndefined();

    const holds = await t.query(
      internal.cost.reservations.listSettlementHolds,
      { tenantId: s.tenantFsts },
    );
    expect(holds).toHaveLength(0);

    // A late dispatch marker on an already-expired reservation fails closed.
    const lateMarker = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      { auth, reservationId },
    );
    expect(lateMarker.status).toBe("denied");
    expect(lateMarker.reasonCode).toBe("reservation_not_reserved");

    // Budget is free again: a new attempt is granted and may call the provider.
    const gateway = new MockProviderGateway();
    const next = await dispatchAttempt({
      t,
      auth: authFor(s, {
        idempotencyKey: "idem_undispatched_1",
        correlationId: "corr_undispatched_1",
      }),
      gateway,
      attempt: {
        executionKey: "exec_undispatched_next",
        attemptKey: "attempt_undispatched_next_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
    });
    expect(next.reserved.status).toBe("reserved");
    expect(next.dispatched).toBe(true);
    expect(gateway.calls).toHaveLength(1);
  });

  it("prevents the provider call when the durable dispatch marker is denied", async () => {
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
      idempotencyKey: "idem_dispatch_denied_0",
      correlationId: "corr_dispatch_denied_0",
    });
    // Reserve with a short TTL, then let it lapse BEFORE the attempt is
    // dispatched. The durable dispatch marker is therefore refused, and a
    // dispatcher that gates the provider call on the marker must not reach
    // the provider.
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth,
        request: reservationRequest(
          {
            executionKey: "exec_dispatch_denied",
            attemptKey: "attempt_dispatch_denied_0",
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

    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    await t.mutation(internal.cost.reservations.expireReservations, {
      now: expiredAt,
    });

    // Dispatch recording fails closed on an expired reservation.
    const marked = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      { auth, reservationId },
    );
    expect(marked.status).toBe("denied");
    expect(marked.reasonCode).toBe("reservation_not_reserved");

    // A dispatcher that gates the provider call on the marker makes ZERO
    // provider calls when the marker is refused.
    const gateway = new MockProviderGateway();
    const attempt: AttemptIdentity = {
      executionKey: "exec_dispatch_denied",
      attemptKey: "attempt_dispatch_denied_0",
      attemptKind: "initial",
      attemptIndex: 0,
    };
    const dispatched = marked.status === "dispatched";
    if (dispatched) {
      await gateway.invoke(attempt);
    }
    expect(dispatched).toBe(false);
    expect(gateway.calls).toHaveLength(0);

    // The refusal is audited.
    const events = await t.run((ctx) =>
      ctx.db
        .query("auditEvents")
        .withIndex("by_tenant_id_and_occurred_at", (q) =>
          q.eq("tenantId", s.tenantFsts),
        )
        .collect(),
    );
    const deniedEvents = events.filter(
      (e) => e.eventType === "cost.dispatch_marker_denied",
    );
    expect(deniedEvents.length).toBeGreaterThanOrEqual(1);
    expect(deniedEvents[0]?.reasonCode).toBe("reservation_not_reserved");
  });

  it("holds budget after TTL for a dispatched attempt with an unknown outcome, and no additional provider call occurs when the hold exhausts the budget", async () => {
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
      idempotencyKey: "idem_dispatch_0",
      correlationId: "corr_dispatch_0",
    });

    // 1. Reserve, mark dispatched, then the provider call times out with an
    //    unknown outcome. Chat 2 does NOT release the reservation.
    const first = await dispatchAttempt({
      t,
      auth,
      gateway,
      attempt: {
        executionKey: "exec_dispatch",
        attemptKey: "attempt_dispatch_0",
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

    // The dispatch marker is durable and idempotent.
    const markedAgain = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      { auth, reservationId },
    );
    expect(markedAgain.status).toBe("duplicate");
    expect(markedAgain.reasonCode).toBe("attempt_already_dispatched");

    const dispatchedRow = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(dispatchedRow?.dispatchedAt).toBe(NOW);

    // 2. TTL passes. The dispatched attempt may still have charged, so the
    //    budget stays committed even before the sweep runs.
    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // 3. A new attempt arrives before late usage. The hold exhausts the
    //    budget: the request is denied and makes ZERO provider calls.
    const second = await dispatchAttempt({
      t,
      auth: authFor(s, {
        idempotencyKey: "idem_dispatch_1",
        correlationId: "corr_dispatch_1",
      }),
      gateway,
      attempt: {
        executionKey: "exec_dispatch_next",
        attemptKey: "attempt_dispatch_next_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
    });
    expect(second.reserved.status).toBe("denied");
    expect(second.reserved.reasonCode).toBe("hard_budget_limit_reached");
    expect(second.dispatched).toBe(false);
    expect(gateway.calls).toHaveLength(1);

    // 4. The sweep turns the dispatched reservation into a pending-settlement
    //    hold; the undispatched path is not taken.
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.expiredReservationIds).toContain(reservationId);
    expect(swept.heldCount).toBe(1);
    expect(swept.heldReservationIds).toContain(reservationId);

    const heldRow = await t.query(internal.cost.reservations.getReservation, {
      reservationId,
    });
    expect(heldRow?.status).toBe("expired");
    expect(heldRow?.settlementHold).toBe(true);
    expect(heldRow?.dispatchedAt).toBe(NOW);

    // The swept hold still occupies the budget.
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    const holds = await t.query(
      internal.cost.reservations.listSettlementHolds,
      { tenantId: s.tenantFsts },
    );
    expect(holds).toHaveLength(1);
    expect(holds[0]?.reservationId).toBe(reservationId);
    expect(holds[0]?.dispatchedAt).toBe(NOW);

    // 5. A dispatched/held reservation cannot be freed by explicit release;
    //    only settlement or an audited reconciliation decision frees it.
    const releaseAttempt = await t.mutation(
      internal.cost.reservations.releaseReservation,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_dispatch_release",
          correlationId: "corr_dispatch_release",
        }),
        reservationId,
        reason: "operator_wants_to_free_budget",
      },
    );
    expect(releaseAttempt.status).toBe("denied");
    expect(releaseAttempt.reasonCode).toBe(
      "pending_settlement_requires_reconciliation",
    );
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // Still exactly one provider call across the whole scenario.
    expect(gateway.calls).toHaveLength(1);
  });

  it("settles a held reservation exactly once when late usage arrives", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gateway = new MockProviderGateway();
    const auth = authFor(s, {
      idempotencyKey: "idem_late_hold_0",
      correlationId: "corr_late_hold_0",
    });
    const first = await dispatchAttempt({
      t,
      auth,
      gateway,
      attempt: {
        executionKey: "exec_late_hold",
        attemptKey: "attempt_late_hold_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
      requestOverrides: { reservationTtlMs: 1_000 },
    });
    expect(first.reserved.status).toBe("reserved");
    if (first.reserved.status !== "reserved") return;
    const reservationId = first.reserved.reservationId;

    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.heldCount).toBe(1);
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // Late usage arrives after the hold was placed.
    const lateUsage = usagePayload(reservationId, {
      attemptKey: "attempt_late_hold_0",
      occurredAt: expiredAt,
    });
    const settled = await t.mutation(internal.cost.usage.ingestUsage, {
      auth,
      usage: lateUsage,
    });
    expect(settled.status).toBe("ingested");

    // Replaying the same usage does not charge again.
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

    const settledRow = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(settledRow?.status).toBe("consumed");
    expect(settledRow?.consumedMicros).toBe(first.reserved.estimatedCostMicros);
    // The hold is released by settlement, not by an operator.
    expect(settledRow?.settlementHold).toBe(false);

    // Exactly one charge: the consumed micros, counted once.
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    const auditEvents = await t.run(async (ctx) =>
      ctx.db.query("auditEvents").collect(),
    );
    expect(
      auditEvents.filter((e) => e.eventType === "cost.late_usage_settled"),
    ).toHaveLength(1);

    // The hold list is now empty.
    const holds = await t.query(
      internal.cost.reservations.listSettlementHolds,
      { tenantId: s.tenantFsts },
    );
    expect(holds).toHaveLength(0);
  });

  it("requires an authorized, audited reconciliation decision to clear an unresolved hold", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gateway = new MockProviderGateway();
    const auth = authFor(s, {
      idempotencyKey: "idem_clear_hold_0",
      correlationId: "corr_clear_hold_0",
    });
    const first = await dispatchAttempt({
      t,
      auth,
      gateway,
      attempt: {
        executionKey: "exec_clear_hold",
        attemptKey: "attempt_clear_hold_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
      requestOverrides: { reservationTtlMs: 1_000 },
    });
    expect(first.reserved.status).toBe("reserved");
    if (first.reserved.status !== "reserved") return;
    const reservationId = first.reserved.reservationId;

    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.heldCount).toBe(1);

    // 1. A normal service identity (no hold-clear scope) is denied and the
    //    hold stays in place.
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
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // 2. The operator identity holds the scope but must still give a real
    //    reason and name the human approver.
    const opsAuth = authFor(s, {
      keyId: OPS_KEY_ID,
      scopes: ["ai:cost:hold:clear"],
      idempotencyKey: "idem_clear_hold_1",
      correlationId: "corr_clear_hold_1",
    });
    const noReason = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: opsAuth,
        reservationId,
        reason: "ok",
        approverKey: "owner_1",
      },
    );
    expect(noReason.status).toBe("denied");
    expect(noReason.reasonCode).toBe("hold_clear_justification_required");
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    const noApprover = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: opsAuth,
        reservationId,
        reason: "provider confirmed no charge for this request",
        approverKey: "x",
      },
    );
    expect(noApprover.status).toBe("denied");
    expect(noApprover.reasonCode).toBe("hold_clear_justification_required");
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // 3. An authorized, justified, attributed decision clears the hold.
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
    expect(cleared.reasonCode).toBe("settlement_hold_cleared");

    const clearedRow = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(clearedRow?.settlementHold).toBe(false);
    expect(clearedRow?.holdClearedBy).toBe(OPS_KEY_ID);
    expect(clearedRow?.holdClearedApprover).toBe("owner_1");
    expect(clearedRow?.holdClearedAt).toBe(expiredAt);

    // Budget is freed once the hold is cleared.
    expect(await budgetSpent(t, s, expiredAt)).toBe(0);

    // 4. Clearing again is a no-op duplicate, never a second decision.
    const again = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: opsAuth,
        reservationId,
        reason: "provider confirmed no charge for this request",
        approverKey: "owner_1",
      },
    );
    expect(again.status).toBe("duplicate");
    expect(again.reasonCode).toBe("no_settlement_hold");

    // 5. Every attempt is audited: one clear, and denials for the rejected
    //    calls above.
    const auditEvents = await t.run(async (ctx) =>
      ctx.db.query("auditEvents").collect(),
    );
    const clearedEvents = auditEvents.filter(
      (e) => e.eventType === "cost.settlement_hold_cleared",
    );
    expect(clearedEvents).toHaveLength(1);
    expect(clearedEvents[0]?.metadata?.approverKey).toBe("owner_1");
    expect(clearedEvents[0]?.metadata?.clearedBy).toBe(OPS_KEY_ID);
    expect(clearedEvents[0]?.metadata?.reservationId).toBe(reservationId);

    const deniedEvents = auditEvents.filter(
      (e) => e.eventType === "cost.settlement_hold_denied",
    );
    expect(deniedEvents.length).toBeGreaterThanOrEqual(3);
    const deniedReasons = deniedEvents.map((e) => e.reasonCode);
    expect(deniedReasons).toContain("missing_required_scope");
    expect(deniedReasons).toContain("hold_clear_justification_required");

    // 6. With the hold cleared, a new attempt is granted again.
    const next = await dispatchAttempt({
      t,
      auth: authFor(s, {
        idempotencyKey: "idem_clear_hold_next",
        correlationId: "corr_clear_hold_next",
      }),
      gateway,
      attempt: {
        executionKey: "exec_clear_hold_next",
        attemptKey: "attempt_clear_hold_next_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
    });
    expect(next.reserved.status).toBe("reserved");
    expect(next.dispatched).toBe(true);
    expect(gateway.calls).toHaveLength(2);
  });
});
