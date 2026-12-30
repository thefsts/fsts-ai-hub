/**
 * FSTS AI Hub — Governed Compliance Core client (Convex runtime).
 *
 * This module reconciles the AI Hub's Compliance Core connector with the
 * EXISTING governed Convex invocation contract. The Compliance Core's governed
 * surface is the `service:invokeComplianceService` mutation (reached through
 * the Convex HTTP API at `${baseUrl}/api/mutation`). There is no `/v1/decisions`
 * HTTP route and none is created here — the Hub consumes the same governed
 * pipeline the API Hub transport consumes, byte-for-byte.
 *
 * The signing contract is mirrored verbatim from the Core's authoritative
 * `GovernedRequest` shape (convex/lib/apiRequest.ts) and the API Hub transport
 * client (packages/compliance-core-client/src/index.ts):
 *
 *   - the 14 `SIGNED_FIELDS` are projected and canonicalized (sorted keys,
 *     recursive, no whitespace) and SHA-256 hashed to `requestHash`;
 *   - `signature = HMAC-SHA256(secret, requestHash)` (lower-case hex);
 *   - `payloadHash = SHA-256(canonicalize(payload ?? null))`.
 *
 * This module is deliberately self-contained: Convex bundles only the files in
 * `convex/`, so the canonicalization and signing primitives are mirrored here
 * and cross-checked against the API Hub client by fixed-vector tests. Uses the
 * Web Crypto API (`crypto.subtle`), available in the Convex default runtime.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { sha256Hex, toHex, utf8 } from "./canonical";

/** The governed wire API version the Core accepts. */
export const GOVERNED_API_VERSION = "v1";

/**
 * The exact fields covered by the request signature. Consumed verbatim from
 * the Core's `GovernedRequest` (convex/lib/apiRequest.ts).
 */
export const SIGNED_FIELDS = Object.freeze([
  "apiVersion",
  "tenantId",
  "serviceIdentityId",
  "productId",
  "environment",
  "action",
  "resourceType",
  "resourceId",
  "timestamp",
  "nonce",
  "requestId",
  "correlationId",
  "idempotencyKey",
  "payloadHash",
] as const);

/** The fields covered by the Core's idempotency hash. */
export const IDEMPOTENCY_FIELDS = Object.freeze([
  "apiVersion",
  "tenantId",
  "serviceIdentityId",
  "productId",
  "environment",
  "action",
  "resourceType",
  "resourceId",
  "payloadHash",
] as const);

export interface GovernedRequestFields {
  readonly apiVersion: string;
  readonly tenantId: string;
  readonly serviceIdentityId: string;
  readonly productId: string;
  readonly environment: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly timestamp: number;
  readonly nonce: string;
  readonly requestId: string;
  readonly correlationId: string;
  readonly idempotencyKey: string;
  readonly payloadHash: string;
}

export interface GovernedRequest extends GovernedRequestFields {
  readonly signature: string;
}

/**
 * Deterministic JSON serialization: object keys sorted, recursive, arrays keep
 * order, no whitespace. Identical to the Core's `canonicalize()` and the API
 * Hub transport's `canonicalize()` so signatures are byte-for-byte reproducible.
 */
function sortValue(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortValue);
  if (value !== null && typeof value === "object") {
    const src = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(src).sort()) {
      out[key] = sortValue(src[key]);
    }
    return out;
  }
  return value;
}

export function canonicalize(value: unknown): string {
  return JSON.stringify(sortValue(value));
}

/** HMAC-SHA256 over a UTF-8 message, lower-case hex. */
export async function hmacSha256Hex(
  key: string,
  message: string,
): Promise<string> {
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

/** SHA-256 of the canonical JSON serialization of a payload. */
export async function hashPayload(payload: unknown): Promise<string> {
  return await sha256Hex(canonicalize(payload ?? null));
}

function projectFields(
  envelope: GovernedRequestFields,
  fields: readonly string[],
): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const src = envelope as unknown as Record<string, unknown>;
  for (const field of fields) out[field] = src[field];
  return out;
}

export async function computeRequestHash(
  envelope: GovernedRequestFields,
): Promise<string> {
  return await sha256Hex(canonicalize(projectFields(envelope, SIGNED_FIELDS)));
}

export async function computeIdempotencyHash(
  envelope: GovernedRequestFields,
): Promise<string> {
  return await sha256Hex(
    canonicalize(projectFields(envelope, IDEMPOTENCY_FIELDS)),
  );
}

export async function computeRequestSignature(
  envelope: GovernedRequestFields,
  secret: string,
): Promise<string> {
  return await hmacSha256Hex(secret, await computeRequestHash(envelope));
}

export interface BuildGovernedEnvelopeInput {
  readonly apiVersion: string;
  readonly tenantId: string;
  readonly serviceIdentityId: string;
  readonly productId: string;
  readonly environment: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId: string;
  readonly timestamp: number;
  readonly nonce: string;
  readonly requestId: string;
  readonly correlationId: string;
  readonly idempotencyKey: string;
  readonly payload: unknown;
  /** Resolved out-of-band from the deployment secret store. Never persisted. */
  readonly secret: string;
}

/** Build a signed governed envelope for the real Core boundary. */
export async function buildGovernedEnvelope(
  input: BuildGovernedEnvelopeInput,
): Promise<GovernedRequest> {
  const base: GovernedRequestFields = {
    apiVersion: input.apiVersion,
    tenantId: input.tenantId,
    serviceIdentityId: input.serviceIdentityId,
    productId: input.productId,
    environment: input.environment,
    action: input.action,
    resourceType: input.resourceType,
    resourceId: input.resourceId,
    timestamp: input.timestamp,
    nonce: input.nonce,
    requestId: input.requestId,
    correlationId: input.correlationId,
    idempotencyKey: input.idempotencyKey,
    payloadHash: await hashPayload(input.payload),
  };
  return {
    ...base,
    signature: await computeRequestSignature(base, input.secret),
  };
}

const NONCE_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/;
const ID_PATTERN = /^[A-Za-z0-9._:-]{8,128}$/;

export interface EnvelopeValidation {
  readonly ok: boolean;
  readonly code?: string;
}

/** Structural validation mirroring the Core's fail-closed envelope checks. */
export function validateGovernedEnvelope(
  envelope: unknown,
): EnvelopeValidation {
  if (
    envelope === null ||
    typeof envelope !== "object" ||
    Array.isArray(envelope)
  ) {
    return { ok: false, code: "VALIDATION_FAILED" };
  }
  const e = envelope as Record<string, unknown>;
  for (const field of [...SIGNED_FIELDS, "signature"]) {
    if (e[field] === undefined || e[field] === null || e[field] === "") {
      return { ok: false, code: "VALIDATION_FAILED" };
    }
  }
  if (typeof e["timestamp"] !== "number" || !Number.isFinite(e["timestamp"])) {
    return { ok: false, code: "VALIDATION_FAILED" };
  }
  if (typeof e["nonce"] !== "string" || !NONCE_PATTERN.test(e["nonce"])) {
    return { ok: false, code: "VALIDATION_FAILED" };
  }
  if (
    typeof e["correlationId"] !== "string" ||
    !ID_PATTERN.test(e["correlationId"])
  ) {
    return { ok: false, code: "VALIDATION_FAILED" };
  }
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Core response envelope — the bounded `ServiceResponseEnvelope` the Core's
// `service:invokeComplianceService` returns.
// ---------------------------------------------------------------------------
export interface CoreServiceEnvelope {
  readonly ok: boolean;
  readonly status: "OK" | "FAIL";
  readonly operation: string;
  readonly apiVersion: string | null;
  readonly correlationId: string | null;
  readonly requestId: string | null;
  readonly contractVersion: string;
  readonly auditRef: string | null;
  readonly replay: boolean;
  readonly result: Record<string, unknown> | null;
  readonly error: {
    readonly code: string;
    readonly message: string;
    readonly retryable: boolean;
  } | null;
  readonly retry: {
    readonly retryable: boolean;
    readonly code: string | null;
  };
}

export interface CoreInvocationError {
  readonly code: string;
  readonly message: string;
  readonly retryable: boolean;
}

export interface CoreInvocationOutcome {
  /** True only when the Core returned a bounded `OK` business result. */
  readonly ok: boolean;
  /** SUCCESS = OK business result; DENIED = bounded Core failure; ERROR = transport. */
  readonly status: "SUCCESS" | "DENIED" | "ERROR";
  readonly envelope: CoreServiceEnvelope | null;
  readonly error: CoreInvocationError | null;
  readonly correlationId: string;
}

function boundedError(
  code: string,
  message: string,
  retryable: boolean,
  correlationId: string,
): CoreInvocationOutcome {
  return {
    ok: false,
    status: "ERROR",
    envelope: null,
    error: { code, message, retryable },
    correlationId,
  };
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function parseServiceEnvelope(value: unknown): CoreServiceEnvelope | null {
  if (!isPlainObject(value)) return null;
  const status = value["status"];
  if (status !== "OK" && status !== "FAIL") return null;
  if (typeof value["ok"] !== "boolean") return null;
  if (typeof value["operation"] !== "string") return null;
  const error = value["error"];
  const retry = value["retry"];
  if (error !== null && !isPlainObject(error)) return null;
  if (!isPlainObject(retry)) return null;
  return value as unknown as CoreServiceEnvelope;
}

/**
 * Forward a signed governed envelope to the Core's existing governed pipeline
 * (`service:invokeComplianceService`). The Core owns authentication,
 * authorization, replay, rate-limit, idempotency, onboarding and audit. A
 * business-level `FAIL` inside a Convex success is NEVER reported as success.
 */
export async function invokeGovernedCore(input: {
  readonly baseUrl: string;
  readonly envelope: GovernedRequest;
  readonly payload: unknown;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}): Promise<CoreInvocationOutcome> {
  const correlationId = input.envelope.correlationId;
  const fetchImpl = input.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") {
    return boundedError(
      "TRANSPORT_UNAVAILABLE",
      "fetch is not available in this runtime",
      false,
      correlationId,
    );
  }

  // Local self-check: the envelope must be structurally valid before it leaves
  // the Hub. A malformed envelope is a Hub-side defect, not a Core decision.
  const validation = validateGovernedEnvelope(input.envelope);
  if (!validation.ok) {
    return boundedError(
      "ENVELOPE_INVALID",
      "governed envelope failed structural validation",
      false,
      correlationId,
    );
  }

  const timeoutMs = input.timeoutMs ?? 15_000;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetchImpl(`${input.baseUrl}/api/mutation`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "service:invokeComplianceService",
        args: { envelope: input.envelope, payload: input.payload },
        format: "json",
      }),
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok) {
      return boundedError(
        response.status === 429 ? "RATE_LIMITED" : "UNAVAILABLE",
        `core returned HTTP ${response.status}`,
        response.status === 429 || response.status >= 500,
        correlationId,
      );
    }
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      return boundedError(
        "MALFORMED_RESPONSE",
        "core returned non-JSON",
        false,
        correlationId,
      );
    }
    if (!isPlainObject(parsed)) {
      return boundedError(
        "MALFORMED_RESPONSE",
        "core returned a non-object envelope",
        false,
        correlationId,
      );
    }
    if (parsed["status"] === "error") {
      const data = parsed["errorData"];
      const code =
        isPlainObject(data) && typeof data["code"] === "string"
          ? (data["code"] as string)
          : "CORE_ERROR";
      return {
        ok: false,
        status: "DENIED",
        envelope: null,
        error: {
          code,
          message: "core rejected the governed request",
          retryable: false,
        },
        correlationId,
      };
    }
    if (parsed["status"] !== "success") {
      return boundedError(
        "MALFORMED_RESPONSE",
        "core returned an unknown status",
        false,
        correlationId,
      );
    }
    const serviceEnvelope = parseServiceEnvelope(parsed["value"]);
    if (!serviceEnvelope) {
      return boundedError(
        "MALFORMED_RESPONSE",
        "core success did not carry a bounded service envelope",
        false,
        correlationId,
      );
    }
    if (!serviceEnvelope.ok || serviceEnvelope.status === "FAIL") {
      const code =
        serviceEnvelope.error?.code ??
        serviceEnvelope.retry.code ??
        "CORE_ERROR";
      return {
        ok: false,
        status: "DENIED",
        envelope: serviceEnvelope,
        error: {
          code,
          message: serviceEnvelope.error?.message ?? "core denied the request",
          retryable: serviceEnvelope.retry.retryable,
        },
        correlationId,
      };
    }
    return {
      ok: true,
      status: "SUCCESS",
      envelope: serviceEnvelope,
      error: null,
      correlationId,
    };
  } catch {
    return boundedError(
      "TRANSPORT_ERROR",
      "core transport failure",
      true,
      correlationId,
    );
  } finally {
    clearTimeout(timer);
  }
}

export interface CoreHealthOutcome {
  readonly status: "AVAILABLE" | "DEGRADED" | "UNAVAILABLE";
  readonly killSwitchEngaged: boolean;
  readonly contractVersion: string | null;
}

/** Query the Core's governed health surface (`service:complianceServiceHealth`). */
export async function queryGovernedCoreHealth(input: {
  readonly baseUrl: string;
  readonly timeoutMs?: number;
  readonly fetchImpl?: typeof fetch;
}): Promise<CoreHealthOutcome> {
  const unavailable: CoreHealthOutcome = {
    status: "UNAVAILABLE",
    killSwitchEngaged: false,
    contractVersion: null,
  };
  const fetchImpl = input.fetchImpl ?? globalThis.fetch;
  if (typeof fetchImpl !== "function") return unavailable;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), input.timeoutMs ?? 10_000);
  try {
    const response = await fetchImpl(`${input.baseUrl}/api/query`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        path: "service:complianceServiceHealth",
        args: {},
        format: "json",
      }),
      signal: controller.signal,
      redirect: "error",
    });
    if (!response.ok) return unavailable;
    let parsed: unknown;
    try {
      parsed = await response.json();
    } catch {
      return unavailable;
    }
    if (!isPlainObject(parsed) || parsed["status"] !== "success") {
      return unavailable;
    }
    const value = parsed["value"];
    if (!isPlainObject(value)) return unavailable;
    const reported = typeof value["status"] === "string" ? value["status"] : "";
    const status: CoreHealthOutcome["status"] =
      reported === "HEALTHY" || reported === "AVAILABLE"
        ? "AVAILABLE"
        : reported === "DEGRADED"
          ? "DEGRADED"
          : "UNAVAILABLE";
    const contractVersion =
      typeof value["contractVersion"] === "string"
        ? value["contractVersion"]
        : typeof value["schemaVersion"] === "string"
          ? value["schemaVersion"]
          : null;
    return {
      status,
      killSwitchEngaged: value["killSwitchEngaged"] === true,
      contractVersion,
    };
  } catch {
    return unavailable;
  } finally {
    clearTimeout(timer);
  }
}
