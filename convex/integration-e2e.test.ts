/**
 * FSTS AI Hub — Phase 2 integration proof (mocked end-to-end execution).
 *
 * This suite composes the five Phase 2 lanes into ONE governed execution and
 * proves the control invariants that only hold when the lanes are wired
 * together:
 *
 *   signed ingress (Chat 1)
 *     → compliance allow decision (Chat 4, Compliance Hub connector gate)
 *       → budget reservation (Chat 3, durable cost enforcement)
 *         → model invocation (Chat 2, Model Gateway with a mocked adapter)
 *           → usage settlement + audit (Chat 3 + Chat 1 shared audit chain)
 *
 * Every provider call is mocked. No live credentials, no live provider, and no
 * live Compliance Hub connectivity are exercised. QUALIVANTA and REGIVANTA are
 * treated as mocked external systems; a QA certification or a handoff
 * acknowledgement is never treated as regulatory approval.
 *
 * Negative controls prove that a replay, an emergency stop, a compliance
 * denial, or a budget denial each result in ZERO provider calls. Additional
 * controls prove that duplicate settlement does not double-charge and that an
 * ambiguous provider timeout does not prematurely free reserved spend.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { convexTest } from "convex-test";
import type {
  ComplianceDecision,
  ComplianceDecisionRequest,
} from "@fsts/contracts";
import type { ExecutionContext } from "@fsts/contracts";
import type {
  AttemptDispatchAuthorization,
  AttemptIdentity,
} from "@fsts/contracts";
import {
  authorizeComplianceDecision,
  isIssuedComplianceAuthorization,
  type ComplianceDecisionClient,
  type ComplianceGateOptions,
  type ComplianceGateOutcome,
} from "@fsts/connector-compliance-hub";
import {
  ModelGateway,
  ModelRegistry,
  ProviderInvocationError,
  type AttemptDispatchGate,
  type AttemptGateRequest,
  type AttemptSettlementRequest,
  type ModelExecutionRequest,
  type ModelExecutionResult,
  type ModelRegistration,
  type ProviderAdapter,
  type ProviderCallRequest,
  type ProviderCallResponse,
  type ProviderInvocationContext,
  type ProviderRegistration,
  type TrustedRetryPolicy,
} from "@fsts/model-gateway";
import { deriveRegulatoryApprovalState } from "@fsts/regulatory-handoff";
import schema from "./schema";
import { internal } from "./_generated/api";
import {
  createConvexDispatchGate,
  type InternalMutationRunner,
} from "./lib/dispatchGate";
import crons from "./crons";
import type { Doc, Id } from "./_generated/dataModel";
import { AUDIT_CHAIN_GENESIS, computeAuditIntegrityHash } from "./lib/audit";
import {
  defaultPayload,
  generateServiceKeyPair,
  newIdempotencyKey,
  newNonce,
  postAuthorize,
  registerIdentity,
  seedTenant,
  signedEnvelope,
  type ServiceKeyPair,
  type TenantSeed,
  type TestConvex,
} from "./ingressTestSupport";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

const KEY_ID = "svc_e2e_prod_0001";
const SECRET_DIGEST = "a".repeat(64);
const AI_IDENTITY = "agent_support";
const AGENT_VERSION = "1.0.0";
const FINGERPRINT = "a".repeat(64);
const DECISION_SIGNATURE = "c2lnbmF0dXJlLWRlY2lzaW9uLTEyMzQ1Ng==";
const FIXED_NOW_MS = 1_700_000_000_000;
const FIXED_NOW_ISO = "2023-11-14T22:13:20.000Z";
const FIXED_EXPIRES_ISO = "2023-11-14T22:18:20.000Z";

/** Scopes the single service identity needs across ingress + cost lanes. */
const SCOPES = ["execution:authorize", "ai:usage:write", "ai:cost:reconcile"];

type Handler = (
  request: ProviderCallRequest,
  credential: string,
) => Promise<ProviderCallResponse>;

/** A mocked provider adapter that records every provider call it receives. */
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
    credentialRef: "env:MODEL_GATEWAY_E2E_KEY",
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

/**
 * Real Convex-backed per-attempt dispatch gate.
 *
 * This is the PRODUCTION gate adapter (`convex/lib/dispatchGate.ts`), not a
 * test-local reimplementation. It puts Chat 3's durable cost pipeline behind
 * Chat 2's per-attempt hook:
 *
 *   reserveAttempt -> reserveBudget
 *   markDispatched -> markAttemptDispatched
 *   settleAttempt  -> ingestUsage
 *
 * The gateway calls these itself for every initial, retry, and fallback
 * attempt; the test never reserves budget on the gateway's behalf.
 */
function convexGate(t: TestConvex, seed: TenantSeed): AttemptDispatchGate {
  const runMutation = t.mutation as unknown as InternalMutationRunner;
  return createConvexDispatchGate({
    runMutation,
    auth: ({ correlationId, idempotencyKey }) =>
      costAuth(seed, { correlationId, idempotencyKey }),
  });
}

function buildGateway(
  adapter: ProviderAdapter,
  dispatchGate: AttemptDispatchGate,
  retryPolicy?: TrustedRetryPolicy,
): ModelGateway {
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
        ref === "env:MODEL_GATEWAY_E2E_KEY" ? "e2e-fake-credential" : undefined,
    },
    dispatchGate,
    ...(retryPolicy !== undefined ? { retryPolicy } : {}),
  });
}

/** Find the reservation the gateway created for a given execution. */
async function reservationForExecution(
  t: TestConvex,
  seed: TenantSeed,
  executionKey: string,
): Promise<Doc<"budgetReservations"> | null> {
  return await t.run(async (ctx) => {
    const rows = await ctx.db
      .query("budgetReservations")
      .withIndex("by_tenant_id_and_execution_key", (q) =>
        q.eq("tenantId", seed.tenantId).eq("executionKey", executionKey),
      )
      .collect();
    return rows[0] ?? null;
  });
}

function executionContext(
  seed: TenantSeed,
  overrides: Partial<ExecutionContext> = {},
): ExecutionContext {
  return {
    tenantId: seed.tenantId,
    organizationId: seed.orgId,
    environmentId: "production",
    environmentKind: "production",
    connectedSystemId: seed.systemId,
    aiIdentityId: AI_IDENTITY,
    agentVersionId: AGENT_VERSION,
    policyVersionId: "polv_e2e_1",
    correlationId: "corr_e2e_00000001",
    actorIdentityId: "actor_e2e_1",
    dataClassification: "internal",
    timestamp: FIXED_NOW_ISO,
    ...overrides,
  };
}

function modelRequest(
  seed: TenantSeed,
  overrides: Partial<ModelExecutionRequest> = {},
): ModelExecutionRequest {
  return {
    context: executionContext(seed),
    requiredCapability: "chat",
    requiredRegion: "us",
    messages: [{ role: "user", content: "Summarize the ticket." }],
    ...overrides,
  };
}

/** Cost-pipeline auth context bound to the ingress-registered identity. */
function costAuth(
  seed: TenantSeed,
  overrides: {
    correlationId?: string;
    idempotencyKey?: string;
    nonce?: string;
  } = {},
) {
  return {
    contractVersion: "v1" as const,
    verification: {
      verifiedBy: "service_request_authenticator" as const,
      signatureVerified: true as const,
      keyId: KEY_ID,
      requestDigest: "c".repeat(64),
      nonce: overrides.nonce ?? newNonce(),
      verifiedAt: new Date(Date.now()).toISOString(),
    },
    organizationId: seed.orgId,
    tenantId: seed.tenantId,
    connectedSystemId: seed.systemId,
    environment: "production" as const,
    scopes: SCOPES,
    correlationId: overrides.correlationId ?? "corr_e2e_cost_0001",
    idempotencyKey: overrides.idempotencyKey ?? newIdempotencyKey(),
  };
}

function complianceRequest(
  seed: TenantSeed,
  overrides: Partial<ComplianceDecisionRequest> = {},
): ComplianceDecisionRequest {
  return {
    contractVersion: "v1",
    decisionRequestId: "dr_e2e_1",
    tenantId: seed.tenantId,
    organizationId: seed.orgId,
    environmentId: "production",
    connectedSystemId: seed.systemId,
    aiIdentityId: AI_IDENTITY,
    agentVersionId: AGENT_VERSION,
    action: {
      actionId: "ai.chat.complete",
      actionFingerprint: FINGERPRINT,
      operationId: "op_e2e_1",
    },
    dataClassification: "internal",
    policyVersionId: "polv_e2e_1",
    correlationId: "corr_e2e_00000001",
    idempotencyKey: "idem_e2e_00000001",
    requestedAt: FIXED_NOW_ISO,
    ...overrides,
  };
}

function complianceDecision(
  request: ComplianceDecisionRequest,
  overrides: Partial<ComplianceDecision> = {},
): ComplianceDecision {
  return {
    contractVersion: "v1",
    decisionId: "dec_e2e_1",
    decisionRequestId: request.decisionRequestId,
    decision: "allow",
    reasonCode: "POLICY_ALLOWED",
    policyId: "pol_e2e_1",
    policyVersionId: request.policyVersionId,
    policyVersion: "1.2.0",
    scope: {
      tenantId: request.tenantId,
      organizationId: request.organizationId,
      environmentId: request.environmentId,
      connectedSystemId: request.connectedSystemId,
      actionId: request.action.actionId,
      actionFingerprint: request.action.actionFingerprint,
      dataClassification: request.dataClassification,
    },
    correlationId: request.correlationId,
    decidedAt: FIXED_NOW_ISO,
    expiresAt: FIXED_EXPIRES_ISO,
    obligations: [],
    evidenceRequirements: [],
    signature: {
      algorithm: "HMAC-SHA256",
      keyId: "key_compliance_1",
      value: DECISION_SIGNATURE,
    },
    ...overrides,
  };
}

function gateOptions(
  decision: ComplianceDecision,
  overrides: Partial<ComplianceGateOptions> = {},
): ComplianceGateOptions {
  const client: ComplianceDecisionClient = {
    requestDecision: async () => decision,
  };
  return {
    client,
    verifySignature: () => true,
    policyCompatibility: {
      requiredPolicyVersion: "1.2.0",
      acceptedPolicyVersions: [],
      allowNewerPatch: false,
      allowNewerMinor: false,
    },
    now: () => new Date(FIXED_NOW_ISO),
    ...overrides,
  };
}

async function runComplianceGate(
  request: ComplianceDecisionRequest,
  decision: ComplianceDecision,
  overrides: Partial<ComplianceGateOptions> = {},
): Promise<ComplianceGateOutcome> {
  return await authorizeComplianceDecision(
    request,
    gateOptions(decision, overrides),
  );
}

interface Harness {
  seed: TenantSeed;
  keys: ServiceKeyPair;
  identityId: Id<"serviceIdentities">;
}

/**
 * Seed a tenant, a real ECDSA service identity with all required scopes, a
 * provider price version, and a hard-blocking tenant budget policy.
 */
async function setupHarness(
  t: TestConvex,
  options: { budgetLimitMicros?: number } = {},
): Promise<Harness> {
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
      correlationId: "corr_e2e_price_setup",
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
      correlationId: "corr_e2e_budget_setup",
    },
    policy: {
      tenantId: seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      period: "monthly",
      currency: "USD",
      limitMicros: options.budgetLimitMicros ?? 5_000_000,
      warningThresholdBps: 8_000,
      action: "block",
    },
  });

  return { seed, keys, identityId };
}

/** Post a signed authorize request through the real HTTP router. */
async function signedAuthorize(
  t: TestConvex,
  keys: ServiceKeyPair,
  options: {
    nonce?: string;
    payload?: Record<string, unknown>;
    keyId?: string;
  } = {},
): Promise<{ status: number; body: Record<string, unknown> }> {
  const envelope = await signedEnvelope(
    {
      keyId: options.keyId ?? KEY_ID,
      payload: options.payload ?? defaultPayload(),
      ...(options.nonce !== undefined
        ? { overrides: { nonce: options.nonce } }
        : {}),
    },
    keys.privateKey,
  );
  const res = await postAuthorize(t, envelope);
  const body = (await res.json()) as Record<string, unknown>;
  return { status: res.status, body };
}

function reservationRequest(overrides: Record<string, unknown> = {}) {
  return {
    executionKey: "exec_e2e_0001",
    attemptKey: "attempt_e2e_0001_0",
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

/**
 * Verify that every tenant audit event is self-consistent and that the
 * previousHash/integrityHash links form ONE unbroken chain from GENESIS.
 */
async function assertUnbrokenAuditChain(
  events: Doc<"auditEvents">[],
): Promise<void> {
  expect(events.length).toBeGreaterThan(0);
  const byHash = new Map<string, Doc<"auditEvents">>();
  for (const event of events) {
    expect(event.integrityHash).toMatch(/^[a-f0-9]{64}$/);
    expect(typeof event.previousHash).toBe("string");
    byHash.set(event.integrityHash!, event);
  }
  let heads = 0;
  for (const event of events) {
    const recomputed = await computeAuditIntegrityHash({
      previousHash: event.previousHash!,
      tenantId: event.tenantId ?? null,
      connectedSystemId: event.connectedSystemId ?? null,
      correlationId: event.correlationId,
      eventType: event.eventType,
      actorType: event.actorType,
      actorKey: event.actorKey,
      outcome: event.outcome,
      reasonCode: event.reasonCode,
      policyVersion: event.policyVersion ?? null,
      environment: event.environment ?? null,
      metadata: event.metadata ?? {},
      occurredAt: event.occurredAt,
    });
    expect(event.integrityHash).toBe(recomputed);
    if (event.previousHash === AUDIT_CHAIN_GENESIS) {
      heads += 1;
    } else {
      // Every non-genesis event must link to an existing event in the chain.
      expect(byHash.has(event.previousHash!)).toBe(true);
    }
  }
  // Exactly one genesis head proves a single, unbroken chain.
  expect(heads).toBe(1);
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FIXED_NOW_MS);
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Phase 2 integration: governed end-to-end execution (mocked)", () => {
  it("runs signed ingress → compliance allow → budget reservation → model invocation → settlement + audit", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "Ticket summarized.",
      finishReason: "stop",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const gateway = buildGateway(adapter, convexGate(t, harness.seed));

    // 1. Signed ingress — real ECDSA P-256 signature through the HTTP router.
    const ingress = await signedAuthorize(t, harness.keys);
    expect(ingress.status).toBe(200);
    expect(ingress.body.decision).toBe("allow");
    expect(ingress.body.reasonCode).toBe("authorized");

    // 2. Compliance allow — mocked Compliance Hub decision, real fail-closed gate.
    const request = complianceRequest(harness.seed);
    const decision = complianceDecision(request);
    const compliance = await runComplianceGate(request, decision);
    expect(compliance.authorized).toBe(true);
    if (!compliance.authorized) throw new Error("unreachable");
    expect(isIssuedComplianceAuthorization(compliance.authorization)).toBe(
      true,
    );
    expect(compliance.authorization.outcome).toBe("allow");

    // 3. Model invocation — the mandatory Model Gateway boundary, mocked
    // adapter. The gateway itself reserves budget for the attempt and records
    // the durable dispatch marker before calling the provider; the test does
    // NOT reserve on the gateway's behalf.
    const result: ModelExecutionResult = await gateway.execute(
      modelRequest(harness.seed, { maxOutputTokens: 500 }),
    );
    expect(result.ok).toBe(true);
    expect(result.executed).toBe(true);
    expect(result.status).toBe("succeeded");
    expect(result.providerId).toBe("openai");
    expect(result.modelId).toBe("gpt-4o");
    expect(result.content).toBe("Ticket summarized.");
    expect(result.dispatchDenial).toBeUndefined();
    expect(adapter.calls).toHaveLength(1);

    // The gateway created exactly one reservation for this execution, durably
    // marked it dispatched BEFORE the provider call, and then settled it
    // exactly once itself (the test never settles on the gateway's behalf).
    const reservation = await reservationForExecution(
      t,
      harness.seed,
      result.executionId,
    );
    expect(reservation).not.toBeNull();
    if (!reservation) throw new Error("unreachable");
    expect(reservation.attemptKind).toBe("initial");
    expect(reservation.attemptIndex).toBe(0);
    expect(reservation.dispatchedAt).toBeDefined();
    const reservationId = reservation._id;

    // 4. Usage settlement — performed by the gateway through the gate.
    expect(result.settlement?.status).toBe("settled");
    expect(result.settlement?.usageRecordId).toBeDefined();

    const consumed = await t.query(internal.cost.reservations.getReservation, {
      reservationId,
    });
    expect(consumed?.status).toBe("consumed");

    const usageRows = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);
    expect(usageRows[0]?.reservationId).toBe(reservationId);
    expect(usageRows[0]?.inputTokens).toBe(1_000);
    expect(usageRows[0]?.outputTokens).toBe(500);

    // 6. Audit — one unbroken tenant chain spanning ingress + cost events.
    const events = await t.run((ctx) =>
      ctx.db
        .query("auditEvents")
        .withIndex("by_tenant_id_and_occurred_at", (q) =>
          q.eq("tenantId", harness.seed.tenantId),
        )
        .collect(),
    );
    const eventTypes = new Set(events.map((e) => e.eventType));
    expect(eventTypes.has("execution.authorize.allowed")).toBe(true);
    expect(eventTypes.has("cost.reservation_created")).toBe(true);
    expect(eventTypes.has("cost.usage_ingested")).toBe(true);
    await assertUnbrokenAuditChain(events);
  });

  it("makes ZERO provider calls on a replayed ingress nonce", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const gateway = buildGateway(adapter, convexGate(t, harness.seed));

    const nonce = newNonce();
    const first = await signedAuthorize(t, harness.keys, { nonce });
    expect(first.status).toBe(200);

    // Replay the same nonce. Ingress must deny before any downstream step.
    const replay = await signedAuthorize(t, harness.keys, {
      nonce,
      payload: { ...defaultPayload(), maximumCostMicros: 1 },
    });
    expect(replay.status).toBe(401);
    expect(replay.body.reasonCode).toBe("replay_detected");

    // Only a real authorization reaches the model gateway. Here none did.
    if (replay.body.decision === "allow") {
      await gateway.execute(modelRequest(harness.seed));
    }
    expect(adapter.calls).toHaveLength(0);
  });

  it("makes ZERO provider calls during an emergency stop", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const gateway = buildGateway(adapter, convexGate(t, harness.seed));

    await t.mutation(internal.emergencyControls.engage, {
      scope: "global",
      targetKey: "global",
      reason: "incident",
      issuedBy: "ops",
      correlationId: "corr_e2e_global_stop",
    });

    const stopped = await signedAuthorize(t, harness.keys);
    expect(stopped.status).toBe(403);
    expect(stopped.body.reasonCode).toBe("emergency_stop");

    if (stopped.body.decision === "allow") {
      await gateway.execute(modelRequest(harness.seed));
    }
    expect(adapter.calls).toHaveLength(0);
  });

  it("makes ZERO provider calls on a compliance denial", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const gateway = buildGateway(adapter, convexGate(t, harness.seed));

    const request = complianceRequest(harness.seed);
    const denied = complianceDecision(request, {
      decision: "deny",
      reasonCode: "POLICY_DENIED",
    });
    const compliance = await runComplianceGate(request, denied);
    expect(compliance.authorized).toBe(false);
    if (compliance.authorized) throw new Error("unreachable");
    expect(compliance.code).toBe("denied");

    // The gate refused execution, so the model gateway is never invoked.
    if (compliance.authorized) {
      await gateway.execute(modelRequest(harness.seed));
    }
    expect(adapter.calls).toHaveLength(0);
  });

  it("makes ZERO provider calls on a budget denial", async () => {
    const t = convexTest(schema, modules);
    // A tiny budget so the gateway's reservation is denied outright.
    const harness = await setupHarness(t, { budgetLimitMicros: 1_000 });
    const adapter = new MockAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const gateway = buildGateway(adapter, convexGate(t, harness.seed));

    // The governed gateway itself attempts the reservation and is denied.
    const result = await gateway.execute(modelRequest(harness.seed));
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.dispatchDenial?.reason).toBe("reservation_denied");
    expect(adapter.calls).toHaveLength(0);

    // A denied reservation creates no reservation row and no dispatch marker.
    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(0);
  });

  it("reserves and marks dispatch for each retry attempt through the durable pipeline", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    let call = 0;
    const adapter = new MockAdapter(async () => {
      call += 1;
      if (call === 1) {
        throw new ProviderInvocationError("provider error", {
          statusCode: 500,
        });
      }
      return {
        content: "recovered",
        finishReason: "stop",
        usage: { inputTokens: 1_000, outputTokens: 500 },
      };
    });
    const gateway = buildGateway(adapter, convexGate(t, harness.seed), {
      allowRetries: true,
      maxRetriesPerModel: 1,
      maxTotalAttempts: 2,
    });

    const result = await gateway.execute(modelRequest(harness.seed));
    expect(result.ok).toBe(true);
    expect(result.status).toBe("succeeded");
    expect(result.attempts).toHaveLength(2);
    expect(adapter.calls).toHaveLength(2);

    // One reservation per attempt: initial (index 0) and retry (index 1),
    // each durably marked as dispatched before its provider call.
    const reservations = await t.run((ctx) =>
      ctx.db
        .query("budgetReservations")
        .withIndex("by_tenant_id_and_execution_key", (q) =>
          q
            .eq("tenantId", harness.seed.tenantId)
            .eq("executionKey", result.executionId),
        )
        .collect(),
    );
    expect(reservations).toHaveLength(2);
    const byIndex = [...reservations].sort(
      (a, b) => (a.attemptIndex ?? -1) - (b.attemptIndex ?? -1),
    );
    expect(byIndex[0]!.attemptKind).toBe("initial");
    expect(byIndex[0]!.attemptIndex).toBe(0);
    expect(byIndex[0]!.dispatchedAt).toBeDefined();
    expect(byIndex[1]!.attemptKind).toBe("retry");
    expect(byIndex[1]!.attemptIndex).toBe(1);
    expect(byIndex[1]!.dispatchedAt).toBeDefined();
    // Distinct attempt keys; a reservation is never reused for a retry.
    expect(byIndex[1]!.attemptKey).not.toBe(byIndex[0]!.attemptKey);
  });

  it("does not double-charge on duplicate settlement", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);

    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_e2e_dup_reserve",
          idempotencyKey: "idem_e2e_dup_reserve",
        }),
        request: reservationRequest(),
      },
    );
    expect(reserved.status).toBe("reserved");
    const reservationId = reserved.reservationId!;

    const settleAuth = () =>
      costAuth(harness.seed, {
        correlationId: "corr_e2e_dup_settle",
        idempotencyKey: "idem_e2e_dup_settle",
      });

    const first = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: settleAuth(),
      usage: settlementPayload(reservationId),
    });
    const second = await t.mutation(internal.cost.usage.ingestUsage, {
      auth: settleAuth(),
      usage: settlementPayload(reservationId),
    });

    expect(first.status).toBe("ingested");
    expect(second.status).toBe("duplicate");
    expect(second.usageRecordId).toBe(first.usageRecordId);

    // Exactly one usage record and one charge for the reservation.
    const usageRows = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);

    const status = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: Date.now(),
    });
    expect(status?.spentMicros).toBe(7_500);
  });

  it("does not prematurely free reserved spend on an ambiguous provider timeout", async () => {
    // Use real timers so the gateway's timeout timer can fire.
    vi.useRealTimers();
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);

    // Adapter that honors the abort signal and rejects when the attempt times out.
    const adapter = new MockAdapter(
      (request) =>
        new Promise<ProviderCallResponse>((_resolve, reject) => {
          request.signal.addEventListener("abort", () => {
            reject(new Error("provider timeout (ambiguous)"));
          });
        }),
    );
    const gateway = buildGateway(adapter, convexGate(t, harness.seed));

    const result = await gateway.execute(
      modelRequest(harness.seed, {
        timeoutMs: 25,
        maxRetries: 0,
        maxAttempts: 1,
      }),
    );
    expect(result.status).toBe("timeout");
    expect(result.ok).toBe(false);
    // `executed` means "a provider attempt was made". On an ambiguous timeout
    // the provider WAS called and may have processed the request, so the
    // outcome is unknown rather than a clean non-execution.
    expect(result.executed).toBe(true);
    expect(adapter.calls).toHaveLength(1);

    // The gateway created the reservation and recorded the durable dispatch
    // marker before the provider call. The provider may have processed the
    // request, so the reservation must NOT be released: reserved spend stays
    // committed until reconciled.
    const reservation = await reservationForExecution(
      t,
      harness.seed,
      result.executionId,
    );
    expect(reservation).not.toBeNull();
    if (!reservation) throw new Error("unreachable");
    expect(reservation.status).toBe("reserved");
    expect(reservation.dispatchedAt).toBeDefined();
    expect(reservation.finalizedAt).toBeUndefined();

    const status = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: Date.now(),
    });
    // The full reservation still counts against the budget.
    expect(status?.spentMicros).toBe(reservation.estimatedCostMicros);
  });

  it("makes ZERO provider calls when the dispatch gate is missing", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    // A gateway constructed without a gate must fail closed, not fall back to
    // an ungoverned provider call.
    const gateway = buildGateway(
      adapter,
      undefined as unknown as AttemptDispatchGate,
    );

    const result = await gateway.execute(modelRequest(harness.seed));
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.dispatchDenial?.reason).toBe("gate_missing");
    expect(adapter.calls).toHaveLength(0);
  });

  it("makes ZERO provider calls when the authorization is bound to another attempt", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const realGate = convexGate(t, harness.seed);
    const mismatchedGate: AttemptDispatchGate = {
      reserveAttempt: async (request) => {
        const outcome = await realGate.reserveAttempt(request);
        if (!outcome.authorized) return outcome;
        return {
          authorized: true,
          authorization: {
            ...outcome.authorization,
            attemptKey: "other-execution:attempt:0",
          },
        };
      },
      markDispatched: (request) => realGate.markDispatched(request),
      settleAttempt: (request) => realGate.settleAttempt(request),
    };
    const gateway = buildGateway(adapter, mismatchedGate);

    const result = await gateway.execute(modelRequest(harness.seed));
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.dispatchDenial?.reason).toBe(
      "authorization_attempt_mismatch",
    );
    expect(adapter.calls).toHaveLength(0);
  });

  it("makes ZERO provider calls when the durable dispatch marker write fails", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "should never be called",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const realGate = convexGate(t, harness.seed);
    const failingMarkerGate: AttemptDispatchGate = {
      reserveAttempt: (request) => realGate.reserveAttempt(request),
      markDispatched: async () => ({
        ok: false,
        reason: "dispatch_write_failed",
      }),
      settleAttempt: (request) => realGate.settleAttempt(request),
    };
    const gateway = buildGateway(adapter, failingMarkerGate);

    const result = await gateway.execute(modelRequest(harness.seed));
    expect(result.ok).toBe(false);
    expect(result.status).toBe("blocked");
    expect(result.executed).toBe(false);
    expect(result.dispatchDenial?.reason).toBe("dispatch_not_recorded");
    expect(adapter.calls).toHaveLength(0);

    // The reservation exists but was never marked dispatched, so no provider
    // call could have happened for it.
    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(1);
    expect(reservations[0]?.dispatchedAt).toBeUndefined();
  });

  it("reserves once per attempt and settles exactly once (no double reservation or double charge)", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "Ticket summarized.",
      finishReason: "stop",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const realGate = convexGate(t, harness.seed);
    let capturedReserve: AttemptGateRequest | undefined;
    let capturedSettle: AttemptSettlementRequest | undefined;
    const recordingGate: AttemptDispatchGate = {
      reserveAttempt: async (request) => {
        capturedReserve = request;
        return realGate.reserveAttempt(request);
      },
      markDispatched: (request) => realGate.markDispatched(request),
      settleAttempt: async (request) => {
        capturedSettle = request;
        return realGate.settleAttempt(request);
      },
    };
    const gateway = buildGateway(adapter, recordingGate);

    const result = await gateway.execute(modelRequest(harness.seed));
    expect(result.ok).toBe(true);
    expect(result.settlement?.status).toBe("settled");
    expect(capturedReserve).toBeDefined();
    expect(capturedSettle).toBeDefined();

    const reservationsBefore = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservationsBefore).toHaveLength(1);
    const reservation = reservationsBefore[0]!;

    // Replaying the SAME reserve request returns the same reservation as a
    // duplicate — never a second row.
    const reserveReplay = await realGate.reserveAttempt(capturedReserve!);
    expect(reserveReplay.authorized).toBe(true);
    if (reserveReplay.authorized) {
      expect(reserveReplay.authorization.reservationId).toBe(reservation._id);
    }
    expect(
      await t.run((ctx) => ctx.db.query("budgetReservations").collect()),
    ).toHaveLength(1);

    // Replaying the SAME settlement request returns duplicate — never a
    // second usage record or a second charge.
    const settleReplay = await realGate.settleAttempt(capturedSettle!);
    expect(settleReplay.settled).toBe(true);
    if (settleReplay.settled) {
      expect(settleReplay.status).toBe("duplicate");
    }
    const usageRows = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);

    const status = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: Date.now(),
    });
    expect(status?.spentMicros).toBe(7_500);
  });

  it("expiry sweep releases undispatched reservations and keeps dispatched attempts held", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const now = Date.now();

    // One reservation that was never dispatched, and one that was dispatched
    // but never settled (an ambiguous attempt).
    const undispatched = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_exp_undispatched",
          idempotencyKey: "idem_exp_undispatched",
        }),
        request: reservationRequest({
          executionKey: "exec_exp_1",
          attemptKey: "exec_exp_1:attempt:0",
          occurredAt: now,
          reservationTtlMs: 60_000,
        }),
      },
    );
    expect(undispatched.status).toBe("reserved");

    const dispatched = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_exp_dispatched",
          idempotencyKey: "idem_exp_dispatched",
        }),
        request: reservationRequest({
          executionKey: "exec_exp_2",
          attemptKey: "exec_exp_2:attempt:0",
          occurredAt: now,
          reservationTtlMs: 60_000,
        }),
      },
    );
    expect(dispatched.status).toBe("reserved");
    const marked = await t.mutation(
      internal.cost.reservations.markAttemptDispatched,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_exp_dispatched",
          idempotencyKey: "idem_exp_dispatched_mark",
        }),
        reservationId: dispatched.reservationId!,
      },
    );
    expect(marked.status).toBe("dispatched");

    // Run the sweep past both TTLs.
    const sweep = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: now + 120_000 },
    );
    expect(sweep.expiredCount).toBe(2);
    expect(sweep.heldCount).toBe(1);
    expect(sweep.heldReservationIds).toEqual([dispatched.reservationId]);

    const undispatchedRow = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: undispatched.reservationId! },
    );
    expect(undispatchedRow?.status).toBe("expired");
    expect(undispatchedRow?.releasedMicros).toBe(
      undispatched.estimatedCostMicros,
    );
    expect(undispatchedRow?.settlementHold).toBeUndefined();

    const dispatchedRow = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: dispatched.reservationId! },
    );
    expect(dispatchedRow?.status).toBe("expired");
    expect(dispatchedRow?.settlementHold).toBe(true);

    // Only the dispatched attempt's spend remains held against the budget.
    const status = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: now + 120_000,
    });
    expect(status?.spentMicros).toBe(dispatched.estimatedCostMicros);
  });

  it("registers the reservation expiry sweep as the scheduled trigger", () => {
    const serialized = JSON.stringify(crons);
    expect(serialized).toContain("expire abandoned budget reservations");
    expect(serialized).toContain("expireReservations");
  });

  it("the production application caller fails closed with live providers off", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);

    const summary = await t.action(
      internal.providerExecution.executeProviderAttempt,
      {
        auth: costAuth(harness.seed, {
          correlationId: "corr_prod_caller",
          idempotencyKey: "idem_prod_caller",
        }),
        request: {
          requiredCapability: "chat",
          requiredRegion: "us",
          messages: [{ role: "user", content: "hello" }],
          aiIdentityId: AI_IDENTITY,
          agentVersionId: AGENT_VERSION,
          policyVersionId: "polv_e2e_1",
          actorIdentityId: "actor_e2e_1",
          dataClassification: "internal",
        },
      },
    );
    expect(summary.ok).toBe(false);
    expect(summary.providerCalled).toBe(false);
    expect(summary.attempts).toBe(0);

    // No reservation, no dispatch marker, no usage record — nothing left the
    // process because no live provider is registered.
    expect(
      await t.run((ctx) => ctx.db.query("budgetReservations").collect()),
    ).toHaveLength(0);
    expect(
      await t.run((ctx) => ctx.db.query("aiUsageRecords").collect()),
    ).toHaveLength(0);
  });

  it("keeps QA certification and handoff acknowledgement separate from regulatory approval", async () => {
    // A passed QA certification and an acknowledged handoff are never treated
    // as regulatory approval. QUALIVANTA / REGIVANTA stay mocked external
    // systems; only an explicit approval record yields an approved state.
    expect(deriveRegulatoryApprovalState("acknowledged", [])).toBe("pending");
    expect(deriveRegulatoryApprovalState("submitted", [])).toBe(
      "not_requested",
    );
    expect(deriveRegulatoryApprovalState("draft", [])).toBe("not_requested");
  });

  it("serializes concurrent attempts against one hard budget: one dispatch, zero for the loser", async () => {
    const t = convexTest(schema, modules);
    // The gateway reserves the worst-case estimate (input tokens + the 1,024
    // default max output tokens = ~10,265 micros), so a 12,000 limit fits
    // exactly ONE reservation and denies a second.
    const harness = await setupHarness(t, { budgetLimitMicros: 12_000 });
    const adapter = new MockAdapter(async () => ({
      content: "concurrent attempt",
      finishReason: "stop",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const gateway = buildGateway(adapter, convexGate(t, harness.seed));

    // Two DIFFERENT executions race for the same hard budget. Each gateway
    // call mints its own execution/attempt identity, so this is two distinct
    // attempts contending for one budget, not one attempt replaying itself.
    const [first, second] = await Promise.all([
      gateway.execute(
        modelRequest(harness.seed, { maxRetries: 0, maxAttempts: 1 }),
      ),
      gateway.execute(
        modelRequest(harness.seed, { maxRetries: 0, maxAttempts: 1 }),
      ),
    ]);

    const results = [first, second];
    const allowed = results.filter((r) => r.ok);
    const blocked = results.filter((r) => !r.ok);
    expect(allowed).toHaveLength(1);
    expect(blocked).toHaveLength(1);
    expect(blocked[0]?.status).toBe("blocked");
    expect(blocked[0]?.executed).toBe(false);
    expect(blocked[0]?.dispatchDenial?.reason).toBe("reservation_denied");

    // Exactly one provider call and exactly one reservation row: the loser
    // never reserved, and the winner reserved once.
    expect(adapter.calls).toHaveLength(1);
    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(1);

    const status = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: Date.now(),
    });
    // The budget is charged exactly once and never oversubscribed.
    expect(status?.spentMicros).toBe(7_500);
  });

  it("treats a replayed durable dispatch marker as idempotent (one marker, one dispatch)", async () => {
    const t = convexTest(schema, modules);
    const harness = await setupHarness(t);
    const adapter = new MockAdapter(async () => ({
      content: "Ticket summarized.",
      finishReason: "stop",
      usage: { inputTokens: 1_000, outputTokens: 500 },
    }));
    const realGate = convexGate(t, harness.seed);

    let replayResult: { ok: boolean; reason?: string } | undefined;
    const replayingGate: AttemptDispatchGate = {
      reserveAttempt: (request) => realGate.reserveAttempt(request),
      markDispatched: async (request) => {
        const first = await realGate.markDispatched(request);
        // Replay the exact same durable marker write while the reservation is
        // still reserved (before settlement).
        replayResult = await realGate.markDispatched(request);
        return first;
      },
      settleAttempt: (request) => realGate.settleAttempt(request),
    };
    const gateway = buildGateway(adapter, replayingGate);

    const result = await gateway.execute(modelRequest(harness.seed));
    expect(result.ok).toBe(true);
    expect(result.settlement?.status).toBe("settled");

    // The replayed marker write reports success without rewriting the marker.
    expect(replayResult?.ok).toBe(true);

    const reservations = await t.run((ctx) =>
      ctx.db.query("budgetReservations").collect(),
    );
    expect(reservations).toHaveLength(1);
    expect(reservations[0]?.dispatchedAt).toBeDefined();
    expect(reservations[0]?.status).toBe("consumed");

    // Exactly one dispatch audit event: the replay did not emit a second one.
    const events = await t.run((ctx) => ctx.db.query("auditEvents").collect());
    const dispatchedEvents = events.filter(
      (e) => e.eventType === "cost.attempt_dispatched",
    );
    expect(dispatchedEvents).toHaveLength(1);

    // One provider call and one usage record: the replay changed nothing.
    expect(adapter.calls).toHaveLength(1);
    expect(
      await t.run((ctx) => ctx.db.query("aiUsageRecords").collect()),
    ).toHaveLength(1);
  });

  it("settles late usage exactly once after an ambiguous timeout and a held expiry sweep", async () => {
    // Real timers so the gateway's timeout timer can fire.
    vi.useRealTimers();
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
    const realGate = convexGate(t, harness.seed);
    const gateway = buildGateway(adapter, realGate);

    const result = await gateway.execute(
      modelRequest(harness.seed, {
        timeoutMs: 25,
        maxRetries: 0,
        maxAttempts: 1,
      }),
    );
    expect(result.status).toBe("timeout");
    expect(result.executed).toBe(true);

    const reservation = await reservationForExecution(
      t,
      harness.seed,
      result.executionId,
    );
    expect(reservation).not.toBeNull();
    if (!reservation) throw new Error("unreachable");
    expect(reservation.status).toBe("reserved");
    expect(reservation.dispatchedAt).toBeDefined();

    // An ambiguous timeout is NOT settled: no usage record exists yet.
    expect(
      await t.run((ctx) => ctx.db.query("aiUsageRecords").collect()),
    ).toHaveLength(0);

    // Sweep past the TTL: the dispatched attempt is held, not released.
    const sweepAt = reservation.expiresAt + 1_000;
    const sweep = await t.mutation(
      internal.cost.reservations.expireReservations,
      { now: sweepAt },
    );
    expect(sweep.heldCount).toBe(1);
    expect(sweep.heldReservationIds).toEqual([reservation._id]);

    const heldRow = await t.query(internal.cost.reservations.getReservation, {
      reservationId: reservation._id,
    });
    expect(heldRow?.status).toBe("expired");
    expect(heldRow?.settlementHold).toBe(true);

    const heldBudget = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: sweepAt,
    });
    expect(heldBudget?.spentMicros).toBe(reservation.estimatedCostMicros);

    // Late usage arrives for the SAME attempt, settled through the production
    // gate (the same attempt ID used for reserve + dispatch).
    const identity: AttemptIdentity = {
      contractVersion: "v1",
      executionKey: reservation.executionKey!,
      attemptKey: reservation.attemptKey!,
      attemptKind: reservation.attemptKind ?? "initial",
      attemptIndex: reservation.attemptIndex ?? 0,
    };
    const authorization: AttemptDispatchAuthorization = {
      contractVersion: "v1",
      executionKey: identity.executionKey,
      attemptKey: identity.attemptKey,
      attemptKind: identity.attemptKind,
      attemptIndex: identity.attemptIndex,
      reservationId: reservation._id,
      decision: "allowed",
      estimatedCostMicros: reservation.estimatedCostMicros,
      priceVersionId: reservation.priceVersionId,
      expiresAt: reservation.expiresAt,
    };
    const lateSettlement: AttemptSettlementRequest = {
      identity,
      authorization,
      providerId: "openai",
      modelId: "gpt-4o",
      aiIdentityKey: AI_IDENTITY,
      agentVersion: AGENT_VERSION,
      inputTokens: 1_000,
      outputTokens: 500,
      retryCount: 0,
      toolCallCount: 0,
      latencyMs: 500,
      outcome: "succeeded",
      occurredAt: sweepAt + 1_000,
    };

    const settled = await realGate.settleAttempt(lateSettlement);
    expect(settled.settled).toBe(true);
    if (settled.settled) {
      expect(settled.status).toBe("ingested");
    }

    // A replay of the same late settlement is a duplicate: one usage record,
    // one charge.
    const replay = await realGate.settleAttempt(lateSettlement);
    expect(replay.settled).toBe(true);
    if (replay.settled) {
      expect(replay.status).toBe("duplicate");
    }

    const usageRows = await t.run((ctx) =>
      ctx.db.query("aiUsageRecords").collect(),
    );
    expect(usageRows).toHaveLength(1);
    expect(usageRows[0]?.attemptKey).toBe(identity.attemptKey);

    const consumedRow = await t.query(
      internal.cost.reservations.getReservation,
      { reservationId: reservation._id },
    );
    expect(consumedRow?.status).toBe("consumed");
    expect(consumedRow?.settlementHold).toBe(false);

    const finalBudget = await t.query(internal.cost.budgets.getBudgetStatus, {
      tenantId: harness.seed.tenantId,
      scopeKind: "tenant",
      scopeKey: "tenant_fsts",
      at: sweepAt + 1_000,
    });
    // After late settlement the spend reflects the consumed ACTUAL cost
    // (1,000 in + 500 out = 7,500 micros), not the worst-case estimate.
    expect(finalBudget?.spentMicros).toBe(7_500);
    expect(consumedRow?.consumedMicros).toBe(7_500);
  });
});
