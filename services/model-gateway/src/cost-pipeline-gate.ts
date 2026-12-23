/**
 * FSTS AI Hub — Chat 2 <-> Chat 3 runtime dispatch gate.
 *
 * This is the PRODUCTION implementation of `AttemptDispatchGate`. It binds the
 * Model Gateway's required per-attempt check to the Chat 3 durable cost
 * pipeline:
 *
 *   reserveAttempt  -> `internal.cost.reservations.reserveBudget`
 *   markDispatched  -> `internal.cost.reservations.markAttemptDispatched`
 *
 * The gateway stays provider- and database-neutral. This module depends only
 * on the versioned handoff contract in `@fsts/contracts` and an injected
 * `CostPipelineClient`; the client is the transport binding to the Chat 3
 * Convex internal mutations, supplied by the runtime composition (or by a test
 * harness). No Convex, network, or credential code lives here.
 *
 * Fail-closed guarantees:
 *   - A missing or throwing authorization factory denies the attempt.
 *   - A reservation that is not `reserved`/`duplicate`, or is missing any
 *     field required to build a dispatch authorization, denies the attempt.
 *   - A dispatch write that is not `dispatched`/`duplicate`, or throws, denies
 *     the attempt.
 *   - A thrown client call never propagates as an allow.
 *
 * The gateway re-validates the authorization against the handoff contract and
 * binds it to the exact attempt before it trusts it, so this module cannot
 * widen its own authority.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
  type AttemptDispatchAuthorization,
  type AttemptIdentity,
  type AttemptKind,
  type AuthenticatedUsageContext,
} from "@fsts/contracts";
import type {
  AttemptDispatchGate,
  AttemptGateRequest,
  AttemptGateReservation,
} from "./dispatch-gate.js";

/**
 * Reservation request forwarded to the Chat 3 cost pipeline. It carries only
 * identifiers, routing tier, and pre-flight token estimates — never prompt or
 * response content.
 */
export interface CostPipelineReserveRequest {
  executionKey: string;
  attemptKey: string;
  attemptKind: AttemptKind;
  attemptIndex: number;
  aiIdentityKey: string;
  agentVersion: string;
  providerKey: string;
  modelKey: string;
  routingTier: number;
  inputTokens: number;
  outputTokens: number;
  occurredAt: number;
}

export type CostPipelineReserveStatus =
  "reserved" | "duplicate" | "denied" | "conflict";

/** Result of `reserveBudget`. Mirrors the Chat 3 return validator. */
export interface CostPipelineReserveResult {
  status: CostPipelineReserveStatus;
  reasonCode: string;
  reservationId?: string;
  estimatedCostMicros?: number;
  priceVersionId?: string;
  softLimitWarning?: boolean;
  expiresAt?: number;
}

/** Result of `markAttemptDispatched`. Mirrors the Chat 3 return validator. */
export interface CostPipelineDispatchResult {
  status: "dispatched" | "duplicate" | "denied";
  reasonCode: string;
}

/**
 * Transport-neutral binding to the Chat 3 durable cost pipeline.
 *
 * In production this is backed by the Convex internal mutations
 * `reserveBudget` and `markAttemptDispatched`; in tests it is backed by
 * convex-test or an in-memory fake. `TAuth` defaults to the contract type
 * `AuthenticatedUsageContext`; a caller whose transport types the auth more
 * narrowly (for example Convex `Id<...>` fields) may specialise it.
 */
export interface CostPipelineClient<TAuth = AuthenticatedUsageContext> {
  reserveBudget(args: {
    auth: TAuth;
    request: CostPipelineReserveRequest;
  }): Promise<CostPipelineReserveResult>;
  markAttemptDispatched(args: {
    auth: TAuth;
    reservationId: string;
  }): Promise<CostPipelineDispatchResult>;
}

/**
 * Produces the trusted `AuthenticatedUsageContext` for a cost-pipeline call.
 * This is Chat 1's verified handoff. It MUST fail closed: returning
 * `undefined` or throwing denies the attempt. The gate never fabricates auth.
 */
export type CostPipelineAuthFactory<TAuth = AuthenticatedUsageContext> =
  (params: {
    identity: AttemptIdentity;
    correlationId: string;
  }) => TAuth | undefined | Promise<TAuth | undefined>;

export interface CostPipelineDispatchGateOptions<
  TAuth = AuthenticatedUsageContext,
> {
  client: CostPipelineClient<TAuth>;
  authorize: CostPipelineAuthFactory<TAuth>;
  /** Injectable clock (epoch millis) for the reservation timestamp. */
  now?: () => number;
}

/**
 * Production per-attempt dispatch gate backed by the Chat 3 durable cost
 * pipeline. Injected into the Model Gateway as the required `dispatchGate`.
 */
export class CostPipelineDispatchGate<
  TAuth = AuthenticatedUsageContext,
> implements AttemptDispatchGate {
  private readonly client: CostPipelineClient<TAuth>;
  private readonly authorize: CostPipelineAuthFactory<TAuth>;
  private readonly now: () => number;

  constructor(options: CostPipelineDispatchGateOptions<TAuth>) {
    this.client = options.client;
    this.authorize = options.authorize;
    this.now = options.now ?? (() => Date.now());
  }

  async reserveAttempt(
    request: AttemptGateRequest,
  ): Promise<AttemptGateReservation> {
    let auth: TAuth | undefined;
    try {
      auth = await this.authorize({
        identity: request.identity,
        correlationId: request.correlationId,
      });
    } catch {
      return { authorized: false, reason: "authorization_error" };
    }
    if (!auth) {
      return { authorized: false, reason: "authorization_missing" };
    }

    let reserved: CostPipelineReserveResult;
    try {
      reserved = await this.client.reserveBudget({
        auth,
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
          occurredAt: this.now(),
        },
      });
    } catch {
      return { authorized: false, reason: "reservation_error" };
    }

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
      decision: reserved.softLimitWarning ? "allowed_with_warning" : "allowed",
      estimatedCostMicros: reserved.estimatedCostMicros,
      priceVersionId: reserved.priceVersionId,
      expiresAt: reserved.expiresAt,
    };
    return { authorized: true, authorization };
  }

  async markDispatched(request: {
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
  }): Promise<{ ok: boolean; reason?: string }> {
    let auth: TAuth | undefined;
    try {
      auth = await this.authorize({
        identity: request.identity,
        correlationId: request.identity.executionKey,
      });
    } catch {
      return { ok: false, reason: "authorization_error" };
    }
    if (!auth) {
      return { ok: false, reason: "authorization_missing" };
    }

    let dispatched: CostPipelineDispatchResult;
    try {
      dispatched = await this.client.markAttemptDispatched({
        auth,
        reservationId: request.authorization.reservationId,
      });
    } catch {
      return { ok: false, reason: "dispatch_error" };
    }

    if (
      dispatched.status === "dispatched" ||
      dispatched.status === "duplicate"
    ) {
      return { ok: true };
    }
    return { ok: false, reason: dispatched.reasonCode };
  }
}
