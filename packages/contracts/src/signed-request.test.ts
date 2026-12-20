/**
 * FSTS AI Hub — Signed request contract tests (fixed vectors).
 *
 * These vectors are duplicated verbatim in `convex/signed-request.test.ts`.
 * The Convex runtime cannot import this package, so the canonicalization
 * algorithm is mirrored in `convex/lib/canonical.ts`. Both implementations
 * must produce byte-for-byte identical output for the same input; if either
 * drifts, one of the two test suites fails.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { canonicalJson } from "./canonical.js";
import {
  ExecutionAuthorizePayloadSchema,
  IngressAuthorizationReceiptSchema,
  IngressErrorCodeSchema,
  SIGNED_REQUEST_CONTRACT_VERSION,
  SignedRequestEnvelopeSchema,
  canonicalizeSignedRequestEnvelope,
} from "./signed-request.js";

const PAYLOAD = {
  aiIdentityKey: "ai_support",
  agentVersion: "1.0.0",
  workflowKey: "wf_intake",
  dataClassification: "internal",
  maximumCostMicros: 250000,
  currency: "USD",
  requestedAt: 1700000000000,
};

const BODY_DIGEST =
  "406d46aeb1fec385299ab93dce9faf10dccf721ca98314c3493f6788ea6f76a7";

const ENVELOPE = {
  contractVersion: "1.0",
  keyId: "svc_fsts_core_0001",
  algorithm: "ecdsa-p256-sha256",
  method: "post",
  path: "/v1/executions/authorize",
  timestamp: 1700000000000,
  nonce: "nonce_0123456789abcdef",
  bodyDigest: BODY_DIGEST,
  correlationId: "corr_0123456789abcdef",
  idempotencyKey: "idem_0123456789abcdef",
  organization: "org_fsts",
  tenant: "tenant_fsts",
  connectedSystem: "sys_fsts_core",
  environment: "production",
  requestedCapability: "execution:authorize",
};

const EXPECTED_CANONICAL_JSON =
  '{"agentVersion":"1.0.0","aiIdentityKey":"ai_support","currency":"USD","dataClassification":"internal","maximumCostMicros":250000,"requestedAt":1700000000000,"workflowKey":"wf_intake"}';

const EXPECTED_CANONICAL_SIGNED_STRING =
  "fsts-ai-hub-signed-request-v1\n" +
  "1.0\n" +
  "svc_fsts_core_0001\n" +
  "ecdsa-p256-sha256\n" +
  "POST\n" +
  "/v1/executions/authorize\n" +
  "1700000000000\n" +
  "nonce_0123456789abcdef\n" +
  BODY_DIGEST +
  "\n" +
  "corr_0123456789abcdef\n" +
  "idem_0123456789abcdef\n" +
  "org_fsts\n" +
  "tenant_fsts\n" +
  "sys_fsts_core\n" +
  "production\n" +
  "execution:authorize";

describe("canonical JSON (fixed vector)", () => {
  it("sorts keys, drops undefined, and emits no whitespace", () => {
    expect(canonicalJson(PAYLOAD)).toBe(EXPECTED_CANONICAL_JSON);
  });

  it("is independent of insertion order", () => {
    const reordered = Object.fromEntries(
      Object.entries(PAYLOAD).reverse(),
    ) as Record<string, unknown>;
    expect(canonicalJson(reordered)).toBe(EXPECTED_CANONICAL_JSON);
  });

  it("drops undefined members but keeps null", () => {
    expect(canonicalJson({ b: undefined, a: null })).toBe('{"a":null}');
  });

  it("rejects non-finite numbers", () => {
    expect(() => canonicalJson({ n: Number.NaN })).toThrow();
    expect(() => canonicalJson({ n: Number.POSITIVE_INFINITY })).toThrow();
  });
});

describe("canonical signed request string (fixed vector)", () => {
  it("matches the fixed vector exactly", () => {
    expect(canonicalizeSignedRequestEnvelope(ENVELOPE)).toBe(
      EXPECTED_CANONICAL_SIGNED_STRING,
    );
  });

  it("normalizes method case and digest case", () => {
    expect(
      canonicalizeSignedRequestEnvelope({
        ...ENVELOPE,
        method: "POST",
        bodyDigest: BODY_DIGEST.toUpperCase(),
      }),
    ).toBe(EXPECTED_CANONICAL_SIGNED_STRING);
  });

  it("changes when any signed field changes", () => {
    const base = canonicalizeSignedRequestEnvelope(ENVELOPE);
    const mutations: Partial<typeof ENVELOPE>[] = [
      { keyId: "svc_fsts_core_0002" },
      { nonce: "nonce_0123456789abcdeX" },
      { timestamp: 1700000000001 },
      { organization: "org_other" },
      { tenant: "tenant_other" },
      { connectedSystem: "sys_other" },
      { environment: "staging" },
      { requestedCapability: "execution:other" },
      { correlationId: "corr_0123456789abcdeX" },
      { idempotencyKey: "idem_0123456789abcdeX" },
      { path: "/v1/executions/other" },
    ];
    for (const mutation of mutations) {
      expect(
        canonicalizeSignedRequestEnvelope({ ...ENVELOPE, ...mutation }),
      ).not.toBe(base);
    }
  });
});

describe("signed request envelope schema", () => {
  const validEnvelope = {
    ...ENVELOPE,
    payload: PAYLOAD,
    signature: "a".repeat(128),
  };

  it("accepts a well-formed envelope", () => {
    const parsed = SignedRequestEnvelopeSchema.parse(validEnvelope);
    expect(parsed.contractVersion).toBe(SIGNED_REQUEST_CONTRACT_VERSION);
  });

  it("rejects unknown members (strict)", () => {
    expect(
      SignedRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        unexpected: true,
      }).success,
    ).toBe(false);
  });

  it("rejects an unsupported algorithm", () => {
    expect(
      SignedRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        algorithm: "rsa-sha256",
      }).success,
    ).toBe(false);
  });

  it("rejects a malformed body digest and signature", () => {
    expect(
      SignedRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        bodyDigest: "not-a-digest",
      }).success,
    ).toBe(false);
    expect(
      SignedRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        signature: "a".repeat(64),
      }).success,
    ).toBe(false);
  });

  it("rejects a wrong contract version", () => {
    expect(
      SignedRequestEnvelopeSchema.safeParse({
        ...validEnvelope,
        contractVersion: "2.0",
      }).success,
    ).toBe(false);
  });
});

describe("execution authorize payload schema", () => {
  it("accepts the fixed payload and upper-cases the currency", () => {
    const parsed = ExecutionAuthorizePayloadSchema.parse({
      ...PAYLOAD,
      currency: "usd",
    });
    expect(parsed.currency).toBe("USD");
  });

  it("rejects a negative cost", () => {
    expect(
      ExecutionAuthorizePayloadSchema.safeParse({
        ...PAYLOAD,
        maximumCostMicros: -1,
      }).success,
    ).toBe(false);
  });
});

describe("ingress error codes and receipt", () => {
  it("includes every normalized error code", () => {
    for (const code of [
      "authorized",
      "invalid_request",
      "unsupported_algorithm",
      "authentication_failed",
      "request_expired",
      "request_not_yet_valid",
      "replay_detected",
      "idempotency_conflict",
      "authorization_denied",
      "rate_limited",
      "emergency_stop",
      "payload_too_large",
      "unsupported_media_type",
      "internal_error",
    ]) {
      expect(IngressErrorCodeSchema.safeParse(code).success).toBe(true);
    }
  });

  it("validates a redacted receipt", () => {
    const receipt = {
      contractVersion: "1.0",
      decision: "allow",
      reasonCode: "authorized",
      policyVersion: "ingress-v1",
      correlationId: "corr_0123456789abcdef",
      idempotencyKey: "idem_0123456789abcdef",
      organizationKey: "org_fsts",
      tenantKey: "tenant_fsts",
      connectedSystemKey: "sys_fsts_core",
      environment: "production",
      requestedCapability: "execution:authorize",
      authorizedScopes: ["execution:authorize"],
      issuedAt: 1700000000000,
      expiresAt: 1700000060000,
    };
    expect(IngressAuthorizationReceiptSchema.parse(receipt).decision).toBe(
      "allow",
    );
  });
});
