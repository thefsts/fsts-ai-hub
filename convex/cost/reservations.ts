/**
 * FSTS AI Hub — Durable budget reservations.
 *
 * A reservation is created BEFORE execution and finalized (consumed) AFTER
 * execution by the usage-ingestion mutation. Because a reservation is written
 * inside a single Convex mutation that reads current spend, two concurrent
 * reservations against the same hard budget cannot both commit: Convex
 * mutations are serializable transactions with optimistic concurrency control,
 * so the conflicting mutation retries and re-reads the committed spend.
 *
 * Abandoned reservations expire: `expireReservations` sweeps them, and spend
 * accounting treats a reservation past its `expiresAt` as released even before
 * the sweep runs, so an abandoned reservation can never permanently consume a
 * hard budget.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "../_generated/server";
import {
  DEFAULT_RESERVATION_TTL_MS,
  attemptKindValidator,
  authContextValidator,
  computeCostMicros,
  computePolicySpend,
  insertAnomaly,
  lookupPriceVersion,
  periodBounds,
  resolveAuthContext,
  resolveBudgetPolicies,
  softLimitMicros,
  stableDigest,
  writeAuditEvent,
} from "./lib";

const MAX_RESERVATION_TTL_MS = 24 * 60 * 60 * 1000;

const reservationResultValidator = v.object({
  status: v.union(
    v.literal("reserved"),
    v.literal("duplicate"),
    v.literal("denied"),
    v.literal("conflict"),
  ),
  reasonCode: v.string(),
  reservationId: v.optional(v.id("budgetReservations")),
  estimatedCostMicros: v.optional(v.number()),
  priceVersionId: v.optional(v.id("providerPriceVersions")),
  softLimitWarning: v.optional(v.boolean()),
  expiresAt: v.optional(v.number()),
});

/**
 * Reserve budget for one execution. Internal only.
 *
 * Fails closed when the authentication handoff is not bound to an active
 * identity/tenant/system/environment, when no price version is effective at
 * execution time, when no active budget policy covers the request, or when any
 * applicable hard limit would be exceeded.
 */
export const reserveBudget = internalMutation({
  args: {
    auth: authContextValidator,
    request: v.object({
      executionKey: v.string(),
      attemptKey: v.string(),
      attemptKind: attemptKindValidator,
      attemptIndex: v.number(),
      aiIdentityKey: v.string(),
      agentVersion: v.string(),
      workflowKey: v.optional(v.string()),
      providerKey: v.string(),
      modelKey: v.string(),
      routingTier: v.number(),
      inputTokens: v.number(),
      outputTokens: v.number(),
      cachedInputTokens: v.optional(v.number()),
      occurredAt: v.optional(v.number()),
      reservationTtlMs: v.optional(v.number()),
    }),
  },
  returns: reservationResultValidator,
  handler: async (ctx, args) => {
    const { auth, request } = args;
    const now = Date.now();
    const at = request.occurredAt ?? now;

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

    // Per-attempt identity. Every initial call, retry, and fallback must be
    // covered by its own reservation; an attempt identity that is malformed or
    // internally inconsistent fails closed.
    const attempt = {
      executionKey: request.executionKey,
      attemptKey: request.attemptKey,
      attemptKind: request.attemptKind,
      attemptIndex: request.attemptIndex,
    };
    const attemptValid =
      attempt.executionKey.length > 0 &&
      attempt.executionKey.length <= 128 &&
      attempt.attemptKey.length > 0 &&
      attempt.attemptKey.length <= 128 &&
      Number.isSafeInteger(attempt.attemptIndex) &&
      attempt.attemptIndex >= 0 &&
      attempt.attemptIndex <= 1000 &&
      (attempt.attemptKind === "initial"
        ? attempt.attemptIndex === 0
        : attempt.attemptIndex >= 1);
    if (!attemptValid) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.reservation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "invalid_attempt_identity",
        metadata: {
          attemptKind: attempt.attemptKind,
          attemptIndex: String(attempt.attemptIndex),
        },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "invalid_attempt_identity",
      };
    }

    const cachedInputTokens = request.cachedInputTokens ?? 0;
    const digest = stableDigest({
      kind: "reservation",
      tenantId: tenant._id,
      connectedSystemId: system._id,
      executionKey: attempt.executionKey,
      attemptKey: attempt.attemptKey,
      attemptKind: attempt.attemptKind,
      attemptIndex: attempt.attemptIndex,
      aiIdentityKey: request.aiIdentityKey,
      agentVersion: request.agentVersion,
      workflowKey: request.workflowKey ?? null,
      providerKey: request.providerKey,
      modelKey: request.modelKey,
      routingTier: request.routingTier,
      inputTokens: request.inputTokens,
      outputTokens: request.outputTokens,
      cachedInputTokens,
      occurredAt: at,
    });

    const existing = await ctx.db
      .query("budgetReservations")
      .withIndex("by_tenant_id_and_idempotency_key", (q) =>
        q.eq("tenantId", tenant._id).eq("idempotencyKey", auth.idempotencyKey),
      )
      .first();

    if (existing) {
      if (existing.idempotencyPayloadDigest !== digest) {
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
            existingReservationId: existing._id,
            attemptKey: attempt.attemptKey,
          },
          occurredAt: now,
        });
        return {
          status: "conflict" as const,
          reasonCode: "idempotency_key_conflict",
        };
      }
      if (existing.status === "released" || existing.status === "expired") {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.reservation_denied",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "idempotency_key_no_longer_active",
          metadata: { existingReservationId: existing._id },
          occurredAt: now,
        });
        return {
          status: "denied" as const,
          reasonCode: "idempotency_key_no_longer_active",
        };
      }
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.reservation_duplicate",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "allowed",
        reasonCode: "duplicate_reservation",
        metadata: { reservationId: existing._id },
        occurredAt: now,
      });
      return {
        status: "duplicate" as const,
        reasonCode: "duplicate_reservation",
        reservationId: existing._id,
        estimatedCostMicros: existing.estimatedCostMicros,
        priceVersionId: existing.priceVersionId,
        softLimitWarning: false,
        expiresAt: existing.expiresAt,
      };
    }

    // One reservation per attempt: an existing reservation with the same
    // attempt key is either the same attempt replayed (duplicate) or a
    // different payload claiming the same attempt (conflict). It is never a
    // second reservation.
    const existingAttempt = await ctx.db
      .query("budgetReservations")
      .withIndex("by_tenant_id_and_attempt_key", (q) =>
        q.eq("tenantId", tenant._id).eq("attemptKey", attempt.attemptKey),
      )
      .first();
    if (existingAttempt) {
      if (existingAttempt.idempotencyPayloadDigest !== digest) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.ingestion_conflict",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "attempt_key_conflict",
          metadata: {
            attemptKey: attempt.attemptKey,
            existingReservationId: existingAttempt._id,
          },
          occurredAt: now,
        });
        return {
          status: "conflict" as const,
          reasonCode: "attempt_key_conflict",
        };
      }
      if (
        existingAttempt.status === "released" ||
        existingAttempt.status === "expired"
      ) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.reservation_denied",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "attempt_key_no_longer_active",
          metadata: { existingReservationId: existingAttempt._id },
          occurredAt: now,
        });
        return {
          status: "denied" as const,
          reasonCode: "attempt_key_no_longer_active",
        };
      }
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.reservation_duplicate",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "allowed",
        reasonCode: "duplicate_reservation",
        metadata: {
          reservationId: existingAttempt._id,
          attemptKey: attempt.attemptKey,
        },
        occurredAt: now,
      });
      return {
        status: "duplicate" as const,
        reasonCode: "duplicate_reservation",
        reservationId: existingAttempt._id,
        estimatedCostMicros: existingAttempt.estimatedCostMicros,
        priceVersionId: existingAttempt.priceVersionId,
        softLimitWarning: false,
        expiresAt: existingAttempt.expiresAt,
      };
    }

    // Attempts within one logical execution must be reserved in strictly
    // increasing index order, and a retry or fallback must follow a reserved
    // earlier attempt. This makes it impossible to reuse one reservation for
    // the initial call and a later retry.
    const executionRows = await ctx.db
      .query("budgetReservations")
      .withIndex("by_tenant_id_and_execution_key", (q) =>
        q.eq("tenantId", tenant._id).eq("executionKey", attempt.executionKey),
      )
      .collect();
    if (attempt.attemptKind !== "initial" && executionRows.length === 0) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.reservation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "attempt_without_prior_attempt",
        metadata: {
          executionKey: attempt.executionKey,
          attemptKey: attempt.attemptKey,
          attemptKind: attempt.attemptKind,
          attemptIndex: String(attempt.attemptIndex),
        },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "attempt_without_prior_attempt",
      };
    }
    if (executionRows.length > 0) {
      const sameIndex = executionRows.find(
        (row) => row.attemptIndex === attempt.attemptIndex,
      );
      if (sameIndex) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.ingestion_conflict",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "attempt_index_conflict",
          metadata: {
            executionKey: attempt.executionKey,
            attemptIndex: String(attempt.attemptIndex),
            existingReservationId: sameIndex._id,
          },
          occurredAt: now,
        });
        return {
          status: "conflict" as const,
          reasonCode: "attempt_index_conflict",
        };
      }
      const maxIndex = executionRows.reduce(
        (max, row) => Math.max(max, row.attemptIndex ?? -1),
        -1,
      );
      if (attempt.attemptIndex < maxIndex) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.ingestion_conflict",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "attempt_index_not_monotonic",
          metadata: {
            executionKey: attempt.executionKey,
            attemptIndex: String(attempt.attemptIndex),
            maxAttemptIndex: String(maxIndex),
          },
          occurredAt: now,
        });
        return {
          status: "conflict" as const,
          reasonCode: "attempt_index_not_monotonic",
        };
      }
    }

    const ttl = request.reservationTtlMs ?? DEFAULT_RESERVATION_TTL_MS;
    if (
      !Number.isSafeInteger(ttl) ||
      ttl <= 0 ||
      ttl > MAX_RESERVATION_TTL_MS
    ) {
      return {
        status: "denied" as const,
        reasonCode: "invalid_reservation_ttl",
      };
    }

    const price = await lookupPriceVersion(
      ctx,
      request.providerKey,
      request.modelKey,
      at,
    );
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
          providerKey: request.providerKey,
          modelKey: request.modelKey,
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
        inputTokens: request.inputTokens,
        outputTokens: request.outputTokens,
        cachedInputTokens,
      });
    } catch {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.reservation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "invalid_token_usage",
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "invalid_token_usage",
      };
    }

    const policies = await resolveBudgetPolicies(
      ctx,
      tenant,
      system,
      request.aiIdentityKey,
      request.workflowKey,
    );
    if (policies.length === 0) {
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.budget_scope_missing",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "budget_policy_missing",
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "budget_policy_missing",
      };
    }

    const allocations: {
      budgetPolicyId: (typeof policies)[number]["_id"];
      scopeKind: (typeof policies)[number]["scopeKind"];
      scopeKey: string;
      period: (typeof policies)[number]["period"];
      periodStart: number;
      periodEnd: number;
      reservedMicros: number;
      softLimitMicros: number;
      hardLimitMicros: number;
    }[] = [];
    const softWarnings: {
      policy: (typeof policies)[number];
      spentMicros: number;
      softLimitMicros: number;
    }[] = [];

    for (const policy of policies) {
      if (policy.currency !== price.currency) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.reservation_denied",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "budget_currency_mismatch",
          metadata: {
            budgetPolicyId: policy._id,
            policyCurrency: policy.currency,
            priceCurrency: price.currency,
          },
          occurredAt: now,
        });
        return {
          status: "denied" as const,
          reasonCode: "budget_currency_mismatch",
        };
      }

      const bounds = periodBounds(policy.period, at);
      const spentMicros = await computePolicySpend(
        ctx,
        policy,
        bounds.periodStart,
        bounds.periodEnd,
        undefined,
        now,
      );
      const soft = softLimitMicros(policy);
      const hard = policy.limitMicros;

      if (spentMicros + estimatedCostMicros > hard) {
        await writeAuditEvent(ctx, {
          tenantId: tenant._id,
          connectedSystemId: system._id,
          correlationId: auth.correlationId,
          eventType: "cost.budget_denied",
          actorType: "service",
          actorKey: binding.actorKey,
          outcome: "denied",
          reasonCode: "hard_budget_limit_reached",
          metadata: {
            budgetPolicyId: policy._id,
            scopeKind: policy.scopeKind,
            scopeKey: policy.scopeKey,
            spentMicros,
            limitMicros: hard,
            requestedMicros: estimatedCostMicros,
            action: policy.action,
          },
          occurredAt: now,
        });
        return {
          status: "denied" as const,
          reasonCode: "hard_budget_limit_reached",
        };
      }

      if (spentMicros + estimatedCostMicros >= soft) {
        softWarnings.push({
          policy,
          spentMicros,
          softLimitMicros: soft,
        });
      }

      allocations.push({
        budgetPolicyId: policy._id,
        scopeKind: policy.scopeKind,
        scopeKey: policy.scopeKey,
        period: policy.period,
        periodStart: bounds.periodStart,
        periodEnd: bounds.periodEnd,
        reservedMicros: estimatedCostMicros,
        softLimitMicros: soft,
        hardLimitMicros: hard,
      });
    }

    const expiresAt = now + ttl;
    const reservationId = await ctx.db.insert("budgetReservations", {
      tenantId: tenant._id,
      connectedSystemId: system._id,
      correlationId: auth.correlationId,
      idempotencyKey: auth.idempotencyKey,
      idempotencyPayloadDigest: digest,
      executionKey: attempt.executionKey,
      attemptKey: attempt.attemptKey,
      attemptKind: attempt.attemptKind,
      attemptIndex: attempt.attemptIndex,
      aiIdentityKey: request.aiIdentityKey,
      agentVersion: request.agentVersion,
      ...(request.workflowKey !== undefined
        ? { workflowKey: request.workflowKey }
        : {}),
      providerKey: request.providerKey,
      modelKey: request.modelKey,
      routingTier: request.routingTier,
      priceVersionId: price._id,
      priceVersionEffectiveAt: price.effectiveAt,
      currency: price.currency,
      estimatedCostMicros,
      status: "reserved",
      allocations,
      createdAt: now,
      expiresAt,
    });

    const softLimitWarning = softWarnings.length > 0;
    for (const warning of softWarnings) {
      const anomalyId = await insertAnomaly(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        aiIdentityKey: request.aiIdentityKey,
        type: "budget_threshold_reached",
        severity: "medium",
        description: `Budget soft threshold reached for ${warning.policy.scopeKind} scope ${warning.policy.scopeKey}`,
        observedValue: warning.spentMicros + estimatedCostMicros,
        expectedValue: warning.softLimitMicros,
        currency: price.currency,
        correlationId: auth.correlationId,
        source: "cost_guard",
        detectedAt: now,
      });
      await writeAuditEvent(ctx, {
        tenantId: tenant._id,
        connectedSystemId: system._id,
        correlationId: auth.correlationId,
        eventType: "cost.soft_limit_warning",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "allowed",
        reasonCode: "soft_budget_threshold_reached",
        metadata: {
          budgetPolicyId: warning.policy._id,
          spentMicros: warning.spentMicros,
          softLimitMicros: warning.softLimitMicros,
          limitMicros: warning.policy.limitMicros,
          requestedMicros: estimatedCostMicros,
          anomalyId,
        },
        occurredAt: now,
      });
    }

    await writeAuditEvent(ctx, {
      tenantId: tenant._id,
      connectedSystemId: system._id,
      correlationId: auth.correlationId,
      eventType: "cost.reservation_created",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "budget_reserved",
      metadata: {
        reservationId,
        executionKey: attempt.executionKey,
        attemptKey: attempt.attemptKey,
        attemptKind: attempt.attemptKind,
        attemptIndex: String(attempt.attemptIndex),
        estimatedCostMicros,
        priceVersionId: price._id,
        priceVersionEffectiveAt: price.effectiveAt,
        policyCount: allocations.length,
        softLimitWarning,
        expiresAt,
      },
      occurredAt: now,
    });

    return {
      status: "reserved" as const,
      reasonCode: "budget_reserved",
      reservationId,
      estimatedCostMicros,
      priceVersionId: price._id,
      softLimitWarning,
      expiresAt,
    };
  },
});

/**
 * Durable dispatch marker. Internal only.
 *
 * The execution gateway calls this immediately before it issues the provider
 * request for a granted reservation. From this point on the attempt may have
 * reached the provider, so its reserved micros can no longer be freed by TTL
 * expiry alone: `expireReservations` turns a dispatched reservation into a
 * pending-settlement hold, `releaseReservation` refuses it, and only late
 * usage or an audited reconciliation decision frees the budget.
 *
 * Idempotent: marking the same reservation twice returns `duplicate` without a
 * second audit event. Fails closed when the reservation is not `reserved`
 * (already consumed, released, expired, or past its TTL).
 */
export const markAttemptDispatched = internalMutation({
  args: {
    auth: authContextValidator,
    reservationId: v.id("budgetReservations"),
  },
  returns: v.object({
    status: v.union(
      v.literal("dispatched"),
      v.literal("duplicate"),
      v.literal("denied"),
    ),
    reasonCode: v.string(),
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
        eventType: "cost.dispatch_marker_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: binding.reasonCode,
        metadata: { reservationId: args.reservationId },
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: binding.reasonCode };
    }

    const reservation = await ctx.db.get(args.reservationId);
    if (
      !reservation ||
      reservation.tenantId !== binding.tenant._id ||
      reservation.connectedSystemId !== binding.system._id
    ) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.dispatch_marker_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_not_found",
        metadata: { reservationId: args.reservationId },
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: "reservation_not_found" };
    }

    if (reservation.status !== "reserved") {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.dispatch_marker_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_not_reserved",
        metadata: {
          reservationId: reservation._id,
          status: reservation.status,
        },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "reservation_not_reserved",
      };
    }

    if (reservation.expiresAt <= now) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.dispatch_marker_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_expired",
        metadata: {
          reservationId: reservation._id,
          expiresAt: reservation.expiresAt,
        },
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: "reservation_expired" };
    }

    if (reservation.dispatchedAt !== undefined) {
      return {
        status: "duplicate" as const,
        reasonCode: "attempt_already_dispatched",
      };
    }

    await ctx.db.patch(reservation._id, { dispatchedAt: now });
    await writeAuditEvent(ctx, {
      tenantId: binding.tenant._id,
      connectedSystemId: binding.system._id,
      correlationId: args.auth.correlationId,
      eventType: "cost.attempt_dispatched",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "attempt_dispatched",
      metadata: {
        reservationId: reservation._id,
        executionKey: reservation.executionKey ?? "unattributed",
        attemptKey: reservation.attemptKey ?? "unattributed",
        attemptKind: reservation.attemptKind ?? "unattributed",
        attemptIndex:
          reservation.attemptIndex !== undefined
            ? String(reservation.attemptIndex)
            : "unattributed",
        estimatedCostMicros: reservation.estimatedCostMicros,
        expiresAt: reservation.expiresAt,
        dispatchedAt: now,
      },
      occurredAt: now,
    });
    return { status: "dispatched" as const, reasonCode: "attempt_dispatched" };
  },
});

/**
 * Release an abandoned or cancelled reservation. Internal only. Releasing a
 * reservation frees its reserved micros from every applicable budget period.
 */
export const releaseReservation = internalMutation({
  args: {
    auth: authContextValidator,
    reservationId: v.id("budgetReservations"),
    reason: v.optional(v.string()),
  },
  returns: v.object({
    status: v.union(
      v.literal("released"),
      v.literal("duplicate"),
      v.literal("denied"),
    ),
    reasonCode: v.string(),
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

    const reservation = await ctx.db.get(args.reservationId);
    if (
      !reservation ||
      reservation.tenantId !== binding.tenant._id ||
      reservation.connectedSystemId !== binding.system._id
    ) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.reservation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_not_found",
        metadata: { reservationId: args.reservationId },
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: "reservation_not_found" };
    }

    if (reservation.status === "consumed") {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.reservation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_already_consumed",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "reservation_already_consumed",
      };
    }

    if (reservation.settlementHold === true) {
      // A held reservation is a dispatched attempt with an unknown outcome.
      // Releasing it would free budget that the provider may already have
      // charged; only late usage or an audited reconciliation decision
      // (`clearSettlementHold`) may free it.
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.reservation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "pending_settlement_requires_reconciliation",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "pending_settlement_requires_reconciliation",
      };
    }

    if (reservation.dispatchedAt !== undefined) {
      // The attempt may have reached the provider. Freeing the reservation
      // without settlement is not allowed; it must expire into a hold and be
      // settled by late usage or cleared by an audited reconciliation.
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.reservation_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "dispatched_requires_reconciliation",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "dispatched_requires_reconciliation",
      };
    }

    if (reservation.status !== "reserved") {
      return {
        status: "duplicate" as const,
        reasonCode: "reservation_already_released",
      };
    }

    await ctx.db.patch(reservation._id, {
      status: "released",
      releasedMicros: reservation.estimatedCostMicros,
      releaseReason: args.reason ?? "released",
      finalizedAt: now,
    });
    await writeAuditEvent(ctx, {
      tenantId: binding.tenant._id,
      connectedSystemId: binding.system._id,
      correlationId: args.auth.correlationId,
      eventType: "cost.reservation_released",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "reservation_released",
      metadata: {
        reservationId: reservation._id,
        releasedMicros: reservation.estimatedCostMicros,
        releaseReason: args.reason ?? "released",
      },
      occurredAt: now,
    });
    return { status: "released" as const, reasonCode: "reservation_released" };
  },
});

/**
 * Expire reservations whose `expiresAt` has passed. Internal system sweep.
 *
 * Dispatch-aware:
 * - A reservation that was NEVER marked dispatched (`dispatchedAt` unset)
 *   expires normally: it becomes `expired`, its budget is freed, and no
 *   settlement hold is placed.
 * - A reservation whose attempt WAS marked dispatched may still have charged
 *   the provider, so it becomes `expired` WITH `settlementHold: true`. Its
 *   reserved micros stay counted against every applicable budget until late
 *   usage settles it or an authorized operator clears the hold
 *   (`clearSettlementHold`).
 *
 * Spend accounting is already dispatch-aware before the sweep runs, so an
 * undispatched past-TTL reservation never holds budget and a dispatched one
 * holds budget even before this sweep marks it.
 */
export const expireReservations = internalMutation({
  args: {
    now: v.optional(v.number()),
    limit: v.optional(v.number()),
  },
  returns: v.object({
    expiredCount: v.number(),
    expiredReservationIds: v.array(v.id("budgetReservations")),
    heldCount: v.number(),
    heldReservationIds: v.array(v.id("budgetReservations")),
  }),
  handler: async (ctx, args) => {
    const now = args.now ?? Date.now();
    const limit = Math.min(500, Math.max(1, args.limit ?? 100));
    const rows = await ctx.db
      .query("budgetReservations")
      .withIndex("by_status_and_expires_at", (q) =>
        q.eq("status", "reserved").lte("expiresAt", now),
      )
      .take(limit);

    const expiredReservationIds: (typeof rows)[number]["_id"][] = [];
    const heldReservationIds: (typeof rows)[number]["_id"][] = [];
    for (const row of rows) {
      const dispatched = row.dispatchedAt !== undefined;
      await ctx.db.patch(row._id, {
        status: "expired",
        releasedMicros: row.estimatedCostMicros,
        releaseReason: "expired",
        finalizedAt: now,
        // Only a dispatched attempt can have reached the provider. An
        // undispatched reservation expires normally and frees its budget.
        ...(dispatched ? { settlementHold: true } : {}),
      });
      await writeAuditEvent(ctx, {
        tenantId: row.tenantId,
        connectedSystemId: row.connectedSystemId,
        correlationId: row.correlationId,
        eventType: "cost.reservation_expired",
        actorType: "system",
        actorKey: "cost_pipeline_sweeper",
        outcome: "allowed",
        reasonCode: dispatched ? "reservation_held" : "reservation_expired",
        metadata: {
          reservationId: row._id,
          releasedMicros: row.estimatedCostMicros,
          expiresAt: row.expiresAt,
          dispatched: dispatched ? "true" : "false",
          settlementHold: dispatched ? "true" : "false",
        },
        occurredAt: now,
      });
      if (dispatched) {
        await writeAuditEvent(ctx, {
          tenantId: row.tenantId,
          connectedSystemId: row.connectedSystemId,
          correlationId: row.correlationId,
          eventType: "cost.reservation_held",
          actorType: "system",
          actorKey: "cost_pipeline_sweeper",
          outcome: "allowed",
          reasonCode: "pending_settlement_hold",
          metadata: {
            reservationId: row._id,
            executionKey: row.executionKey ?? "unattributed",
            attemptKey: row.attemptKey ?? "unattributed",
            dispatchedAt: row.dispatchedAt ?? 0,
            estimatedCostMicros: row.estimatedCostMicros,
            expiresAt: row.expiresAt,
          },
          occurredAt: now,
        });
        heldReservationIds.push(row._id);
      }
      expiredReservationIds.push(row._id);
    }

    return {
      expiredCount: expiredReservationIds.length,
      expiredReservationIds,
      heldCount: heldReservationIds.length,
      heldReservationIds,
    };
  },
});

/**
 * Clear a pending-settlement hold on an expired reservation.
 *
 * WHO MAY CLEAR: only a service identity that holds the dedicated
 * `ai:cost:hold:clear` scope. AI agents never hold this scope and cannot clear
 * a hold. The clearing call must also name the human owner who authorized it
 * (`approverKey`); the service identity is the mechanism, the named owner is
 * the decision.
 *
 * HOW IT IS AUDITED: every attempt — cleared, duplicate, or denied — writes an
 * audit event. A successful clear writes `cost.settlement_hold_cleared` with
 * the reservation id, released micros, the clearing service identity, the
 * named approver, the reason, and the correlation id. Denials write
 * `cost.settlement_hold_denied` with the denial reason code.
 */
export const clearSettlementHold = internalMutation({
  args: {
    auth: authContextValidator,
    reservationId: v.id("budgetReservations"),
    reason: v.string(),
    approverKey: v.string(),
  },
  returns: v.object({
    status: v.union(
      v.literal("cleared"),
      v.literal("duplicate"),
      v.literal("denied"),
    ),
    reasonCode: v.string(),
  }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const binding = await resolveAuthContext(
      ctx,
      args.auth,
      "ai:cost:hold:clear",
      now,
    );
    if (!binding.ok) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenantId,
        connectedSystemId: binding.connectedSystemId,
        correlationId: args.auth.correlationId,
        eventType: "cost.settlement_hold_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: binding.reasonCode,
        metadata: { reservationId: args.reservationId },
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: binding.reasonCode };
    }

    if (args.reason.trim().length < 8 || args.approverKey.trim().length < 3) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.settlement_hold_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "hold_clear_justification_required",
        metadata: { reservationId: args.reservationId },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "hold_clear_justification_required",
      };
    }

    const reservation = await ctx.db.get(args.reservationId);
    if (
      !reservation ||
      reservation.tenantId !== binding.tenant._id ||
      reservation.connectedSystemId !== binding.system._id
    ) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.settlement_hold_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_not_found",
        metadata: { reservationId: args.reservationId },
        occurredAt: now,
      });
      return { status: "denied" as const, reasonCode: "reservation_not_found" };
    }

    if (reservation.status === "consumed") {
      // Late usage already settled it: nothing to clear, never a second charge.
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.settlement_hold_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "reservation_already_consumed",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return {
        status: "denied" as const,
        reasonCode: "reservation_already_consumed",
      };
    }

    if (reservation.settlementHold !== true) {
      await writeAuditEvent(ctx, {
        tenantId: binding.tenant._id,
        connectedSystemId: binding.system._id,
        correlationId: args.auth.correlationId,
        eventType: "cost.settlement_hold_denied",
        actorType: "service",
        actorKey: binding.actorKey,
        outcome: "denied",
        reasonCode: "no_settlement_hold",
        metadata: { reservationId: reservation._id },
        occurredAt: now,
      });
      return { status: "duplicate" as const, reasonCode: "no_settlement_hold" };
    }

    await ctx.db.patch(reservation._id, {
      settlementHold: false,
      holdClearedAt: now,
      holdClearedBy: binding.actorKey,
      holdClearedApprover: args.approverKey,
      holdClearReason: args.reason,
    });

    await writeAuditEvent(ctx, {
      tenantId: binding.tenant._id,
      connectedSystemId: binding.system._id,
      correlationId: args.auth.correlationId,
      eventType: "cost.settlement_hold_cleared",
      actorType: "service",
      actorKey: binding.actorKey,
      outcome: "allowed",
      reasonCode: "settlement_hold_cleared",
      metadata: {
        reservationId: reservation._id,
        releasedMicros: reservation.estimatedCostMicros,
        clearedBy: binding.actorKey,
        approverKey: args.approverKey,
        reason: args.reason,
        previousStatus: reservation.status,
        executionKey: reservation.executionKey ?? "unattributed",
        attemptKey: reservation.attemptKey ?? "unattributed",
      },
      occurredAt: now,
    });

    return {
      status: "cleared" as const,
      reasonCode: "settlement_hold_cleared",
    };
  },
});

/**
 * List unresolved pending-settlement holds for a tenant. Internal only, used by
 * operators to see what is still holding budget and why.
 */
export const listSettlementHolds = internalQuery({
  args: { tenantId: v.id("tenants"), limit: v.optional(v.number()) },
  returns: v.array(
    v.object({
      reservationId: v.id("budgetReservations"),
      status: v.string(),
      estimatedCostMicros: v.number(),
      expiresAt: v.number(),
      dispatchedAt: v.optional(v.number()),
      executionKey: v.optional(v.string()),
      attemptKey: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const limit = Math.min(200, Math.max(1, args.limit ?? 50));
    const rows = await ctx.db
      .query("budgetReservations")
      .withIndex("by_tenant_id_and_settlement_hold", (q) =>
        q.eq("tenantId", args.tenantId).eq("settlementHold", true),
      )
      .take(limit);
    return rows.map((row) => ({
      reservationId: row._id,
      status: row.status,
      estimatedCostMicros: row.estimatedCostMicros,
      expiresAt: row.expiresAt,
      ...(row.dispatchedAt !== undefined
        ? { dispatchedAt: row.dispatchedAt }
        : {}),
      ...(row.executionKey !== undefined
        ? { executionKey: row.executionKey }
        : {}),
      ...(row.attemptKey !== undefined ? { attemptKey: row.attemptKey } : {}),
    }));
  },
});

/** Read a reservation. Internal only. */
export const getReservation = internalQuery({
  args: { reservationId: v.id("budgetReservations") },
  returns: v.union(
    v.null(),
    v.object({
      reservationId: v.id("budgetReservations"),
      tenantId: v.id("tenants"),
      connectedSystemId: v.id("connectedSystems"),
      correlationId: v.string(),
      idempotencyKey: v.string(),
      executionKey: v.optional(v.string()),
      attemptKey: v.optional(v.string()),
      attemptKind: v.optional(v.string()),
      attemptIndex: v.optional(v.number()),
      status: v.union(
        v.literal("reserved"),
        v.literal("consumed"),
        v.literal("released"),
        v.literal("expired"),
      ),
      estimatedCostMicros: v.number(),
      consumedMicros: v.optional(v.number()),
      releasedMicros: v.optional(v.number()),
      overageMicros: v.optional(v.number()),
      priceVersionId: v.id("providerPriceVersions"),
      currency: v.string(),
      createdAt: v.number(),
      expiresAt: v.number(),
      finalizedAt: v.optional(v.number()),
      usageRecordId: v.optional(v.id("aiUsageRecords")),
      allocationCount: v.number(),
      dispatchedAt: v.optional(v.number()),
      settlementHold: v.optional(v.boolean()),
      holdClearedAt: v.optional(v.number()),
      holdClearedBy: v.optional(v.string()),
      holdClearedApprover: v.optional(v.string()),
    }),
  ),
  handler: async (ctx, args) => {
    const row = await ctx.db.get(args.reservationId);
    if (!row) return null;
    const result: {
      reservationId: typeof row._id;
      tenantId: typeof row.tenantId;
      connectedSystemId: typeof row.connectedSystemId;
      correlationId: string;
      idempotencyKey: string;
      executionKey?: string;
      attemptKey?: string;
      attemptKind?: string;
      attemptIndex?: number;
      status: typeof row.status;
      estimatedCostMicros: number;
      consumedMicros?: number;
      releasedMicros?: number;
      overageMicros?: number;
      priceVersionId: typeof row.priceVersionId;
      currency: string;
      createdAt: number;
      expiresAt: number;
      finalizedAt?: number;
      usageRecordId?: typeof row.usageRecordId;
      allocationCount: number;
      dispatchedAt?: number;
      settlementHold?: boolean;
      holdClearedAt?: number;
      holdClearedBy?: string;
      holdClearedApprover?: string;
    } = {
      reservationId: row._id,
      tenantId: row.tenantId,
      connectedSystemId: row.connectedSystemId,
      correlationId: row.correlationId,
      idempotencyKey: row.idempotencyKey,
      status: row.status,
      estimatedCostMicros: row.estimatedCostMicros,
      priceVersionId: row.priceVersionId,
      currency: row.currency,
      createdAt: row.createdAt,
      expiresAt: row.expiresAt,
      allocationCount: row.allocations.length,
      ...(row.dispatchedAt !== undefined
        ? { dispatchedAt: row.dispatchedAt }
        : {}),
      ...(row.settlementHold !== undefined
        ? { settlementHold: row.settlementHold }
        : {}),
      ...(row.holdClearedAt !== undefined
        ? { holdClearedAt: row.holdClearedAt }
        : {}),
      ...(row.holdClearedBy !== undefined
        ? { holdClearedBy: row.holdClearedBy }
        : {}),
      ...(row.holdClearedApprover !== undefined
        ? { holdClearedApprover: row.holdClearedApprover }
        : {}),
    };
    if (row.consumedMicros !== undefined)
      result.consumedMicros = row.consumedMicros;
    if (row.executionKey !== undefined) result.executionKey = row.executionKey;
    if (row.attemptKey !== undefined) result.attemptKey = row.attemptKey;
    if (row.attemptKind !== undefined) result.attemptKind = row.attemptKind;
    if (row.attemptIndex !== undefined) result.attemptIndex = row.attemptIndex;
    if (row.releasedMicros !== undefined)
      result.releasedMicros = row.releasedMicros;
    if (row.overageMicros !== undefined)
      result.overageMicros = row.overageMicros;
    if (row.finalizedAt !== undefined) result.finalizedAt = row.finalizedAt;
    if (row.usageRecordId !== undefined)
      result.usageRecordId = row.usageRecordId;
    return result;
  },
});
