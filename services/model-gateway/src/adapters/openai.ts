/**
 * FSTS AI Hub — OpenAI-compatible Chat Completions adapter.
 *
 * This is the first concrete provider adapter behind the provider-neutral
 * gateway interface. It speaks the OpenAI Chat Completions wire format over
 * HTTPS using an injected `fetch` implementation, which keeps automated tests
 * fully mocked and makes live connectivity an explicit, credential-gated
 * choice.
 *
 * Security properties:
 *   - the provider base URL is validated against the endpoint policy (HTTPS
 *     only, no SSRF destinations, no embedded credentials),
 *   - redirects are never followed while carrying the authorization header
 *     (`redirect: "error"`, plus an explicit 3xx rejection),
 *   - the response body is read with a hard byte ceiling before JSON parsing,
 *   - malformed or structurally invalid responses become a safe provider error,
 *   - the adapter never logs the credential, never includes the provider
 *     response body in an error, and never includes the request prompt in an
 *     error.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type {
  ProviderAdapter,
  ProviderCallRequest,
  ProviderCallResponse,
  ProviderInvocationContext,
  ProviderTokenUsage,
} from "../contracts.js";
import { validateProviderBaseUrl } from "../endpoint-policy.js";
import {
  ProviderInvocationError,
  sanitizeProviderRequestId,
} from "../errors.js";

export const OPENAI_CHAT_COMPLETIONS_ADAPTER_ID = "openai_chat_completions";

/** Hard ceiling on the provider response body, applied before JSON parsing. */
export const MAX_RESPONSE_BODY_BYTES = 1_000_000;

export interface OpenAiCompatibleAdapterOptions {
  /** Injected fetch implementation. Defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  /** Adapter identifier; defaults to "openai_chat_completions". */
  adapterId?: string;
  /** Optional fallback base URL when a provider does not supply one. */
  defaultBaseUrl?: string;
  /**
   * Test-only escape hatch that permits a local/insecure base URL. It is only
   * honored when an explicit `fetchImpl` is injected (a test transport) and is
   * never set by the gateway or production registry configuration.
   */
  allowLocalTestBaseUrl?: boolean;
}

function toNonNegativeInt(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return Math.floor(value);
}

function parseRetryAfterMs(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) {
    return Math.round(seconds * 1000);
  }
  const timestamp = Date.parse(value);
  if (Number.isFinite(timestamp)) {
    const delta = timestamp - Date.now();
    return delta > 0 ? delta : 0;
  }
  return undefined;
}

function invalidResponse(): ProviderInvocationError {
  return new ProviderInvocationError("provider returned an invalid response", {
    errorCode: "provider_error",
  });
}

function normalizeResponse(payload: unknown): ProviderCallResponse {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw invalidResponse();
  }
  const record = payload as Record<string, unknown>;
  const choices = record.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw invalidResponse();
  }
  const first = choices[0];
  if (!first || typeof first !== "object" || Array.isArray(first)) {
    throw invalidResponse();
  }
  const choice = first as Record<string, unknown>;
  const message = choice.message;
  if (!message || typeof message !== "object" || Array.isArray(message)) {
    throw invalidResponse();
  }
  const content = (message as Record<string, unknown>).content;
  if (typeof content !== "string") {
    throw invalidResponse();
  }
  const finishReason =
    typeof choice.finish_reason === "string" ? choice.finish_reason : undefined;

  let usage: ProviderTokenUsage | undefined;
  if (record.usage && typeof record.usage === "object") {
    const raw = record.usage as Record<string, unknown>;
    const details =
      raw.prompt_tokens_details && typeof raw.prompt_tokens_details === "object"
        ? (raw.prompt_tokens_details as Record<string, unknown>)
        : undefined;
    const inputTokens = toNonNegativeInt(raw.prompt_tokens);
    const outputTokens = toNonNegativeInt(raw.completion_tokens);
    const cachedInputTokens = toNonNegativeInt(details?.cached_tokens);
    usage = {
      ...(inputTokens !== undefined ? { inputTokens } : {}),
      ...(outputTokens !== undefined ? { outputTokens } : {}),
      ...(cachedInputTokens !== undefined ? { cachedInputTokens } : {}),
      raw,
    };
  }

  const providerRequestId = sanitizeProviderRequestId(record.id);

  return {
    content,
    ...(finishReason !== undefined ? { finishReason } : {}),
    ...(usage !== undefined ? { usage } : {}),
    ...(providerRequestId !== undefined ? { providerRequestId } : {}),
  };
}

/**
 * Read a response body with a hard byte ceiling. The ceiling is enforced from
 * the declared `content-length` when present and while streaming chunks, so an
 * unbounded or maliciously large response is never fully buffered or parsed.
 */
async function readBoundedResponseText(response: Response): Promise<string> {
  const contentLength = response.headers.get("content-length");
  if (contentLength !== null) {
    const declared = Number(contentLength);
    if (Number.isFinite(declared) && declared > MAX_RESPONSE_BODY_BYTES) {
      throw new ProviderInvocationError(
        "provider response exceeded the size limit",
        { errorCode: "provider_error" },
      );
    }
  }

  const body = response.body as unknown;
  if (
    body &&
    typeof body === "object" &&
    typeof (body as { getReader?: unknown }).getReader === "function"
  ) {
    const reader = (
      body as {
        getReader: () => {
          read: () => Promise<{ done: boolean; value?: Uint8Array }>;
          cancel: () => Promise<void>;
          releaseLock?: () => void;
        };
      }
    ).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (value) {
          total += value.byteLength;
          if (total > MAX_RESPONSE_BODY_BYTES) {
            await reader.cancel().catch(() => {});
            throw new ProviderInvocationError(
              "provider response exceeded the size limit",
              { errorCode: "provider_error" },
            );
          }
          chunks.push(value);
        }
      }
    } finally {
      reader.releaseLock?.();
    }
    const merged = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      merged.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new TextDecoder().decode(merged);
  }

  // Fallback for minimal response objects that expose only `text()`.
  const text = await response.text();
  if (new TextEncoder().encode(text).byteLength > MAX_RESPONSE_BODY_BYTES) {
    throw new ProviderInvocationError(
      "provider response exceeded the size limit",
      { errorCode: "provider_error" },
    );
  }
  return text;
}

/**
 * Adapter for OpenAI-compatible Chat Completions endpoints. Provider-specific
 * configuration (base URL, credential reference) comes from the registry, not
 * from this adapter.
 */
export class OpenAiCompatibleAdapter implements ProviderAdapter {
  readonly adapterId: string;
  private readonly fetchImpl: typeof fetch;
  private readonly defaultBaseUrl: string | undefined;
  private readonly allowLocalTestBaseUrl: boolean;

  constructor(options: OpenAiCompatibleAdapterOptions = {}) {
    this.adapterId = options.adapterId ?? OPENAI_CHAT_COMPLETIONS_ADAPTER_ID;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.defaultBaseUrl = options.defaultBaseUrl;
    // Only honored together with an explicitly injected test transport.
    this.allowLocalTestBaseUrl =
      options.allowLocalTestBaseUrl === true && options.fetchImpl !== undefined;
  }

  supports(provider: { adapter: string }): boolean {
    return provider.adapter === this.adapterId;
  }

  async complete(
    request: ProviderCallRequest,
    context: ProviderInvocationContext,
  ): Promise<ProviderCallResponse> {
    const baseUrl = context.baseUrl ?? this.defaultBaseUrl;
    if (!baseUrl) {
      throw new ProviderInvocationError("provider base URL is not configured", {
        errorCode: "configuration_error",
      });
    }
    if (!context.credential) {
      throw new ProviderInvocationError(
        "provider credential is not configured",
        { errorCode: "configuration_error" },
      );
    }
    if (typeof this.fetchImpl !== "function") {
      throw new ProviderInvocationError("fetch implementation is unavailable", {
        errorCode: "configuration_error",
      });
    }

    if (this.allowLocalTestBaseUrl) {
      try {
        new URL(baseUrl);
      } catch {
        throw new ProviderInvocationError("provider base URL is invalid", {
          errorCode: "configuration_error",
        });
      }
    } else {
      const endpointCheck = validateProviderBaseUrl(baseUrl);
      if (!endpointCheck.ok) {
        throw new ProviderInvocationError("provider base URL is not allowed", {
          errorCode: "configuration_error",
        });
      }
    }

    const url = `${baseUrl.replace(/\/+$/, "")}/chat/completions`;
    const body: Record<string, unknown> = {
      model: request.modelId,
      messages: request.messages.map((message) => ({
        role: message.role,
        content: message.content,
      })),
      stream: false,
    };
    if (request.maxOutputTokens !== undefined) {
      body.max_tokens = request.maxOutputTokens;
    }
    if (request.temperature !== undefined) {
      body.temperature = request.temperature;
    }

    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${context.credential}`,
        },
        body: JSON.stringify(body),
        signal: request.signal,
        // Never follow a redirect while carrying the authorization header.
        redirect: "error",
      });
    } catch {
      if (request.signal.aborted) {
        throw new ProviderInvocationError("provider request was aborted", {
          errorCode: "cancelled",
        });
      }
      throw new ProviderInvocationError("provider network request failed", {
        errorCode: "network_error",
      });
    }

    if (response.status >= 300 && response.status < 400) {
      // Defense in depth: even if a transport returns a redirect response
      // instead of throwing, it is never followed and the body is not read.
      throw new ProviderInvocationError("provider redirect was rejected", {
        errorCode: "provider_error",
      });
    }

    if (!response.ok) {
      const retryAfterMs = parseRetryAfterMs(
        response.headers.get("retry-after"),
      );
      const providerRequestId = sanitizeProviderRequestId(
        response.headers.get("x-request-id"),
      );
      // The response body is deliberately not read or included in the error.
      throw new ProviderInvocationError("provider returned an error response", {
        statusCode: response.status,
        ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
        ...(providerRequestId !== undefined ? { providerRequestId } : {}),
      });
    }

    let text: string;
    try {
      text = await readBoundedResponseText(response);
    } catch (error) {
      if (error instanceof ProviderInvocationError) throw error;
      throw invalidResponse();
    }

    let payload: unknown;
    try {
      payload = JSON.parse(text) as unknown;
    } catch {
      throw invalidResponse();
    }
    return normalizeResponse(payload);
  }
}
