/**
 * FSTS AI Hub — Cost attribution over persisted usage.
 *
 * Attribution is scoped to the connected system bound to the authenticated
 * service identity, so one system can never read another system's costs even
 * within the same tenant. FSTS-owned and client-owned systems (including
 * PlayRaise, which is client-owned) are always reported separately and are
 * never blended into a single total. The separation guard reuses the tested
 * `areOwnershipCostsSeparated` check from the Cost Optimization Engine.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalQuery } from "../_generated/server";
import type { AttributionBucket } from "../../services/cost-optimization/src/attribution";
import { areOwnershipCostsSeparated } from "../../services/cost-optimization/src/attribution";
import { authContextValidator, resolveAuthContext } from "./lib";

type OwnershipKind = "fsts_owned" | "client_owned" | "partner_owned";

interface UsageBucket {
  dimension: string;
  dimensionKey: string;
  systemOwnership: OwnershipKind;
  amount: number;
  currency: string;
}

/**
 * Map the Convex schema ownership vocabulary to the Cost Optimization Engine's
 * contract vocabulary so the tested separation guard can be reused.
 */
function toContractOwnership(
  ownership: OwnershipKind,
): AttributionBucket["systemOwnership"] {
  switch (ownership) {
    case "fsts_owned":
      return "fsts_first_party";
    case "partner_owned":
      return "third_party";
    case "client_owned":
      return "client_owned";
  }
}

const attributionBucketValidator = v.object({
  dimension: v.string(),
  dimensionKey: v.string(),
  systemOwnership: v.union(
    v.literal("fsts_owned"),
    v.literal("client_owned"),
    v.literal("partner_owned"),
  ),
  amountMicros: v.number(),
  currency: v.string(),
});

const attributionResultValidator = v.object({
  status: v.union(v.literal("ok"), v.literal("denied")),
  reasonCode: v.string(),
  connectedSystemId: v.optional(v.id("connectedSystems")),
  systemExternalKey: v.optional(v.string()),
  systemOwnership: v.optional(
    v.union(
      v.literal("fsts_owned"),
      v.literal("client_owned"),
      v.literal("partner_owned"),
    ),
  ),
  environment: v.optional(
    v.union(
      v.literal("development"),
      v.literal("staging"),
      v.literal("production"),
    ),
  ),
  periodStart: v.optional(v.number()),
  periodEnd: v.optional(v.number()),
  recordCount: v.optional(v.number()),
  estimatedCostMicros: v.optional(v.number()),
  actualCostMicros: v.optional(v.number()),
  currencyBreakdown: v.optional(
    v.array(
      v.object({
        currency: v.string(),
        estimatedCostMicros: v.number(),
        actualCostMicros: v.number(),
        recordCount: v.number(),
      }),
    ),
  ),
  buckets: v.optional(v.array(attributionBucketValidator)),
  ownershipSeparated: v.optional(v.boolean()),
});

/**
 * Attribute persisted usage cost for the authenticated connected system over a
 * time window. Internal only. Requires the `ai:cost:reconcile` scope.
 */
export const getCostAttribution = internalQuery({
  args: {
    auth: authContextValidator,
    periodStart: v.number(),
    periodEnd: v.number(),
  },
  returns: attributionResultValidator,
  handler: async (ctx, args) => {
    const now = Date.now();
    const binding = await resolveAuthContext(
      ctx,
      args.auth,
      "ai:cost:reconcile",
      now,
    );
    if (!binding.ok) {
      return { status: "denied" as const, reasonCode: binding.reasonCode };
    }

    if (
      !Number.isSafeInteger(args.periodStart) ||
      !Number.isSafeInteger(args.periodEnd) ||
      args.periodStart < 0 ||
      args.periodEnd <= args.periodStart
    ) {
      return {
        status: "denied" as const,
        reasonCode: "invalid_attribution_period",
      };
    }

    const rows = await ctx.db
      .query("aiUsageRecords")
      .withIndex("by_tenant_id_and_occurred_at", (q) =>
        q
          .eq("tenantId", binding.tenant._id)
          .gte("occurredAt", args.periodStart)
          .lt("occurredAt", args.periodEnd),
      )
      .collect();

    const systemRows = rows.filter(
      (row) => row.connectedSystemId === binding.system._id,
    );

    const buckets = new Map<string, UsageBucket>();
    const currencies = new Map<
      string,
      {
        currency: string;
        estimatedCostMicros: number;
        actualCostMicros: number;
        recordCount: number;
      }
    >();

    const addBucket = (
      dimension: string,
      dimensionKey: string,
      ownership: OwnershipKind,
      amountMicros: number,
      currency: string,
    ): void => {
      const key = `${dimension}::${dimensionKey}::${ownership}::${currency}`;
      const existing = buckets.get(key);
      if (existing) {
        existing.amount += amountMicros;
      } else {
        buckets.set(key, {
          dimension,
          dimensionKey,
          systemOwnership: ownership,
          amount: amountMicros,
          currency,
        });
      }
    };

    let estimatedCostMicros = 0;
    let actualCostMicros = 0;

    for (const row of systemRows) {
      const ownership = row.systemOwnership ?? binding.system.ownershipKind;
      const attributed = row.actualCostMicros ?? row.estimatedCostMicros;
      estimatedCostMicros += row.estimatedCostMicros;
      actualCostMicros += row.actualCostMicros ?? 0;

      const currencyEntry = currencies.get(row.currency);
      if (currencyEntry) {
        currencyEntry.estimatedCostMicros += row.estimatedCostMicros;
        currencyEntry.actualCostMicros += row.actualCostMicros ?? 0;
        currencyEntry.recordCount += 1;
      } else {
        currencies.set(row.currency, {
          currency: row.currency,
          estimatedCostMicros: row.estimatedCostMicros,
          actualCostMicros: row.actualCostMicros ?? 0,
          recordCount: 1,
        });
      }

      addBucket(
        ownership === "client_owned" ? "client_system" : "fsts_system",
        binding.system.externalKey,
        ownership,
        attributed,
        row.currency,
      );
      addBucket(
        "tenant",
        binding.tenant.externalKey,
        ownership,
        attributed,
        row.currency,
      );
      addBucket(
        "ai_identity",
        row.aiIdentityKey,
        ownership,
        attributed,
        row.currency,
      );
      addBucket(
        "agent_version",
        row.agentVersion,
        ownership,
        attributed,
        row.currency,
      );
      if (row.workflowKey !== undefined) {
        addBucket(
          "workflow",
          row.workflowKey,
          ownership,
          attributed,
          row.currency,
        );
      }
      addBucket(
        "provider",
        row.providerKey,
        ownership,
        attributed,
        row.currency,
      );
      addBucket("model", row.modelKey, ownership, attributed, row.currency);
      addBucket(
        row.outcome === "succeeded"
          ? "successful_execution"
          : "failed_execution",
        binding.system.externalKey,
        ownership,
        attributed,
        row.currency,
      );
    }

    const bucketList = [...buckets.values()];
    const ownershipSeparated = areOwnershipCostsSeparated(
      bucketList.map((bucket) => ({
        dimension: bucket.dimension,
        dimensionKey: bucket.dimensionKey,
        systemOwnership: toContractOwnership(bucket.systemOwnership),
        amount: bucket.amount,
        currency: bucket.currency,
      })),
    );

    return {
      status: "ok" as const,
      reasonCode: "attribution_computed",
      connectedSystemId: binding.system._id,
      systemExternalKey: binding.system.externalKey,
      systemOwnership: binding.system.ownershipKind,
      environment: binding.system.environment,
      periodStart: args.periodStart,
      periodEnd: args.periodEnd,
      recordCount: systemRows.length,
      estimatedCostMicros,
      actualCostMicros,
      currencyBreakdown: [...currencies.values()],
      buckets: bucketList.map((bucket) => ({
        dimension: bucket.dimension,
        dimensionKey: bucket.dimensionKey,
        systemOwnership: bucket.systemOwnership,
        amountMicros: bucket.amount,
        currency: bucket.currency,
      })),
      ownershipSeparated,
    };
  },
});
