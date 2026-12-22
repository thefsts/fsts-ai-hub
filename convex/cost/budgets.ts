/**
 * FSTS AI Hub — Budget policy administration and status.
 *
 * Budget policies are server-side and fail closed. There is no public mutation
 * that can create or change a budget policy, and the internal mutation rejects
 * any AI-agent actor: an AI can never alter its own budget. Budget mutations
 * are expected to be called by trusted server-side administration code after
 * human approval.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";
import {
  actorValidator,
  assertNonNegativeSafeInteger,
  budgetActionValidator,
  budgetPeriodValidator,
  budgetScopeKindValidator,
  canActorModifyBudget,
  computePolicySpend,
  periodBounds,
  softLimitMicros,
  writeAuditEvent,
} from "./lib";

const policyStatusValidator = v.union(
  v.literal("active"),
  v.literal("suspended"),
  v.literal("disabled"),
);

/**
 * Create or update a budget policy. Internal only.
 *
 * An AI-agent actor is always denied, and a service actor cannot change the
 * budget of the agent scope it belongs to. Every attempt is audited.
 */
export const setBudgetPolicy = internalMutation({
  args: {
    actor: actorValidator,
    policy: v.object({
      tenantId: v.id("tenants"),
      connectedSystemId: v.optional(v.id("connectedSystems")),
      scopeKind: budgetScopeKindValidator,
      scopeKey: v.string(),
      period: budgetPeriodValidator,
      currency: v.string(),
      limitMicros: v.number(),
      warningThresholdBps: v.number(),
      action: budgetActionValidator,
      status: v.optional(policyStatusValidator),
    }),
  },
  returns: v.object({
    status: v.union(
      v.literal("created"),
      v.literal("updated"),
      v.literal("denied"),
    ),
    reasonCode: v.string(),
    budgetPolicyId: v.optional(v.id("budgetPolicies")),
  }),
  handler: async (ctx, args) => {
    const { actor, policy } = args;
    const occurredAt = Date.now();
    const actorType = actor.actorType === "human" ? "human" : "service";

    const permission = canActorModifyBudget(
      actor,
      policy.scopeKind,
      policy.scopeKey,
    );
    if (!permission.allowed) {
      await writeAuditEvent(ctx, {
        tenantId: policy.tenantId,
        correlationId: actor.correlationId,
        eventType: "cost.budget_modification_denied",
        actorType,
        actorKey: actor.actorKey,
        outcome: "denied",
        reasonCode: permission.reasonCode,
        metadata: {
          scopeKind: policy.scopeKind,
          scopeKey: policy.scopeKey,
        },
        occurredAt,
      });
      return { status: "denied" as const, reasonCode: permission.reasonCode };
    }

    const tenant = await ctx.db.get(policy.tenantId);
    if (!tenant || tenant.status !== "active") {
      await writeAuditEvent(ctx, {
        tenantId: policy.tenantId,
        correlationId: actor.correlationId,
        eventType: "cost.budget_modification_denied",
        actorType,
        actorKey: actor.actorKey,
        outcome: "denied",
        reasonCode: "tenant_not_active",
        occurredAt,
      });
      return { status: "denied" as const, reasonCode: "tenant_not_active" };
    }
    if (policy.connectedSystemId !== undefined) {
      const system = await ctx.db.get(policy.connectedSystemId);
      if (!system || system.tenantId !== tenant._id) {
        return {
          status: "denied" as const,
          reasonCode: "connected_system_tenant_mismatch",
        };
      }
    }
    if (policy.scopeKey.length === 0 || policy.scopeKey.length > 256) {
      return { status: "denied" as const, reasonCode: "invalid_scope_key" };
    }
    if (!/^[A-Z]{3}$/.test(policy.currency)) {
      return { status: "denied" as const, reasonCode: "invalid_currency" };
    }
    try {
      assertNonNegativeSafeInteger(policy.limitMicros, "limitMicros");
      assertNonNegativeSafeInteger(
        policy.warningThresholdBps,
        "warningThresholdBps",
      );
    } catch {
      return { status: "denied" as const, reasonCode: "invalid_budget_values" };
    }
    if (policy.warningThresholdBps > 10_000) {
      return {
        status: "denied" as const,
        reasonCode: "invalid_warning_threshold",
      };
    }

    const existingRows = await ctx.db
      .query("budgetPolicies")
      .withIndex("by_tenant_id_and_scope_kind_and_scope_key", (q) =>
        q
          .eq("tenantId", tenant._id)
          .eq("scopeKind", policy.scopeKind)
          .eq("scopeKey", policy.scopeKey),
      )
      .collect();
    const existing = existingRows.find(
      (row) =>
        (row.connectedSystemId ?? null) === (policy.connectedSystemId ?? null),
    );

    if (existing) {
      const patch: {
        connectedSystemId?: typeof policy.connectedSystemId;
        period: typeof policy.period;
        currency: string;
        limitMicros: number;
        warningThresholdBps: number;
        action: typeof policy.action;
        status: "active" | "suspended" | "disabled";
        updatedAt: number;
      } = {
        period: policy.period,
        currency: policy.currency,
        limitMicros: policy.limitMicros,
        warningThresholdBps: policy.warningThresholdBps,
        action: policy.action,
        status: policy.status ?? existing.status,
        updatedAt: occurredAt,
      };
      if (policy.connectedSystemId !== undefined) {
        patch.connectedSystemId = policy.connectedSystemId;
      }
      await ctx.db.patch(existing._id, patch);
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: policy.connectedSystemId,
        correlationId: actor.correlationId,
        eventType: "cost.budget_policy_set",
        actorType,
        actorKey: actor.actorKey,
        outcome: "allowed",
        reasonCode: "budget_policy_updated",
        metadata: {
          budgetPolicyId: existing._id,
          scopeKind: policy.scopeKind,
          scopeKey: policy.scopeKey,
          limitMicros: policy.limitMicros,
        },
        occurredAt,
      });
      return {
        status: "updated" as const,
        reasonCode: "budget_policy_updated",
        budgetPolicyId: existing._id,
      };
    }

    const doc: {
      tenantId: typeof tenant._id;
      connectedSystemId?: typeof policy.connectedSystemId;
      scopeKind: typeof policy.scopeKind;
      scopeKey: string;
      period: typeof policy.period;
      currency: string;
      limitMicros: number;
      warningThresholdBps: number;
      action: typeof policy.action;
      status: "active" | "suspended" | "disabled";
      createdAt: number;
      updatedAt: number;
    } = {
      tenantId: tenant._id,
      scopeKind: policy.scopeKind,
      scopeKey: policy.scopeKey,
      period: policy.period,
      currency: policy.currency,
      limitMicros: policy.limitMicros,
      warningThresholdBps: policy.warningThresholdBps,
      action: policy.action,
      status: policy.status ?? "active",
      createdAt: occurredAt,
      updatedAt: occurredAt,
    };
    if (policy.connectedSystemId !== undefined) {
      doc.connectedSystemId = policy.connectedSystemId;
    }
    const budgetPolicyId = await ctx.db.insert("budgetPolicies", doc);
    await writeAuditEvent(ctx, {
      tenantId: tenant._id,
      connectedSystemId: policy.connectedSystemId,
      correlationId: actor.correlationId,
      eventType: "cost.budget_policy_set",
      actorType,
      actorKey: actor.actorKey,
      outcome: "allowed",
      reasonCode: "budget_policy_created",
      metadata: {
        budgetPolicyId,
        scopeKind: policy.scopeKind,
        scopeKey: policy.scopeKey,
        limitMicros: policy.limitMicros,
      },
      occurredAt,
    });
    return {
      status: "created" as const,
      reasonCode: "budget_policy_created",
      budgetPolicyId,
    };
  },
});

/**
 * Read a budget policy's current spend and limits. Internal only. Returns null
 * when no active policy exists for the scope (callers fail closed).
 */
export const getBudgetStatus = internalQuery({
  args: {
    tenantId: v.id("tenants"),
    scopeKind: budgetScopeKindValidator,
    scopeKey: v.string(),
    at: v.optional(v.number()),
  },
  returns: v.union(
    v.null(),
    v.object({
      budgetPolicyId: v.id("budgetPolicies"),
      scopeKind: budgetScopeKindValidator,
      scopeKey: v.string(),
      period: budgetPeriodValidator,
      currency: v.string(),
      limitMicros: v.number(),
      softLimitMicros: v.number(),
      spentMicros: v.number(),
      remainingMicros: v.number(),
      softLimitReached: v.boolean(),
      hardLimitReached: v.boolean(),
      action: budgetActionValidator,
      evaluatedAt: v.number(),
    }),
  ),
  handler: async (ctx, args) => {
    const at = args.at ?? Date.now();
    const rows = await ctx.db
      .query("budgetPolicies")
      .withIndex("by_tenant_id_and_scope_kind_and_scope_key", (q) =>
        q
          .eq("tenantId", args.tenantId)
          .eq("scopeKind", args.scopeKind)
          .eq("scopeKey", args.scopeKey),
      )
      .collect();
    const policy = rows.find((row) => row.status === "active");
    if (!policy) return null;

    const bounds = periodBounds(policy.period, at);
    const spentMicros = await computePolicySpend(
      ctx,
      policy,
      bounds.periodStart,
      bounds.periodEnd,
      undefined,
      at,
    );
    const soft = softLimitMicros(policy);
    return {
      budgetPolicyId: policy._id,
      scopeKind: policy.scopeKind,
      scopeKey: policy.scopeKey,
      period: policy.period,
      currency: policy.currency,
      limitMicros: policy.limitMicros,
      softLimitMicros: soft,
      spentMicros,
      remainingMicros: Math.max(0, policy.limitMicros - spentMicros),
      softLimitReached: spentMicros >= soft,
      hardLimitReached: spentMicros >= policy.limitMicros,
      action: policy.action,
      evaluatedAt: at,
    };
  },
});
