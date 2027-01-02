/**
 * FSTS AI Hub — Governed Compliance Core connector (runtime wiring).
 *
 * This is the ACTUAL runtime wiring of the AI Hub's Compliance Core connector.
 * It is an internal action: only other Convex functions (for example a verified
 * ingress handler) can invoke it, so there is no new public HTTP surface and
 * the governed pipeline is never bypassed. The Hub consumes the Core's
 * EXISTING governed invocation contract (`service:invokeComplianceService`)
 * through the self-contained client in `convex/lib/governedCoreClient.ts`.
 *
 * Fail-closed rules:
 *   - the credential reference AND the deployment secret must both resolve;
 *   - the base URL must be configured;
 *   - the service identity is fixed to the AI Hub's own identity — a caller
 *     can never select or impersonate another identity;
 *   - a bounded Core failure is never reported as success;
 *   - paid model execution and API Hub outbound delivery remain disabled.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalAction, internalQuery } from "./_generated/server";
import {
  GOVERNED_API_VERSION,
  buildGovernedEnvelope,
  invokeGovernedCore,
  queryGovernedCoreHealth,
  type CoreHealthOutcome,
  type CoreInvocationOutcome,
} from "./lib/governedCoreClient";
import {
  describeConnectorRuntime,
  resolveComplianceHubCredential,
} from "./lib/connectorRuntime";
import { loadRuntimeConfig } from "./lib/runtimeConfig";

/** The AI Hub's own Compliance Core service identity (dev candidate). */
export const AI_HUB_CORE_SERVICE_IDENTITY = "FSTS_AI_HUB";
/** The bound environment for the development candidate identity. */
export const AI_HUB_CORE_ENVIRONMENT = "development";

/** Safe, non-secret runtime status for the Compliance Core connector. */
export const describeRuntime = internalQuery({
  args: {},
  handler: async () => {
    const summary = describeConnectorRuntime();
    return {
      serviceIdentityId: AI_HUB_CORE_SERVICE_IDENTITY,
      environment: AI_HUB_CORE_ENVIRONMENT,
      complianceHubConfigured: summary.complianceHubConfigured,
      complianceHubBaseUrl: summary.complianceHubBaseUrl,
      complianceHubRef: summary.complianceHubRef,
      apiHubOutboundDeliveryEnabled: summary.apiHubOutboundDeliveryEnabled,
      paidModelExecutionEnabled: summary.paidModelExecutionEnabled,
    };
  },
});

/**
 * Invoke a governed Compliance Core operation as the AI Hub's own service
 * identity. Builds a signed governed envelope, forwards it to the Core's
 * existing governed pipeline, and returns a bounded outcome.
 */
export const invokeGovernedOperation = internalAction({
  args: {
    operation: v.string(),
    tenantId: v.string(),
    productId: v.string(),
    resourceType: v.string(),
    resourceId: v.string(),
    payload: v.any(),
    idempotencyKey: v.optional(v.string()),
    correlationId: v.optional(v.string()),
    requestId: v.optional(v.string()),
    nonce: v.optional(v.string()),
    timestamp: v.optional(v.number()),
  },
  handler: async (_ctx, args): Promise<CoreInvocationOutcome> => {
    const env = process.env;
    const now = args.timestamp ?? Date.now();
    const correlationId = args.correlationId ?? `corr-aihub-${now}`;

    let baseUrl: string | null = null;
    try {
      baseUrl = loadRuntimeConfig(env).COMPLIANCE_HUB_BASE_URL ?? null;
    } catch {
      return {
        ok: false,
        status: "ERROR",
        envelope: null,
        error: {
          code: "CONFIG_INVALID",
          message: "runtime configuration is invalid",
          retryable: false,
        },
        correlationId,
      };
    }
    if (!baseUrl) {
      return {
        ok: false,
        status: "ERROR",
        envelope: null,
        error: {
          code: "DESTINATION_UNKNOWN",
          message: "compliance hub base URL is not configured",
          retryable: false,
        },
        correlationId,
      };
    }

    const credential = resolveComplianceHubCredential(env);
    if (!credential) {
      return {
        ok: false,
        status: "ERROR",
        envelope: null,
        error: {
          code: "CREDENTIAL_UNKNOWN",
          message: "compliance hub credential is unresolved",
          retryable: false,
        },
        correlationId,
      };
    }

    const envelope = await buildGovernedEnvelope({
      apiVersion: GOVERNED_API_VERSION,
      tenantId: args.tenantId,
      serviceIdentityId: AI_HUB_CORE_SERVICE_IDENTITY,
      productId: args.productId,
      environment: AI_HUB_CORE_ENVIRONMENT,
      action: args.operation,
      resourceType: args.resourceType,
      resourceId: args.resourceId,
      timestamp: now,
      nonce: args.nonce ?? `nonce-aihub-${now}`,
      requestId: args.requestId ?? `req-aihub-${now}`,
      correlationId,
      idempotencyKey: args.idempotencyKey ?? `idem-aihub-${now}`,
      payload: args.payload,
      secret: credential.secret,
    });

    return await invokeGovernedCore({
      baseUrl,
      envelope,
      payload: args.payload,
    });
  },
});

/** Query the Core's governed health surface (bounded, non-secret). */
export const health = internalAction({
  args: {},
  handler: async (): Promise<CoreHealthOutcome> => {
    const env = process.env;
    let baseUrl: string | null = null;
    try {
      baseUrl = loadRuntimeConfig(env).COMPLIANCE_HUB_BASE_URL ?? null;
    } catch {
      baseUrl = null;
    }
    if (!baseUrl) {
      return {
        status: "UNAVAILABLE",
        killSwitchEngaged: false,
        contractVersion: null,
      };
    }
    return await queryGovernedCoreHealth({ baseUrl });
  },
});
