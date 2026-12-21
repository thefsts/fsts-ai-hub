/**
 * FSTS AI Hub — Signed request envelope validation.
 *
 * Mirrors `SignedRequestEnvelopeSchema` in `@fsts/contracts` without pulling a
 * runtime dependency into the Convex bundle. Validation is strict: unknown
 * members are rejected, every field is type- and shape-checked, and nothing is
 * coerced.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  AUTHORIZE_PATH,
  SIGNED_REQUEST_CONTRACT_VERSION,
  SUPPORTED_ALGORITHMS,
} from "./config";

export type IngressEnvironment = "development" | "staging" | "production";

const ENVIRONMENTS: readonly string[] = [
  "development",
  "staging",
  "production",
];

export interface SignedEnvelope {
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
  environment: IngressEnvironment;
  requestedCapability: string;
  payload: Record<string, unknown>;
  signature: string;
}

export type EnvelopeValidation =
  | { ok: true; envelope: SignedEnvelope }
  | { ok: false; code: "invalid_contract" | "unsupported_algorithm" };

const ENVELOPE_KEYS = [
  "contractVersion",
  "keyId",
  "algorithm",
  "method",
  "path",
  "timestamp",
  "nonce",
  "bodyDigest",
  "correlationId",
  "idempotencyKey",
  "organization",
  "tenant",
  "connectedSystem",
  "environment",
  "requestedCapability",
  "payload",
  "signature",
] as const;

const DIGEST_PATTERN = /^[a-f0-9]{64}$/i;
const SIGNATURE_PATTERN = /^[a-f0-9]{128}$/i;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function boundedString(
  value: unknown,
  min: number,
  max: number,
): value is string {
  return (
    typeof value === "string" && value.length >= min && value.length <= max
  );
}

/**
 * Validate an unknown value as a signed request envelope.
 *
 * Returns a normalized failure code rather than throwing, so the caller can
 * record an audit event and return a redacted response.
 */
export function validateEnvelope(input: unknown): EnvelopeValidation {
  if (!isRecord(input)) return { ok: false, code: "invalid_contract" };

  const keys = Object.keys(input);
  if (keys.length !== ENVELOPE_KEYS.length) {
    return { ok: false, code: "invalid_contract" };
  }
  for (const key of ENVELOPE_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(input, key)) {
      return { ok: false, code: "invalid_contract" };
    }
  }

  if (input.contractVersion !== SIGNED_REQUEST_CONTRACT_VERSION) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.keyId, 8, 128)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.algorithm, 1, 64)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!SUPPORTED_ALGORITHMS.includes(input.algorithm)) {
    return { ok: false, code: "unsupported_algorithm" };
  }
  if (!boundedString(input.method, 1, 16)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.path, 1, 256)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (
    typeof input.timestamp !== "number" ||
    !Number.isInteger(input.timestamp) ||
    input.timestamp < 0
  ) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.nonce, 16, 128)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (
    typeof input.bodyDigest !== "string" ||
    !DIGEST_PATTERN.test(input.bodyDigest)
  ) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.correlationId, 8, 128)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.idempotencyKey, 8, 256)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.organization, 1, 128)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.tenant, 1, 128)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.connectedSystem, 1, 128)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (
    typeof input.environment !== "string" ||
    !ENVIRONMENTS.includes(input.environment)
  ) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!boundedString(input.requestedCapability, 1, 128)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (!isRecord(input.payload)) {
    return { ok: false, code: "invalid_contract" };
  }
  if (
    typeof input.signature !== "string" ||
    !SIGNATURE_PATTERN.test(input.signature)
  ) {
    return { ok: false, code: "invalid_contract" };
  }

  return {
    ok: true,
    envelope: {
      contractVersion: input.contractVersion,
      keyId: input.keyId,
      algorithm: input.algorithm,
      method: input.method,
      path: input.path,
      timestamp: input.timestamp,
      nonce: input.nonce,
      bodyDigest: input.bodyDigest,
      correlationId: input.correlationId,
      idempotencyKey: input.idempotencyKey,
      organization: input.organization,
      tenant: input.tenant,
      connectedSystem: input.connectedSystem,
      environment: input.environment as IngressEnvironment,
      requestedCapability: input.requestedCapability,
      payload: input.payload,
      signature: input.signature,
    },
  };
}

/**
 * The envelope must be bound to the request it arrived on. A signature over a
 * different method or path is rejected before any state is consumed.
 */
export function envelopeMatchesRequest(
  envelope: SignedEnvelope,
  method: string,
  pathname: string,
): boolean {
  return (
    envelope.method.toUpperCase() === method.toUpperCase() &&
    envelope.path === pathname &&
    pathname === AUTHORIZE_PATH
  );
}
