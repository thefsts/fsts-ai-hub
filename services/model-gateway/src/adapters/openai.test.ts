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

  it("never follows redirects and sets redirect: error on the request", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        id: "req_1",
        choices: [{ message: { role: "assistant", content: "ok" } }],
      }),
    );
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl });
    await adapter.complete(makeRequest(), {
      credential: FAKE_SECRET,
      baseUrl: "https://provider.example/v1",
    });
    const [, init] = fetchImpl.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ];
    expect(init.redirect).toBe("error");

    const redirectFetch = vi.fn(async () => {
      return new Response("moved", {
        status: 302,
        headers: { location: "https://evil.example/steal" },
      });
    }) as unknown as typeof fetch;
    const redirectAdapter = new OpenAiCompatibleAdapter({
      fetchImpl: redirectFetch,
    });
    await expect(
      redirectAdapter.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "provider_error" });
  });

  it("rejects oversized responses via content-length before reading the body", async () => {
    const bodyRead = vi.fn(async () => {
      throw new Error("body must not be read");
    });
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers({ "content-length": "2000000" }),
      body: null,
      text: bodyRead,
      json: bodyRead,
    })) as unknown as typeof fetch;
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl });
    await expect(
      adapter.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "provider_error" });
    expect(bodyRead).not.toHaveBeenCalled();
  });

  it("rejects oversized responses while streaming the body", async () => {
    const big = "a".repeat(1_100_000);
    const fetchImpl = vi.fn(
      async () =>
        new Response(big, {
          status: 200,
          headers: { "content-type": "application/json" },
        }),
    ) as unknown as typeof fetch;
    const adapter = new OpenAiCompatibleAdapter({ fetchImpl });
    await expect(
      adapter.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "https://provider.example/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "provider_error" });
  });

  it("rejects structurally invalid payloads", async () => {
    const cases: unknown[] = [
      { choices: [{ message: { content: 123 } }] },
      { choices: [{ message: "not-an-object" }] },
      { choices: "not-an-array" },
      { choices: [null] },
      [],
    ];
    for (const payload of cases) {
      const fetchImpl = vi.fn(async () =>
        jsonResponse(payload),
      ) as unknown as typeof fetch;
      const adapter = new OpenAiCompatibleAdapter({ fetchImpl });
      await expect(
        adapter.complete(makeRequest(), {
          credential: FAKE_SECRET,
          baseUrl: "https://provider.example/v1",
        }),
      ).rejects.toMatchObject({ errorCode: "provider_error" });
    }
  });

  it("rejects local and insecure base URLs unless a test transport opts in", async () => {
    const fetchImpl = vi.fn(async () =>
      jsonResponse({
        choices: [{ message: { role: "assistant", content: "ok" } }],
      }),
    );
    const strict = new OpenAiCompatibleAdapter({ fetchImpl });
    for (const baseUrl of [
      "http://localhost:8080/v1",
      "https://localhost/v1",
      "https://127.0.0.1/v1",
      "https://169.254.169.254/v1",
      "https://user:pass@provider.example/v1",
    ]) {
      await expect(
        strict.complete(makeRequest(), { credential: FAKE_SECRET, baseUrl }),
      ).rejects.toMatchObject({ errorCode: "configuration_error" });
    }
    expect(fetchImpl).not.toHaveBeenCalled();

    // Escape hatch is ignored without an injected test transport.
    const noTransport = new OpenAiCompatibleAdapter({
      allowLocalTestBaseUrl: true,
    });
    await expect(
      noTransport.complete(makeRequest(), {
        credential: FAKE_SECRET,
        baseUrl: "http://localhost:8080/v1",
      }),
    ).rejects.toMatchObject({ errorCode: "configuration_error" });

    // Escape hatch is honored only with an injected test transport.
    const permissive = new OpenAiCompatibleAdapter({
      fetchImpl,
      allowLocalTestBaseUrl: true,
    });
    const response = await permissive.complete(makeRequest(), {
      credential: FAKE_SECRET,
      baseUrl: "http://localhost:8080/v1",
    });
    expect(response.content).toBe("ok");
  });

  it("surfaces a sanitized provider request id from error responses", async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: false,
      status: 500,
      headers: new Headers({ "x-request-id": "req_abc123" }),
      json: vi.fn(),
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
    expect((thrown as ProviderInvocationError).providerRequestId).toBe(
      "req_abc123",
    );
  });
});
