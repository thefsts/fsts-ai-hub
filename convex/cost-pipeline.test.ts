/**
 * FSTS AI Hub — Authenticated usage ingestion and durable cost enforcement tests.
 *
 * These tests drive the real internal Convex mutations through convex-test and
 * cover all eighteen required pipeline scenarios: successful ingestion,
 * idempotent duplicates, idempotency conflicts, cross-tenant/system rejection,
 * historical pricing reproduction, soft-limit warnings, hard-limit denial,
 * concurrent reservations, finalization, abandoned-reservation expiry/release,
 * agent self-budget protection, FSTS-vs-client attribution, PlayRaise
 * ownership, cached-token pricing, fail-closed missing price/budget, billing
 * mismatch anomalies, redaction/secret protection, and audit-event generation.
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

const NOW = 1_700_000_000_000;
const VERIFIED_AT = "2023-11-14T22:13:20.000Z";
const KEY_ID = "svc_fsts_prod_01";
const PLAYRAISE_KEY_ID = "svc_playraise_prod_01";
const AI_IDENTITY = "agent_support";
const AGENT_VERSION = "1.0.0";

/**
 * Static, well-formed ECDSA P-256 SPKI public keys (base64url) and their
 * SHA-256 fingerprints, used purely as seed material for the merged
 * `serviceIdentities` schema. The cost pipeline authenticates by `keyId` and
 * never verifies a signature, so no private key is required here.
 */
const FSTS_PUBLIC_KEY =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAE4i6IvJnoYkSEIONuRFGeXHcpjjW_QE8A-QzRsc0Hf74Q1pBsvNqiyp73sGvw8WMWtg8XxZdp-FtE2crfjfwJEQ";
const FSTS_PUBLIC_KEY_FINGERPRINT =
  "c0e5b286381d213a308719bff0c5037d5964d1701d21cfc3c76882bd07bde92f";
const PLAYRAISE_PUBLIC_KEY =
  "MFkwEwYHKoZIzj0CAQYIKoZIzj0DAQcDQgAER7xt8rJwJWHz-BnLPHWFXlg3dVwKm-XGrp58IqKIxcefIzkbNZvscFsIM3X1RwdaSoncZpGEp4E4j5BznaifrQ";
const PLAYRAISE_PUBLIC_KEY_FINGERPRINT =
  "edd45372cf851349f88a723071f781713557e7f99eab616f830a2d180cbfbdd0";

type TestConvex = ReturnType<typeof convexTest>;

interface Seed {
  orgFsts: Id<"organizations">;
  orgClient: Id<"organizations">;
  tenantFsts: Id<"tenants">;
  tenantPlayraise: Id<"tenants">;
  systemFsts: Id<"connectedSystems">;
  systemPlayraise: Id<"connectedSystems">;
  identityFsts: Id<"serviceIdentities">;
  identityPlayraise: Id<"serviceIdentities">;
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
    const orgClient = await ctx.db.insert("organizations", {
      externalKey: "org_playraise",
      name: "PlayRaise",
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
    const tenantPlayraise = await ctx.db.insert("tenants", {
      organizationId: orgClient,
      externalKey: "tenant_playraise",
      name: "PlayRaise Tenant",
      ownershipKind: "client_owned",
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
    const systemPlayraise = await ctx.db.insert("connectedSystems", {
      tenantId: tenantPlayraise,
      externalKey: "sys_playraise",
      displayName: "PlayRaise",
      ownershipKind: "client_owned",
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
    const identityPlayraise = await ctx.db.insert("serviceIdentities", {
      organizationId: orgClient,
      tenantId: tenantPlayraise,
      connectedSystemId: systemPlayraise,
      environment: "production",
      keyId: PLAYRAISE_KEY_ID,
      algorithm: "ecdsa-p256-sha256",
      publicKey: PLAYRAISE_PUBLIC_KEY,
      publicKeyFingerprint: PLAYRAISE_PUBLIC_KEY_FINGERPRINT,
      secretDigest: "b".repeat(64),
      scopes: ["ai:usage:write", "ai:cost:reconcile"],
      status: "active",
      version: 1,
      createdAt: NOW,
      updatedAt: NOW,
    });
    return {
      orgFsts,
      orgClient,
      tenantFsts,
      tenantPlayraise,
      systemFsts,
      systemPlayraise,
      identityFsts,
      identityPlayraise,
    };
  });
}

function authFor(
  s: Seed,
  options: {
    keyId?: string;
    tenantId?: Id<"tenants">;
    systemId?: Id<"connectedSystems">;
    organizationId?: Id<"organizations">;
    environment?: "development" | "staging" | "production";
    scopes?: string[];
    correlationId?: string;
    idempotencyKey?: string;
    requestDigest?: string;
    nonce?: string;
  } = {},
) {
  const usePlayraise = options.keyId === PLAYRAISE_KEY_ID;
  return {
    contractVersion: "v1",
    verification: {
      verifiedBy: "service_request_authenticator" as const,
      signatureVerified: true as const,
      keyId: options.keyId ?? KEY_ID,
      requestDigest: options.requestDigest ?? "c".repeat(64),
      nonce: options.nonce ?? "nonce_01JYFSTSAIHUB",
      verifiedAt: VERIFIED_AT,
    },
    organizationId:
      options.organizationId ?? (usePlayraise ? s.orgClient : s.orgFsts),
    tenantId:
      options.tenantId ?? (usePlayraise ? s.tenantPlayraise : s.tenantFsts),
    connectedSystemId:
      options.systemId ?? (usePlayraise ? s.systemPlayraise : s.systemFsts),
    environment: options.environment ?? ("production" as const),
    scopes: options.scopes ?? ["ai:usage:write", "ai:cost:reconcile"],
    correlationId: options.correlationId ?? "corr_01JYFSTSAIHUB",
    idempotencyKey: options.idempotencyKey ?? "idem_01JYFSTSAIHUB",
  };
}

/** Seed one price version: 2.5 USD/M input, 10 USD/M output. */
async function seedPrice(
  t: TestConvex,
  overrides: {
    providerKey?: string;
    modelKey?: string;
    input?: number;
    output?: number;
    cached?: number;
    effectiveAt?: number;
    expiresAt?: number;
  } = {},
) {
  const price: {
    providerKey: string;
    modelKey: string;
    currency: string;
    inputMicrosPerMillionTokens: number;
    outputMicrosPerMillionTokens: number;
    cachedInputMicrosPerMillionTokens?: number;
    effectiveAt: number;
    expiresAt?: number;
    source: string;
    verifiedAt: number;
  } = {
    providerKey: overrides.providerKey ?? "openai",
    modelKey: overrides.modelKey ?? "gpt-4o",
    currency: "USD",
    inputMicrosPerMillionTokens: overrides.input ?? 2_500_000,
    outputMicrosPerMillionTokens: overrides.output ?? 10_000_000,
    effectiveAt: overrides.effectiveAt ?? NOW - 60_000,
    source: "provider-pricing-page",
    verifiedAt: NOW - 60_000,
  };
  if (overrides.cached !== undefined) {
    price.cachedInputMicrosPerMillionTokens = overrides.cached;
  }
  if (overrides.expiresAt !== undefined) price.expiresAt = overrides.expiresAt;
  return await t.mutation(internal.cost.pricing.addPriceVersion, {
    actor: {
      actorType: "human",
      actorKey: "admin_1",
      correlationId: "corr_price_setup",
    },
    price,
  });
}

async function seedBudget(
  t: TestConvex,
  args: {
    tenantId: Id<"tenants">;
    connectedSystemId?: Id<"connectedSystems">;
    scopeKind: "tenant" | "system" | "agent" | "workflow";
    scopeKey: string;
    period?: "request" | "daily" | "weekly" | "monthly";
    limitMicros: number;
    warningThresholdBps?: number;
    action?: "warn" | "throttle" | "require_approval" | "block";
    currency?: string;
  },
) {
  const policy: {
    tenantId: Id<"tenants">;
    connectedSystemId?: Id<"connectedSystems">;
    scopeKind: "tenant" | "system" | "agent" | "workflow";
    scopeKey: string;
    period: "request" | "daily" | "weekly" | "monthly";
    currency: string;
    limitMicros: number;
    warningThresholdBps: number;
    action: "warn" | "throttle" | "require_approval" | "block";
  } = {
    tenantId: args.tenantId,
    scopeKind: args.scopeKind,
    scopeKey: args.scopeKey,
    period: args.period ?? "monthly",
    currency: args.currency ?? "USD",
    limitMicros: args.limitMicros,
    warningThresholdBps: args.warningThresholdBps ?? 8_000,
    action: args.action ?? "warn",
  };
  if (args.connectedSystemId !== undefined) {
    policy.connectedSystemId = args.connectedSystemId;
  }
  return await t.mutation(internal.cost.budgets.setBudgetPolicy, {
    actor: {
      actorType: "human",
      actorKey: "admin_1",
      correlationId: "corr_budget_setup",
    },
    policy,
  });
}

let attemptSequence = 0;

/**
 * Build a reservation request. Each call gets a fresh per-attempt identity so
 * every reservation covers exactly one provider dispatch attempt.
 */
function reservationRequest(overrides: Record<string, unknown> = {}) {
  attemptSequence += 1;
  const suffix = String(attemptSequence).padStart(4, "0");
  return {
    executionKey: `exec_${suffix}`,
    attemptKey: `attempt_${suffix}`,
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

/** Seed a tenant/system/price/budget ready for a reservation. */
async function ready(t: TestConvex, budgetLimitMicros = 5_000_000) {
  const s = await seed(t);
  await seedPrice(t);
  await seedBudget(t, {
    tenantId: s.tenantFsts,
    scopeKind: "tenant",
    scopeKey: "tenant_fsts",
    limitMicros: budgetLimitMicros,
  });
  return s;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("cost pipeline: usage ingestion", () => {
  it("1. ingests authenticated usage and persists estimated cost separately from reported usage", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);

    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );
    expect(reserved.status).toBe("reserved");
    expect(reserved.estimatedCostMicros).toBe(7_500);

    const ingested = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_usage_0001" }),
      usage: usagePayload(reserved.reservationId!, {
        providerReportedUsage: {
          prompt_tokens: 1_000,
          completion_tokens: 500,
          total_tokens: 1_500,
        },
      }),
    });
    expect(ingested.status).toBe("ingested");
    expect(ingested.estimatedCostMicros).toBe(7_500);

    const record = await t.query(internal.cost.usage.getUsageRecord, {
      usageRecordId: ingested.usageRecordId!,
    });
    expect(record).not.toBeNull();
    expect(record?.estimatedCostMicros).toBe(7_500);
    expect(record?.actualCostMicros).toBeUndefined();
    expect(record?.providerReportedUsage).toEqual({
      prompt_tokens: 1_000,
      completion_tokens: 500,
      total_tokens: 1_500,
    });
    expect(record?.priceVersionEffectiveAt).toBe(NOW - 60_000);
    expect(record?.environment).toBe("production");
    expect(record?.systemOwnership).toBe("fsts_owned");
  });

  it("2. treats a repeated identical ingestion as an idempotent duplicate with no double charge", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );

    const first = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_dup_0001" }),
      usage: usagePayload(reserved.reservationId!),
    });
    const second = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_dup_0001" }),
      usage: usagePayload(reserved.reservationId!),
    });

    expect(first.status).toBe("ingested");
    expect(second.status).toBe("duplicate");
    expect(second.usageRecordId).toBe(first.usageRecordId);

    const usageRows = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);
  });

  it("3. rejects the same idempotency key with a different payload as a conflict", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );

    const first = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_conflict_0001" }),
      usage: usagePayload(reserved.reservationId!),
    });
    const conflicting = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_conflict_0001" }),
      usage: usagePayload(reserved.reservationId!, { outputTokens: 9_999 }),
    });

    expect(first.status).toBe("ingested");
    expect(conflicting.status).toBe("conflict");
    expect(conflicting.reasonCode).toBe("idempotency_key_conflict");

    const events = await t.run((ctx) =>
      ctx.db
        .query("auditEvents")
        .withIndex("by_correlation_id", (q) =>
          q.eq("correlationId", "corr_01JYFSTSAIHUB"),
        )
        .collect(),
    );
    expect(events.some((e) => e.eventType === "cost.ingestion_conflict")).toBe(
      true,
    );
  });

  it("4. rejects cross-tenant and cross-system usage contexts", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);
    await seedBudget(t, {
      tenantId: s.tenantPlayraise,
      scopeKind: "tenant",
      scopeKey: "tenant_playraise",
      limitMicros: 5_000_000,
    });

    // A PlayRaise key presenting the FSTS tenant/system is rejected.
    const mismatched = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: authFor(s, {
          keyId: PLAYRAISE_KEY_ID,
          tenantId: s.tenantFsts,
          systemId: s.systemFsts,
          organizationId: s.orgFsts,
          correlationId: "corr_cross_tenant",
        }),
        request: reservationRequest(),
      },
    );
    expect(mismatched.status).toBe("denied");
    expect(mismatched.reasonCode).toBe("connected_system_mismatch");

    // An unknown key is rejected.
    const unknown = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s, {
        keyId: "svc_unknown_99",
        correlationId: "corr_unknown_key",
      }),
      request: reservationRequest(),
    });
    expect(unknown.status).toBe("denied");
    expect(unknown.reasonCode).toBe("unknown_service_identity");

    // A missing scope is rejected.
    const noScope = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s, {
        scopes: ["ai:cost:reconcile"],
        correlationId: "corr_no_scope",
      }),
      request: reservationRequest(),
    });
    expect(noScope.status).toBe("denied");
    expect(noScope.reasonCode).toBe("missing_required_scope");

    // A usage context cannot finalize a reservation belonging to another system.
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );
    const crossSystem = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, {
        keyId: PLAYRAISE_KEY_ID,
        idempotencyKey: "idem_cross_system_0001",
        correlationId: "corr_cross_system",
      }),
      usage: usagePayload(reserved.reservationId!),
    });
    expect(crossSystem.status).toBe("denied");
    expect(crossSystem.reasonCode).toBe("reservation_not_found");
  });

  it("5. reproduces historical pricing after a provider price change", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);

    // Reserve at the original price.
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );
    expect(reserved.estimatedCostMicros).toBe(7_500);

    // Provider raises prices with a later effectiveAt.
    const later = await t.mutation(internal.cost.pricing.addPriceVersion, {
      actor: {
        actorType: "human",
        actorKey: "admin_1",
        correlationId: "corr_price_change",
      },
      price: {
        providerKey: "openai",
        modelKey: "gpt-4o",
        currency: "USD",
        inputMicrosPerMillionTokens: 5_000_000,
        outputMicrosPerMillionTokens: 20_000_000,
        effectiveAt: NOW + 1_000,
        source: "provider-pricing-page",
        verifiedAt: NOW + 1_000,
      },
    });
    expect(later.status).toBe("created");

    // Finalization must use the preserved original price, not the new one.
    const ingested = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_historical_0001" }),
      usage: usagePayload(reserved.reservationId!),
    });
    expect(ingested.status).toBe("ingested");
    expect(ingested.estimatedCostMicros).toBe(7_500);

    const record = await t.query(internal.cost.usage.getUsageRecord, {
      usageRecordId: ingested.usageRecordId!,
    });
    expect(record?.priceVersionId).toBe(reserved.priceVersionId);
    expect(record?.priceVersionEffectiveAt).toBe(NOW - 60_000);
  });

  it("14. prices cached input tokens at the cached rate", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t, { cached: 250_000 });
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      limitMicros: 5_000_000,
    });

    // 1,000 input of which 800 cached, plus 500 output:
    // 200*2.5 + 800*0.25 + 500*10 = 500 + 200 + 5000 = 5,700 micros.
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: authFor(s),
        request: reservationRequest({
          inputTokens: 1_000,
          cachedInputTokens: 800,
          outputTokens: 500,
        }),
      },
    );
    expect(reserved.status).toBe("reserved");
    expect(reserved.estimatedCostMicros).toBe(5_700);

    const ingested = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_cached_0001" }),
      usage: usagePayload(reserved.reservationId!, {
        inputTokens: 1_000,
        cachedInputTokens: 800,
        outputTokens: 500,
      }),
    });
    expect(ingested.status).toBe("ingested");
    expect(ingested.estimatedCostMicros).toBe(5_700);
  });
});

describe("cost pipeline: budgets", () => {
  it("6. emits a soft-limit warning and records a threshold anomaly", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    // Hard limit 18,000; soft at 80% = 14,400. A 7,500 reservation is below
    // soft; a second one (15,000 cumulative) crosses soft but stays under hard.
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      limitMicros: 18_000,
      warningThresholdBps: 8_000,
    });

    const first = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s),
      request: reservationRequest(),
    });
    expect(first.status).toBe("reserved");
    expect(first.softLimitWarning).toBe(false);

    const second = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s, { idempotencyKey: "idem_soft_0002" }),
      request: reservationRequest(),
    });
    expect(second.status).toBe("reserved");
    expect(second.softLimitWarning).toBe(true);

    const anomalies = await t.query(internal.cost.anomalies.listAnomalies, {
      tenantId: s.tenantFsts,
    });
    expect(
      anomalies.some(
        (a) =>
          a.type === "budget_threshold_reached" && a.source === "cost_guard",
      ),
    ).toBe(true);
  });

  it("7. denies a request that would exceed the hard budget", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
      warningThresholdBps: 8_000,
      action: "block",
    });

    const first = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s),
      request: reservationRequest(),
    });
    expect(first.status).toBe("reserved");

    const second = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s, { idempotencyKey: "idem_hard_0002" }),
      request: reservationRequest(),
    });
    expect(second.status).toBe("denied");
    expect(second.reasonCode).toBe("hard_budget_limit_reached");

    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(1);
  });

  it("8. concurrent reservations cannot both commit past a hard budget", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    // Hard limit allows exactly one 7,500 reservation (10,000 limit).
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
    });

    const [a, b] = await Promise.all([
      t.mutation(internal.cost.reservations.reserveBudget, {
        auth: authFor(s, { idempotencyKey: "idem_race_0001" }),
        request: reservationRequest(),
      }),
      t.mutation(internal.cost.reservations.reserveBudget, {
        auth: authFor(s, { idempotencyKey: "idem_race_0002" }),
        request: reservationRequest(),
      }),
    ]);

    const statuses = [a.status, b.status].sort();
    expect(statuses).toEqual(["denied", "reserved"]);

    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(1);
  });

  it("9. finalization consumes the reservation and updates spend", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);

    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );
    const ingested = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_finalize_0001" }),
      usage: usagePayload(reserved.reservationId!),
    });
    expect(ingested.status).toBe("ingested");

    const reservation = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: reserved.reservationId! },
    );
    expect(reservation?.status).toBe("consumed");
    expect(reservation?.consumedMicros).toBe(7_500);
    expect(reservation?.usageRecordId).toBe(ingested.usageRecordId);
    expect(reservation?.finalizedAt).toBe(NOW);

    const status = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: NOW,
    });
    expect(status?.spentMicros).toBe(7_500);
  });

  it("10. releases abandoned reservations and holds time-expired dispatched ones as pending settlement", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      limitMicros: 10_000,
    });

    // Explicit release: the provider confirmed no charge, so budget is freed.
    const toRelease = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: authFor(s, { idempotencyKey: "idem_release_0001" }),
        request: reservationRequest(),
      },
    );
    const released = await t.mutation(
      internal.cost.reservations.releaseReservation,
      {
        auth: authFor(s, { idempotencyKey: "idem_release_0002" }),
        reservationId: toRelease.reservationId!,
        reason: "execution_cancelled",
      },
    );
    expect(released.status).toBe("released");

    const afterRelease = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: NOW,
    });
    expect(afterRelease?.spentMicros).toBe(0);

    // Expiry path: reserve with a short TTL, mark the attempt dispatched (the
    // provider may have been called), then advance past the TTL. The
    // dispatched reservation keeps holding its reserved micros even before the
    // sweep runs.
    const toExpire = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: authFor(s, { idempotencyKey: "idem_expire_0001" }),
        request: reservationRequest({ reservationTtlMs: 60_000 }),
      },
    );
    expect(toExpire.status).toBe("reserved");
    const marked = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      {
        auth: authFor(s, { idempotencyKey: "idem_expire_0002" }),
        reservationId: toExpire.reservationId!,
      },
    );
    expect(marked.status).toBe("dispatched");

    vi.setSystemTime(NOW + 61_000);
    const preSweep = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: NOW + 61_000,
    });
    expect(preSweep?.spentMicros).toBe(7_500);

    // A new request that would exceed the remaining budget is denied while the
    // hold is unresolved.
    const blocked = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s, { idempotencyKey: "idem_blocked_0001" }),
      request: reservationRequest({ reservationTtlMs: 60_000 }),
    });
    expect(blocked.status).toBe("denied");
    expect(blocked.reasonCode).toBe("hard_budget_limit_reached");

    const swept = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: NOW + 61_000 },
    );
    expect(swept.expiredCount).toBe(1);
    expect(swept.expiredReservationIds).toContain(toExpire.reservationId);

    const expiredRow = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: toExpire.reservationId! },
    );
    expect(expiredRow?.status).toBe("expired");
    expect(expiredRow?.releasedMicros).toBe(7_500);
    expect(expiredRow?.settlementHold).toBe(true);

    // The swept hold still counts against the budget.
    const held = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: NOW + 61_000,
    });
    expect(held?.spentMicros).toBe(7_500);
  });

  it("11. an AI agent can never modify its own budget or provider pricing", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);

    const agentBudget = await t.mutation(
      internal.cost.budgets.setBudgetPolicy,
      {
        actor: {
          actorType: "ai_agent",
          actorKey: AI_IDENTITY,
          correlationId: "corr_agent_budget",
        },
        policy: {
          tenantId: s.tenantFsts,
          scopeKind: "agent",
          scopeKey: AI_IDENTITY,
          period: "monthly",
          currency: "USD",
          limitMicros: 999_999_999,
          warningThresholdBps: 9_000,
          action: "warn",
        },
      },
    );
    expect(agentBudget.status).toBe("denied");
    expect(agentBudget.reasonCode).toBe("agent_cannot_modify_budget");

    const agentPrice = await t.mutation(internal.cost.pricing.addPriceVersion, {
      actor: {
        actorType: "ai_agent",
        actorKey: AI_IDENTITY,
        correlationId: "corr_agent_price",
      },
      price: {
        providerKey: "openai",
        modelKey: "gpt-4o",
        currency: "USD",
        inputMicrosPerMillionTokens: 0,
        outputMicrosPerMillionTokens: 0,
        effectiveAt: NOW + 5_000,
        source: "agent-supplied",
        verifiedAt: NOW + 5_000,
      },
    });
    expect(agentPrice.status).toBe("denied");
    expect(agentPrice.reasonCode).toBe("agent_cannot_modify_pricing");

    // A service actor also cannot raise the budget of its own agent scope.
    const selfBudget = await t.mutation(internal.cost.budgets.setBudgetPolicy, {
      actor: {
        actorType: "service",
        actorKey: AI_IDENTITY,
        correlationId: "corr_self_budget",
      },
      policy: {
        tenantId: s.tenantFsts,
        scopeKind: "agent",
        scopeKey: AI_IDENTITY,
        period: "monthly",
        currency: "USD",
        limitMicros: 999_999_999,
        warningThresholdBps: 9_000,
        action: "warn",
      },
    });
    expect(selfBudget.status).toBe("denied");
    expect(selfBudget.reasonCode).toBe("self_budget_modification_denied");

    // The original tenant budget is unchanged.
    const status = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: NOW,
    });
    expect(status?.limitMicros).toBe(5_000_000);
  });

  it("15. fails closed when pricing or a budget policy is missing", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);

    // No budget policy at all.
    const noBudget = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );
    expect(noBudget.status).toBe("denied");
    expect(noBudget.reasonCode).toBe("budget_policy_missing");

    // Budget exists but no price for the model.
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      limitMicros: 5_000_000,
    });
    const noPrice = await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s, { idempotencyKey: "idem_noprice_0001" }),
      request: reservationRequest({ modelKey: "unknown-model" }),
    });
    expect(noPrice.status).toBe("denied");
    expect(noPrice.reasonCode).toBe("price_version_missing");

    // Currency mismatch fails closed.
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "agent",
      scopeKey: AI_IDENTITY,
      limitMicros: 5_000_000,
      currency: "EUR",
    });
    const currencyMismatch = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: authFor(s, { idempotencyKey: "idem_currency_0001" }),
        request: reservationRequest(),
      },
    );
    expect(currencyMismatch.status).toBe("denied");
    expect(currencyMismatch.reasonCode).toBe("budget_currency_mismatch");
  });
});

describe("cost pipeline: anomalies, attribution, redaction, audit", () => {
  it("16. records a billing mismatch anomaly when reported cost diverges from the estimate", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );

    // Report 9,000 micros against a 7,500 estimate (~20% variance).
    const ingested = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_mismatch_0001" }),
      usage: usagePayload(reserved.reservationId!, {
        reportedCostMicros: 9_000,
      }),
    });
    expect(ingested.status).toBe("ingested");
    expect(ingested.actualCostMicros).toBe(9_000);
    expect(ingested.anomalyCount).toBe(1);

    const anomalies = await t.query(internal.cost.anomalies.listAnomalies, {
      tenantId: s.tenantFsts,
    });
    const mismatch = anomalies.find(
      (a) => a.type === "provider_billing_mismatch",
    );
    expect(mismatch).toBeDefined();
    expect(mismatch?.observedValue).toBe(9_000);
    expect(mismatch?.expectedValue).toBe(7_500);
    expect(mismatch?.source).toBe("usage_ingestion");

    // Reconciliation records reject live billing-provider sources.
    const live = await t.mutation(
      internal.cost.anomalies.recordReconciliation,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_reconcile_live",
          correlationId: "corr_reconcile_live",
        }),
        reconciliation: {
          providerKey: "openai",
          periodStart: NOW - 86_400_000,
          periodEnd: NOW + 86_400_000,
          currency: "USD",
          reportedCostMicros: 9_000,
          source: "live_billing_provider",
        },
      },
    );
    expect(live.status).toBe("denied");
    expect(live.reasonCode).toBe("live_billing_reconciliation_not_supported");

    // An explicit non-live report is recorded and flagged.
    const recorded = await t.mutation(
      internal.cost.anomalies.recordReconciliation,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_reconcile_manual",
          correlationId: "corr_reconcile_manual",
        }),
        reconciliation: {
          providerKey: "openai",
          periodStart: NOW - 86_400_000,
          periodEnd: NOW + 86_400_000,
          currency: "USD",
          reportedCostMicros: 9_000,
          source: "manual_report",
        },
      },
    );
    expect(recorded.status).toBe("recorded");
    expect(recorded.estimatedCostMicros).toBe(7_500);
    expect(recorded.mismatchDetected).toBe(true);
    expect(recorded.usageRecordCount).toBe(1);
  });

  it("17. redacts prompts, secrets, and credentials before persistence", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);
    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );

    const ingested = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_redact_0001" }),
      usage: usagePayload(reserved.reservationId!, {
        providerReportedUsage: {
          prompt: "Tell me a secret about the user",
          response: "Here is the full model response",
          api_key: "sk-live-abcdefghijklmnopqrstuvwxyz",
          authorization:
            "Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0In0.abcdefghijklmnop",
          note: "leaked key sk-ant-abcdefghijklmnopqrstuvwxyz012345",
          total_tokens: 1_500,
        },
      }),
    });
    expect(ingested.status).toBe("ingested");

    const record = await t.query(internal.cost.usage.getUsageRecord, {
      usageRecordId: ingested.usageRecordId!,
    });
    const reported = record?.providerReportedUsage ?? {};
    expect(reported.prompt).toBe("[REDACTED]");
    expect(reported.response).toBe("[REDACTED]");
    expect(reported.api_key).toBe("[REDACTED]");
    expect(reported.authorization).toBe("[REDACTED]");
    expect(String(reported.note)).not.toContain("sk-ant-");
    expect(reported.total_tokens).toBe(1_500);

    // No stored value anywhere in the usage row contains the raw secrets.
    const serialized = JSON.stringify(record);
    expect(serialized).not.toContain("sk-live-");
    expect(serialized).not.toContain("sk-ant-");
    expect(serialized).not.toContain("Tell me a secret");
    expect(serialized).not.toContain("Here is the full model response");

    // Audit metadata is redacted too.
    const events = await t.run((ctx) => ctx.db.query("auditEvents").collect());
    expect(JSON.stringify(events)).not.toContain("sk-live-");
  });

  it("18. generates auditable events for reservation, ingestion, duplicate, and denial", async () => {
    const t = convexTest(schema, modules);
    const s = await ready(t);

    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );
    const ingested = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_audit_0001" }),
      usage: usagePayload(reserved.reservationId!),
    });
    await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_audit_0001" }),
      usage: usagePayload(reserved.reservationId!),
    });
    await t.mutation(internal.cost.reservations.reserveBudget, {
      auth: authFor(s, {
        keyId: "svc_unknown_99",
        correlationId: "corr_audit_denied",
      }),
      request: reservationRequest(),
    });

    const events = await t.run((ctx) => ctx.db.query("auditEvents").collect());
    const types = new Set(events.map((e) => e.eventType));
    expect(types.has("cost.reservation_created")).toBe(true);
    expect(types.has("cost.reservation_finalized")).toBe(true);
    expect(types.has("cost.usage_ingested")).toBe(true);
    expect(types.has("cost.usage_duplicate")).toBe(true);
    expect(types.has("cost.authorization_denied")).toBe(true);

    const denied = events.find(
      (e) => e.eventType === "cost.authorization_denied",
    );
    expect(denied?.outcome).toBe("denied");
    expect(denied?.reasonCode).toBe("unknown_service_identity");

    const ingestedEvent = events.find(
      (e) => e.eventType === "cost.usage_ingested",
    );
    expect(ingestedEvent?.metadata?.usageRecordId).toBe(
      "usageRecordId" in ingested ? ingested.usageRecordId : undefined,
    );
  });

  it("12/13. attributes costs separately for FSTS-owned and PlayRaise client-owned systems", async () => {
    const t = convexTest(schema, modules);
    const s = await seed(t);
    await seedPrice(t);
    await seedBudget(t, {
      tenantId: s.tenantFsts,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      limitMicros: 5_000_000,
    });
    await seedBudget(t, {
      tenantId: s.tenantPlayraise,
      scopeKind: "tenant",
      scopeKey: "tenant_playraise",
      limitMicros: 5_000_000,
    });

    // FSTS-owned usage.
    const fstsReservation = await t.mutation(
      internal.cost.reservations.reserveBudget,
      { auth: authFor(s), request: reservationRequest() },
    );
    await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, { idempotencyKey: "idem_attr_fsts_0001" }),
      usage: usagePayload(fstsReservation.reservationId!),
    });

    // PlayRaise client-owned usage.
    const prReservation = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: authFor(s, {
          keyId: PLAYRAISE_KEY_ID,
          idempotencyKey: "idem_attr_pr_0001",
        }),
        request: reservationRequest({
          inputTokens: 2_000,
          outputTokens: 1_000,
        }),
      },
    );
    await t.mutation(internal.cost.usage.ingestUsage, {
      auth: authFor(s, {
        keyId: PLAYRAISE_KEY_ID,
        idempotencyKey: "idem_attr_pr_0002",
      }),
      usage: usagePayload(prReservation.reservationId!, {
        inputTokens: 2_000,
        outputTokens: 1_000,
      }),
    });

    const fstsAttribution = await t.query(
      internal.cost.attribution.getCostAttribution,
      {
        auth: authFor(s, {
          idempotencyKey: "idem_attr_query_fsts",
          correlationId: "corr_attr_query_fsts",
        }),
        periodStart: NOW - 86_400_000,
        periodEnd: NOW + 86_400_000,
      },
    );
    expect(fstsAttribution.status).toBe("ok");
    expect(fstsAttribution.systemOwnership).toBe("fsts_owned");
    expect(fstsAttribution.recordCount).toBe(1);
    expect(fstsAttribution.estimatedCostMicros).toBe(7_500);
    expect(fstsAttribution.ownershipSeparated).toBe(true);
    expect(
      fstsAttribution.buckets?.some((b) => b.dimension === "fsts_system"),
    ).toBe(true);
    expect(
      fstsAttribution.buckets?.some((b) => b.dimension === "client_system"),
    ).toBe(false);

    const prAttribution = await t.query(
      internal.cost.attribution.getCostAttribution,
      {
        auth: authFor(s, {
          keyId: PLAYRAISE_KEY_ID,
          idempotencyKey: "idem_attr_query_pr",
          correlationId: "corr_attr_query_pr",
        }),
        periodStart: NOW - 86_400_000,
        periodEnd: NOW + 86_400_000,
      },
    );
    expect(prAttribution.status).toBe("ok");
    expect(prAttribution.systemOwnership).toBe("client_owned");
    expect(prAttribution.recordCount).toBe(1);
    // 2,000 input * 2.5 + 1,000 output * 10 = 5,000 + 10,000 = 15,000 micros.
    expect(prAttribution.estimatedCostMicros).toBe(15_000);
    expect(prAttribution.ownershipSeparated).toBe(true);
    expect(
      prAttribution.buckets?.some(
        (b) =>
          b.dimension === "client_system" &&
          b.systemOwnership === "client_owned",
      ),
    ).toBe(true);
    expect(
      prAttribution.buckets?.some((b) => b.dimension === "fsts_system"),
    ).toBe(false);

    // PlayRaise remains classified client_owned in persisted state.
    const system = await t.run((ctx) => ctx.db.get(s.systemPlayraise));
    expect(system?.ownershipKind).toBe("client_owned");
    expect(system?.displayName).toBe("PlayRaise");

    // FSTS attribution never includes PlayRaise's spend.
    expect(fstsAttribution.estimatedCostMicros).not.toBe(22_500);
  });
});
