/**
 * FSTS AI Hub — Model Gateway provider error classification and redaction.
 *
 * Provider errors are normalized into a small, stable set of codes. Raw
 * provider messages, response bodies, prompts, credentials, and customer data
 * are never included in a normalized error. Every message is a fixed, safe
 * string selected by code.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

/** Normalized provider-level error codes. */
export type ProviderErrorCode =
  | "rate_limited"
  | "timeout"
  | "provider_error"
  | "content_filtered"
  | "invalid_request"
  | "cancelled"
  | "authentication_failed"
  | "permission_denied"
  | "model_not_found"
  | "overloaded"
  | "network_error"
  | "configuration_error"
  | "unknown";

/** Failure codes the gateway itself can return, including provider codes. */
export type GatewayFailureCode =
  | ProviderErrorCode
  | "no_approved_model"
  | "isolation_violation"
  | "missing_configuration"
  | "fallback_not_allowed"
  | "max_attempts_exceeded"
  | "dispatch_not_authorized"
  | "dispatch_not_recorded";

/** Fixed, safe messages. No provider-supplied text is ever interpolated. */
const SAFE_MESSAGES: Record<GatewayFailureCode, string> = {
  rate_limited: "provider rate limit exceeded",
  timeout: "provider request timed out",
  provider_error: "provider returned an error",
  content_filtered: "request was blocked by provider content policy",
  invalid_request: "request was rejected as invalid",
  cancelled: "request was cancelled",
  authentication_failed: "provider authentication failed",
  permission_denied: "provider denied permission for this request",
  model_not_found: "requested model is not available at the provider",
  overloaded: "provider is overloaded",
  network_error: "provider network request failed",
  configuration_error: "provider configuration is invalid",
  unknown: "provider request failed",
  no_approved_model: "no approved, compliant, capable model is available",
  isolation_violation:
    "request violates tenant, system, or environment isolation",
  missing_configuration: "required gateway configuration is missing",
  fallback_not_allowed: "fallback is not permitted for this request",
  max_attempts_exceeded: "maximum provider attempts exceeded",
  dispatch_not_authorized: "attempt was not authorized for provider dispatch",
  dispatch_not_recorded: "durable dispatch record was not written",
};

/** Default retryability per code. Only transient conditions are retryable. */
const DEFAULT_RETRYABLE: Record<GatewayFailureCode, boolean> = {
  rate_limited: true,
  timeout: true,
  provider_error: true,
  content_filtered: false,
  invalid_request: false,
  cancelled: false,
  authentication_failed: false,
  permission_denied: false,
  model_not_found: false,
  overloaded: true,
  network_error: true,
  configuration_error: false,
  unknown: false,
  no_approved_model: false,
  isolation_violation: false,
  missing_configuration: false,
  fallback_not_allowed: false,
  max_attempts_exceeded: false,
  dispatch_not_authorized: false,
  dispatch_not_recorded: false,
};

export interface ProviderErrorClassification {
  code: ProviderErrorCode;
  retryable: boolean;
  httpStatus?: number;
  retryAfterMs?: number;
}

export interface ClassifyProviderErrorInput {
  statusCode?: number | undefined;
  errorName?: string | undefined;
  errorCode?: ProviderErrorCode | undefined;
  retryAfterMs?: number | undefined;
}

function retryAfter(value: number | undefined): number | undefined {
  if (value === undefined) return undefined;
  if (!Number.isFinite(value) || value < 0) return undefined;
  return Math.round(value);
}

/**
 * Classify a provider failure. Classification inspects only structural fields
 * (status code, error name, normalized code) — never the raw error message.
 */
export function classifyProviderError(
  input: ClassifyProviderErrorInput,
): ProviderErrorClassification {
  const retryAfterMs = retryAfter(input.retryAfterMs);
  const base = (
    code: ProviderErrorCode,
    httpStatus?: number,
  ): ProviderErrorClassification => ({
    code,
    retryable: DEFAULT_RETRYABLE[code],
    ...(httpStatus !== undefined ? { httpStatus } : {}),
    ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
  });

  if (input.errorCode) {
    return base(input.errorCode, input.statusCode);
  }

  const name = input.errorName?.toLowerCase();
  if (name === "aborterror" || name === "timeouterror") {
    return base("timeout");
  }

  const status = input.statusCode;
  if (status === undefined) {
    if (name === "typeerror" || name === "networkerror") {
      return base("network_error");
    }
    return base("unknown");
  }

  if (status === 400 || status === 409 || status === 413 || status === 422) {
    return base("invalid_request", status);
  }
  if (status === 401) return base("authentication_failed", status);
  if (status === 403) return base("permission_denied", status);
  if (status === 404) return base("model_not_found", status);
  if (status === 408) return base("timeout", status);
  if (status === 429) return base("rate_limited", status);
  if (status === 451) return base("content_filtered", status);
  if (status === 501) {
    return {
      code: "provider_error",
      retryable: false,
      httpStatus: status,
      ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
    };
  }
  if (status === 503 || status === 529) return base("overloaded", status);
  if (status === 504) return base("timeout", status);
  if (status >= 500) return base("provider_error", status);
  if (status >= 400) return base("invalid_request", status);
  return base("unknown", status);
}

/** A normalized, redacted provider or gateway error. */
export interface NormalizedProviderError {
  code: GatewayFailureCode;
  retryable: boolean;
  message: string;
  providerId?: string;
  modelId?: string;
  httpStatus?: number;
  retryAfterMs?: number;
}

export interface NormalizedErrorOptions {
  providerId?: string;
  modelId?: string;
  retryable?: boolean;
  httpStatus?: number;
  retryAfterMs?: number;
}

/** Build a normalized error using a fixed, safe message for the code. */
export function createNormalizedError(
  code: GatewayFailureCode,
  options: NormalizedErrorOptions = {},
): NormalizedProviderError {
  return {
    code,
    retryable: options.retryable ?? DEFAULT_RETRYABLE[code],
    message: SAFE_MESSAGES[code],
    ...(options.providerId !== undefined
      ? { providerId: options.providerId }
      : {}),
    ...(options.modelId !== undefined ? { modelId: options.modelId } : {}),
    ...(options.httpStatus !== undefined
      ? { httpStatus: options.httpStatus }
      : {}),
    ...(options.retryAfterMs !== undefined
      ? { retryAfterMs: options.retryAfterMs }
      : {}),
  };
}

/** Whether a normalized code may be retried safely. */
export function isRetryableCode(code: GatewayFailureCode): boolean {
  return DEFAULT_RETRYABLE[code];
}

/**
 * Error thrown by a provider adapter. Its message must be a safe, fixed
 * string; it must never contain a credential, prompt, or response body.
 */
export interface ProviderInvocationErrorOptions {
  statusCode?: number;
  retryAfterMs?: number;
  errorCode?: ProviderErrorCode;
  /** Safe, non-secret provider-assigned request identifier, when available. */
  providerRequestId?: string;
}

export class ProviderInvocationError extends Error {
  readonly statusCode?: number;
  readonly retryAfterMs?: number;
  readonly errorCode?: ProviderErrorCode;
  readonly providerRequestId?: string;

  constructor(message: string, options: ProviderInvocationErrorOptions = {}) {
    super(message);
    this.name = "ProviderInvocationError";
    if (options.statusCode !== undefined) this.statusCode = options.statusCode;
    if (options.retryAfterMs !== undefined) {
      this.retryAfterMs = options.retryAfterMs;
    }
    if (options.errorCode !== undefined) this.errorCode = options.errorCode;
    if (options.providerRequestId !== undefined) {
      this.providerRequestId = options.providerRequestId;
    }
  }
}

/** Extract only the structural status code from an unknown error. */
export function extractStatusCode(error: unknown): number | undefined {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.statusCode === "number") return record.statusCode;
    if (typeof record.status === "number") return record.status;
  }
  return undefined;
}

/** Extract only the error name from an unknown error. */
export function extractErrorName(error: unknown): string | undefined {
  if (error instanceof Error) return error.name;
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.name === "string") return record.name;
  }
  return undefined;
}

/** Extract a normalized provider error code from an unknown error. */
export function extractErrorCode(
  error: unknown,
): ProviderErrorCode | undefined {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.errorCode === "string") {
      return record.errorCode as ProviderErrorCode;
    }
  }
  return undefined;
}

/** Extract a retry-after delay in milliseconds from an unknown error. */
export function extractRetryAfterMs(error: unknown): number | undefined {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.retryAfterMs === "number") return record.retryAfterMs;
  }
  return undefined;
}

/**
 * Normalize a provider-assigned request identifier into a safe, non-secret
 * token. Only a bounded, allowlisted character set is accepted so that a
 * provider response cannot smuggle arbitrary content into an attempt record.
 */
export function sanitizeProviderRequestId(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  if (trimmed.length === 0 || trimmed.length > 256) return undefined;
  if (!/^[A-Za-z0-9._:-]+$/.test(trimmed)) return undefined;
  return trimmed;
}

/** Extract a safe provider request identifier from an unknown error. */
export function extractProviderRequestId(error: unknown): string | undefined {
  if (error && typeof error === "object") {
    const record = error as Record<string, unknown>;
    if (typeof record.providerRequestId === "string") {
      return sanitizeProviderRequestId(record.providerRequestId);
    }
  }
  return undefined;
}
