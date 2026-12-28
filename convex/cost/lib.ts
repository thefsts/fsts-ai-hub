/**
 * FSTS AI Hub — Cost pipeline shared helpers.
 *
 * These helpers are used by the internal Convex cost functions. They reuse the
 * tested Cost Optimization Engine (`estimateTokenCostMicros`) and the shared
 * redaction package rather than re-implementing either. All currency math is
 * integer micros (1e-6 currency units); no floating-point currency arithmetic
 * is performed anywhere in the pipeline.
 *
 * Fail-closed rules enforced here:
 *   - an authentication handoff context must bind to an active service
 *     identity, connected system, tenant, organization, and environment;
 *   - a price version must exist and be effective at execution time;
 *   - at least one active budget policy must cover the request;
 *   - any missing or ambiguous scope is a denial, never a default allow.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { estimateTokenCostMicros } from "../../services/cost-optimization/src/estimate";
import { isSecretDigest } from "../../packages/security/src/service-identity";
import { REDACTED, redactString } from "../../packages/redaction/src/index";
import { appendChainedAuditEvent } from "../lib/audit";

/** Default lifetime of a budget reservation before it may be expired. */
export const DEFAULT_RESERVATION_TTL_MS = 15 * 60 * 1000;
/** Maximum number of provider-reported usage keys persisted. */
export const MAX_REPORTED_USAGE_KEYS = 32;
/** Maximum length of a persisted provider-reported usage string value. */
export const MAX_REPORTED_USAGE_VALUE_LENGTH = 256;
/** Default billing-mismatch tolerance in basis points (5%). */
export const DEFAULT_BILLING_TOLERANCE_BPS = 500;
/** Maximum audit metadata entries persisted per event. */
const MAX_AUDIT_METADATA_KEYS = 16;
/** Maximum audit metadata value length. */
const MAX_AUDIT_METADATA_VALUE_LENGTH = 512;

export const environmentValidator = v.union(
  v.literal("development"),
  v.literal("staging"),
  v.literal("production"),
);

export const budgetScopeKindValidator = v.union(
  v.literal("tenant"),
  v.literal("system"),
  v.literal("agent"),
  v.literal("workflow"),
);

export const budgetPeriodValidator = v.union(
  v.literal("request"),
  v.literal("daily"),
  v.literal("weekly"),
  v.literal("monthly"),
);

export const budgetActionValidator = v.union(
  v.literal("warn"),
  v.literal("throttle"),
  v.literal("require_approval"),
  v.literal("block"),
);

export const attemptKindValidator = v.union(
  v.literal("initial"),
  v.literal("retry"),
  v.literal("fallback"),
);

export const anomalyTypeValidator = v.union(
  v.literal("sudden_spike"),
  v.literal("unexpected_high_cost_model"),
  v.literal("excessive_agent_loops"),
  v.literal("excessive_retries"),
  v.literal("abnormal_token_growth"),
  v.literal("cache_hit_decline"),
  v.literal("provider_price_change"),
  v.literal("provider_billing_mismatch"),
  v.literal("unattributed_usage"),
  v.literal("direct_provider_bypass"),
  v.literal("cost_per_outcome_increase"),
  v.literal("customer_margin_risk"),
  v.literal("forecasted_overrun"),
  v.literal("budget_threshold_reached"),
  v.literal("budget_overage"),
);

export const anomalySeverityValidator = v.union(
  v.literal("info"),
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("critical"),
);

export const reportedUsageValidator = v.record(
  v.string(),
  v.union(v.string(), v.number(), v.boolean()),
);

/**
 * Authentication handoff context produced by Chat 1's request authenticator.
 * Chat 3 does not verify signatures; it binds this context to persisted state.
 * `verifiedAt` is an ISO-8601 string, matching the contract in
 * `packages/contracts/src/usage-ingestion.ts`.
 *
 * `signatureVerified: true` is a DATA FIELD, not proof of authentication. It
 * only records that an authenticator produced this shape. The authority for
 * authorization is the persisted service identity that `resolveAuthContext`
 * re-reads from Convex: its status, expiry, key binding, connected system,
 * environment, tenant, organization, and persisted `scopes`. Caller-asserted
 * `scopes` are never treated as authority and may only narrow, never widen,
 * the persisted grant.
 */
export const authContextValidator = v.object({
  contractVersion: v.string(),
  verification: v.object({
    verifiedBy: v.literal("service_request_authenticator"),
    signatureVerified: v.literal(true),
    keyId: v.string(),
    requestDigest: v.string(),
    nonce: v.string(),
    verifiedAt: v.string(),
  }),
  organizationId: v.id("organizations"),
  tenantId: v.id("tenants"),
  connectedSystemId: v.id("connectedSystems"),
  environment: environmentValidator,
  scopes: v.array(v.string()),
  correlationId: v.string(),
  idempotencyKey: v.string(),
});

export type AuthContextInput = Infer<typeof authContextValidator>;

/** Actor context for administrative cost mutations (price and budget setup). */
export const actorValidator = v.object({
  actorType: v.union(
    v.literal("human"),
    v.literal("service"),
    v.literal("system"),
    v.literal("ai_agent"),
  ),
  actorKey: v.string(),
  correlationId: v.string(),
});

export type ActorInput = Infer<typeof actorValidator>;

/** Outcome of binding an authentication handoff context to persisted state. */
export type AuthBinding =
  | {
      ok: true;
      identity: Doc<"serviceIdentities">;
      system: Doc<"connectedSystems">;
      tenant: Doc<"tenants">;
      organization: Doc<"organizations">;
      actorKey: string;
    }
  | {
      ok: false;
      reasonCode: string;
      actorKey: string;
      tenantId?: Id<"tenants">;
      connectedSystemId?: Id<"connectedSystems">;
    };

/* ------------------------------------------------------------------------- */
/* Deterministic hashing (conflict detection only, not a security boundary)  */
/* ------------------------------------------------------------------------- */

/** Deterministic JSON serialization with sorted object keys. */
export function canonicalJson(value: unknown): string {
  if (value === null || value === undefined) return "null";
  if (typeof value === "number") {
    return Number.isFinite(value) ? JSON.stringify(value) : "null";
  }
  if (typeof value === "string" || typeof value === "boolean") {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return `[${value.map((entry) => canonicalJson(entry)).join(",")}]`;
  }
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entryValue]) => entryValue !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries
      .map(
        ([key, entryValue]) =>
          `${JSON.stringify(key)}:${canonicalJson(entryValue)}`,
      )
      .join(",")}}`;
  }
  return "null";
}

function fnv1a32(input: string, seed: number): string {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  return hash.toString(16).padStart(8, "0");
}

/**
 * Stable 128-bit digest of a canonical payload. Used ONLY to detect
 * same-idempotency-key/different-payload conflicts. It is not a cryptographic
 * signature and is never used as an authentication or authorization boundary.
 */
export function stableDigest(value: unknown): string {
  const canonical = canonicalJson(value);
  return [0x811c9dc5, 0x9e3779b9, 0x85ebca6b, 0xc2b2ae35]
    .map((seed) => fnv1a32(canonical, seed))
    .join("");
}

/* ------------------------------------------------------------------------- */
/* Integer micros and period math                                            */
/* ------------------------------------------------------------------------- */

export function assertNonNegativeSafeInteger(
  value: number,
  field: string,
): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new Error(`${field} must be a nonnegative safe integer`);
  }
}

export type BudgetPeriod = Infer<typeof budgetPeriodValidator>;

/** Compute the UTC period bounds containing `at` (epoch milliseconds). */
export function periodBounds(
  period: BudgetPeriod,
  at: number,
): { periodStart: number; periodEnd: number } {
  const date = new Date(at);
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth();
  const dayStart = Date.UTC(year, month, date.getUTCDate());

  switch (period) {
    case "request":
      // A per-request budget is evaluated against the request itself; there is
      // no period accumulation.
      return { periodStart: at, periodEnd: at };
    case "daily":
      return { periodStart: dayStart, periodEnd: dayStart + 86_400_000 };
    case "weekly": {
      const daysSinceMonday = (date.getUTCDay() + 6) % 7;
      const start = dayStart - daysSinceMonday * 86_400_000;
      return { periodStart: start, periodEnd: start + 7 * 86_400_000 };
    }
    case "monthly": {
      const start = Date.UTC(year, month, 1);
      return { periodStart: start, periodEnd: Date.UTC(year, month + 1, 1) };
    }
  }
}

/** Soft-limit threshold in micros, computed with integer math. */
export function softLimitMicros(policy: Doc<"budgetPolicies">): number {
  const bps = Math.min(
    10_000,
    Math.max(0, Math.trunc(policy.warningThresholdBps)),
  );
  return Math.floor((policy.limitMicros * bps) / 10_000);
}

/**
 * Whether a reservation is still within its TTL. This is a helper only: spend
 * accounting does NOT treat a time-expired reservation as released, because an
 * elapsed TTL is an ambiguous outcome and the provider may still charge. See
 * `computePolicySpend` and the pending-settlement hold.
 */
export function isReservationActive(
  reservation: Doc<"budgetReservations">,
  now: number,
): boolean {
  return reservation.status === "reserved" && reservation.expiresAt > now;
}

/* ------------------------------------------------------------------------- */
/* Redaction                                                                 */
/* ------------------------------------------------------------------------- */

/**
 * Keys that always indicate a secret, credential, or authorization artifact.
 * Their values are replaced wholesale, regardless of type.
 */
const SECRET_KEY_PATTERN =
  /secret|password|credential|token_value|api[_-]?key|authorization|bearer|cookie/i;

/**
 * Keys that indicate prompt, response, or message content. String and object
 * values are replaced wholesale; numeric counters such as `prompt_tokens` or
 * `completion_tokens` are legitimate usage measurements and are preserved.
 */
const CONTENT_KEY_PATTERN =
  /prompt|response|content|message|completion|body|text|transcript/i;

/**
 * Sanitize provider-reported usage before persistence. Values are redacted for
 * secret shapes, content-bearing keys are replaced wholesale, non-primitive
 * values are stringified and redacted, and both key count and value length are
 * bounded. Prompts, responses, credentials, and sensitive content can never be
 * stored through this path.
 */
export function sanitizeReportedUsage(
  input: Record<string, unknown> | undefined,
): Record<string, string | number | boolean> | undefined {
  if (!input) return undefined;
  const out: Record<string, string | number | boolean> = {};
  const keys = Object.keys(input).sort().slice(0, MAX_REPORTED_USAGE_KEYS);
  for (const key of keys) {
    const raw = input[key];
    if (raw === undefined || raw === null) continue;
    if (SECRET_KEY_PATTERN.test(key)) {
      out[key] = REDACTED;
      continue;
    }
    if (typeof raw === "number") {
      out[key] = Number.isFinite(raw) ? raw : 0;
      continue;
    }
    if (typeof raw === "boolean") {
      out[key] = raw;
      continue;
    }
    if (CONTENT_KEY_PATTERN.test(key)) {
      out[key] = REDACTED;
      continue;
    }
    const text = typeof raw === "string" ? raw : canonicalJson(raw);
    out[key] = redactString(text).slice(0, MAX_REPORTED_USAGE_VALUE_LENGTH);
  }
  return out;
}

/* ------------------------------------------------------------------------- */
/* Audit events                                                              */
/* ------------------------------------------------------------------------- */

export interface AuditEventInput {
  tenantId?: Id<"tenants"> | undefined;
  connectedSystemId?: Id<"connectedSystems"> | undefined;
  correlationId: string;
  eventType: string;
  actorType: "service" | "human" | "system";
  actorKey: string;
  outcome: "allowed" | "denied" | "failed";
  reasonCode: string;
  policyVersion?: string | undefined;
  metadata?: Record<string, string | number | boolean | undefined>;
  occurredAt: number;
}

/** Persist a redacted cost audit event. */
export async function writeAuditEvent(
  ctx: MutationCtx,
  input: AuditEventInput,
): Promise<Id<"auditEvents">> {
  let metadata: Record<string, string> | undefined;
  if (input.metadata) {
    const entries = Object.entries(input.metadata)
      .filter(([, value]) => value !== undefined)
      .slice(0, MAX_AUDIT_METADATA_KEYS);
    if (entries.length > 0) {
      metadata = {};
      for (const [key, value] of entries) {
        metadata[key] = redactString(String(value)).slice(
          0,
          MAX_AUDIT_METADATA_VALUE_LENGTH,
        );
      }
    }
  }

  // Route every cost audit event through the shared per-tenant integrity
  // chain so ingress and cost events form one unbroken chain per tenant.
  return await appendChainedAuditEvent(ctx, {
    ...(input.tenantId !== undefined ? { tenantId: input.tenantId } : {}),
    ...(input.connectedSystemId !== undefined
      ? { connectedSystemId: input.connectedSystemId }
      : {}),
    correlationId: input.correlationId,
    eventType: input.eventType,
    actorType: input.actorType,
    actorKey: input.actorKey,
    outcome: input.outcome,
    reasonCode: input.reasonCode,
    ...(input.policyVersion !== undefined
      ? { policyVersion: input.policyVersion }
      : {}),
    ...(metadata !== undefined ? { metadata } : {}),
    occurredAt: input.occurredAt,
  });
}

/* ------------------------------------------------------------------------- */
/* Anomaly records                                                           */
/* ------------------------------------------------------------------------- */

export interface AnomalyInput {
  tenantId: Id<"tenants">;
  connectedSystemId?: Id<"connectedSystems"> | undefined;
  aiIdentityKey?: string | undefined;
  type: Infer<typeof anomalyTypeValidator>;
  severity: Infer<typeof anomalySeverityValidator>;
  description: string;
  observedValue: number;
  expectedValue?: number | undefined;
  currency?: string | undefined;
  correlationId: string;
  usageRecordId?: Id<"aiUsageRecords"> | undefined;
  source: string;
  detectedAt: number;
}

/** Persist a redacted Cost Guard anomaly record. */
export async function insertAnomaly(
  ctx: MutationCtx,
  input: AnomalyInput,
): Promise<Id<"costAnomalies">> {
  const doc: {
    tenantId: Id<"tenants">;
    connectedSystemId?: Id<"connectedSystems">;
    aiIdentityKey?: string;
    type: Infer<typeof anomalyTypeValidator>;
    severity: Infer<typeof anomalySeverityValidator>;
    description: string;
    observedValue: number;
    expectedValue?: number;
    currency?: string;
    correlationId: string;
    usageRecordId?: Id<"aiUsageRecords">;
    source: string;
    acknowledged: boolean;
    detectedAt: number;
  } = {
    tenantId: input.tenantId,
    type: input.type,
    severity: input.severity,
    description: redactString(input.description).slice(0, 2048),
    observedValue: input.observedValue,
    correlationId: input.correlationId,
    source: input.source,
    acknowledged: false,
    detectedAt: input.detectedAt,
  };
  if (input.connectedSystemId !== undefined) {
    doc.connectedSystemId = input.connectedSystemId;
  }
  if (input.aiIdentityKey !== undefined)
    doc.aiIdentityKey = input.aiIdentityKey;
  if (input.expectedValue !== undefined)
    doc.expectedValue = input.expectedValue;
  if (input.currency !== undefined) doc.currency = input.currency;
  if (input.usageRecordId !== undefined)
    doc.usageRecordId = input.usageRecordId;
  return await ctx.db.insert("costAnomalies", doc);
}

/* ------------------------------------------------------------------------- */
/* Authentication handoff binding                                            */
/* ------------------------------------------------------------------------- */

/**
 * Bind an authentication handoff context to persisted state. Chat 1 already
 * verified the signature, body digest, freshness, and nonce; this function
 * never repeats that cryptography. It verifies the structural handoff and the
 * identity/tenant/system/environment/scope binding, and fails closed on any
 * missing or mismatched value.
 */
export async function resolveAuthContext(
  ctx: QueryCtx,
  auth: AuthContextInput,
  requiredScope: string,
  now: number,
): Promise<AuthBinding> {
  const actorKey = auth.verification.keyId;

  if (auth.contractVersion !== "v1") {
    return {
      ok: false,
      reasonCode: "unsupported_auth_contract_version",
      actorKey,
    };
  }
  if (!/^[a-f0-9]{64}$/i.test(auth.verification.requestDigest)) {
    return { ok: false, reasonCode: "invalid_request_digest", actorKey };
  }
  if (auth.verification.nonce.length < 16) {
    return { ok: false, reasonCode: "invalid_nonce", actorKey };
  }
  const verifiedAt = Date.parse(auth.verification.verifiedAt);
  if (!Number.isFinite(verifiedAt)) {
    return {
      ok: false,
      reasonCode: "invalid_verification_timestamp",
      actorKey,
    };
  }
  if (!auth.scopes.includes(requiredScope)) {
    return {
      ok: false,
      reasonCode: "missing_required_scope",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }

  const identity = await ctx.db
    .query("serviceIdentities")
    .withIndex("by_key_id", (q) => q.eq("keyId", actorKey))
    .unique();
  if (!identity) {
    return {
      ok: false,
      reasonCode: "unknown_service_identity",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (
    identity.secretDigest === undefined ||
    !isSecretDigest(identity.secretDigest)
  ) {
    return {
      ok: false,
      reasonCode: "service_identity_missing_secret_digest",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (identity.status !== "active") {
    return {
      ok: false,
      reasonCode: "service_identity_not_active",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (identity.expiresAt !== undefined && identity.expiresAt <= now) {
    return {
      ok: false,
      reasonCode: "service_identity_expired",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (!identity.scopes.includes(requiredScope)) {
    return {
      ok: false,
      reasonCode: "service_identity_missing_scope",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  // Caller-asserted scopes are never authority: they may only narrow the
  // persisted grant, never widen it. Any scope the handoff claims that the
  // persisted identity does not hold fails closed.
  for (const assertedScope of auth.scopes) {
    if (!identity.scopes.includes(assertedScope)) {
      return {
        ok: false,
        reasonCode: "caller_scope_not_granted",
        actorKey,
        tenantId: auth.tenantId,
        connectedSystemId: auth.connectedSystemId,
      };
    }
  }
  if (identity.connectedSystemId !== auth.connectedSystemId) {
    return {
      ok: false,
      reasonCode: "connected_system_mismatch",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }

  const system = await ctx.db.get(identity.connectedSystemId);
  if (!system) {
    return {
      ok: false,
      reasonCode: "unknown_connected_system",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (system.status !== "active") {
    return {
      ok: false,
      reasonCode: "connected_system_not_active",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (system.environment !== auth.environment) {
    return {
      ok: false,
      reasonCode: "environment_mismatch",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (system.tenantId !== auth.tenantId) {
    return {
      ok: false,
      reasonCode: "tenant_mismatch",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }

  const tenant = await ctx.db.get(system.tenantId);
  if (!tenant) {
    return {
      ok: false,
      reasonCode: "unknown_tenant",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (tenant.status !== "active") {
    return {
      ok: false,
      reasonCode: "tenant_not_active",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }
  if (tenant.organizationId !== auth.organizationId) {
    return {
      ok: false,
      reasonCode: "organization_mismatch",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }

  const organization = await ctx.db.get(tenant.organizationId);
  if (!organization || organization.status !== "active") {
    return {
      ok: false,
      reasonCode: "organization_not_active",
      actorKey,
      tenantId: auth.tenantId,
      connectedSystemId: auth.connectedSystemId,
    };
  }

  return {
    ok: true,
    identity,
    system,
    tenant,
    organization,
    actorKey,
  };
}

/* ------------------------------------------------------------------------- */
/* Pricing                                                                   */
/* ------------------------------------------------------------------------- */

/** Select the price version effective at `at` (append-only history). */
export async function lookupPriceVersion(
  ctx: QueryCtx,
  providerKey: string,
  modelKey: string,
  at: number,
): Promise<Doc<"providerPriceVersions"> | undefined> {
  const candidates = await ctx.db
    .query("providerPriceVersions")
    .withIndex("by_provider_key_and_model_key_and_effective_at", (q) =>
      q
        .eq("providerKey", providerKey)
        .eq("modelKey", modelKey)
        .lte("effectiveAt", at),
    )
    .order("desc")
    .take(10);
  return candidates.find(
    (candidate) =>
      candidate.expiresAt === undefined || candidate.expiresAt > at,
  );
}

/** Compute estimated cost in integer micros for a price version. */
export function computeCostMicros(
  price: Doc<"providerPriceVersions">,
  usage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens?: number;
  },
): number {
  const tokenPrice: {
    inputMicrosPerMillionTokens: number;
    outputMicrosPerMillionTokens: number;
    cachedInputMicrosPerMillionTokens?: number;
  } = {
    inputMicrosPerMillionTokens: price.inputMicrosPerMillionTokens,
    outputMicrosPerMillionTokens: price.outputMicrosPerMillionTokens,
  };
  if (price.cachedInputMicrosPerMillionTokens !== undefined) {
    tokenPrice.cachedInputMicrosPerMillionTokens =
      price.cachedInputMicrosPerMillionTokens;
  }
  const tokenUsage: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens?: number;
  } = {
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
  };
  if (usage.cachedInputTokens !== undefined) {
    tokenUsage.cachedInputTokens = usage.cachedInputTokens;
  }
  return estimateTokenCostMicros(tokenUsage, tokenPrice);
}

/** Integer variance between reported and estimated cost, in micros and bps. */
export function billingVariance(
  estimatedCostMicros: number,
  reportedCostMicros: number,
): { varianceMicros: number; varianceBps: number } {
  const varianceMicros = reportedCostMicros - estimatedCostMicros;
  let varianceBps: number;
  if (estimatedCostMicros === 0) {
    varianceBps = reportedCostMicros === 0 ? 0 : 10_000;
  } else {
    varianceBps = Math.round((varianceMicros * 10_000) / estimatedCostMicros);
  }
  return { varianceMicros, varianceBps };
}

/* ------------------------------------------------------------------------- */
/* Budget policy resolution and spend accounting                             */
/* ------------------------------------------------------------------------- */

/**
 * Resolve every active budget policy that applies to a request: tenant scope,
 * system scope, agent scope, and (when present) workflow scope. Returns an
 * empty list when no policy applies; callers must fail closed on an empty list.
 */
export async function resolveBudgetPolicies(
  ctx: QueryCtx,
  tenant: Doc<"tenants">,
  system: Doc<"connectedSystems">,
  aiIdentityKey: string,
  workflowKey: string | undefined,
): Promise<Doc<"budgetPolicies">[]> {
  const found = new Map<Id<"budgetPolicies">, Doc<"budgetPolicies">>();

  const addScope = async (
    scopeKind: Infer<typeof budgetScopeKindValidator>,
    scopeKey: string,
  ): Promise<void> => {
    const rows = await ctx.db
      .query("budgetPolicies")
      .withIndex("by_tenant_id_and_scope_kind_and_scope_key", (q) =>
        q
          .eq("tenantId", tenant._id)
          .eq("scopeKind", scopeKind)
          .eq("scopeKey", scopeKey),
      )
      .collect();
    for (const row of rows) {
      if (row.status !== "active") continue;
      if (
        row.connectedSystemId !== undefined &&
        row.connectedSystemId !== system._id
      ) {
        continue;
      }
      found.set(row._id, row);
    }
  };

  await addScope("tenant", tenant.externalKey);
  await addScope("system", system.externalKey);
  await addScope("agent", aiIdentityKey);
  if (workflowKey !== undefined) {
    await addScope("workflow", workflowKey);
  }

  return [...found.values()];
}

/**
 * Sum spend against a budget policy for one period. Consumed reservations
 * contribute their consumed micros; active reservations contribute their
 * reserved micros; released reservations contribute nothing.
 *
 * Dispatch-aware expiry: a `reserved` reservation holds its reserved micros
 * while it is inside its TTL, or after its TTL only if the attempt was marked
 * dispatched (`dispatchedAt` set) — a dispatched attempt may still have charged
 * the provider. A reservation that was never dispatched and is past its TTL is
 * treated as expired and contributes nothing, even before the sweep runs.
 *
 * Pending-settlement hold: an `expired` reservation carrying
 * `settlementHold: true` (a dispatched attempt whose TTL elapsed) keeps its
 * reserved micros counted until late usage settles the reservation or an
 * authorized operator clears the hold. Explicit release of a dispatched
 * reservation is refused; only an audited reconciliation decision frees it.
 */
export async function computePolicySpend(
  ctx: QueryCtx,
  policy: Doc<"budgetPolicies">,
  periodStart: number,
  periodEnd: number,
  excludeReservationId?: Id<"budgetReservations">,
  now: number = Date.now(),
): Promise<number> {
  if (policy.period === "request") return 0;
  const rows = await ctx.db
    .query("budgetReservations")
    .withIndex("by_tenant_id_and_created_at", (q) =>
      q
        .eq("tenantId", policy.tenantId)
        .gte("createdAt", periodStart)
        .lt("createdAt", periodEnd),
    )
    .collect();

  let spent = 0;
  for (const row of rows) {
    if (
      excludeReservationId !== undefined &&
      row._id === excludeReservationId
    ) {
      continue;
    }
    const allocation = row.allocations.find(
      (a) => a.budgetPolicyId === policy._id && a.periodStart === periodStart,
    );
    if (!allocation) continue;
    if (row.status === "consumed") {
      spent += row.consumedMicros ?? allocation.reservedMicros;
    } else if (row.status === "reserved") {
      // Inside its TTL the reservation is active. Past its TTL it still holds
      // budget only if the attempt was marked dispatched (the provider may
      // have charged); an undispatched reservation past TTL is treated as
      // expired and frees its budget even before the sweep runs.
      if (row.expiresAt > now || row.dispatchedAt !== undefined) {
        spent += allocation.reservedMicros;
      }
    } else if (row.settlementHold === true) {
      // A swept hold on a dispatched attempt: the provider may still have
      // charged, so the reserved micros stay committed until late usage
      // settles the reservation or an authorized operator clears the hold.
      spent += allocation.reservedMicros;
    }
  }
  return spent;
}

/** Whether an actor may modify a budget policy. AI agents never may. */
export function canActorModifyBudget(
  actor: ActorInput,
  scopeKind: Infer<typeof budgetScopeKindValidator>,
  scopeKey: string,
): { allowed: boolean; reasonCode: string } {
  if (actor.actorType === "ai_agent") {
    return { allowed: false, reasonCode: "agent_cannot_modify_budget" };
  }
  if (
    scopeKind === "agent" &&
    actor.actorType === "service" &&
    actor.actorKey === scopeKey
  ) {
    return { allowed: false, reasonCode: "self_budget_modification_denied" };
  }
  return { allowed: true, reasonCode: "budget_modification_allowed" };
}
