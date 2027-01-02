/**
 * FSTS AI Hub — runtime configuration loader for the headless Convex backend.
 *
 * This is the single place the shared `@fsts/config` package is bound into the
 * actual Convex runtime. It validates the deployment environment with the same
 * fail-closed schema every service uses, so an invalid or missing required
 * value prevents the hub from operating in an undefined state.
 *
 * Two controls are derived from validated configuration:
 *
 *   - `approvedProviders` — the allow-list of model providers the hub may
 *     route to. Empty by default.
 *   - `paidModelExecutionEnabled` — the paid-execution kill switch. False by
 *     default; paid model execution can only be enabled by an explicit,
 *     reviewed `MODEL_GATEWAY_PAID_EXECUTION_ENABLED=true` on the deployment.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  ConfigError,
  approvedProviders,
  loadConfig,
  policyVersionCompatibility,
  type ServiceConfig,
} from "@fsts/config";

/** The hub's own service name, used when the deployment does not set one. */
export const HUB_SERVICE_NAME = "fsts-ai-hub";

export interface RuntimeConfigSummary {
  serviceName: string;
  nodeEnv: ServiceConfig["NODE_ENV"];
  logLevel: ServiceConfig["LOG_LEVEL"];
  approvedProviders: string[];
  paidModelExecutionEnabled: boolean;
  policyVersionCompatibility: ReturnType<typeof policyVersionCompatibility>;
}

/**
 * The exact configuration keys the shared schema understands. Convex exposes
 * `process.env` as a lazy proxy that returns values by key but has NO
 * enumerable own properties, so `{ ...process.env }` yields an empty object.
 * We therefore read each known key explicitly to build a plain record.
 */
const CONFIG_ENV_KEYS = [
  "NODE_ENV",
  "LOG_LEVEL",
  "SERVICE_NAME",
  "AUTH_ISSUER_URL",
  "AUTH_AUDIENCE",
  "AUTH_JWKS_URI",
  "API_HUB_BASE_URL",
  "API_HUB_CREDENTIAL_REF",
  "COMPLIANCE_HUB_BASE_URL",
  "COMPLIANCE_HUB_CREDENTIAL_REF",
  "MODEL_GATEWAY_APPROVED_PROVIDERS",
  "MODEL_GATEWAY_DEFAULT_CREDENTIAL_REF",
  "OTEL_EXPORTER_OTLP_ENDPOINT",
  "OTEL_SERVICE_NAME",
  "COMMAND_CENTER_BASE_URL",
  "API_HUB_OUTBOUND_DELIVERY_ENABLED",
  "MODEL_GATEWAY_PAID_EXECUTION_ENABLED",
  "API_HUB_TIMEOUT_MS",
  "API_HUB_MAX_ATTEMPTS",
  "API_HUB_CIRCUIT_FAILURE_THRESHOLD",
  "API_HUB_CIRCUIT_COOLDOWN_MS",
  "COMPLIANCE_HUB_DECISION_TIMEOUT_MS",
  "COMPLIANCE_HUB_MAX_ATTEMPTS",
  "COMPLIANCE_HUB_CIRCUIT_FAILURE_THRESHOLD",
  "COMPLIANCE_HUB_CIRCUIT_COOLDOWN_MS",
  "COMPLIANCE_HUB_REQUIRED_POLICY_VERSION",
  "COMPLIANCE_HUB_ACCEPTED_POLICY_VERSIONS",
  "COMPLIANCE_HUB_ALLOW_NEWER_PATCH",
  "COMPLIANCE_HUB_ALLOW_NEWER_MINOR",
  "COMPLIANCE_HUB_MAX_DECISION_AGE_MS",
] as const;

/**
 * Build a plain, enumerable record from an environment-like object (including
 * Convex's lazy `process.env` proxy) containing only the known config keys.
 */
export function materializeConfigEnv(
  env: Record<string, string | undefined> = process.env,
): Record<string, string | undefined> {
  const out: Record<string, string | undefined> = {};
  for (const key of CONFIG_ENV_KEYS) {
    const value = env[key];
    if (value !== undefined) out[key] = value;
  }
  return out;
}

/**
 * Parse and validate the deployment environment. Fails closed (throws
 * ConfigError) on any invalid value. SERVICE_NAME defaults to the hub name so
 * the deployment is not required to set it, but any explicit invalid value is
 * still rejected.
 */
export function loadRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): ServiceConfig {
  const materialized = materializeConfigEnv(env);
  return loadConfig({
    ...materialized,
    SERVICE_NAME: materialized.SERVICE_NAME ?? HUB_SERVICE_NAME,
  });
}

/** Build a safe, non-secret summary of the validated runtime configuration. */
export function describeRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): RuntimeConfigSummary {
  const config = loadRuntimeConfig(env);
  return {
    serviceName: config.SERVICE_NAME,
    nodeEnv: config.NODE_ENV,
    logLevel: config.LOG_LEVEL,
    approvedProviders: approvedProviders(config),
    paidModelExecutionEnabled: config.MODEL_GATEWAY_PAID_EXECUTION_ENABLED,
    policyVersionCompatibility: policyVersionCompatibility(config),
  };
}

/** Paid model execution kill switch (fail-closed false by default). */
export function isPaidModelExecutionEnabled(
  env: Record<string, string | undefined> = process.env,
): boolean {
  return loadRuntimeConfig(env).MODEL_GATEWAY_PAID_EXECUTION_ENABLED;
}

/** The validated allow-list of model providers the hub may route to. */
export function approvedModelProviders(
  env: Record<string, string | undefined> = process.env,
): string[] {
  return approvedProviders(loadRuntimeConfig(env));
}

export { ConfigError };
