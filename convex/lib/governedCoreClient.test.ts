/**
 * FSTS AI Hub — Governed Compliance Core client tests.
 *
 * Cross-checks the self-contained Web Crypto signing implementation against an
 * independent Node `crypto` computation so the mirrored contract is proven
 * byte-for-byte identical to the Core / API Hub transport.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  GOVERNED_API_VERSION,
  buildGovernedEnvelope,
  canonicalize,
  computeRequestSignature,
  hashPayload,
  invokeGovernedCore,
  validateGovernedEnvelope,
  type CoreServiceEnvelope,
  type GovernedRequest,
} from "./governedCoreClient";

const SECRET = "test-only-placeholder-secret-0000000001";

function nodeSha256(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

function nodeHmac(key: string, message: string): string {
  return createHmac("sha256", key).update(message, "utf8").digest("hex");
}

function fixedEnvelopeFields() {
  return {
    apiVersion: GOVERNED_API_VERSION,
    tenantId: "fsts-internal",
    serviceIdentityId: "FSTS_AI_HUB",
    productId: "FSTS_AI_HUB",
    environment: "development",
    action: "evidence.record",
    resourceType: "evidenceRecord",
    resourceId: "EVID-TEST-1",
    timestamp: 1_800_000_000_000,
    nonce: "nonce-fixed-vector-0001",
    requestId: "req-fixed-vector-0001",
    correlationId: "corr-fixed-vector-0001",
    idempotencyKey: "idem-fixed-vector-0001",
    payloadHash: nodeSha256(canonicalize({ b: 1, a: 2 })),
  };
}

function okEnvelope(
  overrides: Partial<CoreServiceEnvelope> = {},
): CoreServiceEnvelope {
  return {
    ok: true,
    status: "OK",
    operation: "evidence.record",
    apiVersion: "v1",
    correlationId: "corr-fixed-vector-0001",
    requestId: "req-fixed-vector-0001",
    contractVersion: "1.0.0",
    auditRef: "api-req-fixed-vector-0001",
    replay: false,
    result: { evidenceId: "EVID-TEST-1" },
    error: null,
    retry: { retryable: false, code: null },
    ...overrides,
  };
}

describe("canonicalize", () => {
  it("sorts object keys recursively with no whitespace", () => {
    expect(canonicalize({ b: 1, a: { d: 4, c: 3 } })).toBe(
      '{"a":{"c":3,"d":4},"b":1}',
    );
  });
});

describe("hashPayload", () => {
  it("matches the Node SHA-256 of the canonical payload", async () => {
    const payload = { z: 1, a: { y: 2, x: 3 } };
    expect(await hashPayload(payload)).toBe(nodeSha256(canonicalize(payload)));
  });

  it("hashes null for an undefined payload", async () => {
    expect(await hashPayload(undefined)).toBe(nodeSha256("null"));
  });
});

describe("buildGovernedEnvelope", () => {
  it("produces a signature byte-for-byte identical to the Node HMAC", async () => {
    const fields = fixedEnvelopeFields();
    const expectedHash = nodeSha256(
      canonicalize({
        apiVersion: fields.apiVersion,
        tenantId: fields.tenantId,
        serviceIdentityId: fields.serviceIdentityId,
        productId: fields.productId,
        environment: fields.environment,
        action: fields.action,
        resourceType: fields.resourceType,
        resourceId: fields.resourceId,
        timestamp: fields.timestamp,
        nonce: fields.nonce,
        requestId: fields.requestId,
        correlationId: fields.correlationId,
        idempotencyKey: fields.idempotencyKey,
        payloadHash: fields.payloadHash,
      }),
    );
    const expectedSignature = nodeHmac(SECRET, expectedHash);

    const envelope = await buildGovernedEnvelope({
      ...fields,
      payload: { b: 1, a: 2 },
      secret: SECRET,
    });

    expect(envelope.payloadHash).toBe(fields.payloadHash);
    expect(envelope.signature).toBe(expectedSignature);
    expect(validateGovernedEnvelope(envelope).ok).toBe(true);
  });

  it("is deterministic for identical inputs", async () => {
    const fields = fixedEnvelopeFields();
    const a = await buildGovernedEnvelope({
      ...fields,
      payload: { a: 1 },
      secret: SECRET,
    });
    const b = await buildGovernedEnvelope({
      ...fields,
      payload: { a: 1 },
      secret: SECRET,
    });
    expect(a).toEqual(b);
  });

  it("changes the signature when the payload changes", async () => {
    const fields = fixedEnvelopeFields();
    const a = await buildGovernedEnvelope({
      ...fields,
      payload: { a: 1 },
      secret: SECRET,
    });
    const b = await buildGovernedEnvelope({
      ...fields,
      payload: { a: 2 },
      secret: SECRET,
    });
    expect(a.signature).not.toBe(b.signature);
  });
});

describe("computeRequestSignature", () => {
  it("matches the Node HMAC for a fixed envelope", async () => {
    const fields = fixedEnvelopeFields();
    const expectedHash = nodeSha256(
      canonicalize({
        apiVersion: fields.apiVersion,
        tenantId: fields.tenantId,
        serviceIdentityId: fields.serviceIdentityId,
        productId: fields.productId,
        environment: fields.environment,
        action: fields.action,
        resourceType: fields.resourceType,
        resourceId: fields.resourceId,
        timestamp: fields.timestamp,
        nonce: fields.nonce,
        requestId: fields.requestId,
        correlationId: fields.correlationId,
        idempotencyKey: fields.idempotencyKey,
        payloadHash: fields.payloadHash,
      }),
    );
    expect(await computeRequestSignature(fields, SECRET)).toBe(
      nodeHmac(SECRET, expectedHash),
    );
  });
});

describe("validateGovernedEnvelope", () => {
  it("rejects a missing field", () => {
    const { payloadHash: _drop, ...rest } = fixedEnvelopeFields();
    expect(validateGovernedEnvelope({ ...rest, signature: "x" }).ok).toBe(
      false,
    );
  });

  it("rejects a malformed nonce", () => {
    const fields = fixedEnvelopeFields();
    expect(
      validateGovernedEnvelope({ ...fields, nonce: "short", signature: "x" })
        .ok,
    ).toBe(false);
  });
});

function fakeFetch(
  handler: (
    url: string,
    init: RequestInit | undefined,
  ) => Response | Promise<Response>,
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) =>
    await handler(String(input), init)) as unknown as typeof fetch;
}

describe("invokeGovernedCore", () => {
  it("returns SUCCESS for a bounded OK business result", async () => {
    const envelope = (await buildGovernedEnvelope({
      ...fixedEnvelopeFields(),
      payload: { a: 1 },
      secret: SECRET,
    })) as GovernedRequest;
    const outcome = await invokeGovernedCore({
      baseUrl: "https://core.example",
      envelope,
      payload: { a: 1 },
      fetchImpl: fakeFetch(async (url) => {
        expect(url).toBe("https://core.example/api/mutation");
        return new Response(
          JSON.stringify({ status: "success", value: okEnvelope() }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }),
    });
    expect(outcome.ok).toBe(true);
    expect(outcome.status).toBe("SUCCESS");
    expect(outcome.envelope?.result).toEqual({ evidenceId: "EVID-TEST-1" });
  });

  it("treats a business FAIL inside a Convex success as DENIED, never success", async () => {
    const envelope = (await buildGovernedEnvelope({
      ...fixedEnvelopeFields(),
      payload: { a: 1 },
      secret: SECRET,
    })) as GovernedRequest;
    const outcome = await invokeGovernedCore({
      baseUrl: "https://core.example",
      envelope,
      payload: { a: 1 },
      fetchImpl: fakeFetch(
        async () =>
          new Response(
            JSON.stringify({
              status: "success",
              value: okEnvelope({
                ok: false,
                status: "FAIL",
                result: null,
                error: {
                  code: "SCOPE_DENIED",
                  message: "denied",
                  retryable: false,
                },
                retry: { retryable: false, code: "SCOPE_DENIED" },
              }),
            }),
            { status: 200 },
          ),
      ),
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.status).toBe("DENIED");
    expect(outcome.error?.code).toBe("SCOPE_DENIED");
  });

  it("fails closed on a non-2xx response", async () => {
    const envelope = (await buildGovernedEnvelope({
      ...fixedEnvelopeFields(),
      payload: { a: 1 },
      secret: SECRET,
    })) as GovernedRequest;
    const outcome = await invokeGovernedCore({
      baseUrl: "https://core.example",
      envelope,
      payload: { a: 1 },
      fetchImpl: fakeFetch(async () => new Response("nope", { status: 500 })),
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.status).toBe("ERROR");
    expect(outcome.error?.code).toBe("UNAVAILABLE");
  });

  it("fails closed on a malformed response", async () => {
    const envelope = (await buildGovernedEnvelope({
      ...fixedEnvelopeFields(),
      payload: { a: 1 },
      secret: SECRET,
    })) as GovernedRequest;
    const outcome = await invokeGovernedCore({
      baseUrl: "https://core.example",
      envelope,
      payload: { a: 1 },
      fetchImpl: fakeFetch(
        async () =>
          new Response(JSON.stringify({ status: "success" }), { status: 200 }),
      ),
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.error?.code).toBe("MALFORMED_RESPONSE");
  });

  it("fails closed when fetch throws", async () => {
    const envelope = (await buildGovernedEnvelope({
      ...fixedEnvelopeFields(),
      payload: { a: 1 },
      secret: SECRET,
    })) as GovernedRequest;
    const outcome = await invokeGovernedCore({
      baseUrl: "https://core.example",
      envelope,
      payload: { a: 1 },
      fetchImpl: fakeFetch(async () => {
        throw new Error("boom");
      }),
    });
    expect(outcome.ok).toBe(false);
    expect(outcome.error?.code).toBe("TRANSPORT_ERROR");
  });
});
