/**
 * FSTS AI Hub — Shared Convex validators for the secure ingress boundary.
 *
 * These validators are the single source of truth for the shapes stored in the
 * schema and returned by the internal functions. Keeping them in one module
 * guarantees the persisted shape and the function return shape never drift.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";

export const statusValidator = v.union(
  v.literal("active"),
  v.literal("suspended"),
  v.literal("disabled"),
);

export const serviceIdentityStatusValidator = v.union(
  v.literal("active"),
  v.literal("suspended"),
  v.literal("revoked"),
  v.literal("disabled"),
);

export const environmentValidator = v.union(
  v.literal("development"),
  v.literal("staging"),
  v.literal("production"),
);

export const ownershipKindValidator = v.union(
  v.literal("fsts_owned"),
  v.literal("client_owned"),
  v.literal("partner_owned"),
);

export const budgetActionValidator = v.union(
  v.literal("warn"),
  v.literal("throttle"),
  v.literal("require_approval"),
  v.literal("block"),
);

export const signingAlgorithmValidator = v.union(
  v.literal("ecdsa-p256-sha256"),
);

export const rateLimitScopeValidator = v.union(
  v.literal("global"),
  v.literal("service_identity"),
  v.literal("tenant"),
  v.literal("connected_system"),
  v.literal("capability"),
);

export const emergencyScopeValidator = v.union(
  v.literal("global"),
  v.literal("tenant"),
  v.literal("connected_system"),
  v.literal("service_identity"),
);

export const rotationValidator = v.object({
  rotatedAt: v.number(),
  successorKeyId: v.string(),
  graceEndsAt: v.number(),
});

export const auditMetadataValidator = v.object({
  registeredBy: v.string(),
  correlationId: v.string(),
});

/** The redacted authorization receipt persisted for idempotency. */
export const ingressReceiptValidator = v.object({
  contractVersion: v.string(),
  decision: v.union(v.literal("allow"), v.literal("deny")),
  reasonCode: v.string(),
  policyVersion: v.string(),
  correlationId: v.string(),
  idempotencyKey: v.string(),
  organizationKey: v.string(),
  tenantKey: v.string(),
  connectedSystemKey: v.string(),
  environment: v.string(),
  requestedCapability: v.string(),
  authorizedScopes: v.array(v.string()),
  issuedAt: v.number(),
  expiresAt: v.number(),
});

/** The receipt returned to the caller; identical plus an optional replay flag. */
export const authorizeReceiptValidator = v.object({
  contractVersion: v.string(),
  decision: v.union(v.literal("allow"), v.literal("deny")),
  reasonCode: v.string(),
  policyVersion: v.string(),
  correlationId: v.string(),
  idempotencyKey: v.string(),
  organizationKey: v.string(),
  tenantKey: v.string(),
  connectedSystemKey: v.string(),
  environment: v.string(),
  requestedCapability: v.string(),
  authorizedScopes: v.array(v.string()),
  issuedAt: v.number(),
  expiresAt: v.number(),
  replayed: v.optional(v.boolean()),
});

/** Full stored service identity document, as returned by internal queries. */
export const serviceIdentityViewValidator = v.object({
  _id: v.id("serviceIdentities"),
  _creationTime: v.number(),
  organizationId: v.id("organizations"),
  tenantId: v.id("tenants"),
  connectedSystemId: v.id("connectedSystems"),
  environment: environmentValidator,
  keyId: v.string(),
  algorithm: signingAlgorithmValidator,
  publicKey: v.string(),
  publicKeyFingerprint: v.string(),
  secretDigest: v.optional(v.string()),
  scopes: v.array(v.string()),
  status: serviceIdentityStatusValidator,
  version: v.number(),
  createdAt: v.number(),
  updatedAt: v.number(),
  expiresAt: v.optional(v.number()),
  lastUsedAt: v.optional(v.number()),
  rotation: v.optional(rotationValidator),
  revokedAt: v.optional(v.number()),
  revokedReason: v.optional(v.string()),
  suspendedAt: v.optional(v.number()),
  suspendedReason: v.optional(v.string()),
  auditMetadata: v.optional(auditMetadataValidator),
});

/**
 * The verification material returned to the ingress handler. It intentionally
 * excludes `secretDigest` and every other non-verification field.
 */
export const verificationMaterialValidator = v.object({
  keyId: v.string(),
  algorithm: signingAlgorithmValidator,
  publicKey: v.string(),
  status: serviceIdentityStatusValidator,
  tenantId: v.id("tenants"),
  connectedSystemId: v.id("connectedSystems"),
  environment: environmentValidator,
  scopes: v.array(v.string()),
  version: v.number(),
  expiresAt: v.optional(v.number()),
  rotation: v.optional(rotationValidator),
});

/** Outcome returned by the internal `authorize` mutation. */
export const authorizeOutcomeValidator = v.object({
  outcome: v.union(v.literal("allow"), v.literal("deny")),
  reasonCode: v.string(),
  normalizedCode: v.string(),
  httpStatus: v.number(),
  retryAfterSeconds: v.optional(v.number()),
  receipt: v.optional(authorizeReceiptValidator),
});

/** Stored emergency-control document. */
export const emergencyControlViewValidator = v.object({
  _id: v.id("emergencyControls"),
  _creationTime: v.number(),
  scope: emergencyScopeValidator,
  targetKey: v.string(),
  active: v.boolean(),
  reason: v.string(),
  issuedBy: v.string(),
  issuedAt: v.number(),
  liftedAt: v.optional(v.number()),
  liftedBy: v.optional(v.string()),
  expiresAt: v.optional(v.number()),
  correlationId: v.string(),
});

/** Stored rate-limit policy document. */
export const rateLimitPolicyViewValidator = v.object({
  _id: v.id("rateLimitPolicies"),
  _creationTime: v.number(),
  scope: rateLimitScopeValidator,
  targetKey: v.string(),
  limit: v.number(),
  windowMs: v.number(),
  status: statusValidator,
  createdAt: v.number(),
  updatedAt: v.number(),
});
