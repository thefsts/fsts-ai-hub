/**
 * FSTS AI Hub — OpenAI-compatible Chat Completions adapter.
 *
 * This is the first concrete provider adapter behind the provider-neutral
 * gateway interface. It speaks the OpenAI Chat Completions wire format over
 * HTTPS using an injected `fetch` implementation, which keeps automated tests
 * fully mocked and makes live connectivity an explicit, credential-gated
 * choice.
 *
 * The adapter never logs the credential, never includes the provider response
 * body in an error, and never includes the request prompt in an error.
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
import { ProviderInvocationError } from "../errors.js";

export const OPENAI_CHAT_COMPLETIONS_ADAPTER_ID = "openai_chat_completions";

export interface OpenAiCompatibleAdapterOptions {
  /** Injected fetch implementation. Defaults to the global fetch. */
  fetchImpl?: typeof fetch;
  /** Adapter identifier; defaults to "openai_chat_completions". */
  adapterId?: string;
  /** Optional fallback base URL when a provider does not supply one. */
  defaultBaseUrl?: string;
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

function normalizeResponse(payload: unknown): ProviderCallResponse {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new ProviderInvocationError("provider returned an invalid response", {
      errorCode: "provider_error",
    });
  }
  const record = payload as Record<string, unknown>;
  const choices = record.choices;
  if (!Array.isArray(choices) || choices.length === 0) {
    throw new ProviderInvocationError("provider returned an invalid response", {
      errorCode: "provider_error",
    });
  }
  const first = choices[0];
  if (!first || typeof first !== "object") {
    throw new ProviderInvocationError("provider returned an invalid response", {
      errorCode: "provider_error",
    });
  }
  const choice = first as Record<string, unknown>;
  const message = choice.message;
  const content =
    message && typeof message === "object"
      ? (message as Record<string, unknown>).content
      : undefined;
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

  const providerRequestId =
    typeof record.id === "string" ? record.id : undefined;

  return {
    content: typeof content === "string" ? content : "",
    ...(finishReason !== undefined ? { finishReason } : {}),
    ...(usage !== undefined ? { usage } : {}),
    ...(providerRequestId !== undefined ? { providerRequestId } : {}),
  };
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

  constructor(options: OpenAiCompatibleAdapterOptions = {}) {
    this.adapterId = options.adapterId ?? OPENAI_CHAT_COMPLETIONS_ADAPTER_ID;
    this.fetchImpl = options.fetchImpl ?? globalThis.fetch;
    this.defaultBaseUrl = options.defaultBaseUrl;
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

    if (!response.ok) {
      const retryAfterMs = parseRetryAfterMs(
        response.headers.get("retry-after"),
      );
      // The response body is deliberately not read or included in the error.
      throw new ProviderInvocationError("provider returned an error response", {
        statusCode: response.status,
        ...(retryAfterMs !== undefined ? { retryAfterMs } : {}),
      });
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      throw new ProviderInvocationError(
        "provider returned an invalid response",
        {
          errorCode: "provider_error",
        },
      );
    }
    return normalizeResponse(payload);
  }
}
