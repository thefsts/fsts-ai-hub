/**
 * FSTS AI Hub — Secure ingress configuration constants.
 *
 * Every value here is server-controlled. Callers never supply the clock, the
 * freshness window, the nonce lifetime, or the rate-limit limits.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

export const SIGNED_REQUEST_CONTRACT_VERSION = "1.0" as const;

/** The canonical signed-string prefix. Changing it is a breaking change. */
export const SIGNED_REQUEST_CANONICAL_PREFIX =
  "fsts-ai-hub-signed-request-v1" as const;

/** The governed machine-to-machine ingress path. */
export const AUTHORIZE_PATH = "/v1/executions/authorize" as const;

/** Hard cap on the raw request body, in bytes. */
export const MAX_BODY_BYTES = 64 * 1024;

/** Maximum accepted clock skew, in milliseconds, in either direction. */
export const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * How long a claimed nonce is retained, in milliseconds.
 *
 * Invariant: NONCE_TTL_MS >= 2 * MAX_CLOCK_SKEW_MS. A request is only accepted
 * while `|now - timestamp| <= MAX_CLOCK_SKEW_MS`, so a nonce claimed by any
 * accepted request is retained for longer than the request could possibly
 * remain fresh. Cleanup therefore can never reopen a still-valid replay
 * window.
 */
export const NONCE_TTL_MS = 15 * 60 * 1000;

/** How long an idempotency record is retained, in milliseconds. */
export const IDEMPOTENCY_TTL_MS = 24 * 60 * 60 * 1000;

/** How long an authorization receipt is valid, in milliseconds. */
export const RECEIPT_TTL_MS = 60 * 1000;

/** Default rate-limit window, in milliseconds. */
export const RATE_LIMIT_WINDOW_MS = 60 * 1000;

/** Grace period after which an extra rate-limit bucket row may be pruned. */
export const RATE_LIMIT_RETENTION_MS = 60 * 1000;

/** Maximum rows removed by a single bounded cleanup call. */
export const CLEANUP_BATCH_LIMIT = 100;

/** Algorithms this deployment accepts. */
export const SUPPORTED_ALGORITHMS: readonly string[] = ["ecdsa-p256-sha256"];

/** Policy version stamped on receipts and audit events. */
export const INGRESS_POLICY_VERSION = "ingress-v1" as const;

export type RateLimitScope =
  "global" | "service_identity" | "tenant" | "connected_system" | "capability";

export interface RateLimitSetting {
  limit: number;
  windowMs: number;
}

/** Default limits applied when no persisted policy row exists. */
export const DEFAULT_RATE_LIMITS: Record<RateLimitScope, RateLimitSetting> = {
  global: { limit: 10_000, windowMs: RATE_LIMIT_WINDOW_MS },
  service_identity: { limit: 600, windowMs: RATE_LIMIT_WINDOW_MS },
  tenant: { limit: 3_000, windowMs: RATE_LIMIT_WINDOW_MS },
  connected_system: { limit: 1_200, windowMs: RATE_LIMIT_WINDOW_MS },
  capability: { limit: 1_200, windowMs: RATE_LIMIT_WINDOW_MS },
};

/** The rate-limit scopes, in evaluation order. */
export const RATE_LIMIT_SCOPES: readonly RateLimitScope[] = [
  "global",
  "service_identity",
  "tenant",
  "connected_system",
  "capability",
];
