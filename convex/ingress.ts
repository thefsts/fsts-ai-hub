/**
 * FSTS AI Hub — Governed ingress internal functions.
 *
 * The HTTP action in `convex/http.ts` calls only the internal functions here:
 *   - `lookupIdentity`  — verification material for a key ID (no secrets)
 *   - `authorize`       — the atomic authorization decision + persistence
 *   - `recordDenial`    — audit persistence for pre-authorization denials
 *   - `cleanupExpired*` — bounded, index-backed retention cleanup
 *
 * `authorize` runs as a single serializable mutation, so the nonce claim,
 * rate-limit increments, idempotency record, and audit event are committed
 * together or not at all. Concurrent replay attempts cannot both succeed.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { appendIngressAuditEvent } from "./lib/audit";
import { canonicalJson, sha256Hex } from "./lib/canonical";
import {
  CLEANUP_BATCH_LIMIT,
  IDEMPOTENCY_TTL_MS,
  INGRESS_POLICY_VERSION,
  NONCE_TTL_MS,
  RECEIPT_TTL_MS,
  SIGNED_REQUEST_CONTRACT_VERSION,
} from "./lib/config";
import {
  findIdentityByKeyId,
  identityStatusReason,
  isControlActive,
} from "./lib/identity";
import { evaluateRateLimits } from "./lib/rateLimit";
import { normalizeReason, REASONS } from "./lib/reasons";
import {
  authorizeOutcomeValidator,
  verificationMaterialValidator,
} from "./lib/validators";

function denyOutcome(reasonCode: string, retryAfterSeconds?: number) {
  const normalized = normalizeReason(reasonCode);
  return {
    outcome: "deny" as const,
    reasonCode,
    normalizedCode: normalized.code,
    httpStatus: normalized.httpStatus,
    ...(retryAfterSeconds !== undefined ? { retryAfterSeconds } : {}),
  };
}

/**
 * Return the verification material for a key ID. Intentionally excludes
 * `secretDigest` and every non-verification field. Returns `null` for an
 * unknown key so the caller fails closed.
 */
export const lookupIdentity = internalQuery({
  args: { keyId: v.string() },
  returns: v.union(v.null(), verificationMaterialValidator),
  handler: async (ctx, args) => {
    const identity = await findIdentityByKeyId(ctx, args.keyId);
    if (identity === null) return null;
    return {
      keyId: identity.keyId,
      algorithm: identity.algorithm,
      publicKey: identity.publicKey,
      status: identity.status,
      tenantId: identity.tenantId,
      connectedSystemId: identity.connectedSystemId,
      environment: identity.environment,
      scopes: identity.scopes,
      version: identity.version,
      ...(identity.expiresAt !== undefined
        ? { expiresAt: identity.expiresAt }
        : {}),
      ...(identity.rotation !== undefined
        ? { rotation: identity.rotation }
        : {}),
    };
  },
});

/**
 * Atomically authorize an authenticated request and persist the decision.
 *
 * The handler has already validated the envelope, body digest, identity
 * lookup, algorithm binding, cryptographic signature, and freshness. This
 * mutation enforces the remaining policy in a fixed order:
 *
 *   identity lifecycle → tenant/system/environment binding → capability scope
 *   → emergency controls → rate limits → nonce claim → idempotency → receipt
 *
 * Every outcome (allow or deny) appends a tenant-attributed audit event.
 */
export const authorize = internalMutation({
  args: {
    keyId: v.string(),
    algorithm: v.string(),
    method: v.string(),
    path: v.string(),
    timestamp: v.number(),
    nonce: v.string(),
    bodyDigest: v.string(),
    correlationId: v.string(),
    idempotencyKey: v.string(),
    organization: v.string(),
    tenant: v.string(),
    connectedSystem: v.string(),
    environment: v.string(),
    requestedCapability: v.string(),
    aiIdentityKey: v.optional(v.string()),
  },
  returns: authorizeOutcomeValidator,
  handler: async (ctx, args) => {
    const now = Date.now();
    const identity = await findIdentityByKeyId(ctx, args.keyId);
    if (identity === null) {
      // The handler already audited the unknown key; fail closed regardless.
      return denyOutcome(REASONS.unknownServiceIdentity);
    }

    const tenantId = identity.tenantId;
    const connectedSystemId = identity.connectedSystemId;

    const deny = async (
      reasonCode: string,
      metadata?: Record<string, string>,
      retryAfterSeconds?: number,
    ) => {
      await appendIngressAuditEvent(ctx, {
        tenantId,
        connectedSystemId,
        correlationId: args.correlationId,
        eventType: "execution.authorize.denied",
        actorKey: args.keyId,
        outcome: "denied",
        reasonCode,
        policyVersion: INGRESS_POLICY_VERSION,
        environment: args.environment,
        ...(metadata !== undefined ? { metadata } : {}),
      });
      return denyOutcome(reasonCode, retryAfterSeconds);
    };

    // Defense in depth: the handler already bound the algorithm.
    if (identity.algorithm !== args.algorithm) {
      return await deny(REASONS.algorithmMismatch);
    }

    // Identity lifecycle: revoked / disabled / suspended / expired / rotation.
    const statusReason = identityStatusReason(identity, now);
    if (statusReason !== null) {
      return await deny(statusReason);
    }

    // Tenant / connected-system / environment binding.
    const org = await ctx.db
      .query("organizations")
      .withIndex("by_external_key", (q) =>
        q.eq("externalKey", args.organization),
      )
      .unique();
    if (org === null || org._id !== identity.organizationId) {
      return await deny(REASONS.tenantNotAllowed);
    }
    const tenant = await ctx.db
      .query("tenants")
      .withIndex("by_organization_id_and_external_key", (q) =>
        q.eq("organizationId", org._id).eq("externalKey", args.tenant),
      )
      .unique();
    if (tenant === null) {
      return await deny(REASONS.unknownTenant);
    }
    if (tenant._id !== identity.tenantId) {
      return await deny(REASONS.tenantNotAllowed);
    }
    const system = await ctx.db
      .query("connectedSystems")
      .withIndex("by_tenant_id_and_external_key", (q) =>
        q.eq("tenantId", tenant._id).eq("externalKey", args.connectedSystem),
      )
      .unique();
    if (system === null) {
      return await deny(REASONS.unknownConnectedSystem);
    }
    if (system._id !== identity.connectedSystemId) {
      return await deny(REASONS.connectedSystemNotAllowed);
    }
    if (args.environment !== identity.environment) {
      return await deny(REASONS.environmentNotAllowed);
    }
    if (tenant.status !== "active") {
      return await deny(REASONS.tenantSuspended);
    }
    if (system.status !== "active") {
      return await deny(REASONS.systemSuspended);
    }

    // Capability scope.
    if (!identity.scopes.includes(args.requestedCapability)) {
      return await deny(REASONS.missingScope);
    }

    // Emergency controls override every rate-limit allowance.
    const globalControl = await ctx.db
      .query("emergencyControls")
      .withIndex("by_scope_and_target_key_and_active", (q) =>
        q.eq("scope", "global").eq("targetKey", "global").eq("active", true),
      )
      .first();
    if (globalControl !== null && isControlActive(globalControl, now)) {
      return await deny(REASONS.globalStop);
    }
    const tenantControl = await ctx.db
      .query("emergencyControls")
      .withIndex("by_scope_and_target_key_and_active", (q) =>
        q.eq("scope", "tenant").eq("targetKey", tenant._id).eq("active", true),
      )
      .first();
    if (tenantControl !== null && isControlActive(tenantControl, now)) {
      return await deny(REASONS.tenantSuspended);
    }
    const systemControl = await ctx.db
      .query("emergencyControls")
      .withIndex("by_scope_and_target_key_and_active", (q) =>
        q
          .eq("scope", "connected_system")
          .eq("targetKey", system._id)
          .eq("active", true),
      )
      .first();
    if (systemControl !== null && isControlActive(systemControl, now)) {
      return await deny(REASONS.systemSuspended);
    }
    const identityControl = await ctx.db
      .query("emergencyControls")
      .withIndex("by_scope_and_target_key_and_active", (q) =>
        q
          .eq("scope", "service_identity")
          .eq("targetKey", identity._id)
          .eq("active", true),
      )
      .first();
    if (identityControl !== null && isControlActive(identityControl, now)) {
      return await deny(REASONS.identityEmergencySuspended);
    }

    // Rate limits (server-side, persisted, concurrency-safe).
    const rateResult = await evaluateRateLimits(ctx, {
      now,
      identityId: identity._id,
      tenantId: tenant._id,
      connectedSystemId: system._id,
      requestedCapability: args.requestedCapability,
    });
    if (!rateResult.allowed) {
      return await deny(
        REASONS.rateLimited,
        { scope: rateResult.scope },
        rateResult.retryAfterSeconds,
      );
    }

    // Atomic nonce claim. The nonce is scoped to identity + tenant + system.
    const nonceScopeKey = `nonce:${identity._id}|${tenant._id}|${system._id}`;
    const existingNonce = await ctx.db
      .query("serviceRequestNonces")
      .withIndex("by_scope_key_and_nonce", (q) =>
        q.eq("scopeKey", nonceScopeKey).eq("nonce", args.nonce),
      )
      .unique();
    if (existingNonce !== null) {
      return await deny(REASONS.replayDetected);
    }
    await ctx.db.insert("serviceRequestNonces", {
      scopeKey: nonceScopeKey,
      nonce: args.nonce,
      claimedAt: now,
      expiresAt: now + NONCE_TTL_MS,
      correlationId: args.correlationId,
    });

    // Durable idempotency.
    const idemScopeKey = `idem:${identity._id}|${tenant._id}|${system._id}`;
    const requestDigest = await sha256Hex(
      canonicalJson({
        method: args.method,
        path: args.path,
        bodyDigest: args.bodyDigest,
        organization: args.organization,
        tenant: args.tenant,
        connectedSystem: args.connectedSystem,
        environment: args.environment,
        requestedCapability: args.requestedCapability,
      }),
    );
    const existingIdem = await ctx.db
      .query("ingressIdempotencyRecords")
      .withIndex("by_scope_key_and_idempotency_key", (q) =>
        q
          .eq("scopeKey", idemScopeKey)
          .eq("idempotencyKey", args.idempotencyKey),
      )
      .unique();

    if (existingIdem !== null && existingIdem.expiresAt > now) {
      if (existingIdem.requestDigest !== requestDigest) {
        return await deny(REASONS.idempotencyConflict);
      }
      await appendIngressAuditEvent(ctx, {
        tenantId,
        connectedSystemId,
        correlationId: args.correlationId,
        eventType: "execution.authorize.allowed",
        actorKey: args.keyId,
        outcome: "allowed",
        reasonCode: REASONS.idempotencyReplay,
        policyVersion: INGRESS_POLICY_VERSION,
        environment: args.environment,
        metadata: { replayed: "true" },
      });
      return {
        outcome: "allow" as const,
        reasonCode: REASONS.idempotencyReplay,
        normalizedCode: "authorized",
        httpStatus: 200,
        receipt: { ...existingIdem.receipt, replayed: true },
      };
    }
    if (existingIdem !== null && existingIdem.expiresAt <= now) {
      await ctx.db.delete(existingIdem._id);
    }

    // Build and persist the redacted receipt.
    const receipt = {
      contractVersion: SIGNED_REQUEST_CONTRACT_VERSION,
      decision: "allow" as const,
      reasonCode: REASONS.authorized,
      policyVersion: INGRESS_POLICY_VERSION,
      correlationId: args.correlationId,
      idempotencyKey: args.idempotencyKey,
      organizationKey: args.organization,
      tenantKey: args.tenant,
      connectedSystemKey: args.connectedSystem,
      environment: args.environment,
      requestedCapability: args.requestedCapability,
      authorizedScopes: identity.scopes,
      issuedAt: now,
      expiresAt: now + RECEIPT_TTL_MS,
    };

    await ctx.db.insert("ingressIdempotencyRecords", {
      scopeKey: idemScopeKey,
      idempotencyKey: args.idempotencyKey,
      requestDigest,
      status: "completed",
      correlationId: args.correlationId,
      receipt,
      createdAt: now,
      updatedAt: now,
      expiresAt: now + IDEMPOTENCY_TTL_MS,
    });

    await ctx.db.patch(identity._id, { lastUsedAt: now });

    await appendIngressAuditEvent(ctx, {
      tenantId,
      connectedSystemId,
      correlationId: args.correlationId,
      eventType: "execution.authorize.allowed",
      actorKey: args.keyId,
      outcome: "allowed",
      reasonCode: REASONS.authorized,
      policyVersion: INGRESS_POLICY_VERSION,
      environment: args.environment,
      metadata: { capability: args.requestedCapability },
    });

    return {
      outcome: "allow" as const,
      reasonCode: REASONS.authorized,
      normalizedCode: "authorized",
      httpStatus: 200,
      receipt,
    };
  },
});

/**
 * Persist an audit event for a denial that happened before the authorization
 * mutation ran (structural, cryptographic, freshness). Tenant attribution is
 * only supplied when the identity was already authenticated.
 */
export const recordDenial = internalMutation({
  args: {
    correlationId: v.string(),
    keyId: v.string(),
    reasonCode: v.string(),
    environment: v.optional(v.string()),
    tenantId: v.optional(v.id("tenants")),
    connectedSystemId: v.optional(v.id("connectedSystems")),
    metadata: v.record(v.string(), v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await appendIngressAuditEvent(ctx, {
      ...(args.tenantId !== undefined ? { tenantId: args.tenantId } : {}),
      ...(args.connectedSystemId !== undefined
        ? { connectedSystemId: args.connectedSystemId }
        : {}),
      correlationId: args.correlationId,
      eventType: "execution.authorize.denied",
      actorKey: args.keyId,
      outcome: "denied",
      reasonCode: args.reasonCode,
      policyVersion: INGRESS_POLICY_VERSION,
      ...(args.environment !== undefined
        ? { environment: args.environment }
        : {}),
      metadata: args.metadata,
    });
    return null;
  },
});

/** Bounded, index-backed cleanup of expired nonce records. */
export const cleanupExpiredNonces = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("serviceRequestNonces")
      .withIndex("by_expires_at", (q) => q.lt("expiresAt", now))
      .take(CLEANUP_BATCH_LIMIT);
    for (const row of expired) {
      await ctx.db.delete(row._id);
    }
    return expired.length;
  },
});

/** Bounded, index-backed cleanup of expired idempotency records. */
export const cleanupExpiredIdempotency = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("ingressIdempotencyRecords")
      .withIndex("by_expires_at", (q) => q.lt("expiresAt", now))
      .take(CLEANUP_BATCH_LIMIT);
    for (const row of expired) {
      await ctx.db.delete(row._id);
    }
    return expired.length;
  },
});

/** Bounded, index-backed cleanup of expired rate-limit buckets. */
export const cleanupExpiredRateLimits = internalMutation({
  args: {},
  returns: v.number(),
  handler: async (ctx) => {
    const now = Date.now();
    const expired = await ctx.db
      .query("ingressRateLimits")
      .withIndex("by_expires_at", (q) => q.lt("expiresAt", now))
      .take(CLEANUP_BATCH_LIMIT);
    for (const row of expired) {
      await ctx.db.delete(row._id);
    }
    return expired.length;
  },
});
