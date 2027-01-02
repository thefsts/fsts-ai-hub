/**
 * FSTS AI Hub — Gateway <-> Cost integrated handoff proof.
 *
 * This suite drives the REAL single governed provider execution path
 * (`executeGovernedProviderCall` from `@fsts/integration-gateway`) with a
 * Convex-backed `GovernedCostHandoff` (Chat 3) and a MOCKED provider boundary
 * that simply counts calls. No live credentials, network calls, or real
 * providers are involved.
 *
 * It proves, through the integrated path (not Convex mutations in isolation):
 *
 *   1. A budget denial prevents the provider call (zero provider calls).
 *   2. A durable dispatch-marker denial prevents the provider call (zero
 *      provider calls) — the regression brought forward from PR #18.
 *   3. An undispatched reservation expires normally and frees its budget.
 *   4. A dispatched attempt whose outcome is unknown still counts against
 *      budget after TTL; a retry is denied with ZERO additional provider calls.
 *   5. Late usage settles exactly once (a replay is a duplicate).
 *   6. Clearing an unresolved hold requires authorized, audited reconciliation
 *      (scope `ai:cost:hold:clear`, a real reason, and an approver).
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import type {
  AgentVersion,
  AuditEvent,
  ComplianceDecision,
  ComplianceDecisionRequest,
  PolicyVersionCompatibility,
} from "@fsts/contracts";
import {
  COST_HANDOFF_CONTRACT_VERSION,
  type CostDispatchResult,
  type CostReserveInput,
  type CostReserveResult,
  type CostSettleInput,
  type CostSettleResult,
  type GovernedCostHandoff,
} from "@fsts/contracts";
import type { AgentActionRequest } from "@fsts/agent-runtime";
import type { ApprovedModel, ModelGatewayRequest } from "@fsts/model-gateway";
import {
  executeGovernedProviderCall,
  type GovernedProviderCallOptions,
  type GovernedProviderCallRequest,
  type ProviderExecutionBoundary,
  type ProviderExecutionOutcome,
} from "@fsts/integration-gateway";
import schema from "./schema";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

const NOW_MS = Date.parse("2026-06-01T12:00:00.000Z");
const NOW = new Date(NOW_MS);
const NOW_ISO = NOW.toISOString();
const EXPIRES_ISO = new Date(NOW_MS + 5 * 60_000).toISOString();
const VERIFIED_AT = NOW_ISO;
/** One millisecond past the default 15-minute reservation TTL. */
const PAST_TTL_MS = NOW_MS + 15 * 60 * 1000 + 1;

const KEY_ID = "svc_fsts_prod_01";
const AI_IDENTITY = "agent_support";
const AGENT_VERSION = "1.0.0";
const PROVIDER_KEY = "provider-1";
const MODEL_KEY = "model-1";

const FSTS_PUBLIC_KEY =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE4i6IvJnoYkSEIONuRFGeXHcpjjW_QE8A-QzRsc0Hf74Q1pBsvNqiyp73sGvw8WMWtg8XxZdp-FtE2crfjfwJEQ";
const FSTS_PUBLIC_KEY_FINGERPRINT =
  "c0e5b286381d213a308719bff0c5037d5964d1701d21cfc3c76882bd07bde92f";

const POLICY_COMPATIBILITY: PolicyVersionCompatibility = {
  requiredPolicyVersion: "1.2.0",
  acceptedPolicyVersions: [],
  allowNewerPatch: false,
  allowNewerMinor: false,
};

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
      createdAt: NOW_MS,
      updatedAt: NOW_MS,
    });
    const tenantFsts = await ctx.db.insert("tenants", {
      organizationId: orgFsts,
      externalKey: "tenant_fsts",
      name: "FSTS Tenant",
      ownershipKind: "fsts_owned",
      status: "active",
      createdAt: NOW_MS,
      updatedAt: NOW_MS,
    });
    const systemFsts = await ctx.db.insert("connectedSystems", {
      tenantId: tenantFsts,
      externalKey: "sys_fsts_core",
      displayName: "FSTS Core",
      ownershipKind: "fsts_owned",
      environment: "production",
      status: "active",
      createdAt: NOW_MS,
      updatedAt: NOW_MS,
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
      scopes: ["ai:usage:write", "ai:cost:reconcile", "ai:cost:hold:clear"],
      status: "active",
      version: 1,
      createdAt: NOW_MS,
      updatedAt: NOW_MS,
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
    scopes?: string[];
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
    scopes: overrides.scopes ?? [
      "ai:usage:write",
      "ai:cost:reconcile",
      "ai:cost:hold:clear",
    ],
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
      providerKey: PROVIDER_KEY,
      modelKey: MODEL_KEY,
      currency: "USD",
      inputMicrosPerMillionTokens: 2_500_000,
      outputMicrosPerMillionTokens: 10_000_000,
      effectiveAt: NOW_MS - 60_000,
      source: "provider-pricing-page",
      verifiedAt: NOW_MS - 60_000,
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
      action: args.action ?? "block",
    },
  });
}

/* ------------------------------------------------------------------------- */
/* Convex-backed GovernedCostHandoff (the Chat 3 port the gateway calls)      */
/* ------------------------------------------------------------------------- */

function convexCostHandoff(args: {
  t: TestConvex;
  seed: Seed;
  /** Optional hook run immediately before the durable dispatch marker. */
  beforeDispatch?: () => void;
}): GovernedCostHandoff {
  const { t, seed: s, beforeDispatch } = args;

  return {
    async reserve(input: CostReserveInput): Promise<CostReserveResult> {
      const auth = authFor(s, {
        idempotencyKey: `idem_reserve_${input.executionKey}_${input.attemptKey}`,
        correlationId: `corr_reserve_${input.attemptKey}`,
      });
      const res = await t.mutation(internal.cost.reservations.reserveBudget, {
        auth,
        request: {
          executionKey: input.executionKey,
          attemptKey: input.attemptKey,
          attemptKind: input.attemptKind,
          attemptIndex: input.attemptIndex,
          aiIdentityKey: AI_IDENTITY,
          agentVersion: AGENT_VERSION,
          providerKey: input.providerKey,
          modelKey: input.modelKey,
          routingTier: 1,
          inputTokens: input.inputTokens,
          outputTokens: input.outputTokens,
          ...(input.cachedInputTokens === undefined
            ? {}
            : { cachedInputTokens: input.cachedInputTokens }),
          occurredAt: input.occurredAt,
        },
      });
      if (res.status === "reserved") {
        return {
          status: "reserved",
          reservationId: res.reservationId as string,
          estimatedCostMicros: res.estimatedCostMicros as number,
          expiresAt: res.expiresAt as number,
        };
      }
      return { status: "denied", reasonCode: res.reasonCode };
    },

    async markDispatched(input: {
      readonly reservationId: string;
    }): Promise<CostDispatchResult> {
      if (beforeDispatch !== undefined) beforeDispatch();
      const auth = authFor(s, {
        idempotencyKey: `idem_dispatch_${input.reservationId}`,
        correlationId: `corr_dispatch_${input.reservationId}`,
      });
      const res = await t.mutation(
        internal.cost.reservations.markAttemptDispatched,
        {
          auth,
          reservationId: input.reservationId as Id<"budgetReservations">,
        },
      );
      if (res.status === "dispatched") return { status: "dispatched" };
      if (res.status === "duplicate") return { status: "duplicate" };
      return { status: "denied", reasonCode: res.reasonCode };
    },

    async settle(input: CostSettleInput): Promise<CostSettleResult> {
      const auth = authFor(s, {
        idempotencyKey: `idem_settle_${input.reservationId}`,
        correlationId: `corr_settle_${input.reservationId}`,
      });
      const res = await t.mutation(internal.cost.usage.ingestUsage, {
        auth,
        usage: {
          reservationId: input.reservationId as Id<"budgetReservations">,
          ...(input.attemptKey === undefined
            ? {}
            : { attemptKey: input.attemptKey }),
          aiIdentityKey: AI_IDENTITY,
          agentVersion: AGENT_VERSION,
          providerKey: input.providerKey,
          modelKey: input.modelKey,
          inputTokens: input.inputTokens,
          outputTokens: input.outputTokens,
          ...(input.cachedInputTokens === undefined
            ? {}
            : { cachedInputTokens: input.cachedInputTokens }),
          retryCount: input.retryCount ?? 0,
          toolCallCount: input.toolCallCount ?? 0,
          outcome: input.outcome,
          occurredAt: input.occurredAt,
        },
      });
      if (res.status === "ingested") {
        return {
          status: "ingested",
          usageRecordId: res.usageRecordId as string,
        };
      }
      if (res.status === "duplicate") {
        return {
          status: "duplicate",
          usageRecordId: res.usageRecordId as string,
        };
      }
      return { status: "denied", reasonCode: res.reasonCode };
    },
  };
}

/* ------------------------------------------------------------------------- */
/* Governed provider execution harness (mocked compliance + provider)         */
/* ------------------------------------------------------------------------- */

function decisionFor(
  req: ComplianceDecisionRequest,
  overrides: Partial<ComplianceDecision> = {},
): ComplianceDecision {
  return {
    contractVersion: "v1",
    decisionId: "dec_0001",
    decisionRequestId: req.decisionRequestId,
    decision: "allow",
    reasonCode: "POLICY_ALLOW",
    policyId: "pol-1",
    policyVersionId: req.policyVersionId,
    policyVersion: "1.2.0",
    scope: {
      tenantId: req.tenantId,
      organizationId: req.organizationId,
      environmentId: req.environmentId,
      connectedSystemId: req.connectedSystemId,
      actionId: req.action.actionId,
      actionFingerprint: req.action.actionFingerprint,
      dataClassification: req.dataClassification,
    },
    correlationId: req.correlationId,
    decidedAt: NOW_ISO,
    expiresAt: EXPIRES_ISO,
    obligations: [],
    evidenceRequirements: [],
    signature: {
      algorithm: "HMAC-SHA256",
      keyId: "key-1",
      value: "c2lnbmF0dXJlLXZhbHVlLTAwMDE=",
    },
    ...overrides,
  };
}

const agentVersion: AgentVersion = {
  contractVersion: "v1",
  id: "agent-v1",
  agentId: "agent-1",
  version: AGENT_VERSION,
  allowedModels: [MODEL_KEY],
  allowedTools: [],
  allowedProviders: [PROVIDER_KEY],
  memoryScopes: [],
  requiresApprovalForRestricted: false,
  status: "active",
  createdAt: NOW_ISO,
};

const agentAction: AgentActionRequest = {
  agentVersionId: "agent-v1",
  modelId: MODEL_KEY,
  providerId: PROVIDER_KEY,
  restricted: false,
  approvalPresent: false,
};

const approvedModel: ApprovedModel = {
  providerId: PROVIDER_KEY,
  modelId: MODEL_KEY,
  tier: "tier_3_standard",
  capabilities: ["chat"],
  approvedClassifications: [
    "public",
    "internal",
    "confidential",
    "restricted",
    "regulated",
  ],
  approvedRegions: ["us", "eu", "uk", "ca", "au", "global"],
  healthy: true,
  suspended: false,
  estimatedCost: 1,
  estimatedLatencyMs: 100,
  qualityScore: 0.9,
};

const modelRequest: ModelGatewayRequest = {
  requiredCapability: "chat",
  dataClassification: "internal",
  requiredRegion: "us",
  deterministicPossible: false,
  cacheAvailable: false,
  budgetRequiresCheaper: false,
};

interface CostAttempt {
  executionKey: string;
  attemptKey: string;
  attemptKind: "initial" | "retry" | "fallback";
  attemptIndex: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
}

function attemptFor(
  executionKey: string,
  attemptIndex: number,
  attemptKind: CostAttempt["attemptKind"] = attemptIndex === 0
    ? "initial"
    : "retry",
): CostAttempt {
  return {
    executionKey,
    attemptKey: `${executionKey}_attempt_${attemptIndex}`,
    attemptKind,
    attemptIndex,
    inputTokens: 1_000,
    outputTokens: 500,
    cachedInputTokens: 0,
  };
}

function providerRequest(
  costAttempt: CostAttempt,
  overrides: Partial<GovernedProviderCallRequest> = {},
): GovernedProviderCallRequest {
  return {
    operation: {
      operationId: "op-1",
      tenantId: "tenant-a",
      organizationId: "org-a",
      environmentId: "env-1",
      connectedSystemId: "sys-1",
      credentialRef: "cred-ref-1",
      parameters: { prompt: "hello" },
      dataClassification: "internal",
      correlationId: "corr-12345678",
      idempotencyKey: "idem-12345678",
      actionId: "crm.contact.update",
      aiIdentityId: "ai-1",
      agentVersionId: "agent-v1",
      policyVersionId: "polv-1",
    },
    agentAction,
    agentVersion,
    model: modelRequest,
    registry: [approvedModel],
    providerInput: { messages: [{ role: "user", content: "hello" }] },
    costAttempt,
    ...overrides,
  };
}

interface GatewayHarness {
  options: GovernedProviderCallOptions;
  events: AuditEvent[];
  providerCalls: unknown[];
}

function gatewayHarness(args: {
  cost: GovernedCostHandoff;
  providerOutcome?: ProviderExecutionOutcome;
  providerError?: unknown;
}): GatewayHarness {
  const events: AuditEvent[] = [];
  const providerCalls: unknown[] = [];
  const compliance = {
    requestDecision: async (req: ComplianceDecisionRequest) => decisionFor(req),
  };
  const provider: ProviderExecutionBoundary = {
    execute: async (call) => {
      providerCalls.push(call);
      if (args.providerError !== undefined) throw args.providerError;
      return args.providerOutcome ?? { ok: true, reason: "provider call ok" };
    },
  };
  const options: GovernedProviderCallOptions = {
    compliance,
    provider,
    cost: args.cost,
    verifySignature: () => true,
    policyCompatibility: POLICY_COMPATIBILITY,
    audit: {
      record: (event) => {
        events.push(event);
      },
    },
    actorIdentityId: "actor-1",
    now: () => NOW,
  };
  return { options, events, providerCalls };
}

/* ------------------------------------------------------------------------- */
/* Convex read helpers                                                        */
/* ------------------------------------------------------------------------- */

async function reservationsFor(t: TestConvex, executionKey: string) {
  return await t.run(async (ctx) =>
    (await ctx.db.query("budgetReservations").collect()).filter(
      (row) => row.executionKey === executionKey,
    ),
  );
}

async function auditEventsOfType(t: TestConvex, eventType: string) {
  return await t.run(async (ctx) =>
    (await ctx.db.query("auditEvents").collect()).filter(
      (row) => row.eventType === eventType,
    ),
  );
}

async function usageRecordsForReservation(
  t: TestConvex,
  reservationId: Id<"budgetReservations">,
) {
  return await t.run(async (ctx) =>
    (await ctx.db.query("aiUsageRecords").collect()).filter(
      (row) => row.reservationId === reservationId,
    ),
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW_MS);
});

afterEach(() => {
  vi.useRealTimers();
});

/* ------------------------------------------------------------------------- */
/* Tests                                                                      */
/* ------------------------------------------------------------------------- */

describe("gateway -> cost integrated handoff (mocked provider)", () => {
  it("a budget denial prevents the provider call (zero provider calls)", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    // Estimate for 1k input + 500 output is 7,500 micros; a 1,000-micro hard
    // budget denies the reservation before the provider boundary is reached.
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 1_000,
      action: "block",
    });

    const cost = convexCostHandoff({ t, seed: s });
    const h = gatewayHarness({ cost });
    const result = await executeGovernedProviderCall(
      providerRequest(attemptFor("exec_denied", 0)),
      h.options,
    );

    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("budget_denied");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);

    // No reservation row was created for the denied attempt.
    expect(await reservationsFor(t, "exec_denied")).toHaveLength(0);
  });

  it("a durable dispatch-marker denial prevents the provider call (zero provider calls)", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 1_000_000,
      action: "block",
    });

    // Simulate a slow/queued dispatch: the reservation's TTL elapses between
    // `reserve` and the durable `markDispatched`, so the marker is denied.
    const cost = convexCostHandoff({
      t,
      seed: s,
      beforeDispatch: () => vi.setSystemTime(PAST_TTL_MS),
    });
    const h = gatewayHarness({ cost });
    const result = await executeGovernedProviderCall(
      providerRequest(attemptFor("exec_marker_denied", 0)),
      h.options,
    );

    expect(result.ok).toBe(false);
    expect(result.failureCode).toBe("dispatch_marker_denied");
    expect(result.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(0);

    const denied = await auditEventsOfType(t, "cost.dispatch_marker_denied");
    expect(denied).toHaveLength(1);
    expect(denied[0]!.reasonCode).toBe("reservation_expired");

    // The reservation was never marked dispatched, so it carries no dispatch
    // marker and can expire normally.
    const rows = await reservationsFor(t, "exec_marker_denied");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.dispatchedAt).toBeUndefined();
  });

  it("an undispatched reservation expires normally and frees its budget", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    // Limit fits exactly one attempt (7,500 <= 10,000) but not two (15,000).
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const cost = convexCostHandoff({ t, seed: s });

    // Reserve attempt 0 but never dispatch it (no provider call, no marker).
    const reserved = await cost.reserve({
      contractVersion: COST_HANDOFF_CONTRACT_VERSION,
      ...attemptFor("exec_undispatched", 0),
      providerKey: PROVIDER_KEY,
      modelKey: MODEL_KEY,
      occurredAt: NOW_MS,
    });
    expect(reserved.status).toBe("reserved");

    // Sweep after TTL: the undispatched reservation expires with NO hold.
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: PAST_TTL_MS },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.heldCount).toBe(0);

    const rows = await reservationsFor(t, "exec_undispatched");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.status).toBe("expired");
    expect(rows[0]!.settlementHold).toBeUndefined();

    // Budget was freed: a retry (attempt 1) now fits within the 10,000 limit.
    vi.setSystemTime(PAST_TTL_MS);
    const retry = await cost.reserve({
      contractVersion: COST_HANDOFF_CONTRACT_VERSION,
      ...attemptFor("exec_undispatched", 1),
      providerKey: PROVIDER_KEY,
      modelKey: MODEL_KEY,
      occurredAt: PAST_TTL_MS,
    });
    expect(retry.status).toBe("reserved");
  });

  it("an ambiguous dispatched attempt still counts against budget after TTL, and a retry is denied with zero additional provider calls", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const cost = convexCostHandoff({ t, seed: s });
    // Provider boundary throws (ambiguous timeout): the outcome is unknown.
    const h = gatewayHarness({
      cost,
      providerError: new Error("provider timeout (outcome unknown)"),
    });

    const first = await executeGovernedProviderCall(
      providerRequest(attemptFor("exec_ambiguous", 0)),
      h.options,
    );
    expect(first.ok).toBe(false);
    expect(first.failureCode).toBe("provider_execution_failed");
    expect(first.providerCalled).toBe(true);
    expect(h.providerCalls).toHaveLength(1);

    // The reservation is still `reserved` and durably marked dispatched.
    const before = await reservationsFor(t, "exec_ambiguous");
    expect(before).toHaveLength(1);
    expect(before[0]!.status).toBe("reserved");
    expect(before[0]!.dispatchedAt).toBeDefined();

    // TTL elapses; the sweep turns the dispatched reservation into a hold.
    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: PAST_TTL_MS },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.heldCount).toBe(1);

    const held = await reservationsFor(t, "exec_ambiguous");
    expect(held[0]!.status).toBe("expired");
    expect(held[0]!.settlementHold).toBe(true);

    // A retry is denied because the held spend (7,500) + the new estimate
    // (7,500) exceeds the 10,000 limit. ZERO additional provider calls.
    vi.setSystemTime(PAST_TTL_MS);
    const retry = await executeGovernedProviderCall(
      providerRequest(attemptFor("exec_ambiguous", 1)),
      h.options,
    );
    expect(retry.ok).toBe(false);
    expect(retry.failureCode).toBe("budget_denied");
    expect(retry.providerCalled).toBe(false);
    expect(h.providerCalls).toHaveLength(1);
  });

  it("late usage settles exactly once (a replay is a duplicate)", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 1_000_000,
      action: "block",
    });

    const cost = convexCostHandoff({ t, seed: s });
    const h = gatewayHarness({
      cost,
      providerError: new Error("provider timeout (outcome unknown)"),
    });

    await executeGovernedProviderCall(
      providerRequest(attemptFor("exec_late", 0)),
      h.options,
    );

    // TTL elapses: the dispatched attempt becomes a pending-settlement hold.
    vi.setSystemTime(PAST_TTL_MS);
    await t.mutation(internal.cost.reservations.expireReservations, {
      now: PAST_TTL_MS,
    });
    const held = await reservationsFor(t, "exec_late");
    const reservationId = held[0]!._id;
    expect(held[0]!.settlementHold).toBe(true);

    // Late usage arrives from the provider and settles the reservation once.
    const settleInput: CostSettleInput = {
      contractVersion: COST_HANDOFF_CONTRACT_VERSION,
      reservationId,
      attemptKey: "exec_late_attempt_0",
      providerKey: PROVIDER_KEY,
      modelKey: MODEL_KEY,
      inputTokens: 1_000,
      outputTokens: 500,
      cachedInputTokens: 0,
      outcome: "succeeded",
      occurredAt: PAST_TTL_MS,
    };
    const first = await cost.settle(settleInput);
    expect(first.status).toBe("ingested");

    // Replaying the exact same settlement is a duplicate, not a second charge.
    const replay = await cost.settle(settleInput);
    expect(replay.status).toBe("duplicate");

    // Exactly one usage record exists and the reservation is consumed once.
    const usage = await usageRecordsForReservation(t, reservationId);
    expect(usage).toHaveLength(1);
    const settled = await reservationsFor(t, "exec_late");
    expect(settled[0]!.status).toBe("consumed");
    expect(settled[0]!.settlementHold).toBe(false);
    expect(settled[0]!.consumedMicros).toBe(7_500);
  });

  it("clearing an unresolved hold requires authorized, audited reconciliation", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      action: "block",
    });

    const cost = convexCostHandoff({ t, seed: s });
    const h = gatewayHarness({
      cost,
      providerError: new Error("provider timeout (outcome unknown)"),
    });
    await executeGovernedProviderCall(
      providerRequest(attemptFor("exec_hold", 0)),
      h.options,
    );

    vi.setSystemTime(PAST_TTL_MS);
    await t.mutation(internal.cost.reservations.expireReservations, {
      now: PAST_TTL_MS,
    });
    const rows = await reservationsFor(t, "exec_hold");
    const reservationId = rows[0]!._id;
    expect(rows[0]!.settlementHold).toBe(true);

    // 1. Missing `ai:cost:hold:clear` scope -> denied and audited.
    const noScope = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_clear_noscope",
          correlationId: "corr_clear_noscope",
          scopes: ["ai:usage:write"],
        }),
        reservationId,
        reason: "reconciled against provider invoice",
        approverKey: "approver_1",
      },
    );
    expect(noScope.status).toBe("denied");
    expect(noScope.reasonCode).toBe("missing_required_scope");

    // 2. Authorized but insufficient justification -> denied and audited.
    const shortReason = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_clear_short",
          correlationId: "corr_clear_short",
        }),
        reservationId,
        reason: "short",
        approverKey: "approver_1",
      },
    );
    expect(shortReason.status).toBe("denied");
    expect(shortReason.reasonCode).toBe("hold_clear_justification_required");

    // The hold is still in place after both denials.
    const stillHeld = await reservationsFor(t, "exec_hold");
    expect(stillHeld[0]!.settlementHold).toBe(true);

    // 3. Authorized, justified, with an approver -> cleared and audited.
    const cleared = await t.mutation(
      internal.cost.reservations.clearSettlementHold,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_clear_ok",
          correlationId: "corr_clear_ok",
        }),
        reservationId,
        reason: "reconciled against provider invoice (no charge)",
        approverKey: "approver_1",
      },
    );
    expect(cleared.status).toBe("cleared");

    const after = await reservationsFor(t, "exec_hold");
    expect(after[0]!.settlementHold).toBe(false);
    expect(after[0]!.holdClearedBy).toBeDefined();
    expect(after[0]!.holdClearedApprover).toBe("approver_1");

    // Both denials and the clear are audited.
    const deniedEvents = await auditEventsOfType(
      t,
      "cost.settlement_hold_denied",
    );
    expect(deniedEvents.length).toBeGreaterThanOrEqual(2);
    const clearedEvents = await auditEventsOfType(
      t,
      "cost.settlement_hold_cleared",
    );
    expect(clearedEvents).toHaveLength(1);
    expect(clearedEvents[0]!.reasonCode).toBe("settlement_hold_cleared");

    // Budget is freed: a retry now fits within the 10,000 limit.
    const retry = await cost.reserve({
      contractVersion: COST_HANDOFF_CONTRACT_VERSION,
      ...attemptFor("exec_hold", 1),
      providerKey: PROVIDER_KEY,
      modelKey: MODEL_KEY,
      occurredAt: PAST_TTL_MS,
    });
    expect(retry.status).toBe("reserved");
  });
});
