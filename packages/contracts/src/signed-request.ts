/**
 * FSTS AI Hub — Signed machine-to-machine request contract (v1).
 *
 * This is the canonical machine-to-machine authentication contract owned by
 * the AI Hub secure-ingress lane. Every service-to-service request to the Hub
 * is wrapped in a versioned signed envelope. The envelope is signed with the
 * service identity's private key (asymmetric ECDSA P-256 / SHA-256) and
 * verified server-side against the public verification key stored for that
 * identity. No shared signing secret is ever stored in the Hub.
 *
 * The v1 header contract in `service-auth.ts` is preserved unchanged. This
 * module is an additive, versioned contract (`SIGNED_REQUEST_CONTRACT_VERSION`)
 * that supersedes it for the governed ingress endpoint. See
 * `docs/decisions/0008-signed-request-cryptography.md`.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";
import {
  CorrelationIdSchema,
  DataClassificationSchema,
  IdempotencyKeySchema,
} from "./primitives.js";
import { ExecutionEnvironmentSchema } from "./execution-authorization.js";

export const SIGNED_REQUEST_CONTRACT_VERSION = "1.0" as const;

/** Prefix of the canonical signed string. Changing it is a breaking change. */
export const SIGNED_REQUEST_CANONICAL_PREFIX =
  "fsts-ai-hub-signed-request-v1" as const;

/**
 * Supported signing algorithms. Only asymmetric algorithms are accepted: the
 * service holds the private key and the Hub stores only the public
 * verification key. A one-way `secretDigest` can never verify a signature.
 */
export const SigningAlgorithmSchema = z.enum(["ecdsa-p256-sha256"]);
export type SigningAlgorithm = z.infer<typeof SigningAlgorithmSchema>;

/** Signature encoding: raw 64-byte ECDSA P-256 r||s, hex-encoded (128 hex). */
export const SIGNATURE_HEX_PATTERN = /^[a-f0-9]{128}$/i;

/** SHA-256 hex digest pattern (used for body digests and key fingerprints). */
export const DIGEST_HEX_PATTERN = /^[a-f0-9]{64}$/i;

/**
 * The signed request envelope.
 *
 * `bodyDigest` is the SHA-256 hex digest of the canonical JSON serialization
 * of the `payload` member. `signature` is the ECDSA P-256 / SHA-256 signature
 * over `canonicalizeSignedRequestEnvelope(envelope)`.
 */
export const SignedRequestEnvelopeSchema = z
  .object({
    contractVersion: z.literal(SIGNED_REQUEST_CONTRACT_VERSION),
    keyId: z.string().min(8).max(128),
    algorithm: SigningAlgorithmSchema,
    method: z.string().min(1).max(16),
    path: z.string().min(1).max(256),
    timestamp: z.number().int().nonnegative(),
    nonce: z.string().min(16).max(128),
    bodyDigest: z.string().regex(DIGEST_HEX_PATTERN),
    correlationId: CorrelationIdSchema,
    idempotencyKey: IdempotencyKeySchema,
    organization: z.string().min(1).max(128),
    tenant: z.string().min(1).max(128),
    connectedSystem: z.string().min(1).max(128),
    environment: ExecutionEnvironmentSchema,
    requestedCapability: z.string().min(1).max(128),
    payload: z.record(z.string(), z.unknown()),
    signature: z.string().regex(SIGNATURE_HEX_PATTERN),
  })
  .strict();
export type SignedRequestEnvelope = z.infer<typeof SignedRequestEnvelopeSchema>;

/**
 * The payload carried by an execution authorization request.
 *
 * The identity and scope fields (organization, tenant, connected system,
 * environment, capability, correlation ID, idempotency key) live in the signed
 * envelope so they are covered by the signature. The payload carries only the
 * execution-specific facts.
 */
export const ExecutionAuthorizePayloadSchema = z
  .object({
    aiIdentityKey: z.string().min(1).max(128),
    agentVersion: z.string().min(1).max(64),
    workflowKey: z.string().min(1).max(128).optional(),
    dataClassification: DataClassificationSchema,
    maximumCostMicros: z.number().int().nonnegative(),
    currency: z
      .string()
      .length(3)
      .transform((value) => value.toUpperCase()),
    requestedAt: z.number().int().nonnegative(),
  })
  .strict();
export type ExecutionAuthorizePayload = z.infer<
  typeof ExecutionAuthorizePayloadSchema
>;

/**
 * Deterministic JSON serialization used for digests.
 *
 * Object keys are sorted, `undefined` members are dropped, arrays keep their
 * order, and no whitespace is emitted. Two structurally equal values always
 * serialize to the same string.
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
 * Field order and normalization are fixed so signer and verifier agree
 * byte-for-byte: the method is upper-cased, the body digest is lower-cased,
 * and fields are joined with newlines. Any change to this function is a
 * breaking change to the signed-request contract and requires a new version.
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

/**
 * Normalized, non-leaking error codes returned to callers.
 *
 * Specific verification reasons (unknown key, invalid signature, stale
 * timestamp, …) are recorded in the audit log; the HTTP response only carries
 * one of these normalized codes so an attacker cannot probe verification
 * internals.
 */
export const IngressErrorCodeSchema = z.enum([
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
]);
export type IngressErrorCode = z.infer<typeof IngressErrorCodeSchema>;

/** The governed ingress authorization receipt returned to the caller. */
export const IngressAuthorizationReceiptSchema = z.object({
  contractVersion: z.literal(SIGNED_REQUEST_CONTRACT_VERSION),
  decision: z.enum(["allow", "deny"]),
  reasonCode: z.string().min(1).max(128),
  policyVersion: z.string().min(1).max(128),
  correlationId: z.string().min(1).max(128),
  idempotencyKey: z.string().min(1).max(256).optional(),
  organizationKey: z.string().min(1).max(128).optional(),
  tenantKey: z.string().min(1).max(128).optional(),
  connectedSystemKey: z.string().min(1).max(128).optional(),
  environment: z.string().min(1).max(64).optional(),
  requestedCapability: z.string().min(1).max(128).optional(),
  authorizedScopes: z.array(z.string().min(1).max(128)).optional(),
  issuedAt: z.number().int().nonnegative(),
  expiresAt: z.number().int().nonnegative().optional(),
  replayed: z.boolean().optional(),
  retryAfterSeconds: z.number().int().nonnegative().optional(),
});
export type IngressAuthorizationReceipt = z.infer<
  typeof IngressAuthorizationReceiptSchema
>;
