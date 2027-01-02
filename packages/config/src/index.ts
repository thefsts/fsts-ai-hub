/**
 * FSTS AI Hub — Typed, validated runtime configuration.
 *
 * Configuration is validated at startup and fails closed: an invalid or
 * missing required value prevents the service from starting rather than
 * running in an undefined state.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";

/** Boolean env var that must be the literal "true" or "false". */
function booleanFlag(defaultValue: "true" | "false") {
  return z
    .enum(["true", "false"])
    .default(defaultValue)
    .transform((v) => v === "true");
}

/** Positive integer env var with a bounded upper limit. */
function positiveInt(defaultValue: number, max: number) {
  return z.coerce.number().int().positive().max(max).default(defaultValue);
}

const SemVerStringSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+$/, "must be a semantic version (e.g. 1.0.0)");

export const ServiceConfigSchema = z.object({
  NODE_ENV: z
    .enum(["development", "test", "staging", "production"])
    .default("development"),
  LOG_LEVEL: z.enum(["debug", "info", "warn", "error"]).default("info"),
  SERVICE_NAME: z.string().min(1).max(128),
  AUTH_ISSUER_URL: z.string().url().optional(),
  AUTH_AUDIENCE: z.string().min(1).max(256).optional(),
  AUTH_JWKS_URI: z.string().url().optional(),
  API_HUB_BASE_URL: z.string().url().optional(),
  API_HUB_CREDENTIAL_REF: z.string().min(1).max(256).optional(),
  COMPLIANCE_HUB_BASE_URL: z.string().url().optional(),
  COMPLIANCE_HUB_CREDENTIAL_REF: z.string().min(1).max(256).optional(),
  MODEL_GATEWAY_APPROVED_PROVIDERS: z.string().default(""),
  MODEL_GATEWAY_DEFAULT_CREDENTIAL_REF: z.string().min(1).max(256).optional(),
  OTEL_EXPORTER_OTLP_ENDPOINT: z.string().url().optional(),
  OTEL_SERVICE_NAME: z.string().min(1).max(128).optional(),
  COMMAND_CENTER_BASE_URL: z.string().url().optional(),

  /* ----------------------------------------------------------------------- */
  /* Phase 2 integration controls (fail-closed defaults)                     */
  /* ----------------------------------------------------------------------- */

  /**
   * API Hub outbound delivery kill switch. Delivery is DISABLED unless this
   * is explicitly set to "true". (API Hub default: API_HUB_OUTBOUND_DELIVERY_DISABLED=true.)
   */
  API_HUB_OUTBOUND_DELIVERY_ENABLED: booleanFlag("false"),
  /**
   * Paid model execution kill switch. Paid provider execution is DISABLED
   * unless this is explicitly set to "true". The default is fail-closed: the
   * hub may only route to a provider when both this flag is enabled AND the
   * provider is present in MODEL_GATEWAY_APPROVED_PROVIDERS AND an adapter is
   * registered. None of those is true for the development candidate.
   */
  MODEL_GATEWAY_PAID_EXECUTION_ENABLED: booleanFlag("false"),
  /** Per-attempt timeout for API Hub delivery calls (ms). */
  API_HUB_TIMEOUT_MS: positiveInt(10_000, 120_000),
  /** Maximum attempts (including the first) for API Hub delivery. Hard ceiling 5. */
  API_HUB_MAX_ATTEMPTS: positiveInt(2, 5),
  /** Consecutive failures before the API Hub circuit opens. */
  API_HUB_CIRCUIT_FAILURE_THRESHOLD: positiveInt(5, 100),
  /** Cooldown before a half-open probe is allowed (ms). */
  API_HUB_CIRCUIT_COOLDOWN_MS: positiveInt(30_000, 600_000),

  /** Per-attempt timeout for Compliance Hub decision calls (ms). */
  COMPLIANCE_HUB_DECISION_TIMEOUT_MS: positiveInt(10_000, 120_000),
  /** Maximum attempts (including the first) for Compliance Hub decisions. Hard ceiling 5. */
  COMPLIANCE_HUB_MAX_ATTEMPTS: positiveInt(2, 5),
  /** Consecutive failures before the Compliance Hub circuit opens. */
  COMPLIANCE_HUB_CIRCUIT_FAILURE_THRESHOLD: positiveInt(5, 100),
  /** Cooldown before a half-open probe is allowed (ms). */
  COMPLIANCE_HUB_CIRCUIT_COOLDOWN_MS: positiveInt(30_000, 600_000),
  /** Required policy semantic version for governed actions (e.g. "1.2.0"). */
  COMPLIANCE_HUB_REQUIRED_POLICY_VERSION: SemVerStringSchema.optional(),
  /** Comma-separated additional policy versions explicitly accepted. */
  COMPLIANCE_HUB_ACCEPTED_POLICY_VERSIONS: z.string().default(""),
  /** Accept a newer patch release of the same major.minor. */
  COMPLIANCE_HUB_ALLOW_NEWER_PATCH: booleanFlag("false"),
  /** Accept a newer minor release of the same major. */
  COMPLIANCE_HUB_ALLOW_NEWER_MINOR: booleanFlag("false"),
  /** Maximum age of a compliance decision measured from `decidedAt` (ms). */
  COMPLIANCE_HUB_MAX_DECISION_AGE_MS: positiveInt(300_000, 3_600_000),
});
export type ServiceConfig = z.infer<typeof ServiceConfigSchema>;

export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConfigError";
  }
}

/**
 * Parse and validate configuration from an environment-like record.
 * Throws ConfigError on invalid input (fail closed).
 */
export function loadConfig(
  env: Record<string, string | undefined> = process.env,
): ServiceConfig {
  const result = ServiceConfigSchema.safeParse(env);
  if (!result.success) {
    const issues = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new ConfigError(`Invalid configuration: ${issues}`);
  }
  return result.data;
}

/** Parse the approved-providers list into a normalized array. */
export function approvedProviders(config: ServiceConfig): string[] {
  return config.MODEL_GATEWAY_APPROVED_PROVIDERS.split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

/** Parse the explicitly accepted policy versions into a normalized array. */
export function acceptedPolicyVersions(config: ServiceConfig): string[] {
  return config.COMPLIANCE_HUB_ACCEPTED_POLICY_VERSIONS.split(",")
    .map((p) => p.trim())
    .filter(Boolean);
}

/**
 * Build the explicit policy-version compatibility expectation for the
 * compliance decision gate. Returns undefined when no required version is
 * configured — callers must then fail closed rather than guess.
 */
export function policyVersionCompatibility(config: ServiceConfig):
  | {
      requiredPolicyVersion: string;
      acceptedPolicyVersions: string[];
      allowNewerPatch: boolean;
      allowNewerMinor: boolean;
    }
  | undefined {
  if (!config.COMPLIANCE_HUB_REQUIRED_POLICY_VERSION) return undefined;
  return {
    requiredPolicyVersion: config.COMPLIANCE_HUB_REQUIRED_POLICY_VERSION,
    acceptedPolicyVersions: acceptedPolicyVersions(config),
    allowNewerPatch: config.COMPLIANCE_HUB_ALLOW_NEWER_PATCH,
    allowNewerMinor: config.COMPLIANCE_HUB_ALLOW_NEWER_MINOR,
  };
}
