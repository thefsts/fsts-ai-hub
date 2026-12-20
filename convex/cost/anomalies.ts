/**
 * FSTS AI Hub — Cost Guard anomaly records and reconciliation records.
 *
 * These functions persist cost findings derived from the Hub's own usage
 * records and from explicitly non-live reported costs. They deliberately do
 * NOT claim live billing-provider reconciliation: `recordReconciliation`
 * rejects any live source, and every persisted record carries an explicit
 * non-live `source` value.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";
import {
  DEFAULT_BILLING_TOLERANCE_BPS,
  anomalySeverityValidator,
  anomalyTypeValidator,
  authContextValidator,
  billingVariance,
  insertAnomaly,
  resolveAuthContext,
  writeAuditEvent,
} from "./lib";

const RECONCILIATION_SOURCES = [
  "manual_report",
  "imported_provider_report",
] as const;

/**
 * Record a Cost Guard anomaly finding. Internal only. Requires the
 * `ai:usage:write` scope and a bound authentication handoff context.
 */
export const recordAnomaly = internalMutation({
  args: {
    auth: authContextValidator,
    anomaly: v.object({
      aiIdentityKey: v.optional(v.string()),
      type: anomalyTypeValidator,
      severity: anomalySeverityValidator,
      description: v.string(),
      observedValue: v.number(),
      expectedValue: v.optional(v.number()),
      currency: v.optional(v.string()),
      usageRecordId: v.optional(v.id("aiUsageRecords")),
      source: v.string(),
    }),
  },
  returns: v.object({
    status: v.union(v.literal("recorded"), v.literal("denied")),
    reasonCode: v.string(),
    anomalyId: v.optional(v.id("costAnomalies")),
  }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const binding = await resolveAuthContext(
      ctx,
      args.auth,
      "ai:usage:write",
      now,
    );
    if (!binding.ok) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenantId,
        connectedSystemId: binding.connectedSystemId,
        correlationId: args.auth.correlationId,
        eventType: "cost.authorization_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: binding.reasonCode,
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: binding.reasonCode };
    }

    const { anomaly } = args;
    if (
      !Number.isFinite(anomaly.observedValue) ||
      (anomaly.expectedValue !== undefined &&
        !Number.isFinite(anomaly.expectedValue))
    ) {
      return {
        status: "denied" as const,
        reasonCode: "invalid_anomaly_values",
      };
    }
    if (
      anomaly.currency !== undefined &&
      !/^[A-Z]{3}$/.test(anomaly.currency)
    ) {
      return { status: "denied" as const, reasonCode: "invalid_currency" };
    }
    if (anomaly.description.trim().length === 0) {
      return {
        status: "denied" as const,
        reasonCode: "empty_anomaly_description",
      };
    }
    if (anomaly.source.trim().length === 0) {
      return { status: "denied" as const, reasonCode: "empty_anomaly_source" };
    }
    if (anomaly.usageRecordId !== undefined) {
      const usage = await ctx.db.get(anomaly.usageRecordId);
      if (
        !usage ||
        usage.tenantId !== binding.tenant._id ||
        usage.connectedSystemId !== binding.system._id
      ) {
        return {
          status: "denied" as const,
          reasonCode: "usage_record_not_found",
        };
      }
    }

    const anomalyId = await insertAnomaly(ctx, {
      tenantId: binding.tenant._id,
      connectedSystemId: binding.system._id,
      ...(anomaly.aiIdentityKey !== undefined
        ? { aiIdentityKey: anomaly.aiIdentityKey }
        : {}),
      type: anomaly.type,
      severity: anomaly.severity,
      description: anomaly.description,
      observedValue: anomaly.observedValue,
      ...(anomaly.expectedValue !== undefined
        ? { expectedValue: anomaly.expectedValue }
        : {}),
      ...(anomaly.currency !== undefined ? { currency: anomaly.currency } : {}),
      correlationId: args.auth.correlationId,
      ...(anomaly.usageRecordId !== undefined
        ? { usageRecordId: anomaly.usageRecordId }
        : {}),
      source: anomaly.source,
      detectedAt: now,
    });

    await writeAuditEvent(ctx, {
      tenantId: binding.tenant._id,
      connectedSystemId: binding.system._id,
      correlationId: args.auth.correlationId,
      eventType: "cost.anomaly_recorded",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "anomaly_recorded",
      metadata: {
        anomalyId,
        anomalyType: anomaly.type,
        severity: anomaly.severity,
        observedValue: anomaly.observedValue,
        expectedValue: anomaly.expectedValue ?? "not_set",
        source: anomaly.source,
      },
      occurredAt: now,
    });

    return {
      status: "recorded" as const,
      reasonCode: "anomaly_recorded",
      anomalyId,
    };
  },
});

/**
 * Record a reconciliation comparing Hub-estimated cost with an explicitly
 * non-live reported cost. Internal only. Requires the `ai:cost:reconcile`
 * scope. Live billing-provider ingestion is rejected.
 */
export const recordReconciliation = internalMutation({
  args: {
    auth: authContextValidator,
    reconciliation: v.object({
      connectedSystemId: v.optional(v.id("connectedSystems")),
      providerKey: v.string(),
      periodStart: v.number(),
      periodEnd: v.number(),
      currency: v.string(),
      reportedCostMicros: v.number(),
      source: v.string(),
    }),
  },
  returns: v.object({
    status: v.union(v.literal("recorded"), v.literal("denied")),
    reasonCode: v.string(),
    reconciliationId: v.optional(v.id("billingReconciliations")),
    estimatedCostMicros: v.optional(v.number()),
    reportedCostMicros: v.optional(v.number()),
    varianceMicros: v.optional(v.number()),
    varianceBps: v.optional(v.number()),
    mismatchDetected: v.optional(v.boolean()),
    usageRecordCount: v.optional(v.number()),
  }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const binding = await resolveAuthContext(
      ctx,
      args.auth,
      "ai:cost:reconcile",
      now,
    );
    if (!binding.ok) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenantId,
        connectedSystemId: binding.connectedSystemId,
        correlationId: args.auth.correlationId,
        eventType: "cost.authorization_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: binding.reasonCode,
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: binding.reasonCode };
    }

    const { reconciliation } = args;
    if (
      reconciliation.connectedSystemId !== undefined &&
      reconciliation.connectedSystemId !== binding.system._id
    ) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.reconciliation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "connected_system_mismatch",
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "connected_system_mismatch",
      };
    }

    const source = reconciliation.source;
    if (/live|billing_provider/i.test(source)) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.reconciliation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "live_billing_reconciliation_not_supported",
        metadata: { source },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "live_billing_reconciliation_not_supported",
      };
    }
    if (!(RECONCILIATION_SOURCES as readonly string[]).includes(source)) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.reconciliation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "unsupported_reconciliation_source",
        metadata: { source },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "unsupported_reconciliation_source",
      };
    }

    if (
      !Number.isSafeInteger(reconciliation.periodStart) ||
      !Number.isSafeInteger(reconciliation.periodEnd) ||
      reconciliation.periodStart < 0 ||
      reconciliation.periodEnd <= reconciliation.periodStart
    ) {
      return {
        status: "denied" as const,
        reasonCode: "invalid_reconciliation_period",
      };
    }
    if (
      !Number.isSafeInteger(reconciliation.reportedCostMicros) ||
      reconciliation.reportedCostMicros < 0
    ) {
      return {
        status: "denied" as const,
        reasonCode: "invalid_reported_cost",
      };
    }
    if (!/^[A-Z]{3}$/.test(reconciliation.currency)) {
      return { status: "denied" as const, reasonCode: "invalid_currency" };
    }
    if (reconciliation.providerKey.length === 0) {
      return { status: "denied" as const, reasonCode: "invalid_provider_key" };
    }

    const rows = await ctx.db
      .query("aiUsageRecords")
      .withIndex("by_tenant_id_and_occurred_at", (q) =>
        q
          .eq("tenantId", binding.tenant._id)
          .gte("occurredAt", reconciliation.periodStart)
          .lt("occurredAt", reconciliation.periodEnd),
      )
      .collect();

    let estimatedCostMicros = 0;
    let usageRecordCount = 0;
    for (const row of rows) {
      if (row.providerKey !== reconciliation.providerKey) continue;
      if (row.connectedSystemId !== binding.system._id) continue;
      if (row.currency !== reconciliation.currency) {
        await writeAuditEvent(ctx, {
          tenantId: binding.tenant._id,
          connectedSystemId: binding.system._id,
          correlationId: args.auth.correlationId,
          eventType: "cost.reconciliation_denied",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "currency_mismatch",
          metadata: {
            usageRecordId: row._id,
            usageCurrency: row.currency,
            reconciliationCurrency: reconciliation.currency,
          },
          occurredAt: now,
        });
        return { status: "denied" as const, reasonCode: "currency_mismatch" };
      }
      estimatedCostMicros += row.estimatedCostMicros;
      usageRecordCount += 1;
    }

    const variance = billingVariance(
      estimatedCostMicros,
      reconciliation.reportedCostMicros,
    );
    const mismatchDetected =
      Math.abs(variance.varianceBps) > DEFAULT_BILLING_TOLERANCE_BPS;

    const reconciliationId = await ctx.db.insert("billingReconciliations", {
      tenantId: binding.tenant._id,
      connectedSystemId: binding.system._id,
      providerKey: reconciliation.providerKey,
      periodStart: reconciliation.periodStart,
      periodEnd: reconciliation.periodEnd,
      currency: reconciliation.currency,
      estimatedCostMicros,
      reportedCostMicros: reconciliation.reportedCostMicros,
      varianceMicros: variance.varianceMicros,
      varianceBps: variance.varianceBps,
      mismatchDetected,
      usageRecordCount,
      source,
      correlationId: args.auth.correlationId,
      reconciledAt: now,
    });

    if (mismatchDetected) {
      const anomalyId = await insertAnomaly(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        type: "provider_billing_mismatch",
        severity: Math.abs(variance.varianceBps) > 2_000 ? "high" : "medium",
        description:
          "Reported cost differs from the Hub estimate for the reconciliation period",
        observedValue: reconciliation.reportedCostMicros,
        expectedValue: estimatedCostMicros,
        currency: reconciliation.currency,
        correlationId: args.auth.correlationId,
        source: "reconciliation",
        detectedAt: now,
      });
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.anomaly_recorded",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "allowed",
        reasonCode: "reconciliation_mismatch_recorded",
        metadata: {
          anomalyId,
          anomalyType: "provider_billing_mismatch",
          reconciliationId,
          varianceMicros: variance.varianceMicros,
          varianceBps: variance.varianceBps,
        },
        occurredAt: now,
      });
    }

    await writeAuditEvent(ctx, {
      tenantId: binding.tenant._id,
      connectedSystemId: binding.system._id,
      correlationId: args.auth.correlationId,
      eventType: "cost.reconciliation_recorded",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "reconciliation_recorded",
      metadata: {
        reconciliationId,
        providerKey: reconciliation.providerKey,
        estimatedCostMicros,
        reportedCostMicros: reconciliation.reportedCostMicros,
        varianceMicros: variance.varianceMicros,
        varianceBps: variance.varianceBps,
        mismatchDetected,
        usageRecordCount,
        source,
      },
      occurredAt: now,
    });

    return {
      status: "recorded" as const,
      reasonCode: "reconciliation_recorded",
      reconciliationId,
      estimatedCostMicros,
      reportedCostMicros: reconciliation.reportedCostMicros,
      varianceMicros: variance.varianceMicros,
      varianceBps: variance.varianceBps,
      mismatchDetected,
      usageRecordCount,
    };
  },
});

/** List Cost Guard anomalies for a tenant, newest first. Internal only. */
export const listAnomalies = internalQuery({
  args: {
    tenantId: v.id("tenants"),
    limit: v.optional(v.number()),
  },
  returns: v.array(
    v.object({
      anomalyId: v.id("costAnomalies"),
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
    }),
  ),
  handler: async (ctx, args) => {
    const limit = Math.min(200, Math.max(1, args.limit ?? 50));
    const rows = await ctx.db
      .query("costAnomalies")
      .withIndex("by_tenant_id_and_detected_at", (q) =>
        q.eq("tenantId", args.tenantId),
      )
      .order("desc")
      .take(limit);
    return rows.map((row) => {
      const item: {
        anomalyId: typeof row._id;
        tenantId: typeof row.tenantId;
        connectedSystemId?: typeof row.connectedSystemId;
        aiIdentityKey?: string;
        type: typeof row.type;
        severity: typeof row.severity;
        description: string;
        observedValue: number;
        expectedValue?: number;
        currency?: string;
        correlationId: string;
        usageRecordId?: typeof row.usageRecordId;
        source: string;
        acknowledged: boolean;
        detectedAt: number;
      } = {
        anomalyId: row._id,
        tenantId: row.tenantId,
        type: row.type,
        severity: row.severity,
        description: row.description,
        observedValue: row.observedValue,
        correlationId: row.correlationId,
        source: row.source,
        acknowledged: row.acknowledged,
        detectedAt: row.detectedAt,
      };
      if (row.connectedSystemId !== undefined) {
        item.connectedSystemId = row.connectedSystemId;
      }
      if (row.aiIdentityKey !== undefined)
        item.aiIdentityKey = row.aiIdentityKey;
      if (row.expectedValue !== undefined)
        item.expectedValue = row.expectedValue;
      if (row.currency !== undefined) item.currency = row.currency;
      if (row.usageRecordId !== undefined)
        item.usageRecordId = row.usageRecordId;
      return item;
    });
  },
});

/** List reconciliation records for a tenant, newest first. Internal only. */
export const listReconciliations = internalQuery({
  args: {
    tenantId: v.id("tenants"),
    limit: v.optional(v.number()),
  },
  returns: v.array(
    v.object({
      reconciliationId: v.id("billingReconciliations"),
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
    }),
  ),
  handler: async (ctx, args) => {
    const limit = Math.min(200, Math.max(1, args.limit ?? 50));
    const rows = await ctx.db
      .query("billingReconciliations")
      .withIndex("by_tenant_id_and_period_start", (q) =>
        q.eq("tenantId", args.tenantId),
      )
      .order("desc")
      .take(limit);
    return rows.map((row) => {
      const item: {
        reconciliationId: typeof row._id;
        tenantId: typeof row.tenantId;
        connectedSystemId?: typeof row.connectedSystemId;
        providerKey: string;
        periodStart: number;
        periodEnd: number;
        currency: string;
        estimatedCostMicros: number;
        reportedCostMicros: number;
        varianceMicros: number;
        varianceBps: number;
        mismatchDetected: boolean;
        usageRecordCount: number;
        source: string;
        correlationId: string;
        reconciledAt: number;
      } = {
        reconciliationId: row._id,
        tenantId: row.tenantId,
        providerKey: row.providerKey,
        periodStart: row.periodStart,
        periodEnd: row.periodEnd,
        currency: row.currency,
        estimatedCostMicros: row.estimatedCostMicros,
        reportedCostMicros: row.reportedCostMicros,
        varianceMicros: row.varianceMicros,
        varianceBps: row.varianceBps,
        mismatchDetected: row.mismatchDetected,
        usageRecordCount: row.usageRecordCount,
        source: row.source,
        correlationId: row.correlationId,
        reconciledAt: row.reconciledAt,
      };
      if (row.connectedSystemId !== undefined) {
        item.connectedSystemId = row.connectedSystemId;
      }
      return item;
    });
  },
});
