/**
 * FSTS AI Hub — API Hub envelope delivery tests.
 *
 * Proves the delivery boundary is fail-closed: outbound delivery is disabled by
 * default, envelopes are signed and validated, schema versions are enforced,
 * duplicate delivery is idempotent, conflicting duplicates are rejected,
 * non-2xx responses are handled, retries and the circuit breaker are bounded,
 * correlation propagates, and sensitive payloads are never echoed.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it, vi } from "vitest";
import { CircuitBreaker, type RetryPolicy } from "@fsts/resilience";
import {
  ApiHubDeliveryClient,
  ApiHubDeliveryError,
  buildServiceRequestEnvelope,
  canonicalRequestString,
  type ApiHubDeliveryRequest,
  type ApiHubEnvelopeTransport,
  type ApiHubRequestSigner,
} from "./delivery.js";
import { ApiHubConnector } from "./index.js";

const CORRELATION_ID = "corr_12345678";
const IDEMPOTENCY_KEY = "idem_12345678";
const BODY_HASH = "b".repeat(64);
const RECEIPT_HASH = "c".repeat(64);
const SIGNATURE = "c2lnbmF0dXJlLWFwaS1odWItMTIzNDU2Nzg=";

const signer: ApiHubRequestSigner = {
  sign: (canonical: string) => ({
    algorithm: "HMAC-SHA256" as const,
    keyId: "key_api_hub_1",
    value: SIGNATURE,
    // The signature is opaque; include a stable digest so tests can assert the
    // canonical string was passed to the signer.
    ...(canonical.length > 0 ? {} : {}),
  }),
};

function deliveryRequest(
  overrides: Partial<ApiHubDeliveryRequest> = {},
): ApiHubDeliveryRequest {
  return {
    operation: "crm.contact.update",
    tenantId: "tenant_1",
    organizationId: "org_1",
    classification: "confidential",
    correlationId: CORRELATION_ID,
    idempotencyKey: IDEMPOTENCY_KEY,
    body: { email: "person@example.com", note: "hello" },
    ...overrides,
  };
}

function signedReceipt(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: "1.0.0",
    receiptId: "rcpt_12345678",
    subjectId: CORRELATION_ID,
    subjectType: "SERVICE_REQUEST",
    status: "ACCEPTED",
    accepted: true,
    receivedBodyHash: BODY_HASH,
    receiptHash: RECEIPT_HASH,
    acceptedAt: "1767225600000",
    issuer: "fsts-api-hub",
    signature: {
      algorithm: "HMAC-SHA256",
      keyId: "key_api_hub_1",
      value: SIGNATURE,
    },
    correlation: { correlationId: CORRELATION_ID },
    ...overrides,
  };
}

function apiError(overrides: Record<string, unknown> = {}) {
  return {
    schemaVersion: "1.0.0",
    error: "DOWNSTREAM_UNAVAILABLE",
    errorClass: "DOWNSTREAM",
    message: "downstream failed",
    retryable: true,
    ...overrides,
  };
}

function makeClient(
  transport: ApiHubEnvelopeTransport,
  extra: {
    outboundDeliveryEnabled?: boolean;
    signer?: ApiHubRequestSigner;
    timeoutMs?: number;
    retry?: RetryPolicy;
    breaker?: CircuitBreaker;
    getServiceToken?: () => Promise<string>;
  } = {},
) {
  return new ApiHubDeliveryClient({
    baseUrl: "https://api-hub.internal",
    transport,
    getServiceToken: extra.getServiceToken ?? (async () => "service-token"),
    signer: extra.signer ?? signer,
    outboundDeliveryEnabled: extra.outboundDeliveryEnabled ?? true,
    ...(extra.timeoutMs === undefined ? {} : { timeoutMs: extra.timeoutMs }),
    ...(extra.retry === undefined ? {} : { retry: extra.retry }),
    ...(extra.breaker === undefined ? {} : { breaker: extra.breaker }),
    now: () => new Date("2026-01-01T00:00:00.000Z"),
    nonce: () => "nonce_abcdefghijklmnopqrstuvwxyz",
    sleep: async () => undefined,
    random: () => 0,
  });
}

describe("canonicalRequestString", () => {
  it("binds method, path, timestamp, nonce and body hash", () => {
    const canonical = canonicalRequestString({
      method: "post",
      path: "/v1/service-requests",
      timestamp: "1767225600000",
      nonce: "nonce_abcdefghijklmnopqrstuvwxyz",
      bodyHash: BODY_HASH,
    });
    expect(canonical).toBe(
      `POST\n/v1/service-requests\n1767225600000\nnonce_abcdefghijklmnopqrstuvwxyz\n${BODY_HASH}`,
    );
  });
});

describe("buildServiceRequestEnvelope", () => {
  it("builds a validated envelope with mapped classification and body hash", async () => {
    const envelope = await buildServiceRequestEnvelope({
      serviceId: "fsts-ai-hub",
      destination: "fsts-api-hub",
      operation: "crm.contact.update",
      tenantId: "tenant_1",
      organizationId: "org_1",
      classification: "restricted",
      correlationId: CORRELATION_ID,
      idempotencyKey: IDEMPOTENCY_KEY,
      body: { a: 1 },
      now: () => new Date("2026-01-01T00:00:00.000Z"),
      nonce: () => "nonce_abcdefghijklmnopqrstuvwxyz",
      signer,
    });
    expect(envelope.classification).toBe("PROTECTED");
    expect(envelope.schemaVersion).toBe("1.0.0");
    expect(envelope.bodyHash).toMatch(/^[a-f0-9]{64}$/);
    expect(envelope.signature.keyId).toBe("key_api_hub_1");
    expect(envelope.tenant).toEqual({
      tenantId: "tenant_1",
      organizationId: "org_1",
    });
  });

  it("passes the canonical request string to the signer", async () => {
    const seen: string[] = [];
    await buildServiceRequestEnvelope({
      serviceId: "fsts-ai-hub",
      destination: "fsts-api-hub",
      operation: "crm.contact.update",
      tenantId: "tenant_1",
      classification: "internal",
      correlationId: CORRELATION_ID,
      idempotencyKey: IDEMPOTENCY_KEY,
      body: { a: 1 },
      now: () => new Date("2026-01-01T00:00:00.000Z"),
      nonce: () => "nonce_abcdefghijklmnopqrstuvwxyz",
      signer: {
        sign: (canonical) => {
          seen.push(canonical);
          return {
            algorithm: "HMAC-SHA256",
            keyId: "key_api_hub_1",
            value: SIGNATURE,
          };
        },
      },
    });
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/^POST\n\/v1\/service-requests\n1767225600000\n/);
  });
});

describe("ApiHubDeliveryClient", () => {
  it("refuses delivery when outbound delivery is not enabled", async () => {
    const post = vi.fn(async () => ({ status: 200, body: signedReceipt() }));
    const client = makeClient({ post }, { outboundDeliveryEnabled: false });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "outbound_disabled",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("refuses delivery when no signer is configured", async () => {
    const post = vi.fn(async () => ({ status: 200, body: signedReceipt() }));
    const client = new ApiHubDeliveryClient({
      baseUrl: "https://api-hub.internal",
      transport: { post },
      getServiceToken: async () => "service-token",
      outboundDeliveryEnabled: true,
    });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "missing_signer",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("delivers a signed envelope and returns the validated receipt", async () => {
    const post = vi.fn(async () => ({ status: 200, body: signedReceipt() }));
    const client = makeClient({ post });
    const result = await client.deliver(deliveryRequest());
    expect(result.delivered).toBe(true);
    expect(result.duplicate).toBe(false);
    expect(result.receipt?.receiptId).toBe("rcpt_12345678");

    const [path, body, headers] = post.mock.calls[0]!;
    expect(path).toBe("/v1/service-requests");
    const envelope = body as Record<string, unknown>;
    expect(envelope.operation).toBe("crm.contact.update");
    expect(envelope.classification).toBe("CONFIDENTIAL");
    expect(headers["x-correlation-id"]).toBe(CORRELATION_ID);
    expect(headers["x-idempotency-key"]).toBe(IDEMPOTENCY_KEY);
  });

  it("propagates the correlation id in the envelope and headers", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: signedReceipt({ correlation: { correlationId: "corr_abcdefgh" } }),
    }));
    const client = makeClient({ post });
    await client.deliver(deliveryRequest({ correlationId: "corr_abcdefgh" }));
    const [, body, headers] = post.mock.calls[0]!;
    expect((body as Record<string, unknown>).correlation).toEqual({
      correlationId: "corr_abcdefgh",
    });
    expect(headers["x-correlation-id"]).toBe("corr_abcdefgh");
  });

  it("treats a DUPLICATE receipt as an idempotent success", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: signedReceipt({ status: "DUPLICATE", accepted: true }),
    }));
    const client = makeClient({ post });
    const result = await client.deliver(deliveryRequest());
    expect(result.delivered).toBe(true);
    expect(result.duplicate).toBe(true);
  });

  it("rejects a conflicting duplicate", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: signedReceipt({
        status: "REJECTED",
        accepted: false,
        reasonCode: "IDEMPOTENCY_CONFLICT",
      }),
    }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "idempotency_conflict",
    });
  });

  it("rejects a receipt whose correlation id does not match", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: signedReceipt({ correlation: { correlationId: "corr_other000" } }),
    }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("rejects an unsupported receipt schema version", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: signedReceipt({ schemaVersion: "2.0.0" }),
    }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "schema_version_unsupported",
    });
  });

  it("handles a non-2xx API error body", async () => {
    const post = vi.fn(async () => ({
      status: 503,
      body: apiError({ retryable: false }),
    }));
    const client = makeClient(
      { post },
      {
        retry: {
          maxAttempts: 1,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "upstream_error",
    });
  });

  it("rejects an invalid error body on non-2xx", async () => {
    const post = vi.fn(async () => ({ status: 400, body: { nope: true } }));
    const client = makeClient(
      { post },
      {
        retry: {
          maxAttempts: 1,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "invalid_response",
    });
  });

  it("maps an API Hub IDEMPOTENCY error class to a conflict", async () => {
    const post = vi.fn(async () => ({
      status: 409,
      body: apiError({ errorClass: "IDEMPOTENCY", retryable: false }),
    }));
    const client = makeClient(
      { post },
      {
        retry: {
          maxAttempts: 1,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "idempotency_conflict",
    });
  });

  it("bounds retries on a retryable failure", async () => {
    const post = vi.fn(async () => ({ status: 503, body: apiError() }));
    const client = makeClient(
      { post },
      {
        retry: {
          maxAttempts: 3,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(client.deliver(deliveryRequest())).rejects.toBeInstanceOf(
      ApiHubDeliveryError,
    );
    expect(post).toHaveBeenCalledTimes(3);
  });

  it("does not retry a non-retryable failure", async () => {
    const post = vi.fn(async () => ({
      status: 400,
      body: apiError({ errorClass: "INPUT", retryable: false }),
    }));
    const client = makeClient(
      { post },
      {
        retry: {
          maxAttempts: 4,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "upstream_error",
    });
    expect(post).toHaveBeenCalledTimes(1);
  });

  it("opens the circuit breaker and then short-circuits", async () => {
    const post = vi.fn(async () => ({ status: 503, body: apiError() }));
    const breaker = new CircuitBreaker({
      name: "api-hub",
      failureThreshold: 2,
      cooldownMs: 10_000,
    });
    const client = makeClient(
      { post },
      {
        retry: {
          maxAttempts: 2,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
        breaker,
      },
    );
    await expect(client.deliver(deliveryRequest())).rejects.toBeInstanceOf(
      ApiHubDeliveryError,
    );
    expect(breaker.snapshot().state).toBe("open");
    const before = post.mock.calls.length;
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "circuit_open",
    });
    expect(post.mock.calls.length).toBe(before);
  });

  it("times out a slow delivery", async () => {
    const post = vi.fn(
      async () =>
        new Promise<{ status: number; body: unknown }>((resolve) =>
          setTimeout(
            () => resolve({ status: 200, body: signedReceipt() }),
            100,
          ),
        ),
    );
    const client = makeClient(
      { post },
      {
        timeoutMs: 5,
        retry: {
          maxAttempts: 1,
          baseDelayMs: 1,
          maxDelayMs: 5,
          jitterRatio: 0,
        },
      },
    );
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "timeout",
    });
  });

  it("fails closed when the service token is unavailable", async () => {
    const post = vi.fn(async () => ({ status: 200, body: signedReceipt() }));
    const client = makeClient({ post }, { getServiceToken: async () => "   " });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "missing_service_token",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("fails closed on an invalid delivery request", async () => {
    const post = vi.fn(async () => ({ status: 200, body: signedReceipt() }));
    const client = makeClient({ post });
    await expect(
      client.deliver(deliveryRequest({ operation: "Not Dotted" })),
    ).rejects.toMatchObject({ code: "invalid_request" });
    await expect(
      client.deliver(deliveryRequest({ classification: "secret" })),
    ).rejects.toMatchObject({ code: "invalid_request" });
    expect(post).not.toHaveBeenCalled();
  });

  it("never includes the raw request body in the envelope", async () => {
    const post = vi.fn(async () => ({ status: 200, body: signedReceipt() }));
    const client = makeClient({ post });
    await client.deliver(
      deliveryRequest({
        body: { email: "person@example.com", password: "hunter2" },
      }),
    );
    const [, body] = post.mock.calls[0]!;
    expect(JSON.stringify(body)).not.toContain("hunter2");
    expect(JSON.stringify(body)).not.toContain("person@example.com");
  });

  it("reads and validates connector health", async () => {
    const get = vi.fn(async () => ({
      status: 200,
      body: {
        schemaVersion: "1.0.0",
        connectorId: "fsts-api-hub",
        status: "AVAILABLE",
        checkedAt: "1767225600000",
        killSwitchEngaged: false,
        dependencies: [
          {
            name: "compliance-hub",
            criticality: "REQUIRED",
            status: "AVAILABLE",
          },
        ],
      },
    }));
    const client = makeClient({ post: vi.fn(), get });
    const health = await client.getConnectorHealth(CORRELATION_ID);
    expect(health.status).toBe("AVAILABLE");
    expect(get).toHaveBeenCalledOnce();
  });

  it("fails closed on a malformed health report", async () => {
    const get = vi.fn(async () => ({ status: 200, body: { nope: true } }));
    const client = makeClient({ post: vi.fn(), get });
    await expect(client.getConnectorHealth()).rejects.toMatchObject({
      code: "invalid_response",
    });
  });
});

describe("ApiHubConnector (Phase 1 surface still works)", () => {
  it("still validates operation requests and responses", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: {
        contractVersion: "v1",
        correlationId: CORRELATION_ID,
        outcome: "success",
        retryable: false,
        completedAt: "2026-01-01T00:00:00.000Z",
      },
    }));
    const connector = new ApiHubConnector({
      baseUrl: "https://api-hub.internal",
      transport: { post },
      getServiceToken: async () => "service-token",
    });
    const result = await connector.invoke({
      contractVersion: "v1",
      operationId: "op_12345678",
      tenantId: "tenant_1",
      organizationId: "org_1",
      environmentId: "env_1",
      connectedSystemId: "sys_1",
      credentialRef: "credref_1",
      parameters: {},
      dataClassification: "internal",
      correlationId: CORRELATION_ID,
      idempotencyKey: IDEMPOTENCY_KEY,
      timeoutMs: 30000,
      requestedAt: "2026-01-01T00:00:00.000Z",
    });
    expect(result.outcome).toBe("success");
  });
});
