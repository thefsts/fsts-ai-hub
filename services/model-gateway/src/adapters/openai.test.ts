import { describe, expect, it, vi } from "vitest";
import {
  OPENAI_CHAT_COMPLETIONS_ADAPTER_ID,
  OpenAiCompatibleAdapter,
} from "./openai.js";
import { ProviderInvocationError } from "../errors.js";

const FAKE_SECRET = "sk-test-fake-key-not-real-0000000000";

function makeRequest(overrides: Record<string, unknown> = {}) {
  return {
    providerId: "provider-a",
    modelId: "model-a",
    messages: [{ role: "user" as const, content: "hello world" }],
    correlationId: "corr-1",
    signal: new AbortController().signal,
    ...overrides,
  };
}

function jsonResponse(payload: unknown, init: ResponseInit = {}) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { "content-type": "application/json" },
    ...init,
  });
}

describe("OpenAiCompatibleAdapter", () => {
  it("supports only its configured adapter id", () => {
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl: vi.fn() });
    expect(adapter.adapterId).toBe(OPENAI_CHAT_COMPLETIONS_ADAPTER_ID);
    expect(
      adapter.supports({ adapter: OPENAI_CHAT_COMPLETIONS_ADAPTER_ID }),
    ).toBe(true);
    expect(adapter.supports({ adapter: "other" })).toBe(false);
  });

  it("sends a chat completions request and normalizes the response", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        id: "req_123",
        choices: [
          {
            message: { role: "assistant", content: "hi there" },
            finish_reason: "stop",
          },
        ],
        usage: {
          prompt_tokens: 12,
          completion_tokens: 7,
          prompt_tokens_details: { cached_tokens: 3 },
        },
      }),
    );
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl });
    const response = await adapter.complete(
      makeRequest({ maxOutputTokens: 64, temperature: 0.2 }),
      {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1/",
      },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(url).toBe("https://provider.example/v1/chat/completions");
    expect(init.method).toBe("POST");
    expect((init.headers as Record<string, string>).authorization).toBe(
      `Bearer ${FAKE_SECRET}`,
    );
    const body = JSON.parse(String(init.body)) as Record<string, unknown>;
    expect(body.model).toBe("model-a");
    expect(body.stream).toBe(false);
    expect(body.max_tokens).toBe(64);
    expect(body.temperature).toBe(0.2);

    expect(response.content).toBe("hi there");
    expect(response.finishReason).toBe("stop");
    expect(response.providerRequestId).toBe("req_123");
    expect(response.usage?.inputTokens).toBe(12);
    expect(response.usage?.outputTokens).toBe(7);
    expect(response.usage?.cachedInputTokens).toBe(3);
  });

  it("fails closed when base url or credential is missing", async () => {
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl: vi.fn() });
    await expect(
      adapter.complete(makeRequest(), { credential: FAKE_SECRET }),
    ).rejects.toMatchObject({ errorCode: "configuration_error" });
    await expect(
      adapter.complete(makeRequest(), {
        credential: "",
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "configuration_error" });
  });

  it("classifies non-ok responses without reading or leaking the body", async () => {
    const bodyText = `upstream error key=${FAKE_SECRET} prompt=secret`;
    const json = vi.fn(async () => {
      throw new Error("response body must not be read");
    });
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 429,
      headers: new Headers({ "retry-after": "2" }),
      json,
    })) as unknown as typeof fetch;
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl });

    let thrown: unknown;
    try {
      await adapter.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      });
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(ProviderInvocationError);
    const invocation = thrown as ProviderInvocationError;
    expect(invocation.statusCode).toBe(429);
    expect(invocation.retryAfterMs).toBe(2000);
    expect(invocation.message).not.toContain(FAKE_SECRET);
    expect(invocation.message).not.toContain(bodyText);
    expect(json).not.toHaveBeenCalled();
  });

  it("maps network failures and aborts to safe error codes", async () => {
    const failingFetch = vi.fn(async () => {
      throw new TypeError("socket hang up");
    }) as unknown as typeof fetch;
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl: failingFetch });
    await expect(
      adapter.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "network_error" });

    const controller = new AbortController();
    controller.abort();
    const abortFetch = vi.fn(async () => {
      throw new Error("aborted");
    }) as unknown as typeof fetch;
    const abortAdapter = new OpenAiCompatibleAdapter({
      fetchImpl: abortFetch,
    });
    await expect(
      abortAdapter.complete(makeRequest({ signal: controller.signal }), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "cancelled" });
  });

  it("rejects malformed payloads with a safe provider error", async () => {
    const invalidJson = vi.fn(
      async () =>
        new Response("not json", {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    ) as unknown as typeof fetch;
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl: invalidJson });
    await expect(
      adapter.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "provider_error" });

    const emptyChoices = vi.fn(async () => jsonResponse({ choices: [] }));
    const adapter2 = new OpenAiCompatibleAdapter({
      fetchImpl: emptyChoices as unknown as typeof fetch,
    });
    await expect(
      adapter2.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "provider_error" });
  });
});
