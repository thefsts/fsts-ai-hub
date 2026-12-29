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
 * Parse and validate the deployment environment. Fails closed (throws
 * ConfigError) on any invalid value. SERVICE_NAME defaults to the hub name so
 * the deployment is not required to set it, but any explicit invalid value is
 * still rejected.
 */
export function loadRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): ServiceConfig {
  return loadConfig({
    ...env,
    SERVICE_NAME: env.SERVICE_NAME ?? HUB_SERVICE_NAME,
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
