/**
 * FSTS AI Hub — Chat 2 <-> Chat 3 per-attempt dispatch integration tests.
 *
 * These tests exercise the versioned per-attempt handoff between Chat 2 (model
 * gateway / provider execution) and Chat 3 (durable cost enforcement) using a
 * MOCKED provider gateway. No live credentials, network calls, or real
 * providers are involved: the mock simply counts how many times a provider
 * would have been invoked.
 *
 * They prove three properties the handoff must guarantee:
 *
 *   1. A budget denial triggers ZERO provider calls.
 *   2. An ambiguous timeout does NOT free the reserved spend prematurely:
 *      Chat 2 must not release on timeout, so the reservation keeps holding
 *      budget until its TTL expires, and a retry inside the TTL is denied.
 *   3. Duplicate or late usage settles EXACTLY ONCE: a replayed ingestion is a
 *      duplicate, and real usage that arrives after a reservation expired still
 *      settles once (transitioning the reservation to `consumed`).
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
const AI_IDENTITY = "agent_support";
const AGENT_VERSION = "1.0.0";

type TestConvex = ReturnType<typeof convexTest>;

interface Seed {
  orgFsts: Id<"organizations">;
  tenantFsts: Id<"tenants">;
  systemFsts: Id<"connectedSystems">;
  identityFsts: Id<"serviceIdentities">;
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
    return { orgFsts, tenantFsts, systemFsts, identityFsts };
  });
}

function authFor(
  s: Seed,
  overrides: {
    idempotencyKey?: string;
    correlationId?: string;
    nonce?: string;
    requestDigest?: string;
  } = {},
) {
  return {
    contractVersion: "v1",
    verification: {
      verifiedBy: "service_request_authenticator" as const,
      signatureVerified: true as const,
      keyId: KEY_ID,
      requestDigest: overrides.requestDigest ?? "c".repeat(64),
      nonce: overrides.nonce ?? "nonce_01JYFSTSAIHUB",
      verifiedAt: VERIFIED_AT,
    },
    organizationId: s.orgFsts,
    tenantId: s.tenantFsts,
    connectedSystemId: s.systemFsts,
    environment: "production" as const,
    scopes: ["ai:usage:write", "ai:cost:reconcile"],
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

/**
 * MOCKED provider gateway. It records every invocation so tests can assert how
 * many provider calls Chat 2 would have made. It never touches the network and
 * uses no credentials.
 */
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
 * The Chat 2 dispatcher under test. It MUST reserve budget for the attempt
 * before calling the provider, and MUST make zero provider calls unless the
 * reservation was granted (`status === "reserved"`).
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
    // Denied or conflicting: zero provider calls.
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

describe("Chat 2 <-> Chat 3 per-attempt dispatch handoff", () => {
  it("budget denial triggers zero provider calls", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    // Estimated cost for 1k input + 500 output is 7,500 micros; a 1,000-micro
    // hard budget denies the reservation.
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 1_000,
      action: "block",
    });

    const gateway = new MockProviderGateway();
    const auth = authFor(s, {
      idempotencyKey: "idem_denial_1",
      correlationId: "corr_denial_1",
    });

    const outcome = await dispatchAttempt({
      t,
      auth,
      gateway,
      attempt: {
        executionKey: "exec_denial",
        attemptKey: "attempt_denial_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
    });

    expect(outcome.reserved.status).toBe("denied");
    expect(outcome.reserved.reasonCode).toBe("hard_budget_limit_reached");
    expect(outcome.dispatched).toBe(false);
    expect(gateway.calls).toHaveLength(0);

    // No reservation row was created for a denied attempt.
    const reservations = await t.run(async (ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(0);
  });

  it("an ambiguous timeout does not free the reserved spend prematurely", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    // One reservation (7,500 micros) fits; two would exceed the 10,000 limit.
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
    });

    const gateway = new MockProviderGateway();
    const auth = authFor(s, {
      idempotencyKey: "idem_timeout_0",
      correlationId: "corr_timeout_0",
    });

    const first = await dispatchAttempt({
      t,
      auth,
      gateway,
      attempt: {
        executionKey: "exec_timeout",
        attemptKey: "attempt_timeout_0",
        attemptKind: "initial",
        attemptIndex: 0,
      },
    });
    expect(first.reserved.status).toBe("reserved");
    expect(first.dispatched).toBe(true);
    expect(gateway.calls).toHaveLength(1);

    const reservationId =
      first.reserved.status === "reserved"
        ? first.reserved.reservationId
        : null;
    expect(reservationId).not.toBeNull();

    // Simulate an ambiguous timeout: Chat 2 does NOT release the reservation
    // because it cannot prove the provider did not charge. Advance time, but
    // stay inside the default 15-minute TTL.
    vi.setSystemTime(NOW + 60_000);

    const retryAuth = authFor(s, {
      idempotencyKey: "idem_timeout_1",
      correlationId: "corr_timeout_1",
    });
    const retry = await dispatchAttempt({
      t,
      auth: retryAuth,
      gateway,
      attempt: {
        executionKey: "exec_timeout",
        attemptKey: "attempt_timeout_1",
        attemptKind: "retry",
        attemptIndex: 1,
      },
    });

    // The retry is denied because the first reservation still holds spend.
    expect(retry.reserved.status).toBe("denied");
    expect(retry.reserved.reasonCode).toBe("hard_budget_limit_reached");
    expect(retry.dispatched).toBe(false);
    // Still only the initial provider call.
    expect(gateway.calls).toHaveLength(1);

    // The reservation remains `reserved` (not released) and settleable.
    const reservation = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: reservationId! },
    );
    expect(reservation?.status).toBe("reserved");
  });

  it("duplicate usage settles exactly once", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 5_000_000,
    });

    const gateway = new MockProviderGateway();
    const auth = authFor(s, {
      idempotencyKey: "idem_dup_0",
      correlationId: "corr_dup_0",
    });
    const attempt: AttemptIdentity = {
      executionKey: "exec_dup",
      attemptKey: "attempt_dup_0",
      attemptKind: "initial",
      attemptIndex: 0,
    };

    const dispatched = await dispatchAttempt({
      t,
      auth,
      gateway,
      attempt,
    });
    expect(dispatched.reserved.status).toBe("reserved");
    const reservationId =
      dispatched.reserved.status === "reserved"
        ? dispatched.reserved.reservationId
        : null;
    expect(reservationId).not.toBeNull();

    const usage = usagePayload(reservationId!, {
      attemptKey: attempt.attemptKey,
    });

    const first = await t.mutation(internal.cost.usage.ingestUsage, {
      auth,
      usage,
    });
    expect(first.status).toBe("ingested");

    // Replaying the exact same ingestion must be a duplicate, not a second charge.
    const replay = await t.mutation(internal.cost.usage.ingestUsage, {
      auth,
      usage,
    });
    expect(replay.status).toBe("duplicate");
    expect(replay.usageRecordId).toBe(first.usageRecordId);

    const usageRows = await t.run(async (ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);

    const reservation = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: reservationId! },
    );
    expect(reservation?.status).toBe("consumed");
    expect(reservation?.consumedMicros).toBe(
      dispatched.reserved.status === "reserved"
        ? dispatched.reserved.estimatedCostMicros
        : undefined,
    );
  });

  it("late usage after an expired reservation settles exactly once", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 5_000_000,
    });

    const auth = authFor(s, {
      idempotencyKey: "idem_late_0",
      correlationId: "corr_late_0",
    });
    const attempt: AttemptIdentity = {
      executionKey: "exec_late",
      attemptKey: "attempt_late_0",
      attemptKind: "initial",
      attemptIndex: 0,
    };

    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth,
        request: reservationRequest(attempt, { reservationTtlMs: 1_000 }),
      },
    );
    expect(reserved.status).toBe("reserved");
    if (reserved.status !== "reserved") return;
    const reservationId = reserved.reservationId;

    // The attempt reached the provider (durable dispatch marker), so its
    // outcome is unknown and expiry must hold the reserved micros.
    const marked = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      { auth, reservationId },
    );
    expect(marked.status).toBe("dispatched");

    // Advance past the TTL and sweep the abandoned reservation to `expired`.
    const expiredAt = NOW + 2_000;
    vi.setSystemTime(expiredAt);
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.expiredReservationIds).toContain(reservationId);

    // Real provider usage arrives late, after the reservation expired.
    const lateUsage = usagePayload(reservationId, {
      attemptKey: attempt.attemptKey,
    });
    const settled = await t.mutation(internal.cost.usage.ingestUsage, {
      auth,
      usage: lateUsage,
    });
    expect(settled.status).toBe("ingested");

    // Replaying the late usage settles exactly once.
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

    const reservation = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId },
    );
    expect(reservation?.status).toBe("consumed");
    expect(reservation?.consumedMicros).toBe(reserved.estimatedCostMicros);

    // Exactly one late-settlement audit event was emitted.
    const auditEvents = await t.run(async (ctx) =>
      ctx.db.query("auditEvents").collect(),
    );
    expect(
      auditEvents.filter(
        (event) => event.eventType === "cost.late_usage_settled",
      ),
    ).toHaveLength(1);
  });
});
