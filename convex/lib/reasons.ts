/**
 * FSTS AI Hub — Ingress reason codes and normalized error mapping.
 *
 * Every denial has a specific, auditable reason code. The HTTP response only
 * carries a normalized error code and status so that callers cannot probe
 * verification internals (which key, which check, which scope).
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

export interface NormalizedError {
  code: string;
  httpStatus: number;
}

/** Specific audit reason codes used by the ingress boundary. */
export const REASONS = {
  authorized: "authorized",
  invalidContract: "invalid_contract",
  methodMismatch: "method_mismatch",
  pathMismatch: "path_mismatch",
  unsupportedAlgorithm: "unsupported_algorithm",
  payloadTooLarge: "payload_too_large",
  unsupportedMediaType: "unsupported_media_type",
  bodyDigestMismatch: "body_digest_mismatch",
  unknownServiceIdentity: "unknown_service_identity",
  algorithmMismatch: "algorithm_mismatch",
  invalidSignature: "invalid_signature",
  identityExpired: "identity_expired",
  identityRevoked: "identity_revoked",
  identityDisabled: "identity_disabled",
  identitySuspended: "identity_suspended",
  identityEmergencySuspended: "identity_emergency_suspended",
  keyRotationExpired: "key_rotation_expired",
  staleTimestamp: "stale_timestamp",
  futureTimestamp: "future_timestamp",
  replayDetected: "replay_detected",
  idempotencyReplay: "idempotency_replay",
  idempotencyConflict: "idempotency_conflict",
  unknownTenant: "unknown_tenant",
  unknownConnectedSystem: "unknown_connected_system",
  tenantNotAllowed: "tenant_not_allowed",
  connectedSystemNotAllowed: "connected_system_not_allowed",
  environmentNotAllowed: "environment_not_allowed",
  missingScope: "missing_scope",
  rateLimited: "rate_limited",
  globalStop: "global_stop",
  tenantSuspended: "tenant_suspended",
  systemSuspended: "system_suspended",
  internalError: "internal_error",
} as const;

export type IngressReason = (typeof REASONS)[keyof typeof REASONS];

const REASON_TO_ERROR: Record<string, NormalizedError> = {
  [REASONS.authorized]: { code: "authorized", httpStatus: 200 },
  [REASONS.invalidContract]: { code: "invalid_request", httpStatus: 400 },
  [REASONS.methodMismatch]: { code: "invalid_request", httpStatus: 400 },
  [REASONS.pathMismatch]: { code: "invalid_request", httpStatus: 400 },
  [REASONS.unsupportedAlgorithm]: {
    code: "unsupported_algorithm",
    httpStatus: 400,
  },
  [REASONS.payloadTooLarge]: {
    code: "payload_too_large",
    httpStatus: 413,
  },
  [REASONS.unsupportedMediaType]: {
    code: "unsupported_media_type",
    httpStatus: 415,
  },
  [REASONS.bodyDigestMismatch]: {
    code: "authentication_failed",
    httpStatus: 401,
  },
  [REASONS.unknownServiceIdentity]: {
    code: "authentication_failed",
    httpStatus: 401,
  },
  [REASONS.algorithmMismatch]: {
    code: "authentication_failed",
    httpStatus: 401,
  },
  [REASONS.invalidSignature]: {
    code: "authentication_failed",
    httpStatus: 401,
  },
  [REASONS.identityExpired]: { code: "authentication_failed", httpStatus: 401 },
  [REASONS.identityRevoked]: { code: "authentication_failed", httpStatus: 401 },
  [REASONS.identityDisabled]: {
    code: "authentication_failed",
    httpStatus: 401,
  },
  [REASONS.keyRotationExpired]: {
    code: "authentication_failed",
    httpStatus: 401,
  },
  [REASONS.staleTimestamp]: { code: "request_expired", httpStatus: 401 },
  [REASONS.futureTimestamp]: { code: "request_not_yet_valid", httpStatus: 401 },
  [REASONS.replayDetected]: { code: "replay_detected", httpStatus: 401 },
  [REASONS.idempotencyReplay]: { code: "authorized", httpStatus: 200 },
  [REASONS.idempotencyConflict]: {
    code: "idempotency_conflict",
    httpStatus: 409,
  },
  [REASONS.unknownTenant]: { code: "authorization_denied", httpStatus: 403 },
  [REASONS.unknownConnectedSystem]: {
    code: "authorization_denied",
    httpStatus: 403,
  },
  [REASONS.tenantNotAllowed]: {
    code: "authorization_denied",
    httpStatus: 403,
  },
  [REASONS.connectedSystemNotAllowed]: {
    code: "authorization_denied",
    httpStatus: 403,
  },
  [REASONS.environmentNotAllowed]: {
    code: "authorization_denied",
    httpStatus: 403,
  },
  [REASONS.missingScope]: { code: "authorization_denied", httpStatus: 403 },
  [REASONS.identitySuspended]: {
    code: "authorization_denied",
    httpStatus: 403,
  },
  [REASONS.identityEmergencySuspended]: {
    code: "emergency_stop",
    httpStatus: 403,
  },
  [REASONS.rateLimited]: { code: "rate_limited", httpStatus: 429 },
  [REASONS.globalStop]: { code: "emergency_stop", httpStatus: 403 },
  [REASONS.tenantSuspended]: { code: "emergency_stop", httpStatus: 403 },
  [REASONS.systemSuspended]: { code: "emergency_stop", httpStatus: 403 },
  [REASONS.internalError]: { code: "internal_error", httpStatus: 503 },
};

/**
 * Map a specific reason to a normalized error. Unknown reasons fail closed as
 * an internal error.
 */
export function normalizeReason(reason: string): NormalizedError {
  return REASON_TO_ERROR[reason] ?? { code: "internal_error", httpStatus: 503 };
}

/** True when the reason represents an accepted request. */
export function isAcceptedReason(reason: string): boolean {
  return reason === REASONS.authorized || reason === REASONS.idempotencyReplay;
}
