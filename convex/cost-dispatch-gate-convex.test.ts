/**
 * FSTS AI Hub — Chat 3 Convex-backed per-attempt dispatch gate tests.
 *
 * These tests exercise the PRODUCTION `ConvexAttemptDispatchGate` (the Chat 3
 * implementation of Chat 2's `AttemptDispatchGate`) bound to the durable
 * Convex cost pipeline through `convex-test`:
 *
 *   reserveAttempt  -> internal.cost.reservations.reserveBudget
 *   markDispatched  -> internal.cost.reservations.markAttemptDispatched
 *   settleAttempt   -> internal.cost.usage.ingestUsage
 *
 * The SAME attempt identity (`executionKey` / `attemptKey` / `attemptKind` /
 * `attemptIndex`) is used for all three steps, and idempotency keys are derived
 * deterministically from the attempt identity / reservation id. This suite
 * proves the required invariants:
 *
 *   1. One attempt ID across reservation, dispatch recording, and settlement;
 *      settlement is exactly-once even when replayed.
 *   2. An attempt cannot reserve twice (idempotent reserve) and a duplicate
 *      dispatch marker is refused (no second provider dispatch).
 *   3. Dispatch/settlement with an authorization bound to a different attempt
 *      fails closed.
 *   4. An expired UNDISPATCHED reservation is released and frees its budget.
 *   5. A dispatched attempt with an ambiguous outcome (never settled) keeps its
 *      budget held past TTL; a retry is denied; late usage settles exactly once.
 *   6. Clearing an unresolved hold requires an authorized, audited
 *      reconciliation decision.
 *
 * Everything is MOCKED: no live provider, no live credentials, no network.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
  type AttemptIdentity,
} from "@fsts/contracts";
import { ConvexAttemptDispatchGate } from "@fsts/model-gateway";
import schema from "./schema";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { AuthContextInput } from "./cost/lib";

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
const DEFAULT_TTL_MS = 15 * 60 * 1000;

type TestConvex = ReturnType<typeof convexTest>;

interface Seed {
  orgFsts: Id<"organizations">;
  tenantFsts: Id<"tenants">;
  systemFsts: Id<"connectedSystems">;
  identityFsts: Id<"serviceIdentities">;
  opsIdentity: Id<"serviceIdentities">;
}

let nonceCounter = 0;
function nextNonce(): string {
  nonceCounter += 1;
  return `nonce_${String(nonceCounter).padStart(16, "0")}`;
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
    contractVersion: "v1" as const,
    verification: {
      verifiedBy: "service_request_authenticator" as const,
      signatureVerified: true as const,
      keyId: overrides.keyId ?? KEY_ID,
      requestDigest: "c".repeat(64),
      nonce: nextNonce(),
      verifiedAt: VERIFIED_AT,
    },
    organizationId: s.orgFsts,
    tenantId: s.tenantFsts,
    connectedSystemId: s.systemFsts,
    environment: "production" as const,
    scopes: overrides.scopes ?? ["ai:usage:write", "ai:cost:reconcile"],
    correlationId: overrides.correlationId ?? "corr_gate_01",
    idempotencyKey: overrides.idempotencyKey ?? "idem_gate_01",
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

/**
 * The PRODUCTION Convex-backed gate, bound to the durable cost pipeline through
 * `convex-test`. Auth is resolved per call through `authFor`, and the gate
 * overrides the correlation/idempotency keys deterministically.
 */
function convexGate(t: TestConvex, s: Seed): ConvexAttemptDispatchGate {
  return new ConvexAttemptDispatchGate({
    pipeline: {
      reserveBudget: async ({ auth, request }) =>
        await t.mutation(internal.cost.reservations.reserveBudget, {
          auth: auth as unknown as AuthContextInput,
          request,
        }),
      markAttemptDispatched: async ({ auth, reservationId }) =>
        await t.mutation(internal.cost.reservations.markAttemptDispatched, {
          auth: auth as unknown as AuthContextInput,
          reservationId: reservationId as Id<"budgetReservations">,
        }),
      ingestUsage: async ({ auth, usage }) =>
        await t.mutation(internal.cost.usage.ingestUsage, {
          auth: auth as unknown as AuthContextInput,
          usage: {
            ...usage,
            reservationId: usage.reservationId as Id<"budgetReservations">,
          },
        }),
    },
    auth: (input) => authFor(s, input),
    now: () => Date.now(),
  });
}

function identityFor(
  executionKey: string,
  attemptIndex = 0,
  attemptKind: AttemptIdentity["attemptKind"] = "initial",
): AttemptIdentity {
  return {
    contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
    executionKey,
    attemptKey: `${executionKey}:attempt:${attemptIndex}`,
    attemptKind,
    attemptIndex,
  };
}

function gateRequest(identity: AttemptIdentity) {
  return {
    identity,
    providerId: "openai",
    modelId: "gpt-4o",
    aiIdentityKey: AI_IDENTITY,
    agentVersion: AGENT_VERSION,
    routingTier: 1,
    inputTokens: 1_000,
    outputTokens: 500,
    correlationId: `corr_${identity.executionKey}`,
  };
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

async function reservationRow(t: TestConvex, reservationId: string) {
  return await t.query(internal.cost.reservations.getReservation, {
    reservationId: reservationId as Id<"budgetReservations">,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Chat 3 Convex-backed dispatch gate", () => {
  it("uses the same attempt ID across reservation, dispatch recording, and settlement, and settles exactly once", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gate = convexGate(t, s);
    const identity = identityFor("exec_gate_once");

    // 1. Reserve.
    const reserved = await gate.reserveAttempt(gateRequest(identity));
    expect(reserved.authorized).toBe(true);
    if (!reserved.authorized) return;
    const authorization = reserved.authorization;
    expect(authorization.reservationId).toBeTruthy();
    expect(authorization.attemptKey).toBe(identity.attemptKey);
    expect(authorization.executionKey).toBe(identity.executionKey);

    // 2. Durable dispatch marker.
    const marked = await gate.markDispatched({ identity, authorization });
    expect(marked).toEqual({ ok: true });

    // 3. Settle with the SAME attempt identity and reservation.
    const settlement = {
      identity,
      authorization,
      providerId: "openai",
      modelId: "gpt-4o",
      aiIdentityKey: AI_IDENTITY,
      agentVersion: AGENT_VERSION,
      inputTokens: 1_000,
      outputTokens: 500,
      cachedInputTokens: 0,
      retryCount: 0,
      toolCallCount: 0,
      outcome: "succeeded" as const,
    };
    const settled = await gate.settleAttempt(settlement);
    expect(settled.status).toBe("ingested");
    if (settled.status !== "ingested") return;
    expect(settled.usageRecordId).toBeTruthy();

    // Replaying settlement with the same attempt identity charges exactly once.
    const replay = await gate.settleAttempt(settlement);
    expect(replay.status).toBe("duplicate");
    if (replay.status === "duplicate") {
      expect(replay.usageRecordId).toBe(settled.usageRecordId);
    }

    // Exactly one reservation, bound to the attempt key, dispatched and
    // consumed with the same attempt ID.
    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(1);
    const reservation = reservations[0]!;
    expect(reservation.attemptKey).toBe(identity.attemptKey);
    expect(reservation.dispatchedAt).toBe(NOW);
    expect(reservation.status).toBe("consumed");
    expect(reservation.finalizedAt).toBeDefined();

    // Exactly one usage record, bound to the same attempt key and reservation.
    const usage = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usage).toHaveLength(1);
    expect(usage[0]!.attemptKey).toBe(identity.attemptKey);
    expect(usage[0]!.reservationId).toBe(reservation._id);
    expect(usage[0]!.estimatedCostMicros).toBe(7_500);

    // Budget charged exactly once.
    expect(await budgetSpent(t, s, NOW)).toBe(7_500);
  });

  it("cannot reserve the same attempt twice and refuses a duplicate dispatch marker", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gate = convexGate(t, s);
    const identity = identityFor("exec_gate_idem");
    const request = gateRequest(identity);

    // Reserve is idempotent per attempt: the replay returns the SAME
    // reservation, never a second one.
    const first = await gate.reserveAttempt(request);
    const second = await gate.reserveAttempt(request);
    expect(first.authorized).toBe(true);
    expect(second.authorized).toBe(true);
    if (!first.authorized || !second.authorized) return;
    expect(second.authorization.reservationId).toBe(
      first.authorization.reservationId,
    );
    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(1);

    // First dispatch marker succeeds.
    const marked = await gate.markDispatched({
      identity,
      authorization: first.authorization,
    });
    expect(marked).toEqual({ ok: true });

    // A second dispatch marker for the same reservation is REFUSED: the attempt
    // may already have reached the provider, so the gate must not dispatch it
    // again. (This is stricter than a bare `duplicate` pass-through.)
    const again = await gate.markDispatched({
      identity,
      authorization: first.authorization,
    });
    expect(again.ok).toBe(false);
    expect(again.reason).toBe("attempt_already_dispatched");

    // Still one reservation, one dispatch marker.
    const after = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(after).toHaveLength(1);
    expect(after[0]!.dispatchedAt).toBe(NOW);
  });

  it("denies dispatch and settlement when the authorization is bound to a different attempt", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gate = convexGate(t, s);
    const identity = identityFor("exec_gate_mismatch");
    const reserved = await gate.reserveAttempt(gateRequest(identity));
    expect(reserved.authorized).toBe(true);
    if (!reserved.authorized) return;
    const authorization = reserved.authorization;

    // A DIFFERENT attempt (a retry) presenting the initial attempt's
    // authorization must be refused before dispatch and before settlement.
    const other = identityFor("exec_gate_mismatch", 1, "retry");
    const mark = await gate.markDispatched({ identity: other, authorization });
    expect(mark.ok).toBe(false);
    expect(mark.reason).toBe("authorization_attempt_mismatch");

    const settle = await gate.settleAttempt({
      identity: other,
      authorization,
      providerId: "openai",
      modelId: "gpt-4o",
      aiIdentityKey: AI_IDENTITY,
      agentVersion: AGENT_VERSION,
      inputTokens: 1_000,
      outputTokens: 500,
      cachedInputTokens: 0,
      retryCount: 0,
      toolCallCount: 0,
      outcome: "succeeded",
    });
    expect(settle.status).toBe("denied");
    if (settle.status === "denied") {
      expect(settle.reasonCode).toBe("authorization_attempt_mismatch");
    }

    // The original reservation was never dispatched or settled.
    const row = await reservationRow(t, authorization.reservationId);
    expect(row?.dispatchedAt).toBeUndefined();
    expect(row?.status).toBe("reserved");
    expect(await budgetSpent(t, s, NOW)).toBe(7_500);
  });

  it("releases an expired undispatched reservation and frees its budget", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gate = convexGate(t, s);
    const identity = identityFor("exec_gate_undispatched");

    // Reserve but NEVER mark dispatched: the provider was never called.
    const reserved = await gate.reserveAttempt(gateRequest(identity));
    expect(reserved.authorized).toBe(true);
    if (!reserved.authorized) return;
    const reservationId = reserved.authorization.reservationId;

    // Inside the TTL the reservation holds its reserved micros.
    expect(await budgetSpent(t, s, NOW)).toBe(7_500);

    // Past the default TTL an UNDISPATCHED reservation frees its budget.
    const expiredAt = NOW + DEFAULT_TTL_MS + 1_000;
    vi.setSystemTime(expiredAt);
    expect(await budgetSpent(t, s, expiredAt)).toBe(0);

    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.expiredReservationIds).toContain(reservationId);
    expect(swept.heldCount).toBe(0);
    expect(swept.heldReservationIds).toHaveLength(0);

    const row = await reservationRow(t, reservationId);
    expect(row?.status).toBe("expired");
    expect(row?.settlementHold).not.toBe(true);
    expect(row?.dispatchedAt).toBeUndefined();

    const holds = await t.query(
      internal.cost.reservations.listSettlementHolds,
      { tenantId: s.tenantFsts },
    );
    expect(holds).toHaveLength(0);

    // The budget is free again: a new attempt is authorized.
    const next = await gate.reserveAttempt(
      gateRequest(identityFor("exec_gate_undispatched_next")),
    );
    expect(next.authorized).toBe(true);
  });

  it("keeps the budget held after TTL for a dispatched attempt with an unknown outcome, and settles late usage exactly once", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gate = convexGate(t, s);
    const identity = identityFor("exec_gate_ambiguous");

    // Reserve + durably mark dispatched, then the provider outcome is
    // AMBIGUOUS (e.g. a timeout): the attempt is deliberately NOT settled.
    const reserved = await gate.reserveAttempt(gateRequest(identity));
    expect(reserved.authorized).toBe(true);
    if (!reserved.authorized) return;
    const authorization = reserved.authorization;
    const reservationId = authorization.reservationId;

    const marked = await gate.markDispatched({ identity, authorization });
    expect(marked).toEqual({ ok: true });

    // TTL elapses. The dispatched attempt may still have charged, so the budget
    // stays committed even before the sweep runs.
    const expiredAt = NOW + DEFAULT_TTL_MS + 1_000;
    vi.setSystemTime(expiredAt);
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // A retry attempt is DENIED while the hold exhausts the budget.
    const retry = await gate.reserveAttempt(
      gateRequest(identityFor("exec_gate_ambiguous", 1, "retry")),
    );
    expect(retry.authorized).toBe(false);
    if (!retry.authorized) {
      expect(retry.reason).toBe("hard_budget_limit_reached");
    }

    // The sweep converts the dispatched reservation into a pending-settlement
    // hold instead of freeing the budget.
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.heldCount).toBe(1);
    expect(swept.heldReservationIds).toContain(reservationId);

    const held = await reservationRow(t, reservationId);
    expect(held?.status).toBe("expired");
    expect(held?.settlementHold).toBe(true);
    expect(held?.dispatchedAt).toBe(NOW);
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // Late usage settles the held reservation exactly once, with the SAME
    // attempt ID that reserved and dispatched it.
    const lateSettlement = {
      identity,
      authorization,
      providerId: "openai",
      modelId: "gpt-4o",
      aiIdentityKey: AI_IDENTITY,
      agentVersion: AGENT_VERSION,
      inputTokens: 1_000,
      outputTokens: 500,
      cachedInputTokens: 0,
      retryCount: 0,
      toolCallCount: 0,
      outcome: "succeeded" as const,
      occurredAt: expiredAt,
    };
    const late = await gate.settleAttempt(lateSettlement);
    expect(late.status).toBe("ingested");
    const lateReplay = await gate.settleAttempt(lateSettlement);
    expect(lateReplay.status).toBe("duplicate");

    const usage = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usage).toHaveLength(1);
    expect(usage[0]!.attemptKey).toBe(identity.attemptKey);

    const settledRow = await reservationRow(t, reservationId);
    expect(settledRow?.status).toBe("consumed");
    expect(settledRow?.settlementHold).toBe(false);
    // One charge: the consumed micros, counted once.
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);
  });

  it("requires an authorized, audited reconciliation decision to clear a hold created by the gate", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const gate = convexGate(t, s);
    const identity = identityFor("exec_gate_clear_hold");
    const reserved = await gate.reserveAttempt(gateRequest(identity));
    expect(reserved.authorized).toBe(true);
    if (!reserved.authorized) return;
    const reservationId = reserved.authorization
      .reservationId as Id<"budgetReservations">;
    const marked = await gate.markDispatched({
      identity,
      authorization: reserved.authorization,
    });
    expect(marked).toEqual({ ok: true });

    // Expire into a pending-settlement hold.
    const expiredAt = NOW + DEFAULT_TTL_MS + 1_000;
    vi.setSystemTime(expiredAt);
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: expiredAt },
    );
    expect(swept.heldCount).toBe(1);
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // 1. A normal service identity (no hold-clear scope) is denied.
    const denied = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_gate_clear_0",
          correlationId: "corr_gate_clear_0",
        }),
        reservationId,
        reason: "provider confirmed no charge for this request",
        approverKey: "owner_1",
      },
    );
    expect(denied.status).toBe("denied");
    expect(denied.reasonCode).toBe("missing_required_scope");
    expect(await budgetSpent(t, s, expiredAt)).toBe(7_500);

    // 2. The operator identity holds the scope but must still justify the
    //    decision and name the approver.
    const opsAuth = authFor(s, {
      keyId: OPS_KEY_ID,
      scopes: ["ai:cost:hold:clear"],
      idempotencyKey: "idem_gate_clear_1",
      correlationId: "corr_gate_clear_1",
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
    expect(await budgetSpent(t, s, expiredAt)).toBe(0);

    const clearedRow = await reservationRow(t, reservationId);
    expect(clearedRow?.settlementHold).toBe(false);
    expect(clearedRow?.holdClearedBy).toBe(OPS_KEY_ID);
    expect(clearedRow?.holdClearedApprover).toBe("owner_1");

    // 4. The reconciliation decision is audited.
    const events = await t.run((ctx) => ctx.db.query("auditEvents").collect());
    const clearedEvents = events.filter(
      (e) => e.eventType === "cost.settlement_hold_cleared",
    );
    expect(clearedEvents).toHaveLength(1);
    expect(clearedEvents[0]?.metadata?.approverKey).toBe("owner_1");
    expect(clearedEvents[0]?.metadata?.clearedBy).toBe(OPS_KEY_ID);
    expect(clearedEvents[0]?.metadata?.reservationId).toBe(reservationId);
  });
});
