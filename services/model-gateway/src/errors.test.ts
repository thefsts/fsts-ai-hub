import { describe, expect, it } from "vitest";
import {
  ProviderInvocationError,
  classifyProviderError,
  createNormalizedError,
  extractErrorCode,
  extractErrorName,
  extractRetryAfterMs,
  extractStatusCode,
  isRetryableCode,
} from "./errors.js";

describe("classifyProviderError", () => {
  it("maps HTTP status codes to normalized codes and retryability", () => {
    expect(classifyProviderError({ statusCode: 400 }).code).toBe(
      "invalid_request",
    );
    expect(classifyProviderError({ statusCode: 401 }).code).toBe(
      "authentication_failed",
    );
    expect(classifyProviderError({ statusCode: 403 }).code).toBe(
      "permission_denied",
    );
    expect(classifyProviderError({ statusCode: 404 }).code).toBe(
      "model_not_found",
    );
    expect(classifyProviderError({ statusCode: 408 }).code).toBe("timeout");
    expect(classifyProviderError({ statusCode: 429 }).code).toBe(
      "rate_limited",
    );
    expect(classifyProviderError({ statusCode: 429 }).retryable).toBe(true);
    expect(classifyProviderError({ statusCode: 451 }).code).toBe(
      "content_filtered",
    );
    expect(classifyProviderError({ statusCode: 503 }).code).toBe("overloaded");
    expect(classifyProviderError({ statusCode: 529 }).code).toBe("overloaded");
    expect(classifyProviderError({ statusCode: 500 }).code).toBe(
      "provider_error",
    );
    expect(classifyProviderError({ statusCode: 501 }).retryable).toBe(false);
    expect(classifyProviderError({ statusCode: 400 }).retryable).toBe(false);
  });

  it("classifies abort, timeout, and network errors by name", () => {
    expect(classifyProviderError({ errorName: "AbortError" }).code).toBe(
      "timeout",
    );
    expect(classifyProviderError({ errorName: "TimeoutError" }).code).toBe(
      "timeout",
    );
    expect(classifyProviderError({ errorName: "TypeError" }).code).toBe(
      "network_error",
    );
    expect(classifyProviderError({ errorName: "NetworkError" }).code).toBe(
      "network_error",
    );
    expect(classifyProviderError({}).code).toBe("unknown");
  });

  it("honors an explicit error code and retry-after hint", () => {
    const classified = classifyProviderError({
      errorCode: "overloaded",
      statusCode: 503,
      retryAfterMs: 1500,
    });
    expect(classified.code).toBe("overloaded");
    expect(classified.retryAfterMs).toBe(1500);
    expect(classified.httpStatus).toBe(503);
  });
});

describe("normalized errors", () => {
  it("uses fixed safe messages and never interpolates provider text", () => {
    const error = createNormalizedError("provider_error", {
      providerId: "provider-a",
      modelId: "model-a",
      retryable: true,
    });
    expect(error.message).toBe("provider returned an error");
    expect(error.providerId).toBe("provider-a");
    expect(error.modelId).toBe("model-a");
    expect(error.retryable).toBe(true);
  });

  it("reports retryability per code", () => {
    expect(isRetryableCode("rate_limited")).toBe(true);
    expect(isRetryableCode("timeout")).toBe(true);
    expect(isRetryableCode("invalid_request")).toBe(false);
    expect(isRetryableCode("cancelled")).toBe(false);
  });
});

describe("ProviderInvocationError extractors", () => {
  it("extracts structural fields without exposing the message", () => {
    const error = new ProviderInvocationError("sensitive upstream text", {
      statusCode: 429,
      retryAfterMs: 250,
      errorCode: "rate_limited",
    });
    expect(extractStatusCode(error)).toBe(429);
    expect(extractRetryAfterMs(error)).toBe(250);
    expect(extractErrorCode(error)).toBe("rate_limited");
    expect(extractErrorName(error)).toBe("ProviderInvocationError");
  });

  it("returns undefined for non-matching values", () => {
    expect(extractStatusCode(new Error("x"))).toBeUndefined();
    expect(extractErrorCode(new Error("x"))).toBeUndefined();
    expect(extractRetryAfterMs(new Error("x"))).toBeUndefined();
    expect(extractErrorName(undefined)).toBeUndefined();
  });
});
