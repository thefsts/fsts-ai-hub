/**
 * FSTS AI Hub — Governed API Hub client (Convex runtime).
 *
 * The API Hub owns the service-to-service delivery boundary: signing, nonce
 * and replay protection, idempotency, receipts, and connector health. This
 * client does NOT recreate any of that. It builds a compatible service request
 * envelope for the API Hub's EXISTING governed validation surface
 * (`POST /v1/validate`), delegates signing to the AI Hub's provisioned service
 * identity, submits the envelope, and returns a bounded outcome.
 *
 * Fail-closed rules:
 *   - outbound delivery is DISABLED unless explicitly enabled;
 *   - the credential reference AND the deployment secret must both resolve;
 *   - the service identity is fixed to the AI Hub's own identity;
 *   - a non-2xx response, a malformed body, or a timeout fails closed.
 *
 * This module is deliberately self-contained: Convex bundles only the files in
 * `convex/`, so the canonical request string and HMAC-SHA256 signing are
 * mirrored here from the API Hub's `@arma/crypto` contract.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { bytesToBase64Url, sha256Hex, toHex, utf8 } from "./canonical";

/** The API Hub service request envelope schema version. */
export const API_HUB_ENVELOPE_SCHEMA_VERSION = "1.0.0";
/** The API Hub's existing governed validation path. */
export const API_HUB_VALIDATE_PATH = "/v1/validate";
/** The AI Hub's own API Hub service identity. */
export const AI_HUB_API_HUB_SERVICE_ID = "svc-fsts-ai-hub";
/** The AI Hub's provisioned API Hub signing key id. */
export const AI_HUB_API_HUB_KEY_ID = "local-dev-key-fsts-ai-hub-0001";
/** The API Hub destination audience. */
export const AI_HUB_API_HUB_DESTINATION = "fsts-api-hub";

export type ApiHubClassification =
  "PUBLIC" | "INTERNAL" | "CONFIDENTIAL" | "PROTECTED" | "REGULATED";

export interface ApiHubServiceRequestEnvelope {
  readonly schemaVersion: string;
  readonly requestId: string;
  readonly serviceId: string;
  readonly keyId: string;
  readonly timestamp: string;
  readonly nonce: string;
  readonly bodyHash: string;
  readonly signature: {
    readonly algorithm: "HMAC-SHA256";
    readonly keyId: string;
    readonly value: string;
  };
  readonly correlation: { readonly correlationId: string };
  readonly routing: { readonly source: string; readonly destination: string };
  readonly classification: ApiHubClassification;
  readonly operation: string;
  readonly idempotency?: {
    readonly key: string;
    readonly requestHash: string;
  };
  readonly tenant?: {
    readonly tenantId: string;
    readonly organizationId?: string;
  };
}

/** The canonical request string: exact field order, newline separated. */
export function canonicalApiHubRequestString(input: {
  readonly method: string;
  readonly path: string;
  readonly timestamp: string;
  readonly nonce: string;
  readonly bodyHash: string;
}): string {
  return `${input.method.toUpperCase()}\n${input.path}\n${input.timestamp}\n${input.nonce}\n${input.bodyHash}`;
}

/** HMAC-SHA256 over a UTF-8 message, lower-case hex. */
async function hmacSha256Hex(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    utf8(key) as unknown as BufferSource,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    cryptoKey,
    utf8(message) as unknown as BufferSource,
  );
  return toHex(new Uint8Array(signature));
}

/** Generate a fresh URL-safe nonce (32 chars). */
export function generateApiHubNonce(): string {
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  return bytesToBase64Url(bytes);
}

export interface BuildApiHubEnvelopeInput {
  readonly operation: string;
  readonly body: string;
  readonly secret: string;
  readonly correlationId: string;
  readonly classification?: ApiHubClassification;
  readonly idempotencyKey?: string;
  readonly tenantId?: string;
  readonly organizationId?: string;
  readonly nonce?: string;
  readonly timestamp?: number;
}

/** Build a signed API Hub service request envelope. */
export async function buildApiHubServiceRequestEnvelope(
  input: BuildApiHubEnvelopeInput,
): Promise<ApiHubServiceRequestEnvelope> {
  const now = input.timestamp ?? Date.now();
  const timestamp = String(now);
  const nonce = input.nonce ?? generateApiHubNonce();
  const bodyHash = await sha256Hex(input.body);
  const canonical = canonicalApiHubRequestString({
    method: "POST",
    path: API_HUB_VALIDATE_PATH,
    timestamp,
    nonce,
    bodyHash,
  });
  const signature = await hmacSha256Hex(input.secret, canonical);
  return {
    schemaVersion: API_HUB_ENVELOPE_SCHEMA_VERSION,
    requestId: `req-${input.correlationId}`,
    serviceId: AI_HUB_API_HUB_SERVICE_ID,
    keyId: AI_HUB_API_HUB_KEY_ID,
    timestamp,
    nonce,
    bodyHash,
    signature: {
      algorithm: "HMAC-SHA256",
      keyId: AI_HUB_API_HUB_KEY_ID,
      value: signature,
    },
    correlation: { correlationId: input.correlationId },
    routing: {
      source: AI_HUB_API_HUB_SERVICE_ID,
      destination: AI_HUB_API_HUB_DESTINATION,
    },
    classification: input.classification ?? "CONFIDENTIAL",
    operation: input.operation,
    ...(input.idempotencyKey
      ? { idempotency: { key: input.idempotencyKey, requestHash: bodyHash } }
      : {}),
    ...(input.tenantId
      ? {
          tenant: {
            tenantId: input.tenantId,
            ...(input.organizationId
              ? { organizationId: input.organizationId }
              : {}),
          },
        }
      : {}),
  };
}

export interface ApiHubDeliveryOutcome {
  readonly ok: boolean;
  readonly status: "ACCEPTED" | "DENIED" | "ERROR";
  readonly accepted: boolean;
  readonly requestId: string | null;
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
  } | null;
  readonly correlationId: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

/**
 * Submit a signed API Hub service request envelope to the API Hub's existing
 * governed validation surface. Acceptance is NOT completion: a 2xx records an
 * accepted validation request, never a completed delivery.
 */
export async function deliverApiHubServiceRequest(input: {
  readonly baseUrl: string;
  readonly envelope: ApiHubServiceRequestEnvelope;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}): Promise<ApiHubDeliveryOutcome> {
  const correlationId = input.envelope.correlation.correlationId;
  const fetchImpl = input.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    return {
      ok: false,
      status: "ERROR",
      accepted: false,
      requestId: null,
      error: {
        code: "TRANSPORT_UNAVAILABLE",
        message: "fetch is not available in this runtime",
        retryable: false,
      },
      correlationId,
    };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 10_000);
  try {
    const response = await fetchImpl(
      `${input.baseUrl}${API_HUB_VALIDATE_PATH}`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(input.envelope),
        signal: controller.signal,
        redirect: "error",
      },
    );
    let parsed: unknown = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    if (response.status >= 200 && response.status < 300) {
      const accepted = isPlainObject(parsed) && parsed["accepted"] === true;
      return {
        ok: accepted,
        status: accepted ? "ACCEPTED" : "ERROR",
        accepted,
        requestId:
          isPlainObject(parsed) && typeof parsed["requestId"] === "string"
            ? (parsed["requestId"] as string)
            : null,
        error: accepted
          ? null
          : {
              code: "INVALID_RESPONSE",
              message: "api hub did not acknowledge acceptance",
              retryable: false,
            },
        correlationId,
      };
    }
    const code =
      isPlainObject(parsed) && typeof parsed["error"] === "string"
        ? (parsed["error"] as string)
        : response.status === 401
          ? "AUTHENTICATION_FAILED"
          : "UPSTREAM_ERROR";
    return {
      ok: false,
      status: "DENIED",
      accepted: false,
      requestId: null,
      error: {
        code,
        message: `api hub returned HTTP ${response.status}`,
        retryable: response.status >= 500,
      },
      correlationId,
    };
  } catch {
    return {
      ok: false,
      status: "ERROR",
      accepted: false,
      requestId: null,
      error: {
        code: "TRANSPORT_ERROR",
        message: "api hub transport failure",
        retryable: true,
      },
      correlationId,
    };
  } finally {
    clearTimeout(timer);
  }
}
