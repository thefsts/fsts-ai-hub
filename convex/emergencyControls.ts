/**
 * FSTS AI Hub — Emergency controls (internal only).
 *
 * Global emergency stop plus per-scope suspension (tenant, connected system,
 * service identity). Engaging a control denies matching ingress requests and
 * overrides any rate-limit allowance. Controls are fail-closed: an active
 * control denies until it is explicitly lifted or expires.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { isControlActive } from "./lib/identity";
import {
  emergencyControlViewValidator,
  emergencyScopeValidator,
} from "./lib/validators";

/** Engage (or refresh) an emergency control for a scope and target. */
export const engage = internalMutation({
  args: {
    scope: emergencyScopeValidator,
    targetKey: v.string(),
    reason: v.string(),
    issuedBy: v.string(),
    correlationId: v.string(),
    expiresAt: v.optional(v.number()),
  },
  returns: v.id("emergencyControls"),
  handler: async (ctx, args) => {
    const now = Date.now();
    const existing = await ctx.db
      .query("emergencyControls")
      .withIndex("by_scope_and_target_key_and_active", (q) =>
        q
          .eq("scope", args.scope)
          .eq("targetKey", args.targetKey)
          .eq("active", true),
      )
      .first();

    if (existing !== null) {
      const { _id, _creationTime, ...rest } = existing;
      void _id;
      void _creationTime;
      const next = {
        ...rest,
        reason: args.reason,
        issuedBy: args.issuedBy,
        issuedAt: now,
        correlationId: args.correlationId,
      };
      delete next.liftedAt;
      delete next.liftedBy;
      if (args.expiresAt !== undefined) {
        next.expiresAt = args.expiresAt;
      } else {
        delete next.expiresAt;
      }
      await ctx.db.replace(existing._id, next);
      return existing._id;
    }

    return await ctx.db.insert("emergencyControls", {
      scope: args.scope,
      targetKey: args.targetKey,
      active: true,
      reason: args.reason,
      issuedBy: args.issuedBy,
      issuedAt: now,
      ...(args.expiresAt !== undefined ? { expiresAt: args.expiresAt } : {}),
      correlationId: args.correlationId,
    });
  },
});

/** Lift the active emergency control for a scope and target. */
export const lift = internalMutation({
  args: {
    scope: emergencyScopeValidator,
    targetKey: v.string(),
    liftedBy: v.string(),
    correlationId: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db
      .query("emergencyControls")
      .withIndex("by_scope_and_target_key_and_active", (q) =>
        q
          .eq("scope", args.scope)
          .eq("targetKey", args.targetKey)
          .eq("active", true),
      )
      .first();
    if (existing === null) return null;
    await ctx.db.patch(existing._id, {
      active: false,
      liftedAt: Date.now(),
      liftedBy: args.liftedBy,
    });
    return null;
  },
});

/** Return the currently-active control for a scope and target, if any. */
export const getActive = internalQuery({
  args: {
    scope: emergencyScopeValidator,
    targetKey: v.string(),
  },
  returns: v.union(v.null(), emergencyControlViewValidator),
  handler: async (ctx, args) => {
    const now = Date.now();
    const control = await ctx.db
      .query("emergencyControls")
      .withIndex("by_scope_and_target_key_and_active", (q) =>
        q
          .eq("scope", args.scope)
          .eq("targetKey", args.targetKey)
          .eq("active", true),
      )
      .first();
    if (control === null) return null;
    return isControlActive(control, now) ? control : null;
  },
});

/** List all currently-active controls (bounded). */
export const listActive = internalQuery({
  args: { limit: v.optional(v.number()) },
  returns: v.array(emergencyControlViewValidator),
  handler: async (ctx, args) => {
    const now = Date.now();
    const limit = Math.min(Math.max(args.limit ?? 200, 1), 500);
    const controls = await ctx.db
      .query("emergencyControls")
      .withIndex("by_active", (q) => q.eq("active", true))
      .take(limit);
    return controls.filter((control) => isControlActive(control, now));
  },
});
