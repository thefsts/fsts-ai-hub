/**
 * FSTS AI Hub — Governed ingress request handler.
 *
 * Orchestrates the verification order for `POST /v1/executions/authorize`:
 *
 *   1. content type
 *   2. explicit body-size limit
 *   3. JSON parse
 *   4. versioned envelope validation (contract version, algorithm, shapes)
 *   5. method / path binding
 *   6. body digest
 *   7. service identity lookup (key ID)
 *   8. algorithm binding
 *   9. cryptographic signature (ECDSA P-256 / SHA-256)
 *  10. timestamp freshness (server clock)
 *  11. atomic authorization mutation: identity status, expiry, rotation,
 *      tenant / system / environment / scope, emergency controls, rate limits,
 *      idempotency, nonce claim, receipt + audit persistence
 *
 * Structural and cryptographic failures are rejected before the authorization
 * mutation runs, so nonce and rate-limit state is never consumed for a
 * request that could not have been authentic.
 *
 * The handler takes its database operations through `IngressDeps` so that the
 * fail-closed behavior on a database error can be tested deterministically.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  AUTHORIZE_PATH,
  INGRESS_POLICY_VERSION,
  MAX_BODY_BYTES,
  MAX_CLOCK_SKEW_MS,
  SIGNED_REQUEST_CONTRACT_VERSION,
} from "./config";
import {
  canonicalDigest,
  canonicalizeSignedRequestEnvelope,
  constantTimeEqual,
} from "./canonical";
import { envelopeMatchesRequest, validateEnvelope } from "./envelope";
import { normalizeReason, REASONS } from "./reasons";
import { verifyEcdsaP256Signature } from "./signing";

export interface IdentityVerificationMaterial {
  keyId: string;
  algorithm: string;
  publicKey: string;
  status: string;
  tenantId?: string;
  connectedSystemId?: string;
  environment?: string;
  expiresAt?: number;
  rotation?: {
    rotatedAt: number;
    successorKeyId: string;
    graceEndsAt: number;
  };
}

export interface AuthorizeInput {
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
  aiIdentityKey?: string;
}

export interface AuthorizeOutcome {
  outcome: "allow" | "deny";
  reasonCode: string;
  normalizedCode: string;
  httpStatus: number;
  retryAfterSeconds?: number;
  receipt?: unknown;
}

export interface DenialAuditInput {
  correlationId: string;
  keyId: string;
  reasonCode: string;
  environment?: string;
  tenantId?: string;
  connectedSystemId?: string;
  metadata: Record<string, string>;
}

export interface IngressDeps {
  lookupIdentity(keyId: string): Promise<IdentityVerificationMaterial | null>;
  authorize(input: AuthorizeInput): Promise<AuthorizeOutcome>;
  recordDenial(input: DenialAuditInput): Promise<void>;
}

interface AuditContext {
  environment?: string;
  tenantId?: string;
  connectedSystemId?: string;
}

const SECURITY_HEADERS: Record<string, string> = {
  "Cache-Control": "no-store",
  "Content-Type": "application/json",
  "X-Content-Type-Options": "nosniff",
};

function jsonResponse(
  body: unknown,
  status: number,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...SECURITY_HEADERS, ...(extraHeaders ?? {}) },
  });
}

function denyResponse(params: {
  reasonCode: string;
  correlationId: string;
  idempotencyKey?: string;
  retryAfterSeconds?: number;
  now: number;
}): Response {
  const normalized = normalizeReason(params.reasonCode);
  const body: Record<string, unknown> = {
    contractVersion: SIGNED_REQUEST_CONTRACT_VERSION,
    decision: "deny",
    reasonCode: normalized.code,
    policyVersion: INGRESS_POLICY_VERSION,
    correlationId: params.correlationId,
    issuedAt: params.now,
  };
  if (params.idempotencyKey !== undefined) {
    body.idempotencyKey = params.idempotencyKey;
  }
  if (params.retryAfterSeconds !== undefined) {
    body.retryAfterSeconds = params.retryAfterSeconds;
  }
  const headers: Record<string, string> =
    params.retryAfterSeconds !== undefined
      ? { "Retry-After": String(params.retryAfterSeconds) }
      : {};
  return jsonResponse(body, normalized.httpStatus, headers);
}

/** Extract the media type from a Content-Type header, lower-cased. */
function mediaTypeOf(header: string | null): string {
  if (!header) return "";
  const [first] = header.split(";");
  return (first ?? "").trim().toLowerCase();
}

/**
 * Handle a governed authorization request.
 *
 * Never throws: any unexpected error is converted into a fail-closed 503.
 */
export async function handleAuthorizeRequest(
  request: Request,
  deps: IngressDeps,
): Promise<Response> {
  let correlationId = `ingress_${crypto.randomUUID()}`;

  const audit = async (
    reasonCode: string,
    keyId: string,
    metadata: Record<string, string>,
    context?: AuditContext,
  ): Promise<void> => {
    try {
      await deps.recordDenial({
        correlationId,
        keyId,
        reasonCode,
        ...(context?.environment !== undefined
          ? { environment: context.environment }
          : {}),
        ...(context?.tenantId !== undefined
          ? { tenantId: context.tenantId }
          : {}),
        ...(context?.connectedSystemId !== undefined
          ? { connectedSystemId: context.connectedSystemId }
          : {}),
        metadata,
      });
    } catch {
      // An audit-write failure must never turn a denial into an acceptance.
    }
  };

  try {
    // 1. Content type.
    if (
      mediaTypeOf(request.headers.get("Content-Type")) !== "application/json"
    ) {
      await audit(REASONS.unsupportedMediaType, "unknown", {
        stage: "content_type",
      });
      return denyResponse({
        reasonCode: REASONS.unsupportedMediaType,
        correlationId,
        now: Date.now(),
      });
    }

    // 2. Explicit body-size limit (declared and actual).
    const declaredLength = request.headers.get("Content-Length");
    if (declaredLength !== null) {
      const declared = Number(declaredLength);
      if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
        await audit(REASONS.payloadTooLarge, "unknown", {
          stage: "body_size",
        });
        return denyResponse({
          reasonCode: REASONS.payloadTooLarge,
          correlationId,
          now: Date.now(),
        });
      }
    }

    const raw = await request.text();
    const rawBytes = new TextEncoder().encode(raw).length;
    if (rawBytes > MAX_BODY_BYTES) {
      await audit(REASONS.payloadTooLarge, "unknown", {
        stage: "body_size",
      });
      return denyResponse({
        reasonCode: REASONS.payloadTooLarge,
        correlationId,
        now: Date.now(),
      });
    }

    // 3. JSON parse.
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      await audit(REASONS.invalidContract, "unknown", { stage: "json_parse" });
      return denyResponse({
        reasonCode: REASONS.invalidContract,
        correlationId,
        now: Date.now(),
      });
    }

    // 4. Versioned envelope validation.
    const validation = validateEnvelope(parsed);
    if (!validation.ok) {
      await audit(validation.code, "unknown", { stage: "envelope" });
      return denyResponse({
        reasonCode: validation.code,
        correlationId,
        now: Date.now(),
      });
    }
    const envelope = validation.envelope;
    correlationId = envelope.correlationId;

    // 5. Method and path binding.
    const pathname = new URL(request.url).pathname;
    if (envelope.method.toUpperCase() !== request.method.toUpperCase()) {
      await audit(REASONS.methodMismatch, envelope.keyId, {
        stage: "method_binding",
      });
      return denyResponse({
        reasonCode: REASONS.methodMismatch,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }
    if (envelope.path !== pathname || pathname !== AUTHORIZE_PATH) {
      await audit(REASONS.pathMismatch, envelope.keyId, {
        stage: "path_binding",
      });
      return denyResponse({
        reasonCode: REASONS.pathMismatch,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }
    if (!envelopeMatchesRequest(envelope, request.method, pathname)) {
      await audit(REASONS.pathMismatch, envelope.keyId, {
        stage: "request_binding",
      });
      return denyResponse({
        reasonCode: REASONS.pathMismatch,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }

    // 6. Body digest over the canonical payload.
    let computedDigest: string;
    try {
      computedDigest = await canonicalDigest(envelope.payload);
    } catch {
      await audit(REASONS.invalidContract, envelope.keyId, {
        stage: "payload_canonicalization",
      });
      return denyResponse({
        reasonCode: REASONS.invalidContract,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }
    if (!constantTimeEqual(computedDigest, envelope.bodyDigest)) {
      await audit(REASONS.bodyDigestMismatch, envelope.keyId, {
        stage: "body_digest",
      });
      return denyResponse({
        reasonCode: REASONS.bodyDigestMismatch,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }

    // 7. Service identity lookup.
    let identity: IdentityVerificationMaterial | null;
    try {
      identity = await deps.lookupIdentity(envelope.keyId);
    } catch {
      await audit(REASONS.internalError, envelope.keyId, {
        stage: "identity_lookup",
      });
      return denyResponse({
        reasonCode: REASONS.internalError,
        correlationId,
        now: Date.now(),
      });
    }
    if (identity === null) {
      await audit(REASONS.unknownServiceIdentity, envelope.keyId, {
        stage: "identity_lookup",
      });
      return denyResponse({
        reasonCode: REASONS.unknownServiceIdentity,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }

    // From here on the key ID resolved to a known identity, so denials can be
    // attributed to the identity's tenant audit chain.
    const auditContext: AuditContext = {
      environment: envelope.environment,
      ...(identity.tenantId !== undefined
        ? { tenantId: identity.tenantId }
        : {}),
      ...(identity.connectedSystemId !== undefined
        ? { connectedSystemId: identity.connectedSystemId }
        : {}),
    };

    // 8. Algorithm binding.
    if (identity.algorithm !== envelope.algorithm) {
      await audit(
        REASONS.algorithmMismatch,
        envelope.keyId,
        { stage: "algorithm_binding" },
        auditContext,
      );
      return denyResponse({
        reasonCode: REASONS.algorithmMismatch,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }

    // 9. Cryptographic signature over the canonical signed string.
    const canonical = canonicalizeSignedRequestEnvelope(envelope);
    const signatureValid = await verifyEcdsaP256Signature(
      identity.publicKey,
      canonical,
      envelope.signature,
    );
    if (!signatureValid) {
      await audit(
        REASONS.invalidSignature,
        envelope.keyId,
        { stage: "signature_verification" },
        auditContext,
      );
      return denyResponse({
        reasonCode: REASONS.invalidSignature,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }

    // 10. Freshness against the server clock.
    const serverNow = Date.now();
    if (envelope.timestamp < serverNow - MAX_CLOCK_SKEW_MS) {
      await audit(
        REASONS.staleTimestamp,
        envelope.keyId,
        { stage: "freshness" },
        auditContext,
      );
      return denyResponse({
        reasonCode: REASONS.staleTimestamp,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: serverNow,
      });
    }
    if (envelope.timestamp > serverNow + MAX_CLOCK_SKEW_MS) {
      await audit(
        REASONS.futureTimestamp,
        envelope.keyId,
        { stage: "freshness" },
        auditContext,
      );
      return denyResponse({
        reasonCode: REASONS.futureTimestamp,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: serverNow,
      });
    }

    // 11. Atomic authorization (nonce, idempotency, rate limit, audit).
    let outcome: AuthorizeOutcome;
    try {
      outcome = await deps.authorize({
        keyId: envelope.keyId,
        algorithm: envelope.algorithm,
        method: envelope.method.toUpperCase(),
        path: envelope.path,
        timestamp: envelope.timestamp,
        nonce: envelope.nonce,
        bodyDigest: envelope.bodyDigest.toLowerCase(),
        correlationId: envelope.correlationId,
        idempotencyKey: envelope.idempotencyKey,
        organization: envelope.organization,
        tenant: envelope.tenant,
        connectedSystem: envelope.connectedSystem,
        environment: envelope.environment,
        requestedCapability: envelope.requestedCapability,
        ...(typeof envelope.payload.aiIdentityKey === "string"
          ? { aiIdentityKey: envelope.payload.aiIdentityKey }
          : {}),
      });
    } catch {
      await audit(REASONS.internalError, envelope.keyId, {
        stage: "authorization_mutation",
      });
      return denyResponse({
        reasonCode: REASONS.internalError,
        correlationId,
        idempotencyKey: envelope.idempotencyKey,
        now: Date.now(),
      });
    }

    if (outcome.outcome === "allow" && outcome.receipt !== undefined) {
      return jsonResponse(outcome.receipt, 200);
    }

    return denyResponse({
      reasonCode: outcome.reasonCode,
      correlationId,
      idempotencyKey: envelope.idempotencyKey,
      ...(outcome.retryAfterSeconds !== undefined
        ? { retryAfterSeconds: outcome.retryAfterSeconds }
        : {}),
      now: Date.now(),
    });
  } catch {
    // Fail closed on any unexpected error.
    return denyResponse({
      reasonCode: REASONS.internalError,
      correlationId,
      now: Date.now(),
    });
  }
}
