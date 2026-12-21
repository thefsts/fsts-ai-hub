/**
 * FSTS AI Hub — Authenticated usage ingestion and reservation finalization.
 *
 * `ingestUsage` is the single internal mutation that records authenticated AI
 * usage. It:
 *
 *   1. binds the Chat 1 authentication handoff context to persisted state;
 *   2. finalizes the budget reservation created before execution (consuming the
 *      reserved micros and computing the final cost against the price version
 *      that was preserved on the reservation);
 *   3. persists the `aiUsageRecords` row with the Hub's estimated cost and the
 *      redacted provider-reported usage stored SEPARATELY;
 *   4. is idempotent: a repeated ingestion with the same idempotency key and the
 *      same payload is a duplicate and never double-charges; the same key with
 *      a different payload is a conflict and is denied;
 *   5. records Cost Guard anomalies (overage beyond the reservation, and
 *      provider-billing mismatch against the Hub estimate) without claiming
 *      live billing-provider reconciliation;
 *   6. writes auditable events for accepted usage, duplicates, conflicts,
 *      finalization, denials, and anomalies.
 *
 * There is no public ingestion endpoint. The mutation is internal by default
 * and requires the `ai:usage:write` scope on both the handoff context and the
 * persisted service identity.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import type { Infer } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";
import {
  DEFAULT_BILLING_TOLERANCE_BPS,
  authContextValidator,
  billingVariance,
  computeCostMicros,
  insertAnomaly,
  reportedUsageValidator,
  resolveAuthContext,
  sanitizeReportedUsage,
  stableDigest,
  writeAuditEvent,
} from "./lib";

const usageOutcomeValidator = v.union(
  v.literal("succeeded"),
  v.literal("failed"),
  v.literal("blocked"),
  v.literal("cancelled"),
);

const usagePayloadValidator = v.object({
  reservationId: v.id("budgetReservations"),
  /** Optional cross-check: must equal the reservation's attempt key. */
  attemptKey: v.optional(v.string()),
  aiIdentityKey: v.string(),
  agentVersion: v.string(),
  workflowKey: v.optional(v.string()),
  providerKey: v.string(),
  modelKey: v.string(),
  inputTokens: v.number(),
  outputTokens: v.number(),
  cachedInputTokens: v.optional(v.number()),
  retryCount: v.number(),
  toolCallCount: v.number(),
  latencyMs: v.optional(v.number()),
  outcome: usageOutcomeValidator,
  providerReportedUsage: v.optional(reportedUsageValidator),
  reportedCostMicros: v.optional(v.number()),
  occurredAt: v.number(),
});

const ingestionResultValidator = v.object({
  status: v.union(
    v.literal("ingested"),
    v.literal("duplicate"),
    v.literal("denied"),
    v.literal("conflict"),
  ),
  reasonCode: v.string(),
  usageRecordId: v.optional(v.id("aiUsageRecords")),
  reservationId: v.optional(v.id("budgetReservations")),
  estimatedCostMicros: v.optional(v.number()),
  actualCostMicros: v.optional(v.number()),
  overageMicros: v.optional(v.number()),
  anomalyCount: v.optional(v.number()),
});

type IngestionResult = Infer<typeof ingestionResultValidator>;

/**
 * Ingest authenticated AI usage and finalize its budget reservation.
 * Internal only.
 */
export const ingestUsage = internalMutation({
  args: {
    auth: authContextValidator,
    usage: usagePayloadValidator,
  },
  returns: ingestionResultValidator,
  handler: async (ctx, args): Promise<IngestionResult> => {
    const { auth, usage } = args;
    const now = Date.now();

    const binding = await resolveAuthContext(ctx, auth, "ai:usage:write", now);
    if (!binding.ok) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenantId,
        connectedSystemId: binding.connectedSystemId,
        correlationId: auth.correlationId,
        eventType: "cost.authorization_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: binding.reasonCode,
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: binding.reasonCode };
    }

    const { tenant, system } = binding;
    const cachedInputTokens = usage.cachedInputTokens ?? 0;

    // Validate numeric inputs before any persistence. Invalid values fail
    // closed rather than being coerced.
    const numericFields: [number, string][] = [
      [usage.inputTokens, "inputTokens"],
      [usage.outputTokens, "outputTokens"],
      [cachedInputTokens, "cachedInputTokens"],
      [usage.retryCount, "retryCount"],
      [usage.toolCallCount, "toolCallCount"],
      [usage.occurredAt, "occurredAt"],
    ];
    if (usage.latencyMs !== undefined) {
      numericFields.push([usage.latencyMs, "latencyMs"]);
    }
    if (usage.reportedCostMicros !== undefined) {
      numericFields.push([usage.reportedCostMicros, "reportedCostMicros"]);
    }
    for (const [value, field] of numericFields) {
      if (!Number.isSafeInteger(value) || value < 0) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.usage_denied",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "invalid_usage_payload",
          metadata: { field },
          occurredAt: now,
        });
        return {
          status: "denied" as const,
          reasonCode: "invalid_usage_payload",
        };
      }
    }

    // Provider-reported usage is redacted and bounded before it is hashed or
    // stored. Prompts, responses, credentials, and content-bearing keys never
    // reach persistence.
    const sanitizedReportedUsage = sanitizeReportedUsage(
      usage.providerReportedUsage,
    );

    const digest = stableDigest({
      kind: "usage",
      tenantId: tenant._id,
      connectedSystemId: system._id,
      reservationId: usage.reservationId,
      aiIdentityKey: usage.aiIdentityKey,
      agentVersion: usage.agentVersion,
      workflowKey: usage.workflowKey ?? null,
      providerKey: usage.providerKey,
      modelKey: usage.modelKey,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedInputTokens,
      retryCount: usage.retryCount,
      toolCallCount: usage.toolCallCount,
      latencyMs: usage.latencyMs ?? null,
      outcome: usage.outcome,
      providerReportedUsage: sanitizedReportedUsage ?? null,
      reportedCostMicros: usage.reportedCostMicros ?? null,
      occurredAt: usage.occurredAt,
    });

    // Idempotency: one usage record per (tenant, idempotency key).
    const existingUsage = await ctx.db
      .query("aiUsageRecords")
      .withIndex("by_tenant_id_and_idempotency_key", (q) =>
        q.eq("tenantId", tenant._id).eq("idempotencyKey", auth.idempotencyKey),
      )
      .first();

    if (existingUsage) {
      if (existingUsage.idempotencyPayloadDigest !== digest) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.ingestion_conflict",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "idempotency_key_conflict",
          metadata: {
            idempotencyKey: auth.idempotencyKey,
            existingUsageRecordId: existingUsage._id,
          },
          occurredAt: now,
        });
        return {
          status: "conflict" as const,
          reasonCode: "idempotency_key_conflict",
        };
      }
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.usage_duplicate",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "allowed",
        reasonCode: "duplicate_usage_ingestion",
        metadata: {
          idempotencyKey: auth.idempotencyKey,
          usageRecordId: existingUsage._id,
          reservationId: existingUsage.reservationId,
        },
        occurredAt: now,
      });
      const duplicateResult: {
        status: "duplicate";
        reasonCode: string;
        usageRecordId: typeof existingUsage._id;
        reservationId?: typeof existingUsage.reservationId;
        estimatedCostMicros: number;
        actualCostMicros?: number;
      } = {
        status: "duplicate",
        reasonCode: "duplicate_usage_ingestion",
        usageRecordId: existingUsage._id,
        estimatedCostMicros: existingUsage.estimatedCostMicros,
      };
      if (existingUsage.reservationId !== undefined) {
        duplicateResult.reservationId = existingUsage.reservationId;
      }
      if (existingUsage.actualCostMicros !== undefined) {
        duplicateResult.actualCostMicros = existingUsage.actualCostMicros;
      }
      return duplicateResult;
    }

    const reservation = await ctx.db.get(usage.reservationId);
    if (
      !reservation ||
      reservation.tenantId !== tenant._id ||
      reservation.connectedSystemId !== system._id
    ) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.usage_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_not_found",
        metadata: { reservationId: usage.reservationId },
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: "reservation_not_found" };
    }

    if (reservation.status === "consumed") {
      // A different idempotency key trying to finalize an already-consumed
      // reservation is a conflict, never a second charge.
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.ingestion_conflict",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_already_finalized",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return {
        status: "conflict" as const,
        reasonCode: "reservation_already_finalized",
      };
    }

    // Late usage settlement. A reservation that expired (an abandoned attempt
    // that never reached the provider), was released, or is a durable
    // `pending_settlement` hold (a dispatched attempt whose TTL elapsed with an
    // unknown outcome) may still be followed by real provider usage. Settling
    // it records the true cost exactly once: the reservation transitions to
    // `consumed`, and spend accounting counts `consumedMicros` once instead of
    // the released/expired/held reservation. This is NOT a second charge — the
    // reservation was never consumed before.
    const lateSettlement =
      reservation.status === "expired" ||
      reservation.status === "released" ||
      reservation.status === "pending_settlement";

    if (
      usage.attemptKey !== undefined &&
      reservation.attemptKey !== undefined &&
      usage.attemptKey !== reservation.attemptKey
    ) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.usage_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "attempt_mismatch",
        metadata: {
          reservationId: reservation._id,
          reservationAttemptKey: reservation.attemptKey,
          suppliedAttemptKey: usage.attemptKey,
        },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "attempt_mismatch",
      };
    }

    // The usage payload must describe the same execution the reservation was
    // created for.
    if (
      reservation.aiIdentityKey !== usage.aiIdentityKey ||
      reservation.agentVersion !== usage.agentVersion ||
      reservation.providerKey !== usage.providerKey ||
      reservation.modelKey !== usage.modelKey ||
      (reservation.workflowKey ?? null) !== (usage.workflowKey ?? null)
    ) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.usage_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_payload_mismatch",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "reservation_payload_mismatch",
      };
    }

    // Historical pricing reproduction: the final cost is computed against the
    // exact price version preserved on the reservation, never against whatever
    // price happens to be current now.
    const price = await ctx.db.get(reservation.priceVersionId);
    if (!price) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.price_missing",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "price_version_missing",
        metadata: {
          reservationId: reservation._id,
          priceVersionId: reservation.priceVersionId,
        },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "price_version_missing",
      };
    }

    let estimatedCostMicros: number;
    try {
      estimatedCostMicros = computeCostMicros(price, {
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cachedInputTokens,
      });
    } catch {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.usage_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "invalid_token_usage",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "invalid_token_usage",
      };
    }

    const actualCostMicros = usage.reportedCostMicros;
    const overageMicros = Math.max(
      0,
      estimatedCostMicros - reservation.estimatedCostMicros,
    );

    const usageDoc: {
      tenantId: typeof tenant._id;
      connectedSystemId: typeof system._id;
      correlationId: string;
      idempotencyKey: string;
      aiIdentityKey: string;
      agentVersion: string;
      workflowKey?: string;
      providerKey: string;
      modelKey: string;
      routingTier: number;
      inputTokens: number;
      outputTokens: number;
      cachedInputTokens: number;
      retryCount: number;
      toolCallCount: number;
      estimatedCostMicros: number;
      actualCostMicros?: number;
      currency: string;
      outcome: typeof usage.outcome;
      occurredAt: number;
      environment: typeof system.environment;
      systemOwnership: typeof system.ownershipKind;
      priceVersionId: typeof reservation.priceVersionId;
      priceVersionEffectiveAt: number;
      providerReportedUsage?: Record<string, string | number | boolean>;
      idempotencyPayloadDigest: string;
      reservationId: typeof reservation._id;
      executionKey?: string;
      attemptKey?: string;
      attemptKind?: "initial" | "retry" | "fallback";
      attemptIndex?: number;
      latencyMs?: number;
    } = {
      tenantId: tenant._id,
      connectedSystemId: system._id,
      correlationId: auth.correlationId,
      idempotencyKey: auth.idempotencyKey,
      aiIdentityKey: usage.aiIdentityKey,
      agentVersion: usage.agentVersion,
      providerKey: usage.providerKey,
      modelKey: usage.modelKey,
      routingTier: reservation.routingTier,
      inputTokens: usage.inputTokens,
      outputTokens: usage.outputTokens,
      cachedInputTokens,
      retryCount: usage.retryCount,
      toolCallCount: usage.toolCallCount,
      estimatedCostMicros,
      currency: reservation.currency,
      outcome: usage.outcome,
      occurredAt: usage.occurredAt,
      environment: system.environment,
      systemOwnership: system.ownershipKind,
      priceVersionId: reservation.priceVersionId,
      priceVersionEffectiveAt: reservation.priceVersionEffectiveAt,
      idempotencyPayloadDigest: digest,
      reservationId: reservation._id,
    };
    if (usage.workflowKey !== undefined)
      usageDoc.workflowKey = usage.workflowKey;
    if (reservation.executionKey !== undefined)
      usageDoc.executionKey = reservation.executionKey;
    if (reservation.attemptKey !== undefined)
      usageDoc.attemptKey = reservation.attemptKey;
    if (reservation.attemptKind !== undefined)
      usageDoc.attemptKind = reservation.attemptKind;
    if (reservation.attemptIndex !== undefined)
      usageDoc.attemptIndex = reservation.attemptIndex;
    if (actualCostMicros !== undefined)
      usageDoc.actualCostMicros = actualCostMicros;
    if (sanitizedReportedUsage !== undefined) {
      usageDoc.providerReportedUsage = sanitizedReportedUsage;
    }
    if (usage.latencyMs !== undefined) usageDoc.latencyMs = usage.latencyMs;

    const usageRecordId = await ctx.db.insert("aiUsageRecords", usageDoc);

    await ctx.db.patch(reservation._id, {
      status: "consumed",
      consumedMicros: estimatedCostMicros,
      ...(overageMicros > 0 ? { overageMicros } : {}),
      usageRecordId,
      finalizationPayloadDigest: digest,
      finalizedAt: now,
    });

    let anomalyCount = 0;

    if (overageMicros > 0) {
      const anomalyId = await insertAnomaly(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        aiIdentityKey: usage.aiIdentityKey,
        type: "budget_overage",
        severity: "medium",
        description:
          "Finalized usage cost exceeded the reserved budget estimate",
        observedValue: estimatedCostMicros,
        expectedValue: reservation.estimatedCostMicros,
        currency: reservation.currency,
        correlationId: auth.correlationId,
        usageRecordId,
        source: "cost_pipeline",
        detectedAt: now,
      });
      anomalyCount += 1;
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.anomaly_recorded",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "allowed",
        reasonCode: "budget_overage_recorded",
        metadata: {
          anomalyId,
          anomalyType: "budget_overage",
          reservationId: reservation._id,
          usageRecordId,
          reservedMicros: reservation.estimatedCostMicros,
          finalizedMicros: estimatedCostMicros,
          overageMicros,
        },
        occurredAt: now,
      });
    }

    if (actualCostMicros !== undefined) {
      const variance = billingVariance(estimatedCostMicros, actualCostMicros);
      if (Math.abs(variance.varianceBps) > DEFAULT_BILLING_TOLERANCE_BPS) {
        const anomalyId = await insertAnomaly(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          aiIdentityKey: usage.aiIdentityKey,
          type: "provider_billing_mismatch",
          severity: Math.abs(variance.varianceBps) > 2_000 ? "high" : "medium",
          description:
            "Provider-reported cost differs from the Hub estimate at the preserved price version",
          observedValue: actualCostMicros,
          expectedValue: estimatedCostMicros,
          currency: reservation.currency,
          correlationId: auth.correlationId,
          usageRecordId,
          source: "usage_ingestion",
          detectedAt: now,
        });
        anomalyCount += 1;
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.anomaly_recorded",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "allowed",
          reasonCode: "provider_billing_mismatch_recorded",
          metadata: {
            anomalyId,
            anomalyType: "provider_billing_mismatch",
            usageRecordId,
            estimatedCostMicros,
            reportedCostMicros: actualCostMicros,
            varianceMicros: variance.varianceMicros,
            varianceBps: variance.varianceBps,
          },
          occurredAt: now,
        });
      }
    }

    if (lateSettlement) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.late_usage_settled",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "allowed",
        reasonCode:
          reservation.status === "expired"
            ? "late_usage_after_expiry"
            : reservation.status === "pending_settlement"
              ? "late_usage_after_hold"
              : "late_usage_after_release",
        metadata: {
          reservationId: reservation._id,
          usageRecordId,
          previousStatus: reservation.status,
          consumedMicros: estimatedCostMicros,
          attemptKey: reservation.attemptKey ?? "unattributed",
        },
        occurredAt: now,
      });
    }

    await writeAuditEvent(ctx, {
      tenantId: tenant._id,
      connectedSystemId: system._id,
      correlationId: auth.correlationId,
      eventType: "cost.reservation_finalized",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "reservation_consumed",
      metadata: {
        reservationId: reservation._id,
        usageRecordId,
        reservedMicros: reservation.estimatedCostMicros,
        consumedMicros: estimatedCostMicros,
        overageMicros,
        priceVersionId: reservation.priceVersionId,
        priceVersionEffectiveAt: reservation.priceVersionEffectiveAt,
        executionKey: reservation.executionKey ?? "unattributed",
        attemptKey: reservation.attemptKey ?? "unattributed",
        attemptKind: reservation.attemptKind ?? "unattributed",
        lateSettlement: String(lateSettlement),
      },
      occurredAt: now,
    });

    await writeAuditEvent(ctx, {
      tenantId: tenant._id,
      connectedSystemId: system._id,
      correlationId: auth.correlationId,
      eventType: "cost.usage_ingested",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "usage_ingested",
      metadata: {
        usageRecordId,
        reservationId: reservation._id,
        providerKey: usage.providerKey,
        modelKey: usage.modelKey,
        inputTokens: usage.inputTokens,
        outputTokens: usage.outputTokens,
        cachedInputTokens,
        estimatedCostMicros,
        actualCostMicros: actualCostMicros ?? "not_reported",
        overageMicros,
        outcome: usage.outcome,
        anomalyCount,
      },
      occurredAt: now,
    });

    const result: {
      status: "ingested";
      reasonCode: string;
      usageRecordId: typeof usageRecordId;
      reservationId: typeof reservation._id;
      estimatedCostMicros: number;
      actualCostMicros?: number;
      overageMicros: number;
      anomalyCount: number;
    } = {
      status: "ingested",
      reasonCode: "usage_ingested",
      usageRecordId,
      reservationId: reservation._id,
      estimatedCostMicros,
      overageMicros,
      anomalyCount,
    };
    if (actualCostMicros !== undefined)
      result.actualCostMicros = actualCostMicros;
    return result;
  },
});

/** Read a usage record by id. Internal only. */
export const getUsageRecord = internalQuery({
  args: { usageRecordId: v.id("aiUsageRecords") },
  returns: v.union(
    v.null(),
    v.object({
      usageRecordId: v.id("aiUsageRecords"),
      tenantId: v.id("tenants"),
      connectedSystemId: v.id("connectedSystems"),
      correlationId: v.string(),
      idempotencyKey: v.string(),
      aiIdentityKey: v.string(),
      agentVersion: v.string(),
      workflowKey: v.optional(v.string()),
      providerKey: v.string(),
      modelKey: v.string(),
      inputTokens: v.number(),
      outputTokens: v.number(),
      cachedInputTokens: v.number(),
      retryCount: v.number(),
      toolCallCount: v.number(),
      estimatedCostMicros: v.number(),
      actualCostMicros: v.optional(v.number()),
      currency: v.string(),
      outcome: v.string(),
      occurredAt: v.number(),
      environment: v.optional(v.string()),
      systemOwnership: v.optional(v.string()),
      priceVersionId: v.optional(v.id("providerPriceVersions")),
      priceVersionEffectiveAt: v.optional(v.number()),
      providerReportedUsage: v.optional(
        v.record(v.string(), v.union(v.string(), v.number(), v.boolean())),
      ),
      reservationId: v.optional(v.id("budgetReservations")),
      executionKey: v.optional(v.string()),
      attemptKey: v.optional(v.string()),
      attemptKind: v.optional(v.string()),
      attemptIndex: v.optional(v.number()),
      latencyMs: v.optional(v.number()),
    }),
  ),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.usageRecordId);
    if (!row) return null;
    const result: {
      usageRecordId: typeof row._id;
      tenantId: typeof row.tenantId;
      connectedSystemId: typeof row.connectedSystemId;
      correlationId: string;
      idempotencyKey: string;
      aiIdentityKey: string;
      agentVersion: string;
      workflowKey?: string;
      providerKey: string;
      modelKey: string;
      inputTokens: number;
      outputTokens: number;
      cachedInputTokens: number;
      retryCount: number;
      toolCallCount: number;
      estimatedCostMicros: number;
      actualCostMicros?: number;
      currency: string;
      outcome: string;
      occurredAt: number;
      environment?: string;
      systemOwnership?: string;
      priceVersionId?: typeof row.priceVersionId;
      priceVersionEffectiveAt?: number;
      providerReportedUsage?: Record<string, string | number | boolean>;
      reservationId?: typeof row.reservationId;
      executionKey?: string;
      attemptKey?: string;
      attemptKind?: "initial" | "retry" | "fallback";
      attemptIndex?: number;
      latencyMs?: number;
    } = {
      usageRecordId: row._id,
      tenantId: row.tenantId,
      connectedSystemId: row.connectedSystemId,
      correlationId: row.correlationId,
      idempotencyKey: row.idempotencyKey,
      aiIdentityKey: row.aiIdentityKey,
      agentVersion: row.agentVersion,
      providerKey: row.providerKey,
      modelKey: row.modelKey,
      inputTokens: row.inputTokens,
      outputTokens: row.outputTokens,
      cachedInputTokens: row.cachedInputTokens,
      retryCount: row.retryCount,
      toolCallCount: row.toolCallCount,
      estimatedCostMicros: row.estimatedCostMicros,
      currency: row.currency,
      outcome: row.outcome,
      occurredAt: row.occurredAt,
    };
    if (row.workflowKey !== undefined) result.workflowKey = row.workflowKey;
    if (row.actualCostMicros !== undefined) {
      result.actualCostMicros = row.actualCostMicros;
    }
    if (row.environment !== undefined) result.environment = row.environment;
    if (row.systemOwnership !== undefined) {
      result.systemOwnership = row.systemOwnership;
    }
    if (row.priceVersionId !== undefined) {
      result.priceVersionId = row.priceVersionId;
    }
    if (row.priceVersionEffectiveAt !== undefined) {
      result.priceVersionEffectiveAt = row.priceVersionEffectiveAt;
    }
    if (row.providerReportedUsage !== undefined) {
      result.providerReportedUsage = row.providerReportedUsage;
    }
    if (row.reservationId !== undefined)
      result.reservationId = row.reservationId;
    if (row.executionKey !== undefined) result.executionKey = row.executionKey;
    if (row.attemptKey !== undefined) result.attemptKey = row.attemptKey;
    if (row.attemptKind !== undefined) result.attemptKind = row.attemptKind;
    if (row.attemptIndex !== undefined) result.attemptIndex = row.attemptIndex;
    if (row.latencyMs !== undefined) result.latencyMs = row.latencyMs;
    return result;
  },
});
