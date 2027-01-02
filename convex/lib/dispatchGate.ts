/**
 * FSTS AI Hub — Convex-backed per-attempt dispatch gate (production).
 *
 * This is the ONLY production implementation of the Chat 2 `AttemptDispatchGate`
 * contract. It puts Chat 3's durable cost pipeline behind Chat 2's per-attempt
 * hook:
 *
 *   reserveAttempt  -> internal.cost.reservations.reserveBudget
 *   markDispatched  -> internal.cost.reservations.markAttemptDispatched
 *   settleAttempt   -> internal.cost.usage.ingestUsage
 *
 * Every operation fails closed. A denied reservation, a failed dispatch write,
 * or a denied settlement is reported as a refusal — never as success — and the
 * Model Gateway refuses to call the provider adapter when either of the first
 * two is not positively confirmed.
 *
 * Idempotency keys are DERIVED FROM THE ATTEMPT KEY, not random. That is what
 * makes "one reservation per attempt" and "exactly-once settlement" hold even
 * if a caller replays a call:
 *   - reserve:  `reserve:<attemptKey>`  (plus the attempt-key index in
 *                                        reserveBudget, which refuses a second
 *                                        row for the same attempt outright)
 *   - dispatch: `dispatch:<attemptKey>`
 *   - settle:   `settle:<attemptKey>`   (a replay returns `duplicate`)
 *
 * IMPORTANT: this module imports `@fsts/model-gateway`, which uses
 * `node:crypto`. It may therefore only be imported from `"use node"` Convex
 * actions. `convex/providerExecution.ts` is that caller.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type {
  FunctionArgs,
  FunctionReference,
  FunctionReturnType,
} from "convex/server";
import { ATTEMPT_HANDOFF_CONTRACT_VERSION } from "@fsts/contracts";
import type {
  AttemptDispatchAuthorization,
  AttemptIdentity,
} from "@fsts/contracts";
import type {
  AttemptDispatchGate,
  AttemptGateRequest,
  AttemptGateReservation,
  AttemptSettlementRequest,
  AttemptSettlementResult,
} from "@fsts/model-gateway";
import { internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { AuthContextInput } from "../cost/lib";

/**
 * Runs an internal Convex mutation. In an action this is
 * `(reference, args) => ctx.runMutation(reference, args)`.
 */
export type InternalMutationRunner = <
  Reference extends FunctionReference<"mutation", "public" | "internal">,
>(
  reference: Reference,
  args: FunctionArgs<Reference>,
) => Promise<FunctionReturnType<Reference>>;

export interface ConvexDispatchGateOptions {
  runMutation: InternalMutationRunner;
  /**
   * Builds the verified service-request auth context for one gate call. The
   * caller supplies a context that was verified at the ingress boundary; each
   * cost mutation re-verifies it against persisted identity, connected system,
   * tenant, organization, environment, and scope state.
   *
   * Returning `undefined` means no verified context is available for this
   * attempt. The gate then fails closed with `authorization_missing` BEFORE
   * calling any Convex mutation, so a missing authorization can never reach
   * the provider (zero provider calls).
   */
  auth: (params: {
    correlationId: string;
    idempotencyKey: string;
  }) => AuthContextInput | undefined;
}

/**
 * Build the production per-attempt dispatch gate.
 *
 * The returned gate is stateless: every call goes to Convex, so a gateway
 * restart or a retry can never lose the reservation or the dispatch marker.
 */
export function createConvexDispatchGate(
  options: ConvexDispatchGateOptions,
): AttemptDispatchGate {
  const { runMutation, auth } = options;

  /**
   * Resolve the verified auth context for one gate call, failing closed.
   *
   * A missing context (the factory returns `undefined`) or a factory that
   * throws both yield `undefined`, so the caller refuses the attempt BEFORE
   * any Convex mutation and therefore before any provider call.
   */
  const resolveAuth = (params: {
    correlationId: string;
    idempotencyKey: string;
  }): AuthContextInput | undefined => {
    try {
      return auth(params);
    } catch {
      return undefined;
    }
  };

  return {
    async reserveAttempt(
      request: AttemptGateRequest,
    ): Promise<AttemptGateReservation> {
      const reserveAuth = resolveAuth({
        correlationId: request.correlationId,
        idempotencyKey: `reserve:${request.identity.attemptKey}`,
      });
      if (reserveAuth === undefined) {
        return { authorized: false, reason: "authorization_missing" };
      }
      const reserved = await runMutation(
        internal.cost.reservations.reserveBudget,
        {
          auth: reserveAuth,
          request: {
            executionKey: request.identity.executionKey,
            attemptKey: request.identity.attemptKey,
            attemptKind: request.identity.attemptKind,
            attemptIndex: request.identity.attemptIndex,
            aiIdentityKey: request.aiIdentityKey,
            agentVersion: request.agentVersion,
            providerKey: request.providerId,
            modelKey: request.modelId,
            routingTier: request.routingTier,
            inputTokens: request.inputTokens,
            outputTokens: request.outputTokens,
          },
        },
      );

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

      const authorization: AttemptDispatchAuthorization = {
        contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
        executionKey: request.identity.executionKey,
        attemptKey: request.identity.attemptKey,
        attemptKind: request.identity.attemptKind,
        attemptIndex: request.identity.attemptIndex,
        reservationId: reserved.reservationId,
        decision: reserved.softLimitWarning
          ? "allowed_with_warning"
          : "allowed",
        estimatedCostMicros: reserved.estimatedCostMicros,
        priceVersionId: reserved.priceVersionId,
        expiresAt: reserved.expiresAt,
      };
      return { authorized: true, authorization };
    },

    async markDispatched(request: {
      identity: AttemptIdentity;
      authorization: AttemptDispatchAuthorization;
    }): Promise<{ ok: boolean; reason?: string }> {
      const dispatchAuth = resolveAuth({
        correlationId: request.identity.executionKey,
        idempotencyKey: `dispatch:${request.identity.attemptKey}`,
      });
      if (dispatchAuth === undefined) {
        return { ok: false, reason: "authorization_missing" };
      }
      const dispatched = await runMutation(
        internal.cost.reservations.markAttemptDispatched,
        {
          auth: dispatchAuth,
          reservationId: request.authorization
            .reservationId as Id<"budgetReservations">,
        },
      );
      if (dispatched.status === "dispatched") {
        return { ok: true };
      }
      // A `duplicate` marker means this reservation was ALREADY marked
      // dispatched. The attempt may already have reached the provider, so the
      // gate must refuse a second provider call. (`denied` fails closed for the
      // same reason.)
      return { ok: false, reason: dispatched.reasonCode };
    },

    async settleAttempt(
      request: AttemptSettlementRequest,
    ): Promise<AttemptSettlementResult> {
      const settleAuth = resolveAuth({
        correlationId: request.identity.executionKey,
        idempotencyKey: `settle:${request.identity.attemptKey}`,
      });
      if (settleAuth === undefined) {
        return { settled: false, reason: "authorization_missing" };
      }
      const ingested = await runMutation(internal.cost.usage.ingestUsage, {
        auth: settleAuth,
        usage: {
          reservationId: request.authorization
            .reservationId as Id<"budgetReservations">,
          attemptKey: request.identity.attemptKey,
          aiIdentityKey: request.aiIdentityKey,
          agentVersion: request.agentVersion,
          providerKey: request.providerId,
          modelKey: request.modelId,
          inputTokens: request.inputTokens,
          outputTokens: request.outputTokens,
          retryCount: request.retryCount,
          toolCallCount: request.toolCallCount,
          latencyMs: request.latencyMs,
          outcome: request.outcome,
          occurredAt: request.occurredAt,
        },
      });
      if (ingested.status === "ingested" || ingested.status === "duplicate") {
        return {
          settled: true,
          status: ingested.status,
          ...(ingested.usageRecordId !== undefined
            ? { usageRecordId: ingested.usageRecordId }
            : {}),
        };
      }
      return { settled: false, reason: ingested.reasonCode };
    },
  };
}
