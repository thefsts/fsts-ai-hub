/**
 * FSTS AI Hub — Server-side rate-limit evaluation.
 *
 * Fixed-window counters keyed by (scope, target, window). Every read is
 * index-backed and every increment happens inside the serializable
 * authorization mutation, so concurrent requests cannot both observe a stale
 * count. Limits come from persisted policy rows when present, otherwise from
 * the server defaults in `lib/config.ts`. Callers never supply limits.
 *
 * Evaluation is two-phase: all scopes are checked first, and only if every
 * scope is within budget are the counters incremented. A denial therefore
 * never partially consumes another scope's budget.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import {
  DEFAULT_RATE_LIMITS,
  RATE_LIMIT_RETENTION_MS,
  RATE_LIMIT_SCOPES,
  type RateLimitScope,
} from "./config";

export interface RateLimitParams {
  now: number;
  identityId: Id<"serviceIdentities">;
  tenantId: Id<"tenants">;
  connectedSystemId: Id<"connectedSystems">;
  requestedCapability: string;
}

export type RateLimitResult =
  | { allowed: true }
  | { allowed: false; scope: RateLimitScope; retryAfterSeconds: number };

function targetKeyFor(scope: RateLimitScope, params: RateLimitParams): string {
  switch (scope) {
    case "global":
      return "global";
    case "service_identity":
      return params.identityId;
    case "tenant":
      return params.tenantId;
    case "connected_system":
      return params.connectedSystemId;
    case "capability":
      return params.requestedCapability;
  }
}

interface Evaluation {
  scope: RateLimitScope;
  targetKey: string;
  bucketKey: string;
  windowStart: number;
  windowMs: number;
  limit: number;
  existing: Doc<"ingressRateLimits"> | null;
}

export async function evaluateRateLimits(
  ctx: MutationCtx,
  params: RateLimitParams,
): Promise<RateLimitResult> {
  const evaluations: Evaluation[] = [];

  for (const scope of RATE_LIMIT_SCOPES) {
    const targetKey = targetKeyFor(scope, params);
    const policy = await ctx.db
      .query("rateLimitPolicies")
      .withIndex("by_scope_and_target_key", (q) =>
        q.eq("scope", scope).eq("targetKey", targetKey),
      )
      .first();
    const setting =
      policy !== null && policy.status === "active"
        ? { limit: policy.limit, windowMs: policy.windowMs }
        : DEFAULT_RATE_LIMITS[scope];

    const windowStart =
      Math.floor(params.now / setting.windowMs) * setting.windowMs;
    const bucketKey = `${scope}:${targetKey}:${windowStart}`;
    const existing = await ctx.db
      .query("ingressRateLimits")
      .withIndex("by_bucket_key", (q) => q.eq("bucketKey", bucketKey))
      .unique();
    const count = existing?.count ?? 0;

    if (count >= setting.limit) {
      const retryAfterSeconds = Math.max(
        1,
        Math.ceil((windowStart + setting.windowMs - params.now) / 1000),
      );
      return { allowed: false, scope, retryAfterSeconds };
    }

    evaluations.push({
      scope,
      targetKey,
      bucketKey,
      windowStart,
      windowMs: setting.windowMs,
      limit: setting.limit,
      existing,
    });
  }

  for (const ev of evaluations) {
    const expiresAt = ev.windowStart + ev.windowMs + RATE_LIMIT_RETENTION_MS;
    if (ev.existing !== null) {
      await ctx.db.patch(ev.existing._id, {
        count: ev.existing.count + 1,
        updatedAt: params.now,
        expiresAt,
      });
    } else {
      await ctx.db.insert("ingressRateLimits", {
        bucketKey: ev.bucketKey,
        scope: ev.scope,
        targetKey: ev.targetKey,
        windowStart: ev.windowStart,
        windowMs: ev.windowMs,
        count: 1,
        limit: ev.limit,
        updatedAt: params.now,
        expiresAt,
      });
    }
  }

  return { allowed: true };
}
