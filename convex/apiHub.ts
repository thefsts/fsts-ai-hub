/**
 * FSTS AI Hub — Governed API Hub connector (runtime wiring).
 *
 * This is the ACTUAL runtime wiring of the AI Hub's API Hub connector. It is
 * an internal action: only other Convex functions (for example a verified
 * ingress handler) can invoke it, so there is no new public HTTP surface and
 * the governed pipeline is never bypassed.
 *
 * Fail-closed: API Hub outbound delivery is DISABLED unless
 * `API_HUB_OUTBOUND_DELIVERY_ENABLED=true` is explicitly set on the
 * deployment. With the kill switch engaged, every call returns
 * `OUTBOUND_DISABLED` and no network request is made.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalAction, internalQuery } from "./_generated/server";
import {
  AI_HUB_API_HUB_DESTINATION,
  AI_HUB_API_HUB_KEY_ID,
  AI_HUB_API_HUB_SERVICE_ID,
  buildApiHubServiceRequestEnvelope,
  deliverApiHubServiceRequest,
  type ApiHubClassification,
  type ApiHubDeliveryOutcome,
} from "./lib/apiHubClient";
import {
  describeConnectorRuntime,
  isApiHubOutboundDeliveryEnabled,
  resolveApiHubCredential,
} from "./lib/connectorRuntime";
import { loadRuntimeConfig } from "./lib/runtimeConfig";

/** Safe, non-secret runtime status for the API Hub connector. */
export const describeRuntime = internalQuery({
  args: {},
  handler: async () => {
    const summary = describeConnectorRuntime();
    return {
      serviceId: AI_HUB_API_HUB_SERVICE_ID,
      keyId: AI_HUB_API_HUB_KEY_ID,
      destination: AI_HUB_API_HUB_DESTINATION,
      apiHubConfigured: summary.apiHubConfigured,
      apiHubBaseUrl: summary.apiHubBaseUrl,
      apiHubRef: summary.apiHubRef,
      apiHubOutboundDeliveryEnabled: summary.apiHubOutboundDeliveryEnabled,
      paidModelExecutionEnabled: summary.paidModelExecutionEnabled,
    };
  },
});

/**
 * Deliver a governed service request to the API Hub's existing governed
 * validation surface. Fails closed with `OUTBOUND_DISABLED` while the outbound
 * delivery kill switch is engaged.
 */
export const deliverServiceRequest = internalAction({
  args: {
    operation: v.string(),
    body: v.string(),
    correlationId: v.optional(v.string()),
    classification: v.optional(v.string()),
    idempotencyKey: v.optional(v.string()),
    tenantId: v.optional(v.string()),
    organizationId: v.optional(v.string()),
    nonce: v.optional(v.string()),
    timestamp: v.optional(v.number()),
  },
  handler: async (_ctx, args): Promise<ApiHubDeliveryOutcome> => {
    const env = process.env;
    const now = args.timestamp ?? Date.now();
    const correlationId = args.correlationId ?? `corr-aihub-${now}`;

    // Fail-closed kill switch: no network request when delivery is disabled.
    if (!isApiHubOutboundDeliveryEnabled(env)) {
      return {
        ok: false,
        status: "DENIED",
        accepted: false,
        requestId: null,
        error: {
          code: "OUTBOUND_DISABLED",
          message: "API Hub outbound delivery is disabled",
          retryable: false,
        },
        correlationId,
      };
    }

    let baseUrl: string | null = null;
    try {
      baseUrl = loadRuntimeConfig(env).API_HUB_BASE_URL ?? null;
    } catch {
      return {
        ok: false,
        status: "ERROR",
        accepted: false,
        requestId: null,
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
        accepted: false,
        requestId: null,
        error: {
          code: "DESTINATION_UNKNOWN",
          message: "api hub base URL is not configured",
          retryable: false,
        },
        correlationId,
      };
    }

    const credential = resolveApiHubCredential(env);
    if (!credential) {
      return {
        ok: false,
        status: "ERROR",
        accepted: false,
        requestId: null,
        error: {
          code: "CREDENTIAL_UNKNOWN",
          message: "api hub credential is unresolved",
          retryable: false,
        },
        correlationId,
      };
    }

    const envelope = await buildApiHubServiceRequestEnvelope({
      operation: args.operation,
      body: args.body,
      secret: credential.secret,
      correlationId,
      classification: (args.classification ??
        "CONFIDENTIAL") as ApiHubClassification,
      ...(args.idempotencyKey !== undefined
        ? { idempotencyKey: args.idempotencyKey }
        : {}),
      ...(args.tenantId !== undefined ? { tenantId: args.tenantId } : {}),
      ...(args.organizationId !== undefined
        ? { organizationId: args.organizationId }
        : {}),
      ...(args.nonce !== undefined ? { nonce: args.nonce } : {}),
      timestamp: now,
    });

    return await deliverApiHubServiceRequest({ baseUrl, envelope });
  },
});
