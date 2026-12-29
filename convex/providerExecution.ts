/**
 * FSTS AI Hub — governed provider execution entry point.
 *
 * This is the REAL application caller for the Model Gateway: the only
 * non-test module that constructs a `ModelGateway` and invokes `execute()`.
 * It exists so the per-attempt dispatch gate is not merely a test-time
 * injection — the production path wires the Convex-backed gate
 * (`convex/lib/dispatchGate.ts`) into the gateway's single attempt loop.
 *
 * Every attempt the gateway makes (initial call, retry, or fallback) goes
 * through `AttemptDispatchGate`, which is backed by the durable cost pipeline:
 *
 *   reserveAttempt  -> reserveBudget            (one reservation per attempt)
 *   markDispatched  -> markAttemptDispatched    (durable dispatch marker)
 *   settleAttempt   -> ingestUsage              (exactly-once settlement)
 *
 * The action is internal: only other Convex functions (for example a verified
 * ingress handler) can invoke it, so the auth context it receives is the
 * already-verified service-request handoff. Each cost mutation re-verifies
 * that context against persisted identity, tenant, system, and scope state.
 *
 * Live providers are OFF. `productionProviderRuntime()` returns an empty
 * registry, so this action fails closed before any outbound call is possible.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { ExecutionContextSchema } from "@fsts/contracts";
import {
  ModelGateway,
  ModelRegistry,
  type ModelExecutionResult,
} from "@fsts/model-gateway";
import { authContextValidator } from "./cost/lib";
import {
  createConvexDispatchGate,
  type InternalMutationRunner,
} from "./lib/dispatchGate";
import {
  productionProviderRuntime,
  type ProviderRuntime,
} from "./lib/providerRuntime";

/**
 * Safe, non-secret summary of one governed execution. Provider content is
 * never returned: only its length, so a caller cannot leak model output
 * through this internal boundary.
 */
export interface GovernedExecutionSummary {
  ok: boolean;
  status: string;
  executed: boolean;
  executionId: string;
  reason: string;
  providerId?: string;
  modelId?: string;
  routingTier?: string;
  attempts: number;
  fallbackUsed: boolean;
  providerCalled: boolean;
  contentLength?: number;
  dispatchDenial?: { reason: string; detail: string };
  settlement?: { status: string; reason?: string; usageRecordId?: string };
  usage?: {
    inputTokens: number;
    outputTokens: number;
    totalTokens: number;
  };
}

function summarize(result: ModelExecutionResult): GovernedExecutionSummary {
  return {
    ok: result.ok,
    status: result.status,
    executed: result.executed,
    executionId: result.executionId,
    reason: result.reason,
    ...(result.providerId !== undefined
      ? { providerId: result.providerId }
      : {}),
    ...(result.modelId !== undefined ? { modelId: result.modelId } : {}),
    ...(result.routingTier !== undefined
      ? { routingTier: result.routingTier }
      : {}),
    attempts: result.attempts.length,
    fallbackUsed: result.fallbackUsed,
    providerCalled: result.attempts.length > 0,
    ...(result.content !== undefined
      ? { contentLength: result.content.length }
      : {}),
    ...(result.dispatchDenial !== undefined
      ? {
          dispatchDenial: {
            reason: result.dispatchDenial.reason,
            detail: result.dispatchDenial.detail,
          },
        }
      : {}),
    ...(result.settlement !== undefined
      ? {
          settlement: {
            status: result.settlement.status,
            ...(result.settlement.reason !== undefined
              ? { reason: result.settlement.reason }
              : {}),
            ...(result.settlement.usageRecordId !== undefined
              ? { usageRecordId: result.settlement.usageRecordId }
              : {}),
          },
        }
      : {}),
    usage: {
      inputTokens: result.usage.inputTokens,
      outputTokens: result.usage.outputTokens,
      totalTokens: result.usage.totalTokens,
    },
  };
}

/**
 * Execute one governed provider attempt.
 *
 * Internal only. The caller must present the verified service-request auth
 * context; every cost mutation re-verifies it.
 */
export const executeProviderAttempt = internalAction({
  args: {
    auth: authContextValidator,
    request: v.object({
      requiredCapability: v.string(),
      requiredRegion: v.string(),
      messages: v.array(
        v.object({
          role: v.union(
            v.literal("system"),
            v.literal("user"),
            v.literal("assistant"),
          ),
          content: v.string(),
        }),
      ),
      aiIdentityId: v.string(),
      agentVersionId: v.string(),
      policyVersionId: v.string(),
      actorIdentityId: v.string(),
      dataClassification: v.string(),
      maxOutputTokens: v.optional(v.number()),
      timeoutMs: v.optional(v.number()),
    }),
  },
  handler: async (ctx, args): Promise<GovernedExecutionSummary> => {
    const runMutation: InternalMutationRunner = (reference, mutationArgs) =>
      ctx.runMutation(reference, mutationArgs);

    // The one required gate. Built from the verified auth context; every call
    // goes to the durable cost pipeline.
    const dispatchGate = createConvexDispatchGate({
      runMutation,
      auth: ({ correlationId, idempotencyKey }) => ({
        ...args.auth,
        correlationId,
        idempotencyKey,
      }),
    });

    let runtime: ProviderRuntime;
    try {
      runtime = productionProviderRuntime();
    } catch {
      // Invalid runtime configuration fails closed before any outbound call.
      return {
        ok: false,
        status: "blocked",
        executed: false,
        executionId: "unexecuted",
        reason: "invalid_runtime_config",
        attempts: 0,
        fallbackUsed: false,
        providerCalled: false,
      };
    }

    // Fail closed on the validated runtime configuration. Paid model execution
    // is disabled by default and the provider allow-list is empty by default;
    // both must be explicitly satisfied before routing is even attempted. This
    // guard runs before the gateway is constructed so no budget reservation,
    // dispatch marker, or provider call can occur.
    if (
      !runtime.paidModelExecutionEnabled ||
      runtime.approvedProviders.length === 0
    ) {
      return {
        ok: false,
        status: "blocked",
        executed: false,
        executionId: "unexecuted",
        reason: "live_providers_disabled",
        attempts: 0,
        fallbackUsed: false,
        providerCalled: false,
      };
    }

    const gateway = new ModelGateway({
      registry: new ModelRegistry({
        providers: runtime.providers,
        models: runtime.models,
        fallbackPolicies: runtime.fallbackPolicies,
      }),
      adapters: runtime.adapters,
      secretResolver: runtime.secretResolver,
      dispatchGate,
    });

    const rawContext = {
      tenantId: args.auth.tenantId,
      organizationId: args.auth.organizationId,
      environmentId: args.auth.environment,
      environmentKind: args.auth.environment,
      connectedSystemId: args.auth.connectedSystemId,
      aiIdentityId: args.request.aiIdentityId,
      agentVersionId: args.request.agentVersionId,
      policyVersionId: args.request.policyVersionId,
      correlationId: args.auth.correlationId,
      actorIdentityId: args.request.actorIdentityId,
      dataClassification: args.request.dataClassification,
      timestamp: new Date().toISOString(),
    };
    const parsedContext = ExecutionContextSchema.safeParse(rawContext);
    if (!parsedContext.success) {
      return {
        ok: false,
        status: "blocked",
        executed: false,
        executionId: "unexecuted",
        reason: "invalid_execution_context",
        attempts: 0,
        fallbackUsed: false,
        providerCalled: false,
      };
    }

    const result = await gateway.execute({
      context: parsedContext.data,
      requiredCapability: args.request.requiredCapability,
      requiredRegion: args.request.requiredRegion as
        "us" | "eu" | "uk" | "ca" | "au" | "global",
      messages: args.request.messages,
      ...(args.request.maxOutputTokens !== undefined
        ? { maxOutputTokens: args.request.maxOutputTokens }
        : {}),
      ...(args.request.timeoutMs !== undefined
        ? { timeoutMs: args.request.timeoutMs }
        : {}),
    });

    return summarize(result);
  },
});
