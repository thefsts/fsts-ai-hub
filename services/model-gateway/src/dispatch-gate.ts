/**
 * FSTS AI Hub — Model Gateway per-attempt dispatch gate.
 *
 * The gateway must never invoke a provider on its own authority. Every attempt
 * — the initial call, every retry, and every fallback — must, in this order:
 *
 *   1. receive a TRUSTED AUTHORIZATION bound to exactly that attempt, and a
 *      budget RESERVATION for that attempt, from the durable cost pipeline
 *      (Chat 3 `reserveBudget`), and
 *   2. complete a DURABLE DISPATCH WRITE (Chat 3 `markAttemptDispatched`) for
 *      that reservation.
 *
 * Only when both steps succeed may the gateway call the provider adapter. Any
 * failure — missing gate, denied authorization, denied/conflicting reservation,
 * malformed or mismatched authorization, a failed dispatch write, or a thrown
 * gate error — results in ZERO provider calls for that attempt and stops the
 * execution (fail closed). A denied attempt is never retried and never falls
 * back, because a fallback would itself be another provider call.
 *
 * The gate is an injected dependency so the gateway stays provider- and
 * database-neutral. It is REQUIRED: there is no code path that invokes a
 * provider without it.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
  AttemptDispatchAuthorizationSchema,
  isDispatchAuthorized,
  type AttemptDispatchAuthorization,
  type AttemptIdentity,
  type AttemptKind,
} from "@fsts/contracts";

/**
 * Context the gateway supplies for one attempt. It carries no prompt or
 * response content: only identifiers, routing tier, and a pre-flight token
 * estimate used to price the reservation.
 */
export interface AttemptGateRequest {
  identity: AttemptIdentity;
  providerId: string;
  modelId: string;
  /** AI identity key from the execution context (cost pipeline attribution). */
  aiIdentityKey: string;
  /** Agent version from the execution context (cost pipeline attribution). */
  agentVersion: string;
  /** Numeric routing tier (1..5) for the cost pipeline. */
  routingTier: number;
  /** Pre-flight input token estimate for the reservation. */
  inputTokens: number;
  /** Pre-flight output token estimate for the reservation. */
  outputTokens: number;
  correlationId: string;
}

/** Result of requesting trusted authorization + a reservation for one attempt. */
export type AttemptGateReservation =
  | { authorized: true; authorization: AttemptDispatchAuthorization }
  | { authorized: false; reason: string };

/**
 * Context the gateway supplies when an attempt has finished and its usage must
 * be settled against the reservation that authorized it.
 *
 * Settlement is called AT MOST ONCE per attempt, and only for outcomes that
 * are definitively known. An ambiguous outcome (provider timeout, caller
 * cancellation, or a provider failure with no definitive answer) is NOT
 * settled: the reservation stays dispatched-but-unsettled so the budget hold
 * survives until the expiry sweep marks it as a settlement hold.
 */
export interface AttemptSettlementRequest {
  identity: AttemptIdentity;
  authorization: AttemptDispatchAuthorization;
  providerId: string;
  modelId: string;
  /** AI identity key from the execution context (cost pipeline attribution). */
  aiIdentityKey: string;
  /** Agent version from the execution context (cost pipeline attribution). */
  agentVersion: string;
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens?: number;
  retryCount: number;
  toolCallCount: number;
  latencyMs: number;
  outcome: "succeeded" | "failed";
  /** Epoch milliseconds at which the attempt completed. */
  occurredAt: number;
}

/** Result of settling one attempt's usage against its reservation. */
export type AttemptSettlementResult =
  | {
      settled: true;
      status: "ingested" | "duplicate";
      usageRecordId?: string;
    }
  | { settled: false; reason: string };

/**
 * Durable per-attempt dispatch gate (Chat 2 <-> Chat 3 handoff contract).
 *
 * Implementations MUST be backed by the durable cost pipeline:
 *   - `reserveAttempt` -> `internal.cost.reservations.reserveBudget`
 *   - `markDispatched` -> `internal.cost.reservations.markAttemptDispatched`
 *   - `settleAttempt`  -> `internal.cost.usage.ingestUsage`
 *
 * All three must fail closed.
 */
export interface AttemptDispatchGate {
  /**
   * Trusted authorization + reservation for exactly one attempt. Must return
   * `authorized: false` (never throw) when the attempt may not be dispatched.
   */
  reserveAttempt(request: AttemptGateRequest): Promise<AttemptGateReservation>;
  /**
   * Durable dispatch write. Must return `ok: true` only when the durable
   * record was written; the gateway will not call the provider otherwise.
   */
  markDispatched(request: {
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
  }): Promise<{ ok: boolean; reason?: string }>;
  /**
   * Settle the usage of a dispatched attempt against its reservation. Must be
   * idempotent for a given attempt: a replay returns `status: "duplicate"`
   * rather than recording a second usage record.
   */
  settleAttempt(
    request: AttemptSettlementRequest,
  ): Promise<AttemptSettlementResult>;
}

/** Why an attempt was refused before any provider call was made. */
export type AttemptGateFailureReason =
  | "gate_missing"
  | "gate_error"
  | "reservation_denied"
  | "authorization_denied"
  | "authorization_malformed"
  | "authorization_attempt_mismatch"
  | "dispatch_not_recorded";

export type AttemptGateValidationResult =
  | { ok: true; authorization: AttemptDispatchAuthorization }
  | { ok: false; reason: AttemptGateFailureReason; detail: string };

/**
 * Validate a gate-returned authorization before the gateway trusts it.
 *
 * The gateway does not trust a boolean from the gate: it re-parses the
 * authorization against the contract schema, requires it to be bound to THIS
 * attempt (execution key, attempt key, kind, index), and requires the budget
 * decision to authorize dispatch (`allowed` / `allowed_with_warning`).
 */
export function validateAttemptAuthorization(params: {
  identity: AttemptIdentity;
  authorization: unknown;
}): AttemptGateValidationResult {
  const parsed = AttemptDispatchAuthorizationSchema.safeParse(
    params.authorization,
  );
  if (!parsed.success) {
    return {
      ok: false,
      reason: "authorization_malformed",
      detail: "attempt authorization did not match the handoff contract",
    };
  }
  const authorization = parsed.data;
  const identity = params.identity;
  if (
    authorization.contractVersion !== ATTEMPT_HANDOFF_CONTRACT_VERSION ||
    authorization.executionKey !== identity.executionKey ||
    authorization.attemptKey !== identity.attemptKey ||
    authorization.attemptKind !== identity.attemptKind ||
    authorization.attemptIndex !== identity.attemptIndex
  ) {
    return {
      ok: false,
      reason: "authorization_attempt_mismatch",
      detail: "attempt authorization is not bound to this attempt",
    };
  }
  if (!isDispatchAuthorized(authorization.decision)) {
    return {
      ok: false,
      reason: "authorization_denied",
      detail: `attempt authorization decision was ${authorization.decision}`,
    };
  }
  return { ok: true, authorization };
}

/**
 * Build the per-attempt identity for one provider attempt.
 *
 * `attemptIndex` is strictly increasing within an execution: 0 for the initial
 * call, >= 1 for every retry or fallback. The attempt key is derived from the
 * execution id and the attempt index, so a reservation can never be reused for
 * a different attempt.
 */
export function buildAttemptIdentity(params: {
  executionId: string;
  attemptIndex: number;
  attemptKind: AttemptKind;
}): AttemptIdentity {
  return {
    contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
    executionKey: params.executionId,
    attemptKey: `${params.executionId}:attempt:${params.attemptIndex}`,
    attemptKind: params.attemptKind,
    attemptIndex: params.attemptIndex,
  };
}
