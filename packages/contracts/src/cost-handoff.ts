/**
 * FSTS AI Hub — Gateway-to-cost enforcement handoff contract.
 *
 * This is the callable boundary between Chat 2 (the single governed provider
 * execution path) and Chat 3 (durable cost enforcement). It exists because the
 * per-attempt handoff types in `usage-ingestion.ts` describe the DATA that
 * crosses the boundary, while this file describes the OPERATIONS the gateway
 * must perform, in order, around every provider dispatch attempt:
 *
 *   1. `reserve`        — BEFORE the provider is called. A denial means ZERO
 *                         provider calls for that attempt.
 *   2. `markDispatched` — IMMEDIATELY BEFORE the provider call is issued. A
 *                         denial means ZERO provider calls. Once this succeeds
 *                         the reservation is durably marked as dispatched, so
 *                         TTL expiry alone can no longer free its budget.
 *   3. `settle`         — AFTER the provider returns (or its outcome becomes
 *                         known). Idempotent: replaying the same settlement
 *                         charges exactly once.
 *
 * Fail-closed rule: when a cost handoff is configured on the gateway, a
 * missing, denied, or errored step MUST prevent the provider call (steps 1 and
 * 2) or be recorded as an unresolved hold (step 3). The gateway must never
 * invoke a provider on the strength of a reservation that was not granted and
 * durably marked dispatched.
 *
 * IMPORTANT — estimate versus actual. `reserve` returns an ESTIMATE computed
 * from token counts and the resolved price version. The provider's actual
 * charge can exceed that estimate (longer output, retries, cached-token
 * pricing differences, provider-side price changes inside the effective
 * window). A granted reservation is therefore a budget control, NOT a
 * guaranteed spend cap. See `docs/architecture/COST-ENFORCEMENT.md`.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type { AttemptKind, UsageOutcome } from "./usage-ingestion.js";

/** Version of the gateway-to-cost handoff port contract. */
export const COST_HANDOFF_CONTRACT_VERSION = "v1" as const;

/** Input to `reserve`: one provider dispatch attempt. */
export interface CostReserveInput {
  readonly contractVersion: typeof COST_HANDOFF_CONTRACT_VERSION;
  /** Groups every attempt of one logical execution. */
  readonly executionKey: string;
  /** Unique per attempt; bound to exactly one reservation. */
  readonly attemptKey: string;
  readonly attemptKind: AttemptKind;
  /** 0 for the initial call, >= 1 for retry or fallback. */
  readonly attemptIndex: number;
  readonly providerKey: string;
  readonly modelKey: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedInputTokens?: number;
  /** Epoch milliseconds at which the attempt is being reserved. */
  readonly occurredAt: number;
}

/** Outcome of `reserve`. Only `reserved` authorizes a dispatch. */
export type CostReserveResult =
  | {
      readonly status: "reserved";
      readonly reservationId: string;
      readonly estimatedCostMicros: number;
      readonly expiresAt: number;
    }
  | { readonly status: "denied"; readonly reasonCode: string };

/** Outcome of `markDispatched`. Only `dispatched` authorizes the call. */
export type CostDispatchResult =
  | { readonly status: "dispatched" }
  | { readonly status: "duplicate" }
  | { readonly status: "denied"; readonly reasonCode: string };

/** Input to `settle`: the observed outcome of a dispatched attempt. */
export interface CostSettleInput {
  readonly contractVersion: typeof COST_HANDOFF_CONTRACT_VERSION;
  readonly reservationId: string;
  /** Cross-check field; must match the reservation's attempt key. */
  readonly attemptKey?: string;
  readonly providerKey: string;
  readonly modelKey: string;
  readonly inputTokens: number;
  readonly outputTokens: number;
  readonly cachedInputTokens?: number;
  readonly retryCount?: number;
  readonly toolCallCount?: number;
  readonly outcome: UsageOutcome;
  readonly occurredAt: number;
}

/** Outcome of `settle`. `duplicate` means the charge was already recorded. */
export type CostSettleResult =
  | { readonly status: "ingested"; readonly usageRecordId: string }
  | { readonly status: "duplicate"; readonly usageRecordId: string }
  | { readonly status: "denied"; readonly reasonCode: string };

/**
 * The cost enforcement port the governed provider execution path calls around
 * every dispatch attempt. Chat 3 owns this contract; Chat 2 owns the call
 * sites. An implementation must be durable (Convex-backed in production) — an
 * in-memory implementation is acceptable only in tests.
 */
export interface GovernedCostHandoff {
  /** Reserve budget for one attempt. Must be called before dispatch. */
  reserve(input: CostReserveInput): Promise<CostReserveResult>;
  /**
   * Durably mark the attempt as dispatched. Must be called after `reserve`
   * succeeds and immediately before the provider call is issued.
   */
  markDispatched(input: {
    readonly reservationId: string;
  }): Promise<CostDispatchResult>;
  /** Record the observed usage for a dispatched attempt. Idempotent. */
  settle(input: CostSettleInput): Promise<CostSettleResult>;
}

/** True only when a reserve result authorizes a dispatch. */
export function isReservationGranted(
  result: CostReserveResult,
): result is Extract<CostReserveResult, { status: "reserved" }> {
  return result.status === "reserved";
}

/**
 * True only when a dispatch-marker result authorizes the provider call. A
 * `duplicate` marker means the attempt was already marked dispatched by an
 * earlier call for the same reservation, so the provider call must NOT be
 * issued a second time by this path.
 */
export function isDispatchMarked(
  result: CostDispatchResult,
): result is { readonly status: "dispatched" } {
  return result.status === "dispatched";
}
