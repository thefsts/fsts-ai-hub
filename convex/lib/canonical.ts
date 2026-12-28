/**
 * FSTS AI Hub — Canonicalization and hashing for signed ingress requests.
 *
 * This module is deliberately self-contained: Convex bundles only the files in
 * `convex/`, so the canonicalization algorithm is mirrored here and cross-
 * checked against `@fsts/contracts` (`packages/contracts/src/signed-request.ts`)
 * by fixed-vector tests in both packages. If the two ever diverge, the tests
 * fail.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { SIGNED_REQUEST_CANONICAL_PREFIX } from "./config";

/**
 * Deterministic JSON serialization: object keys sorted, `undefined` members
 * dropped, arrays keep order, no whitespace.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  const kind = typeof value;
  if (kind === "string") return JSON.stringify(value);
  if (kind === "number") {
    if (!Number.isFinite(value)) {
      throw new Error("canonicalJson: non-finite numbers are not supported");
    }
    return JSON.stringify(value);
  }
  if (kind === "boolean") return value ? "true" : "false";
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalJson(item)).join(",")}]`;
  }
  if (kind === "object") {
    const record = value as Record<string, unknown>;
    const keys = Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort();
    const members = keys.map(
      (key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`,
    );
    return `{${members.join(",")}}`;
  }
  throw new Error(`canonicalJson: unsupported value type '${kind}'`);
}

/**
 * Build the canonical string that is signed and verified for a request.
 *
 * Field order and normalization are fixed: method upper-cased, body digest
 * lower-cased, fields joined with newlines.
 */
export function canonicalizeSignedRequestEnvelope(envelope: {
  contractVersion: string;
  keyId: string;
  algorithm: string;
  method: string;
  path: string;
  timestamp: number;
  nonce: string;
  bodyDigest: string;
  correlationId: string;
  idempotencyKey: string;
  organization: string;
  tenant: string;
  connectedSystem: string;
  environment: string;
  requestedCapability: string;
}): string {
  return [
    SIGNED_REQUEST_CANONICAL_PREFIX,
    envelope.contractVersion,
    envelope.keyId,
    envelope.algorithm,
    envelope.method.toUpperCase(),
    envelope.path,
    String(envelope.timestamp),
    envelope.nonce,
    envelope.bodyDigest.toLowerCase(),
    envelope.correlationId,
    envelope.idempotencyKey,
    envelope.organization,
    envelope.tenant,
    envelope.connectedSystem,
    envelope.environment,
    envelope.requestedCapability,
  ].join("\n");
}

const encoder = new TextEncoder();

/** Hex-encode bytes. */
export function toHex(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] as number).toString(16).padStart(2, "0");
  }
  return out;
}

/** Decode a hex string. Throws on odd length or non-hex characters. */
export function fromHex(hex: string): Uint8Array {
  if (hex.length % 2 !== 0 || !/^[a-f0-9]*$/i.test(hex)) {
    throw new Error("fromHex: invalid hex string");
  }
  const bytes = new Uint8Array(hex.length / 2);
  for (let i = 0; i < bytes.length; i += 1) {
    bytes[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return bytes;
}

/** UTF-8 encode a string. */
export function utf8(value: string): Uint8Array {
  return encoder.encode(value);
}

/** SHA-256 hex digest of a UTF-8 string. */
export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    utf8(value) as unknown as BufferSource,
  );
  return toHex(new Uint8Array(digest));
}

/** SHA-256 hex digest of the canonical JSON serialization of a value. */
export async function canonicalDigest(value: unknown): Promise<string> {
  return await sha256Hex(canonicalJson(value));
}

/**
 * Constant-time string comparison for digests and signatures. Both inputs are
 * compared in full; the result never short-circuits on the first mismatch.
 */
export function constantTimeEqual(a: string, b: string): boolean {
  const left = utf8(a.toLowerCase());
  const right = utf8(b.toLowerCase());
  const length = Math.max(left.length, right.length);
  let diff = left.length ^ right.length;
  for (let i = 0; i < length; i += 1) {
    diff |= (left[i] ?? 0) ^ (right[i] ?? 0);
  }
  return diff === 0;
}

/** Decode a base64url string into bytes. */
export function base64UrlToBytes(value: string): Uint8Array {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const remainder = normalized.length % 4;
  const padded =
    remainder === 0 ? normalized : normalized + "=".repeat(4 - remainder);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/** Encode bytes as base64url (no padding). */
export function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i] as number);
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
