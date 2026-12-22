/**
 * FSTS AI Hub — Rate-limit policy administration (internal only).
 *
 * Limits are persisted in `rateLimitPolicies` and read server-side inside the
 * authorization mutation. Callers cannot supply their own limits or rely on
 * caller-controlled headers. When no active policy exists for a scope the
 * server default from `lib/config.ts` applies.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import {
  rateLimitPolicyViewValidator,
  rateLimitScopeValidator,
  statusValidator,
} from "./lib/validators";

/** Create or update a rate-limit policy for a scope and target. */
export const setPolicy = internalMutation({
  args: {
    scope: rateLimitScopeValidator,
    targetKey: v.string(),
    limit: v.number(),
    windowMs: v.number(),
    status: v.optional(statusValidator),
  },
  returns: v.id("rateLimitPolicies"),
  handler: async (ctx, args) => {
    if (!Number.isInteger(args.limit) || args.limit < 0) {
      throw new Error("limit must be a non-negative integer");
    }
    if (!Number.isInteger(args.windowMs) || args.windowMs <= 0) {
      throw new Error("windowMs must be a positive integer");
    }
    const now = Date.now();
    const existing = await ctx.db
      .query("rateLimitPolicies")
      .withIndex("by_scope_and_target_key", (q) =>
        q.eq("scope", args.scope).eq("targetKey", args.targetKey),
      )
      .first();
    if (existing !== null) {
      await ctx.db.patch(existing._id, {
        limit: args.limit,
        windowMs: args.windowMs,
        status: args.status ?? "active",
        updatedAt: now,
      });
      return existing._id;
    }
    return await ctx.db.insert("rateLimitPolicies", {
      scope: args.scope,
      targetKey: args.targetKey,
      limit: args.limit,
      windowMs: args.windowMs,
      status: args.status ?? "active",
      createdAt: now,
      updatedAt: now,
    });
  },
});

/** Remove the policy for a scope and target, reverting to the server default. */
export const clearPolicy = internalMutation({
  args: {
    scope: rateLimitScopeValidator,
    targetKey: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("rateLimitPolicies")
      .withIndex("by_scope_and_target_key", (q) =>
        q.eq("scope", args.scope).eq("targetKey", args.targetKey),
      )
      .first();
    if (existing !== null) await ctx.db.delete(existing._id);
    return null;
  },
});

/** Read the policy for a scope and target. */
export const getPolicy = internalQuery({
  args: {
    scope: rateLimitScopeValidator,
    targetKey: v.string(),
  },
  returns: v.union(v.null(), rateLimitPolicyViewValidator),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("rateLimitPolicies")
      .withIndex("by_scope_and_target_key", (q) =>
        q.eq("scope", args.scope).eq("targetKey", args.targetKey),
      )
      .first();
  },
});
