/**
 * FSTS AI Hub — Model Gateway provider-neutral contracts.
 *
 * These are the provider-neutral request and response shapes exchanged between
 * the gateway and any provider adapter. They contain no provider-specific
 * fields; adapters translate to and from their vendor wire format.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

/** Roles supported in a provider-neutral chat request. */
export type ProviderMessageRole = "system" | "user" | "assistant";

/** A single provider-neutral message. */
export interface ProviderMessage {
  role: ProviderMessageRole;
  content: string;
}

/** Token usage reported by a provider, when available. */
export interface ProviderTokenUsage {
  inputTokens?: number;
  outputTokens?: number;
  cachedInputTokens?: number;
  /** Raw provider usage object. Sanitized before it leaves the gateway. */
  raw?: Record<string, unknown>;
}

/** A provider-neutral completion request passed to an adapter. */
export interface ProviderCallRequest {
  providerId: string;
  modelId: string;
  messages: ProviderMessage[];
  maxOutputTokens?: number;
  temperature?: number;
  correlationId: string;
  /** Aborted on timeout or caller cancellation. */
  signal: AbortSignal;
}

/** A provider-neutral completion response returned by an adapter. */
export interface ProviderCallResponse {
  content: string;
  finishReason?: string;
  usage?: ProviderTokenUsage;
  providerRequestId?: string;
}

/**
 * Runtime invocation context for an adapter. The credential value is passed
 * directly to the adapter and is never logged, returned, or placed in errors.
 */
export interface ProviderInvocationContext {
  credential: string;
  baseUrl?: string;
}

/**
 * A provider adapter. One adapter implementation sits behind this interface;
 * the gateway is provider-neutral and never imports vendor SDKs directly.
 */
export interface ProviderAdapter {
  readonly adapterId: string;
  /** Whether this adapter can serve the given provider registration. */
  supports(provider: { adapter: string }): boolean;
  /** Execute a single provider call. */
  complete(
    request: ProviderCallRequest,
    context: ProviderInvocationContext,
  ): Promise<ProviderCallResponse>;
}
