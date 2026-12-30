/**
 * FSTS AI Hub — Connector runtime configuration + secret resolution.
 *
 * Binds the shared `@fsts/config` schema into the Convex runtime and resolves
 * the deployment secret references the governed connectors need. Every lookup
 * is fail-closed: a missing credential reference OR a missing secret resolves
 * to `null`, and the connector refuses to make a network request.
 *
 * Secret material is read from the Convex deployment environment only
 * (`COMPLIANCE_HUB_CREDENTIAL_SECRET`, `API_HUB_CREDENTIAL_SECRET`) and is
 * NEVER returned from a query, logged, or persisted. The reference strings
 * (`COMPLIANCE_HUB_CREDENTIAL_REF`, `API_HUB_CREDENTIAL_REF`) are identifiers,
 * not secrets.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { loadRuntimeConfig } from "./runtimeConfig";

export interface ConnectorCredential {
  /** The credential reference identifier (e.g. `credref:fsts-ai-hub`). */
  readonly credentialRef: string;
  /** The resolved secret value. Never logged or returned from a query. */
  readonly secret: string;
}

export interface ConnectorRuntimeSummary {
  /** True only when base URL, credential ref AND secret are all present. */
  readonly complianceHubConfigured: boolean;
  readonly apiHubConfigured: boolean;
  /** API Hub outbound delivery kill switch (fail-closed false by default). */
  readonly apiHubOutboundDeliveryEnabled: boolean;
  /** Paid model execution kill switch (fail-closed false by default). */
  readonly paidModelExecutionEnabled: boolean;
  readonly complianceHubBaseUrl: string | null;
  readonly apiHubBaseUrl: string | null;
  readonly complianceHubRef: string | null;
  readonly apiHubRef: string | null;
}

function nonEmpty(value: string | undefined): string | null {
  return typeof value === "string" && value.length > 0 ? value : null;
}

/** Resolve the Compliance Hub credential, or null if any part is missing. */
export function resolveComplianceHubCredential(
  env: Record<string, string | undefined> = process.env,
): ConnectorCredential | null {
  const config = loadRuntimeConfig(env);
  const credentialRef = nonEmpty(config.COMPLIANCE_HUB_CREDENTIAL_REF);
  const secret = nonEmpty(env.COMPLIANCE_HUB_CREDENTIAL_SECRET);
  if (!credentialRef || !secret) return null;
  return { credentialRef, secret };
}

/** Resolve the API Hub credential, or null if any part is missing. */
export function resolveApiHubCredential(
  env: Record<string, string | undefined> = process.env,
): ConnectorCredential | null {
  const config = loadRuntimeConfig(env);
  const credentialRef = nonEmpty(config.API_HUB_CREDENTIAL_REF);
  const secret = nonEmpty(env.API_HUB_CREDENTIAL_SECRET);
  if (!credentialRef || !secret) return null;
  return { credentialRef, secret };
}

/** API Hub outbound delivery kill switch (fail-closed false by default). */
export function isApiHubOutboundDeliveryEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return loadRuntimeConfig(env).API_HUB_OUTBOUND_DELIVERY_ENABLED;
}

/** Build a safe, non-secret summary of the connector runtime configuration. */
export function describeConnectorRuntime(
  env: Record<string, string | undefined> = process.env,
): ConnectorRuntimeSummary {
  const config = loadRuntimeConfig(env);
  const complianceHubBaseUrl = nonEmpty(config.COMPLIANCE_HUB_BASE_URL);
  const apiHubBaseUrl = nonEmpty(config.API_HUB_BASE_URL);
  const complianceHubRef = nonEmpty(config.COMPLIANCE_HUB_CREDENTIAL_REF);
  const apiHubRef = nonEmpty(config.API_HUB_CREDENTIAL_REF);
  return {
    complianceHubConfigured:
      complianceHubBaseUrl !== null &&
      complianceHubRef !== null &&
      nonEmpty(env.COMPLIANCE_HUB_CREDENTIAL_SECRET) !== null,
    apiHubConfigured:
      apiHubBaseUrl !== null &&
      apiHubRef !== null &&
      nonEmpty(env.API_HUB_CREDENTIAL_SECRET) !== null,
    apiHubOutboundDeliveryEnabled: config.API_HUB_OUTBOUND_DELIVERY_ENABLED,
    paidModelExecutionEnabled: config.MODEL_GATEWAY_PAID_EXECUTION_ENABLED,
    complianceHubBaseUrl,
    apiHubBaseUrl,
    complianceHubRef,
    apiHubRef,
  };
}
