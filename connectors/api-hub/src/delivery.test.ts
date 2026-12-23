/**
 * FSTS AI Hub — API Hub envelope delivery tests.
 *
 * Proves the delivery boundary is fail-closed: outbound delivery is disabled by
 * default, envelopes are signed and validated, schema versions are enforced,
 * duplicate delivery is idempotent, conflicting duplicates are rejected,
 * non-2xx responses are handled, retries and the circuit breaker are bounded,
 * correlation propagates, and sensitive payloads are never echoed.
 *
 * Receipt trust tests prove that a receipt is only accepted as delivery
 * evidence after it is bound to the originating request (request id,
 * correlation id, body hash, subject type, trusted issuer) and its signature
 * verifies against an injected trusted key. Acceptance is distinguished from
 * completion: an accepted request is never reported as completed delivery.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import type {
  ApiHubServiceRequestEnvelope,
  ApiHubSignedReceipt,
} from "@fsts/contracts";
import { CircuitBreaker, type RetryPolicy } from "@fsts/resilience";
import {
  ApiHubDeliveryClient,
  ApiHubDeliveryError,
  buildServiceRequestEnvelope,
  canonicalReceiptString,
  canonicalRequestString,
  type ApiHubDeliveryRequest,
  type ApiHubEnvelopeTransport,
  type ApiHubRequestSigner,
  type ApiHubTrustedReceiptKey,
} from "./delivery.js";
import { ApiHubConnector } from "./index.js";

const CORRELATION_ID = "corr_12345678";
const IDEMPOTENCY_KEY = "idem_12345678";
const BODY_HASH = "b".repeat(64);
const RECEIPT_HASH = "c".repeat(64);
const SIGNATURE = "c2lnbmF0dXJlLWFwaS1odWItMTIzNDU2Nzg=";
const RECEIPT_SECRET = "test-receipt-key-secret";

function hmacReceipt(canonical: string): string {
  return createHmac("sha256", RECEIPT_SECRET)
    .update(canonical)
    .digest("base64");
}

const trustedReceiptKey: ApiHubTrustedReceiptKey = {
  keyId: "key_api_hub_1",
  algorithm: "HMAC-SHA256",
  verify: (canonical, value) => hmacReceipt(canonical) === value,
};

const signer: ApiHubRequestSigner = {
  sign: () => ({
    algorithm: "HMAC-SHA256" as const,
    keyId: "key_api_hub_1",
    value: SIGNATURE,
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

/**
 * Build a receipt that echoes the originating envelope and is signed over the
 * canonical receipt string with the test HMAC key.
 */
function receiptForEnvelope(
  envelope: ApiHubServiceRequestEnvelope,
  overrides: Record<string, unknown> = {},
): ApiHubSignedReceipt {
  const base = {
    schemaVersion: "1.0.0",
    receiptId: "rcpt_12345678",
    subjectId: envelope.requestId,
    subjectType: "SERVICE_REQUEST",
    status: "ACCEPTED",
    accepted: true,
    receivedBodyHash: envelope.bodyHash,
    receiptHash: RECEIPT_HASH,
    acceptedAt: "1767225600000",
    issuer: "fsts-api-hub",
    correlation: { correlationId: envelope.correlation.correlationId },
    ...overrides,
  };
  const placeholderSignature = {
    algorithm: "HMAC-SHA256",
    keyId: "key_api_hub_1",
    value: "placeholder-value-1234",
  };
  const value = hmacReceipt(
    canonicalReceiptString({
      ...base,
      signature: placeholderSignature,
    } as ApiHubSignedReceipt),
  );
  const signature = (overrides.signature as
    ApiHubSignedReceipt["signature"] | undefined) ?? {
    algorithm: "HMAC-SHA256",
    keyId: "key_api_hub_1",
    value,
  };
  return { ...base, signature } as ApiHubSignedReceipt;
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

type PostFn = (
  path: string,
  body: unknown,
  headers: Record<string, string>,
) => Promise<{ status: number; body: unknown }>;

function makeClient(
  transport: ApiHubEnvelopeTransport,
  extra: {
    outboundDeliveryEnabled?: boolean;
    signer?: ApiHubRequestSigner;
    timeoutMs?: number;
    retry?: RetryPolicy;
    breaker?: CircuitBreaker;
    getServiceToken?: () => Promise<string>;
    trustedReceiptKeys?: readonly ApiHubTrustedReceiptKey[];
    trustedReceiptIssuers?: readonly string[];
    acceptUnsignedAck?: boolean;
  } = {},
) {
  return new ApiHubDeliveryClient({
    baseUrl: "https://api-hub.internal",
    transport,
    getServiceToken: extra.getServiceToken ?? (async () => "service-token"),
    signer: extra.signer ?? signer,
    outboundDeliveryEnabled: extra.outboundDeliveryEnabled ?? true,
    trustedReceiptKeys: extra.trustedReceiptKeys ?? [trustedReceiptKey],
    ...(extra.trustedReceiptIssuers === undefined
      ? {}
      : { trustedReceiptIssuers: extra.trustedReceiptIssuers }),
    ...(extra.acceptUnsignedAck === undefined
      ? {}
      : { acceptUnsignedAck: extra.acceptUnsignedAck }),
    ...(extra.timeoutMs === undefined ? {} : { timeoutMs: extra.timeoutMs }),
    ...(extra.retry === undefined ? {} : { retry: extra.retry }),
    ...(extra.breaker === undefined ? {} : { breaker: extra.breaker }),
    now: () => new Date("2026-01-01T00:00:00.000Z"),
    nonce: () => "nonce_abcdefghijklmnopqrstuvwxyz",
    sleep: async () => undefined,
    random: () => 0,
  });
}

/** A transport that returns a valid, signed, request-bound receipt. */
function receiptTransport(
  overrides: Record<string, unknown> = {},
  status = 200,
): PostFn {
  return async (_path, body) =>
    ({
      status,
      body: receiptForEnvelope(body as ApiHubServiceRequestEnvelope, overrides),
    }) as { status: number; body: unknown };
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

describe("canonicalReceiptString", () => {
  it("is deterministic and excludes the signature member", () => {
    const envelope = {
      requestId: CORRELATION_ID,
      bodyHash: BODY_HASH,
      correlation: { correlationId: CORRELATION_ID },
    } as unknown as ApiHubServiceRequestEnvelope;
    const a = receiptForEnvelope(envelope);
    const b = receiptForEnvelope(envelope, {
      signature: {
        algorithm: "HMAC-SHA256",
        keyId: "key_api_hub_1",
        value: "another-value-1234567890",
      },
    });
    expect(canonicalReceiptString(a)).toBe(canonicalReceiptString(b));
    expect(canonicalReceiptString(a)).not.toContain("signature");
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
    const post = vi.fn(receiptTransport());
    const client = makeClient({ post }, { outboundDeliveryEnabled: false });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "outbound_disabled",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("refuses delivery when no signer is configured", async () => {
    const post = vi.fn(receiptTransport());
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

  it("delivers a signed envelope and returns a verified, bound receipt", async () => {
    const post = vi.fn(receiptTransport());
    const client = makeClient({ post });
    const result = await client.deliver(deliveryRequest());

    // Acceptance is not completion.
    expect(result.accepted).toBe(true);
    expect(result.completed).toBe(false);
    expect(result.deliveryState).toBe("accepted");
    expect(result.receiptVerified).toBe(true);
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
    const post = vi.fn(receiptTransport());
    const client = makeClient({ post });
    await client.deliver(deliveryRequest({ correlationId: "corr_abcdefgh" }));
    const [, body, headers] = post.mock.calls[0]!;
    expect((body as Record<string, unknown>).correlation).toEqual({
      correlationId: "corr_abcdefgh",
    });
    expect(headers["x-correlation-id"]).toBe("corr_abcdefgh");
  });

  it("treats a DUPLICATE receipt as an idempotent acceptance", async () => {
    const post = vi.fn(
      receiptTransport({ status: "DUPLICATE", accepted: true }),
    );
    const client = makeClient({ post });
    const result = await client.deliver(deliveryRequest());
    expect(result.accepted).toBe(true);
    expect(result.completed).toBe(false);
    expect(result.duplicate).toBe(true);
    expect(result.receiptVerified).toBe(true);
  });

  it("rejects a conflicting duplicate", async () => {
    const post = vi.fn(
      receiptTransport({
        status: "REJECTED",
        accepted: false,
        reasonCode: "IDEMPOTENCY_CONFLICT",
      }),
    );
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "idempotency_conflict",
    });
  });

  it("rejects an unsupported receipt schema version", async () => {
    const post = vi.fn(receiptTransport({ schemaVersion: "2.0.0" }));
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
          setTimeout(() => resolve({ status: 200, body: {} }), 100),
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
    const post = vi.fn(receiptTransport());
    const client = makeClient({ post }, { getServiceToken: async () => "   " });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "missing_service_token",
    });
    expect(post).not.toHaveBeenCalled();
  });

  it("fails closed on an invalid delivery request", async () => {
    const post = vi.fn(receiptTransport());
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
    const post = vi.fn(receiptTransport());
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

describe("ApiHubDeliveryClient — receipt trust and request binding", () => {
  it("rejects a receipt when no trusted key is configured (fail closed)", async () => {
    const post = vi.fn(receiptTransport());
    const client = makeClient({ post }, { trustedReceiptKeys: [] });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "untrusted_receipt_key",
    });
  });

  it("rejects a receipt signed by an untrusted key id", async () => {
    const post = vi.fn(
      receiptTransport({
        signature: {
          algorithm: "HMAC-SHA256",
          keyId: "key_other_9",
          value: SIGNATURE,
        },
      }),
    );
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "untrusted_receipt_key",
    });
  });

  it("rejects a receipt whose signature fails verification", async () => {
    const post = vi.fn(
      receiptTransport({
        signature: {
          algorithm: "HMAC-SHA256",
          keyId: "key_api_hub_1",
          value: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=",
        },
      }),
    );
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "invalid_receipt_signature",
    });
  });

  it("rejects a receipt whose signature algorithm mismatches the trusted key", async () => {
    const post = vi.fn(
      receiptTransport({
        signature: {
          algorithm: "ED25519",
          keyId: "key_api_hub_1",
          value: SIGNATURE,
        },
      }),
    );
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "invalid_receipt_signature",
    });
  });

  it("rejects a receipt from an untrusted issuer", async () => {
    const post = vi.fn(receiptTransport({ issuer: "rogue-api-hub" }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "untrusted_receipt_issuer",
    });
  });

  it("rejects a receipt whose subject id does not match the originating request", async () => {
    const post = vi.fn(receiptTransport({ subjectId: "corr_other000" }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "receipt_binding_mismatch",
    });
  });

  it("rejects a receipt whose subject type is not SERVICE_REQUEST", async () => {
    const post = vi.fn(receiptTransport({ subjectType: "EVENT" }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "receipt_binding_mismatch",
    });
  });

  it("rejects a receipt whose correlation id does not match the request", async () => {
    const post = vi.fn(
      receiptTransport({ correlation: { correlationId: "corr_other000" } }),
    );
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "receipt_binding_mismatch",
    });
  });

  it("rejects a receipt whose body hash does not match the originating request", async () => {
    const post = vi.fn(receiptTransport({ receivedBodyHash: "d".repeat(64) }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "receipt_binding_mismatch",
    });
  });

  it("rejects an unsigned acceptance ack by default", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: { accepted: true, requestId: CORRELATION_ID },
    }));
    const client = makeClient({ post });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "receipt_missing",
    });
  });

  it("accepts an unsigned ack only when explicitly enabled and bound to the request", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: { accepted: true, requestId: CORRELATION_ID },
    }));
    const client = makeClient({ post }, { acceptUnsignedAck: true });
    const result = await client.deliver(deliveryRequest());
    expect(result.accepted).toBe(true);
    expect(result.completed).toBe(false);
    expect(result.receiptVerified).toBe(false);
    expect(result.ack?.requestId).toBe(CORRELATION_ID);
  });

  it("rejects an unsigned ack whose request id does not match", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: { accepted: true, requestId: "corr_other000" },
    }));
    const client = makeClient({ post }, { acceptUnsignedAck: true });
    await expect(client.deliver(deliveryRequest())).rejects.toMatchObject({
      code: "receipt_binding_mismatch",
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
