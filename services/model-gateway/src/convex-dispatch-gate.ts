/**
 * FSTS AI Hub — Convex-backed per-attempt dispatch gate.
 *
 * This is the durable Chat 3 implementation of Chat 2's `AttemptDispatchGate`.
 * It binds the per-attempt handoff to the Convex cost pipeline so that one
 * attempt identity is used consistently across all three durable operations:
 *
 *   1. `reserveAttempt` -> `reserveBudget`            (reservation)
 *   2. `markDispatched` -> `markAttemptDispatched`    (dispatch marker)
 *   3. `settleAttempt`  -> `ingestUsage`              (settlement)
 *
 * The SAME `AttemptIdentity` (`executionKey`, `attemptKey`, `attemptKind`,
 * `attemptIndex`) is used for every step. `reserveBudget` binds the reservation
 * to that attempt key, `markAttemptDispatched` marks that reservation, and
 * `ingestUsage` receives the same `reservationId` AND `attemptKey` (which
 * Convex cross-checks, denying with `attempt_mismatch` on any divergence).
 *
 * Idempotency is derived deterministically from the attempt identity, so a
 * retried reserve can never create a second reservation for the same attempt,
 * and a replayed settlement can never charge twice:
 *
 *   - reserve:  `reserve:<executionKey>:<attemptKey>`
 *   - dispatch: `dispatch:<reservationId>`
 *   - settle:   `settle:<reservationId>`
 *
 * Fail-closed rules:
 *   - A `denied`/`conflict` reservation returns `authorized: false`.
 *   - A `duplicate` dispatch marker means the reservation was ALREADY marked
 *     dispatched (the attempt may already have reached the provider), so the
 *     gate refuses a second provider call (`ok: false`).
 *   - A settlement that is `denied`/`conflict` leaves the reservation
 *     dispatched; TTL expiry turns it into a pending-settlement hold rather
 *     than freeing the budget.
 *
 * The gate is transport-agnostic: `ConvexCostPipeline` is the minimal durable
 * surface, bound in production to the internal Convex mutations
 * `internal.cost.reservations.reserveBudget`,
 * `internal.cost.reservations.markAttemptDispatched`, and
 * `internal.cost.usage.ingestUsage`. The mocked integration tests bind it to
 * those exact mutations through `convex-test`.
 *
 * Estimate versus actual: `reserveAttempt` returns an ESTIMATE-based budget
 * control, not a guaranteed spend cap. See `docs/architecture/COST-ENFORCEMENT.md`.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
  type AttemptDispatchAuthorization,
  type AttemptIdentity,
  type AttemptKind,
  type AuthenticatedUsageContext,
  type BudgetDecision,
  type UsageOutcome,
} from "@fsts/contracts";
import type {
  AttemptDispatchGate,
  AttemptGateRequest,
  AttemptGateReservation,
  AttemptSettlementRequest,
  AttemptSettlementResult,
} from "./dispatch-gate.js";

/** Request shape of the durable `reserveBudget` mutation. */
export interface ConvexReserveBudgetRequest {
  executionKey: string;
  attemptKey: string;
  attemptKind: AttemptKind;
  attemptIndex: number;
  aiIdentityKey: string;
  agentVersion: string;
  workflowKey?: string;
  providerKey: string;
  modelKey: string;
  routingTier: number;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  occurredAt?: number;
  reservationTtlMs?: number;
}

/** Result shape of the durable `reserveBudget` mutation. */
export interface ConvexReserveBudgetResult {
  status: "reserved" | "duplicate" | "denied" | "conflict";
  reasonCode: string;
  reservationId?: string;
  estimatedCostMicros?: number;
  priceVersionId?: string;
  softLimitWarning?: boolean;
  expiresAt?: number;
}

/** Result shape of the durable `markAttemptDispatched` mutation. */
export interface ConvexMarkDispatchedResult {
  status: "dispatched" | "duplicate" | "denied";
  reasonCode: string;
}

/** Payload shape of the durable `ingestUsage` mutation. */
export interface ConvexIngestUsagePayload {
  reservationId: string;
  attemptKey?: string;
  aiIdentityKey: string;
  agentVersion: string;
  workflowKey?: string;
  providerKey: string;
  modelKey: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  retryCount: number;
  toolCallCount: number;
  latencyMs?: number;
  outcome: UsageOutcome;
  occurredAt: number;
}

/** Result shape of the durable `ingestUsage` mutation. */
export interface ConvexIngestUsageResult {
  status: "ingested" | "duplicate" | "denied" | "conflict";
  reasonCode: string;
  usageRecordId?: string;
  reservationId?: string;
  estimatedCostMicros?: number;
  actualCostMicros?: number;
  overageMicros?: number;
  anomalyCount?: number;
}

/**
 * Minimal durable cost pipeline the gate binds to. In production these are the
 * internal Convex mutations `reserveBudget`, `markAttemptDispatched`, and
 * `ingestUsage`. Keeping them behind this interface lets the gate stay
 * transport-agnostic while remaining the single durable binding.
 */
export interface ConvexCostPipeline {
  reserveBudget(input: {
    auth: AuthenticatedUsageContext;
    request: ConvexReserveBudgetRequest;
  }): Promise<ConvexReserveBudgetResult>;
  markAttemptDispatched(input: {
    auth: AuthenticatedUsageContext;
    reservationId: string;
  }): Promise<ConvexMarkDispatchedResult>;
  ingestUsage(input: {
    auth: AuthenticatedUsageContext;
    usage: ConvexIngestUsagePayload;
  }): Promise<ConvexIngestUsageResult>;
}

export interface ConvexAttemptDispatchGateOptions {
  readonly pipeline: ConvexCostPipeline;
  /**
   * Resolve the Chat 1-verified service auth context for one durable cost
   * operation. The gate overrides `correlationId` and `idempotencyKey` with
   * values derived from the attempt identity (and reservation for dispatch and
   * settlement), so a retried operation can never create a second reservation
   * or a second usage charge.
   */
  readonly auth: (input: {
    readonly correlationId: string;
    readonly idempotencyKey: string;
  }) => AuthenticatedUsageContext;
  /** Injectable clock returning epoch milliseconds. */
  readonly now?: () => number;
}

/** Deterministic reservation idempotency key: one reservation per attempt. */
export function attemptReserveIdempotencyKey(
  identity: AttemptIdentity,
): string {
  return `reserve:${identity.executionKey}:${identity.attemptKey}`.slice(
    0,
    256,
  );
}

/** Deterministic dispatch idempotency key for one reservation. */
export function attemptDispatchIdempotencyKey(reservationId: string): string {
  return `dispatch:${reservationId}`.slice(0, 256);
}

/** Deterministic settlement idempotency key for one reservation. */
export function attemptSettleIdempotencyKey(reservationId: string): string {
  return `settle:${reservationId}`.slice(0, 256);
}

/** True only when the authorization is bound to exactly this attempt. */
function identityMatchesAuthorization(
  identity: AttemptIdentity,
  authorization: AttemptDispatchAuthorization,
): boolean {
  return (
    authorization.contractVersion === ATTEMPT_HANDOFF_CONTRACT_VERSION &&
    authorization.executionKey === identity.executionKey &&
    authorization.attemptKey === identity.attemptKey &&
    authorization.attemptKind === identity.attemptKind &&
    authorization.attemptIndex === identity.attemptIndex
  );
}

/**
 * Durable, Convex-backed per-attempt dispatch gate.
 *
 * One instance may be shared across executions: it holds no per-attempt state
 * and derives every idempotency key deterministically from the attempt
 * identity / reservation id.
 */
export class ConvexAttemptDispatchGate implements AttemptDispatchGate {
  private readonly pipeline: ConvexCostPipeline;
  private readonly auth: ConvexAttemptDispatchGateOptions["auth"];
  private readonly now: () => number;

  constructor(options: ConvexAttemptDispatchGateOptions) {
    this.pipeline = options.pipeline;
    this.auth = options.auth;
    this.now = options.now ?? (() => Date.now());
  }

  private authFor(
    correlationId: string,
    idempotencyKey: string,
  ): AuthenticatedUsageContext {
    const base = this.auth({ correlationId, idempotencyKey });
    // Guarantee the deterministic key even if the auth provider ignores the
    // requested idempotency key.
    return { ...base, correlationId, idempotencyKey };
  }

  async reserveAttempt(
    request: AttemptGateRequest,
  ): Promise<AttemptGateReservation> {
    const identity = request.identity;
    const reserved = await this.pipeline.reserveBudget({
      auth: this.authFor(
        request.correlationId,
        attemptReserveIdempotencyKey(identity),
      ),
      request: {
        executionKey: identity.executionKey,
        attemptKey: identity.attemptKey,
        attemptKind: identity.attemptKind,
        attemptIndex: identity.attemptIndex,
        aiIdentityKey: request.aiIdentityKey,
        agentVersion: request.agentVersion,
        providerKey: request.providerId,
        modelKey: request.modelId,
        routingTier: request.routingTier,
        inputTokens: request.inputTokens,
        outputTokens: request.outputTokens,
        occurredAt: this.now(),
      },
    });
    // `duplicate` is the same attempt replayed: the existing reservation is
    // returned and is NOT a second reservation. `denied`/`conflict` fail closed.
    if (reserved.status !== "reserved" && reserved.status !== "duplicate") {
      return { authorized: false, reason: reserved.reasonCode };
    }
    if (
      reserved.reservationId === undefined ||
      reserved.estimatedCostMicros === undefined ||
      reserved.priceVersionId === undefined ||
      reserved.expiresAt === undefined
    ) {
      return { authorized: false, reason: "reservation_incomplete" };
    }
    const decision: BudgetDecision = reserved.softLimitWarning
      ? "allowed_with_warning"
      : "allowed";
    return {
      authorized: true,
      authorization: {
        contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
        executionKey: identity.executionKey,
        attemptKey: identity.attemptKey,
        attemptKind: identity.attemptKind,
        attemptIndex: identity.attemptIndex,
        reservationId: reserved.reservationId,
        decision,
        estimatedCostMicros: reserved.estimatedCostMicros,
        priceVersionId: reserved.priceVersionId,
        expiresAt: reserved.expiresAt,
      },
    };
  }

  async markDispatched(request: {
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
  }): Promise<{ ok: boolean; reason?: string }> {
    if (
      !identityMatchesAuthorization(request.identity, request.authorization)
    ) {
      return { ok: false, reason: "authorization_attempt_mismatch" };
    }
    const dispatched = await this.pipeline.markAttemptDispatched({
      auth: this.authFor(
        request.identity.executionKey,
        attemptDispatchIdempotencyKey(request.authorization.reservationId),
      ),
      reservationId: request.authorization.reservationId,
    });
    if (dispatched.status === "dispatched") {
      return { ok: true };
    }
    // A `duplicate` marker means this reservation was ALREADY marked
    // dispatched. The attempt may already have reached the provider, so the
    // gate must refuse a second provider call.
    return {
      ok: false,
      reason:
        dispatched.status === "duplicate"
          ? "attempt_already_dispatched"
          : dispatched.reasonCode,
    };
  }

  async settleAttempt(
    request: AttemptSettlementRequest,
  ): Promise<AttemptSettlementResult> {
    if (
      !identityMatchesAuthorization(request.identity, request.authorization)
    ) {
      return { status: "denied", reasonCode: "authorization_attempt_mismatch" };
    }
    const ingested = await this.pipeline.ingestUsage({
      auth: this.authFor(
        request.identity.executionKey,
        attemptSettleIdempotencyKey(request.authorization.reservationId),
      ),
      usage: {
        reservationId: request.authorization.reservationId,
        // The SAME attempt key used to reserve and mark dispatch. Convex
        // cross-checks it against the reservation (`attempt_mismatch`).
        attemptKey: request.identity.attemptKey,
        aiIdentityKey: request.aiIdentityKey,
        agentVersion: request.agentVersion,
        providerKey: request.providerId,
        modelKey: request.modelId,
        inputTokens: request.inputTokens,
        outputTokens: request.outputTokens,
        ...(request.cachedInputTokens === undefined
          ? {}
          : { cachedInputTokens: request.cachedInputTokens }),
        retryCount: request.retryCount ?? 0,
        toolCallCount: request.toolCallCount ?? 0,
        ...(request.latencyMs === undefined
          ? {}
          : { latencyMs: request.latencyMs }),
        outcome: request.outcome,
        occurredAt: request.occurredAt ?? this.now(),
      },
    });
    if (ingested.status === "ingested" || ingested.status === "duplicate") {
      return {
        status: ingested.status,
        ...(ingested.usageRecordId === undefined
          ? {}
          : { usageRecordId: ingested.usageRecordId }),
      };
    }
    return { status: ingested.status, reasonCode: ingested.reasonCode };
  }
}
