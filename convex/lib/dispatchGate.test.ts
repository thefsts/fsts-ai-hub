/**
 * FSTS AI Hub — unit tests for the Convex-backed per-attempt dispatch gate.
 *
 * These tests pin the fail-closed edge cases of `createConvexDispatchGate`
 * that are independent of the durable mutations' happy path:
 *
 *   - a reservation result missing required fields is NOT treated as granted
 *   - a `duplicate` dispatch marker is REFUSED, because the attempt may
 *     already have reached the provider (a replay must not dispatch twice)
 *
 * The full reserve -> mark -> settle path against real local Convex is covered
 * by `convex/integration-e2e.test.ts`.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
  type AttemptDispatchAuthorization,
  type AttemptIdentity,
} from "@fsts/contracts";
import {
  createConvexDispatchGate,
  type InternalMutationRunner,
} from "./dispatchGate";
import type { AuthContextInput } from "../cost/lib";

const identity: AttemptIdentity = {
  contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
  executionKey: "exec_gate_unit_1",
  attemptKey: "exec_gate_unit_1:attempt:0",
  attemptKind: "initial",
  attemptIndex: 0,
};

const authorization: AttemptDispatchAuthorization = {
  contractVersion: ATTEMPT_HANDOFF_CONTRACT_VERSION,
  executionKey: identity.executionKey,
  attemptKey: identity.attemptKey,
  attemptKind: identity.attemptKind,
  attemptIndex: identity.attemptIndex,
  reservationId: "res_unit_1",
  decision: "allowed",
  estimatedCostMicros: 7_500,
  priceVersionId: "pv_unit_1",
  expiresAt: 1_900_000_000_000,
};

function gateReturning(result: unknown) {
  const runMutation = (async () => result) as unknown as InternalMutationRunner;
  return createConvexDispatchGate({
    runMutation,
    auth: () => ({}) as AuthContextInput,
  });
}

describe("Convex-backed dispatch gate (fail-closed edge cases)", () => {
  it("refuses an incomplete reservation result instead of treating it as granted", async () => {
    const gate = gateReturning({ status: "reserved", reasonCode: "reserved" });

    const outcome = await gate.reserveAttempt({
      correlationId: "corr_gate_unit_1",
      identity,
      aiIdentityKey: "ai_gate_unit_1",
      agentVersion: "1.0.0",
      providerId: "openai",
      modelId: "gpt-4o",
      routingTier: 2,
      inputTokens: 1_000,
      outputTokens: 500,
    });

    expect(outcome).toEqual({
      authorized: false,
      reason: "reservation_incomplete",
    });
  });

  it("refuses a duplicate dispatch marker (the attempt may already have reached the provider)", async () => {
    const gate = gateReturning({
      status: "duplicate",
      reasonCode: "attempt_already_dispatched",
    });

    const outcome = await gate.markDispatched({ identity, authorization });

    expect(outcome).toEqual({
      ok: false,
      reason: "attempt_already_dispatched",
    });
  });

  it("still authorizes a first-time dispatch marker", async () => {
    const gate = gateReturning({
      status: "dispatched",
      reasonCode: "attempt_dispatched",
    });

    const outcome = await gate.markDispatched({ identity, authorization });

    expect(outcome).toEqual({ ok: true });
  });
});
