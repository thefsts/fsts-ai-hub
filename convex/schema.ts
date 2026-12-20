import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

const status = v.union(
  v.literal("active"),
  v.literal("suspended"),
  v.literal("disabled"),
);
const environment = v.union(
  v.literal("development"),
  v.literal("staging"),
  v.literal("production"),
);
const ownershipKind = v.union(
  v.literal("fsts_owned"),
  v.literal("client_owned"),
  v.literal("partner_owned"),
);
const budgetAction = v.union(
  v.literal("warn"),
  v.literal("throttle"),
  v.literal("require_approval"),
  v.literal("block"),
);
const budgetScopeKind = v.union(
  v.literal("tenant"),
  v.literal("system"),
  v.literal("agent"),
  v.literal("workflow"),
);
const budgetPeriod = v.union(
  v.literal("request"),
  v.literal("daily"),
  v.literal("weekly"),
  v.literal("monthly"),
);
const reservationStatus = v.union(
  v.literal("reserved"),
  v.literal("consumed"),
  v.literal("released"),
  v.literal("expired"),
);
const attemptKind = v.union(
  v.literal("initial"),
  v.literal("retry"),
  v.literal("fallback"),
);
const anomalyType = v.union(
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
const anomalySeverity = v.union(
  v.literal("info"),
  v.literal("low"),
  v.literal("medium"),
  v.literal("high"),
  v.literal("critical"),
);
const reportedUsageValue = v.union(v.string(), v.number(), v.boolean());

export default defineSchema({
  organizations: defineTable({
    externalKey: v.string(),
    name: v.string(),
    status,
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_external_key", ["externalKey"]),

  tenants: defineTable({
    organizationId: v.id("organizations"),
    externalKey: v.string(),
    name: v.string(),
    ownershipKind,
    status,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_organization_id", ["organizationId"])
    .index("by_organization_id_and_external_key", [
      "organizationId",
      "externalKey",
    ]),

  connectedSystems: defineTable({
    tenantId: v.id("tenants"),
    externalKey: v.string(),
    displayName: v.string(),
    ownershipKind,
    environment,
    status,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tenant_id", ["tenantId"])
    .index("by_tenant_id_and_external_key", ["tenantId", "externalKey"]),

  serviceIdentities: defineTable({
    connectedSystemId: v.id("connectedSystems"),
    keyId: v.string(),
    secretDigest: v.string(),
    scopes: v.array(v.string()),
    status,
    expiresAt: v.optional(v.number()),
    lastUsedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_key_id", ["keyId"])
    .index("by_connected_system_id", ["connectedSystemId"]),

  providerPriceVersions: defineTable({
    providerKey: v.string(),
    modelKey: v.string(),
    currency: v.string(),
    inputMicrosPerMillionTokens: v.number(),
    outputMicrosPerMillionTokens: v.number(),
    cachedInputMicrosPerMillionTokens: v.optional(v.number()),
    effectiveAt: v.number(),
    expiresAt: v.optional(v.number()),
    source: v.string(),
    verifiedAt: v.number(),
  }).index("by_provider_key_and_model_key_and_effective_at", [
    "providerKey",
    "modelKey",
    "effectiveAt",
  ]),

  budgetPolicies: defineTable({
    tenantId: v.id("tenants"),
    connectedSystemId: v.optional(v.id("connectedSystems")),
    scopeKind: v.union(
      v.literal("tenant"),
      v.literal("system"),
      v.literal("agent"),
      v.literal("workflow"),
    ),
    scopeKey: v.string(),
    period: v.union(
      v.literal("request"),
      v.literal("daily"),
      v.literal("weekly"),
      v.literal("monthly"),
    ),
    currency: v.string(),
    limitMicros: v.number(),
    warningThresholdBps: v.number(),
    action: budgetAction,
    status,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tenant_id", ["tenantId"])
    .index("by_tenant_id_and_scope_kind_and_scope_key", [
      "tenantId",
      "scopeKind",
      "scopeKey",
    ]),

  aiUsageRecords: defineTable({
    tenantId: v.id("tenants"),
    connectedSystemId: v.id("connectedSystems"),
    correlationId: v.string(),
    idempotencyKey: v.string(),
    aiIdentityKey: v.string(),
    agentVersion: v.string(),
    workflowKey: v.optional(v.string()),
    providerKey: v.string(),
    modelKey: v.string(),
    routingTier: v.number(),
    inputTokens: v.number(),
    outputTokens: v.number(),
    cachedInputTokens: v.number(),
    retryCount: v.number(),
    toolCallCount: v.number(),
    estimatedCostMicros: v.number(),
    actualCostMicros: v.optional(v.number()),
    currency: v.string(),
    outcome: v.union(
      v.literal("succeeded"),
      v.literal("failed"),
      v.literal("blocked"),
      v.literal("cancelled"),
    ),
    occurredAt: v.number(),
    /**
     * Cost-pipeline fields. All optional so pre-existing Phase 1 rows remain
     * valid; rows written by the authenticated usage-ingestion pipeline always
     * carry them.
     *
     * `estimatedCostMicros` is the Hub's estimate at the preserved price
     * version. `actualCostMicros` is the provider-reported / reconciled cost.
     * `providerReportedUsage` is the redacted provider usage payload, stored
     * separately from the Hub's own token counts and estimate.
     */
    environment: v.optional(environment),
    systemOwnership: v.optional(ownershipKind),
    priceVersionId: v.optional(v.id("providerPriceVersions")),
    priceVersionEffectiveAt: v.optional(v.number()),
    providerReportedUsage: v.optional(v.record(v.string(), reportedUsageValue)),
    idempotencyPayloadDigest: v.optional(v.string()),
    reservationId: v.optional(v.id("budgetReservations")),
    executionKey: v.optional(v.string()),
    attemptKey: v.optional(v.string()),
    attemptKind: v.optional(attemptKind),
    attemptIndex: v.optional(v.number()),
    latencyMs: v.optional(v.number()),
    routingReason: v.optional(v.string()),
  })
    .index("by_tenant_id_and_occurred_at", ["tenantId", "occurredAt"])
    .index("by_connected_system_id_and_occurred_at", [
      "connectedSystemId",
      "occurredAt",
    ])
    .index("by_tenant_id_and_idempotency_key", ["tenantId", "idempotencyKey"])
    .index("by_correlation_id", ["correlationId"]),

  /**
   * Durable budget reservations. One row per reserved execution, holding one
   * allocation per applicable budget policy. The reservation is created before
   * execution and finalized (consumed) by the usage-ingestion mutation, or
   * released / expired when the execution is abandoned.
   *
   * Convex mutations are serializable transactions with optimistic concurrency
   * control, so two concurrent reservations that read the same spend cannot
   * both commit: the conflicting one retries and re-reads the committed spend.
   */
  budgetReservations: defineTable({
    tenantId: v.id("tenants"),
    connectedSystemId: v.id("connectedSystems"),
    correlationId: v.string(),
    idempotencyKey: v.string(),
    idempotencyPayloadDigest: v.string(),
    executionKey: v.optional(v.string()),
    attemptKey: v.optional(v.string()),
    attemptKind: v.optional(attemptKind),
    attemptIndex: v.optional(v.number()),
    aiIdentityKey: v.string(),
    agentVersion: v.string(),
    workflowKey: v.optional(v.string()),
    providerKey: v.string(),
    modelKey: v.string(),
    routingTier: v.number(),
    priceVersionId: v.id("providerPriceVersions"),
    priceVersionEffectiveAt: v.number(),
    currency: v.string(),
    estimatedCostMicros: v.number(),
    status: reservationStatus,
    allocations: v.array(
      v.object({
        budgetPolicyId: v.id("budgetPolicies"),
        scopeKind: budgetScopeKind,
        scopeKey: v.string(),
        period: budgetPeriod,
        periodStart: v.number(),
        periodEnd: v.number(),
        reservedMicros: v.number(),
        softLimitMicros: v.number(),
        hardLimitMicros: v.number(),
      }),
    ),
    consumedMicros: v.optional(v.number()),
    releasedMicros: v.optional(v.number()),
    overageMicros: v.optional(v.number()),
    usageRecordId: v.optional(v.id("aiUsageRecords")),
    finalizationPayloadDigest: v.optional(v.string()),
    releaseReason: v.optional(v.string()),
    createdAt: v.number(),
    expiresAt: v.number(),
    finalizedAt: v.optional(v.number()),
  })
    .index("by_tenant_id_and_idempotency_key", ["tenantId", "idempotencyKey"])
    .index("by_tenant_id_and_attempt_key", ["tenantId", "attemptKey"])
    .index("by_tenant_id_and_execution_key", ["tenantId", "executionKey"])
    .index("by_tenant_id_and_created_at", ["tenantId", "createdAt"])
    .index("by_status_and_expires_at", ["status", "expiresAt"])
    .index("by_correlation_id", ["correlationId"]),

  /**
   * Cost Guard anomaly records. These are persisted findings from the Hub's
   * own cost signals (including provider-reported usage supplied at ingestion).
   * They do NOT claim live billing-provider reconciliation.
   */
  costAnomalies: defineTable({
    tenantId: v.id("tenants"),
    connectedSystemId: v.optional(v.id("connectedSystems")),
    aiIdentityKey: v.optional(v.string()),
    type: anomalyType,
    severity: anomalySeverity,
    description: v.string(),
    observedValue: v.number(),
    expectedValue: v.optional(v.number()),
    currency: v.optional(v.string()),
    correlationId: v.string(),
    usageRecordId: v.optional(v.id("aiUsageRecords")),
    source: v.string(),
    acknowledged: v.boolean(),
    detectedAt: v.number(),
  })
    .index("by_tenant_id_and_detected_at", ["tenantId", "detectedAt"])
    .index("by_tenant_id_and_type", ["tenantId", "type"])
    .index("by_correlation_id", ["correlationId"]),

  /**
   * Reconciliation records comparing Hub-estimated cost with a reported cost.
   * `source` is always an explicit non-live origin (manual report or imported
   * provider report). Live billing-provider ingestion is out of scope.
   */
  billingReconciliations: defineTable({
    tenantId: v.id("tenants"),
    connectedSystemId: v.optional(v.id("connectedSystems")),
    providerKey: v.string(),
    periodStart: v.number(),
    periodEnd: v.number(),
    currency: v.string(),
    estimatedCostMicros: v.number(),
    reportedCostMicros: v.number(),
    varianceMicros: v.number(),
    varianceBps: v.number(),
    mismatchDetected: v.boolean(),
    usageRecordCount: v.number(),
    source: v.string(),
    correlationId: v.string(),
    reconciledAt: v.number(),
  })
    .index("by_tenant_id_and_period_start", ["tenantId", "periodStart"])
    .index("by_correlation_id", ["correlationId"]),

  auditEvents: defineTable({
    tenantId: v.optional(v.id("tenants")),
    connectedSystemId: v.optional(v.id("connectedSystems")),
    correlationId: v.string(),
    eventType: v.string(),
    actorType: v.union(
      v.literal("service"),
      v.literal("human"),
      v.literal("system"),
    ),
    actorKey: v.string(),
    outcome: v.union(
      v.literal("allowed"),
      v.literal("denied"),
      v.literal("failed"),
    ),
    reasonCode: v.string(),
    policyVersion: v.optional(v.string()),
    metadata: v.optional(v.record(v.string(), v.string())),
    occurredAt: v.number(),
  })
    .index("by_correlation_id", ["correlationId"])
    .index("by_tenant_id_and_occurred_at", ["tenantId", "occurredAt"]),
});
