import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";
import {
  anomalySeverityValidator,
  attemptKindValidator,
  anomalyTypeValidator,
  auditMetadataValidator,
  budgetActionValidator,
  budgetPeriodValidator,
  budgetScopeKindValidator,
  emergencyScopeValidator,
  environmentValidator,
  ingressReceiptValidator,
  ownershipKindValidator,
  rateLimitScopeValidator,
  reportedUsageValueValidator,
  reservationStatusValidator,
  rotationValidator,
  serviceIdentityStatusValidator,
  signingAlgorithmValidator,
  statusValidator,
} from "./lib/validators";

export default defineSchema({
  organizations: defineTable({
    externalKey: v.string(),
    name: v.string(),
    status: statusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_external_key", ["externalKey"]),

  tenants: defineTable({
    organizationId: v.id("organizations"),
    externalKey: v.string(),
    name: v.string(),
    ownershipKind: ownershipKindValidator,
    status: statusValidator,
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
    ownershipKind: ownershipKindValidator,
    environment: environmentValidator,
    status: statusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tenant_id", ["tenantId"])
    .index("by_tenant_id_and_external_key", ["tenantId", "externalKey"]),

  /**
   * Machine-to-machine service identities.
   *
   * Signing is asymmetric: the service holds the private key and the Hub
   * stores only the public verification key (`publicKey`, base64url SPKI DER).
   * `secretDigest` is retained for legacy shared-credential comparison only
   * and is never used to verify a request signature. Plaintext secrets and
   * private keys are never stored.
   */
  serviceIdentities: defineTable({
    organizationId: v.id("organizations"),
    tenantId: v.id("tenants"),
    connectedSystemId: v.id("connectedSystems"),
    environment: environmentValidator,
    keyId: v.string(),
    algorithm: signingAlgorithmValidator,
    publicKey: v.string(),
    publicKeyFingerprint: v.string(),
    secretDigest: v.optional(v.string()),
    scopes: v.array(v.string()),
    status: serviceIdentityStatusValidator,
    version: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.optional(v.number()),
    lastUsedAt: v.optional(v.number()),
    rotation: v.optional(rotationValidator),
    revokedAt: v.optional(v.number()),
    revokedReason: v.optional(v.string()),
    suspendedAt: v.optional(v.number()),
    suspendedReason: v.optional(v.string()),
    auditMetadata: v.optional(auditMetadataValidator),
  })
    .index("by_key_id", ["keyId"])
    .index("by_connected_system_id", ["connectedSystemId"])
    .index("by_tenant_id", ["tenantId"])
    .index("by_tenant_id_and_key_id", ["tenantId", "keyId"])
    .index("by_tenant_id_and_status", ["tenantId", "status"])
    .index("by_status_and_expires_at", ["status", "expiresAt"]),

  /**
   * Durable nonce replay store. A nonce is scoped to the service identity and
   * its tenant/system boundary. Claiming is a single-document insert inside a
   * serializable mutation, so two concurrent claims cannot both succeed.
   */
  serviceRequestNonces: defineTable({
    scopeKey: v.string(),
    nonce: v.string(),
    claimedAt: v.number(),
    expiresAt: v.number(),
    correlationId: v.string(),
  })
    .index("by_scope_key_and_nonce", ["scopeKey", "nonce"])
    .index("by_expires_at", ["expiresAt"]),

  /**
   * Durable idempotency records. Only the minimum redacted request metadata is
   * persisted: the scope key, the idempotency key, the SHA-256 digest of the
   * canonical request, and the redacted receipt. No raw bodies, signatures,
   * nonces, or secrets are stored.
   */
  ingressIdempotencyRecords: defineTable({
    scopeKey: v.string(),
    idempotencyKey: v.string(),
    requestDigest: v.string(),
    status: v.union(v.literal("completed")),
    correlationId: v.string(),
    receipt: ingressReceiptValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_scope_key_and_idempotency_key", ["scopeKey", "idempotencyKey"])
    .index("by_expires_at", ["expiresAt"]),

  /**
   * Fixed-window rate-limit counters. One document per (scope, target, window).
   * Reads and increments happen inside the serializable authorization mutation.
   */
  ingressRateLimits: defineTable({
    bucketKey: v.string(),
    scope: rateLimitScopeValidator,
    targetKey: v.string(),
    windowStart: v.number(),
    windowMs: v.number(),
    count: v.number(),
    limit: v.number(),
    updatedAt: v.number(),
    expiresAt: v.number(),
  })
    .index("by_bucket_key", ["bucketKey"])
    .index("by_expires_at", ["expiresAt"]),

  /** Persisted, operator-configurable rate-limit limits. */
  rateLimitPolicies: defineTable({
    scope: rateLimitScopeValidator,
    targetKey: v.string(),
    limit: v.number(),
    windowMs: v.number(),
    status: statusValidator,
    createdAt: v.number(),
    updatedAt: v.number(),
  }).index("by_scope_and_target_key", ["scope", "targetKey"]),

  /**
   * Emergency controls: global emergency stop, tenant suspension, connected
   * system suspension, and service identity suspension. Fail-closed: an
   * unknown or unreadable state denies.
   */
  emergencyControls: defineTable({
    scope: emergencyScopeValidator,
    targetKey: v.string(),
    active: v.boolean(),
    reason: v.string(),
    issuedBy: v.string(),
    issuedAt: v.number(),
    liftedAt: v.optional(v.number()),
    liftedBy: v.optional(v.string()),
    expiresAt: v.optional(v.number()),
    correlationId: v.string(),
  })
    .index("by_scope_and_target_key", ["scope", "targetKey"])
    .index("by_scope_and_target_key_and_active", [
      "scope",
      "targetKey",
      "active",
    ])
    .index("by_active", ["active"]),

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
    action: budgetActionValidator,
    status: statusValidator,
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
    environment: v.optional(environmentValidator),
    systemOwnership: v.optional(ownershipKindValidator),
    priceVersionId: v.optional(v.id("providerPriceVersions")),
    priceVersionEffectiveAt: v.optional(v.number()),
    providerReportedUsage: v.optional(
      v.record(v.string(), reportedUsageValueValidator),
    ),
    idempotencyPayloadDigest: v.optional(v.string()),
    reservationId: v.optional(v.id("budgetReservations")),
    executionKey: v.optional(v.string()),
    attemptKey: v.optional(v.string()),
    attemptKind: v.optional(attemptKindValidator),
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
    attemptKind: v.optional(attemptKindValidator),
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
    status: reservationStatusValidator,
    allocations: v.array(
      v.object({
        budgetPolicyId: v.id("budgetPolicies"),
        scopeKind: budgetScopeKindValidator,
        scopeKey: v.string(),
        period: budgetPeriodValidator,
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
    /**
     * Durable dispatch marker. Set by the execution gateway immediately before
     * the provider call is issued (`markAttemptDispatched`). Once set, the
     * attempt may have reached the provider, so its reservation can no longer
     * be freed by TTL expiry alone: expiry turns it into a pending-settlement
     * hold instead. A reservation that was never marked dispatched expires
     * normally and frees its budget.
     */
    dispatchedAt: v.optional(v.number()),
    /**
     * Pending-settlement hold. When a dispatched attempt's reservation TTL
     * elapses, the reservation is `expired` but the provider may still have
     * charged. The hold keeps the reserved micros counted against every
     * applicable budget until either late usage settles the reservation
     * (`consumed`) or an authorized operator clears the hold. Only a service
     * identity holding the `ai:cost:hold:clear` scope may clear it, and the
     * clearing decision is audited.
     */
    settlementHold: v.optional(v.boolean()),
    holdClearedAt: v.optional(v.number()),
    holdClearedBy: v.optional(v.string()),
    holdClearedApprover: v.optional(v.string()),
    holdClearReason: v.optional(v.string()),
    createdAt: v.number(),
    expiresAt: v.number(),
    finalizedAt: v.optional(v.number()),
  })
    .index("by_tenant_id_and_idempotency_key", ["tenantId", "idempotencyKey"])
    .index("by_tenant_id_and_attempt_key", ["tenantId", "attemptKey"])
    .index("by_tenant_id_and_execution_key", ["tenantId", "executionKey"])
    .index("by_tenant_id_and_created_at", ["tenantId", "createdAt"])
    .index("by_status_and_expires_at", ["status", "expiresAt"])
    .index("by_tenant_id_and_settlement_hold", ["tenantId", "settlementHold"])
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
    type: anomalyTypeValidator,
    severity: anomalySeverityValidator,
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
    traceId: v.optional(v.string()),
    environment: v.optional(v.string()),
    /** SHA-256 over the canonical event content chained to `previousHash`. */
    integrityHash: v.optional(v.string()),
    /** Integrity hash of the prior event in the tenant's audit chain. */
    previousHash: v.optional(v.string()),
  })
    .index("by_correlation_id", ["correlationId"])
    .index("by_tenant_id_and_occurred_at", ["tenantId", "occurredAt"]),
});
