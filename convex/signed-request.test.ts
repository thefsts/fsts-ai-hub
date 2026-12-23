/**
 * FSTS AI Hub — Signed request canonicalization, envelope, and signature tests.
 *
 * The fixed vectors here are duplicated verbatim in
 * `packages/contracts/src/signed-request.test.ts`. The Convex runtime cannot
 * import the workspace contract package, so the algorithm is mirrored in
 * `convex/lib/canonical.ts`. Both implementations must produce byte-for-byte
 * identical output; if either drifts, one of the two suites fails.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  base64UrlToBytes,
  bytesToBase64Url,
  canonicalDigest,
  canonicalJson,
  canonicalizeSignedRequestEnvelope,
  constantTimeEqual,
  fromHex,
  sha256Hex,
  toHex,
} from "./lib/canonical";
import { validateEnvelope } from "./lib/envelope";
import { verifyEcdsaP256Signature } from "./lib/signing";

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

const EXPECTED_CANONICAL_SIGNED_SHA256 =
  "ad20f1f3f772a3fe15e095d464375e60955fd4dfe0de5f2ac1faca10862b83d0";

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

  it("preserves array order", () => {
    expect(canonicalJson({ list: [3, 1, 2] })).toBe('{"list":[3,1,2]}');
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
      { contractVersion: "2.0" },
      { keyId: "svc_fsts_core_0002" },
      { algorithm: "ecdsa-p256-sha256-v2" },
      { method: "PUT" },
      { path: "/v1/executions/other" },
      { timestamp: 1700000000001 },
      { nonce: "nonce_0123456789abcdeX" },
      { bodyDigest: "0".repeat(64) },
      { correlationId: "corr_0123456789abcdeX" },
      { idempotencyKey: "idem_0123456789abcdeX" },
      { organization: "org_other" },
      { tenant: "tenant_other" },
      { connectedSystem: "sys_other" },
      { environment: "staging" },
      { requestedCapability: "execution:other" },
    ];
    for (const mutation of mutations) {
      expect(
        canonicalizeSignedRequestEnvelope({ ...ENVELOPE, ...mutation }),
      ).not.toBe(base);
    }
  });
});

describe("SHA-256 digests (fixed vectors)", () => {
  it("computes the fixed body digest", async () => {
    expect(await canonicalDigest(PAYLOAD)).toBe(BODY_DIGEST);
    expect(await sha256Hex(EXPECTED_CANONICAL_JSON)).toBe(BODY_DIGEST);
  });

  it("computes the fixed canonical signed string digest", async () => {
    expect(await sha256Hex(EXPECTED_CANONICAL_SIGNED_STRING)).toBe(
      EXPECTED_CANONICAL_SIGNED_SHA256,
    );
  });

  it("round-trips hex and base64url encodings", () => {
    expect(toHex(fromHex("00ff10ab"))).toBe("00ff10ab");
    expect(() => fromHex("abc")).toThrow();
    expect(() => fromHex("zz")).toThrow();
    const bytes = new Uint8Array([0, 1, 2, 250, 251, 252, 253, 254, 255]);
    expect(Array.from(base64UrlToBytes(bytesToBase64Url(bytes)))).toEqual(
      Array.from(bytes),
    );
  });

  it("compares digests in constant time", () => {
    expect(constantTimeEqual(BODY_DIGEST, BODY_DIGEST.toUpperCase())).toBe(
      true,
    );
    expect(constantTimeEqual(BODY_DIGEST, `${BODY_DIGEST.slice(0, 63)}0`)).toBe(
      false,
    );
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});

describe("envelope validation", () => {
  const valid = {
    ...ENVELOPE,
    payload: PAYLOAD,
    signature: "a".repeat(128),
  };

  it("accepts a well-formed envelope", () => {
    const result = validateEnvelope(valid);
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.envelope.keyId).toBe("svc_fsts_core_0001");
      expect(result.envelope.environment).toBe("production");
    }
  });

  it("rejects unknown members (strict)", () => {
    const result = validateEnvelope({ ...valid, unexpected: true });
    expect(result).toEqual({ ok: false, code: "invalid_contract" });
  });

  it("rejects a missing member", () => {
    const { nonce, ...withoutNonce } = valid;
    void nonce;
    expect(validateEnvelope(withoutNonce)).toEqual({
      ok: false,
      code: "invalid_contract",
    });
  });

  it("rejects an unsupported algorithm with its own code", () => {
    expect(validateEnvelope({ ...valid, algorithm: "hmac-sha256" })).toEqual({
      ok: false,
      code: "unsupported_algorithm",
    });
  });

  it("rejects malformed digests, signatures, and versions", () => {
    expect(validateEnvelope({ ...valid, bodyDigest: "not-a-digest" })).toEqual({
      ok: false,
      code: "invalid_contract",
    });
    expect(validateEnvelope({ ...valid, signature: "a".repeat(64) })).toEqual({
      ok: false,
      code: "invalid_contract",
    });
    expect(validateEnvelope({ ...valid, contractVersion: "2.0" })).toEqual({
      ok: false,
      code: "invalid_contract",
    });
    expect(validateEnvelope({ ...valid, timestamp: -1 })).toEqual({
      ok: false,
      code: "invalid_contract",
    });
    expect(validateEnvelope({ ...valid, timestamp: 1.5 })).toEqual({
      ok: false,
      code: "invalid_contract",
    });
    expect(validateEnvelope({ ...valid, environment: "qa" })).toEqual({
      ok: false,
      code: "invalid_contract",
    });
    expect(validateEnvelope(null)).toEqual({
      ok: false,
      code: "invalid_contract",
    });
    expect(validateEnvelope([])).toEqual({
      ok: false,
      code: "invalid_contract",
    });
  });
});

describe("ECDSA P-256 signature verification", () => {
  async function makeKeyPair() {
    const pair = (await crypto.subtle.generateKey(
      { name: "ECDSA", namedCurve: "P-256" },
      true,
      ["sign", "verify"],
    )) as CryptoKeyPair;
    const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
    return {
      privateKey: pair.privateKey,
      publicKey: bytesToBase64Url(new Uint8Array(spki)),
    };
  }

  async function sign(privateKey: CryptoKey, message: string) {
    const signature = await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      privateKey,
      new TextEncoder().encode(message) as unknown as BufferSource,
    );
    return toHex(new Uint8Array(signature));
  }

  it("accepts a valid signature over the canonical signed string", async () => {
    const { privateKey, publicKey } = await makeKeyPair();
    const message = canonicalizeSignedRequestEnvelope(ENVELOPE);
    const signature = await sign(privateKey, message);
    expect(signature).toMatch(/^[a-f0-9]{128}$/);
    expect(await verifyEcdsaP256Signature(publicKey, message, signature)).toBe(
      true,
    );
  });

  it("rejects a signature over a different message", async () => {
    const { privateKey, publicKey } = await makeKeyPair();
    const message = canonicalizeSignedRequestEnvelope(ENVELOPE);
    const signature = await sign(privateKey, message);
    expect(
      await verifyEcdsaP256Signature(
        publicKey,
        canonicalizeSignedRequestEnvelope({ ...ENVELOPE, nonce: "nonce_ffff" }),
        signature,
      ),
    ).toBe(false);
  });

  it("rejects a signature from a different key", async () => {
    const signer = await makeKeyPair();
    const other = await makeKeyPair();
    const message = canonicalizeSignedRequestEnvelope(ENVELOPE);
    const signature = await sign(signer.privateKey, message);
    expect(
      await verifyEcdsaP256Signature(other.publicKey, message, signature),
    ).toBe(false);
  });

  it("returns false (never throws) for malformed inputs", async () => {
    const { publicKey } = await makeKeyPair();
    const message = canonicalizeSignedRequestEnvelope(ENVELOPE);
    expect(await verifyEcdsaP256Signature(publicKey, message, "not-hex")).toBe(
      false,
    );
    expect(
      await verifyEcdsaP256Signature(publicKey, message, "a".repeat(126)),
    ).toBe(false);
    expect(
      await verifyEcdsaP256Signature(
        "not-a-public-key",
        message,
        "a".repeat(128),
      ),
    ).toBe(false);
    expect(await verifyEcdsaP256Signature("", message, "a".repeat(128))).toBe(
      false,
    );
  });
});
