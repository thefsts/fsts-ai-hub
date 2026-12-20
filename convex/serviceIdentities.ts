/**
 * FSTS AI Hub — Service identity lifecycle (internal only).
 *
 * Every function here is an `internalMutation` or `internalQuery`. There is no
 * public CRUD surface: an external caller can never register, activate, rotate,
 * revoke, suspend, expire, or read a service identity directly. Administrative
 * lifecycle operations are invoked server-side only.
 *
 * Security invariants enforced here:
 *   - `keyId` is globally unique; registration fails if it already exists.
 *   - A tenant must belong to the organization and a connected system must
 *     belong to the tenant; cross-tenant / cross-system registration fails.
 *   - A revoked identity is terminal and cannot be reactivated.
 *   - Plaintext secrets and private keys are never accepted or stored; only a
 *     public verification key (and an optional legacy `secretDigest`) is kept.
 *   - Every state change bumps `version` and `updatedAt` for auditability.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import {
  environmentValidator,
  serviceIdentityViewValidator,
  signingAlgorithmValidator,
} from "./lib/validators";

const keyIdArg = v.string();
const scopesArg = v.array(v.string());

/**
 * Strip Convex system fields from a document so it can be passed to
 * `ctx.db.replace`.
 */
function withoutSystemFields<T extends { _id: unknown; _creationTime: number }>(
  doc: T,
): Omit<T, "_id" | "_creationTime"> {
  const { _id, _creationTime, ...rest } = doc;
  void _id;
  void _creationTime;
  return rest;
}

/** Register a new service identity in the `active` state. */
export const register = internalMutation({
  args: {
    organizationId: v.id("organizations"),
    tenantId: v.id("tenants"),
    connectedSystemId: v.id("connectedSystems"),
    environment: environmentValidator,
    keyId: keyIdArg,
    algorithm: signingAlgorithmValidator,
    publicKey: v.string(),
    publicKeyFingerprint: v.string(),
    secretDigest: v.optional(v.string()),
    scopes: scopesArg,
    expiresAt: v.optional(v.number()),
    registeredBy: v.string(),
    correlationId: v.string(),
  },
  returns: v.id("serviceIdentities"),
  handler: async (ctx, args) => {
    const now = Date.now();

    // keyId must be globally unique so key lookup is unambiguous.
    const existing = await ctx.db
      .query("serviceIdentities")
      .withIndex("by_key_id", (q) => q.eq("keyId", args.keyId))
      .first();
    if (existing !== null) {
      throw new Error("service identity keyId already exists");
    }

    // Tenant must belong to the organization; system must belong to the tenant.
    const tenant = await ctx.db.get(args.tenantId);
    if (tenant === null || tenant.organizationId !== args.organizationId) {
      throw new Error("tenant does not belong to organization");
    }
    const system = await ctx.db.get(args.connectedSystemId);
    if (system === null || system.tenantId !== args.tenantId) {
      throw new Error("connected system does not belong to tenant");
    }

    return await ctx.db.insert("serviceIdentities", {
      organizationId: args.organizationId,
      tenantId: args.tenantId,
      connectedSystemId: args.connectedSystemId,
      environment: args.environment,
      keyId: args.keyId,
      algorithm: args.algorithm,
      publicKey: args.publicKey,
      publicKeyFingerprint: args.publicKeyFingerprint,
      ...(args.secretDigest !== undefined
        ? { secretDigest: args.secretDigest }
        : {}),
      scopes: args.scopes,
      status: "active",
      version: 1,
      createdAt: now,
      updatedAt: now,
      ...(args.expiresAt !== undefined ? { expiresAt: args.expiresAt } : {}),
      auditMetadata: {
        registeredBy: args.registeredBy,
        correlationId: args.correlationId,
      },
    });
  },
});

/** Activate (or reactivate) a non-revoked identity. */
export const activate = internalMutation({
  args: {
    id: v.id("serviceIdentities"),
    correlationId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const identity = await ctx.db.get(args.id);
    if (identity === null) throw new Error("service identity not found");
    if (identity.status === "revoked") {
      throw new Error("revoked service identity cannot be reactivated");
    }
    const now = Date.now();
    const next = {
      ...withoutSystemFields(identity),
      status: "active" as const,
      version: identity.version + 1,
      updatedAt: now,
    };
    delete next.suspendedAt;
    delete next.suspendedReason;
    await ctx.db.replace(args.id, next);
    return null;
  },
});

/**
 * Rotate a key. A successor identity is created with the new key material and
 * the old identity enters a bounded grace window (`graceEndsAt`) during which
 * both keys verify. After the grace window the old key is rejected.
 */
export const rotate = internalMutation({
  args: {
    id: v.id("serviceIdentities"),
    successorKeyId: v.string(),
    newPublicKey: v.string(),
    newPublicKeyFingerprint: v.string(),
    graceEndsAt: v.number(),
    correlationId: v.string(),
  },
  returns: v.id("serviceIdentities"),
  handler: async (ctx, args) => {
    const now = Date.now();
    const current = await ctx.db.get(args.id);
    if (current === null) throw new Error("service identity not found");
    if (current.status === "revoked") {
      throw new Error("revoked service identity cannot be rotated");
    }

    const clash = await ctx.db
      .query("serviceIdentities")
      .withIndex("by_key_id", (q) => q.eq("keyId", args.successorKeyId))
      .first();
    if (clash !== null) {
      throw new Error("successor keyId already exists");
    }

    const successorId = await ctx.db.insert("serviceIdentities", {
      organizationId: current.organizationId,
      tenantId: current.tenantId,
      connectedSystemId: current.connectedSystemId,
      environment: current.environment,
      keyId: args.successorKeyId,
      algorithm: current.algorithm,
      publicKey: args.newPublicKey,
      publicKeyFingerprint: args.newPublicKeyFingerprint,
      ...(current.secretDigest !== undefined
        ? { secretDigest: current.secretDigest }
        : {}),
      scopes: current.scopes,
      status: "active",
      version: 1,
      createdAt: now,
      updatedAt: now,
      ...(current.expiresAt !== undefined
        ? { expiresAt: current.expiresAt }
        : {}),
      auditMetadata: {
        registeredBy: "rotation",
        correlationId: args.correlationId,
      },
    });

    await ctx.db.patch(args.id, {
      rotation: {
        rotatedAt: now,
        successorKeyId: args.successorKeyId,
        graceEndsAt: args.graceEndsAt,
      },
      version: current.version + 1,
      updatedAt: now,
    });

    return successorId;
  },
});

/** Revoke an identity. Revocation is terminal. */
export const revoke = internalMutation({
  args: {
    id: v.id("serviceIdentities"),
    reason: v.string(),
    correlationId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const identity = await ctx.db.get(args.id);
    if (identity === null) throw new Error("service identity not found");
    if (identity.status === "revoked") return null;
    const now = Date.now();
    await ctx.db.patch(args.id, {
      status: "revoked",
      revokedAt: now,
      revokedReason: args.reason,
      version: identity.version + 1,
      updatedAt: now,
    });
    return null;
  },
});

/** Suspend an identity (reversible). */
export const suspend = internalMutation({
  args: {
    id: v.id("serviceIdentities"),
    reason: v.string(),
    correlationId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const identity = await ctx.db.get(args.id);
    if (identity === null) throw new Error("service identity not found");
    if (identity.status === "revoked") {
      throw new Error("revoked service identity cannot be suspended");
    }
    const now = Date.now();
    await ctx.db.patch(args.id, {
      status: "suspended",
      suspendedAt: now,
      suspendedReason: args.reason,
      version: identity.version + 1,
      updatedAt: now,
    });
    return null;
  },
});

/** Expire an identity immediately by setting `expiresAt` to the server time. */
export const expire = internalMutation({
  args: {
    id: v.id("serviceIdentities"),
    correlationId: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const identity = await ctx.db.get(args.id);
    if (identity === null) throw new Error("service identity not found");
    const now = Date.now();
    await ctx.db.patch(args.id, {
      expiresAt: now,
      version: identity.version + 1,
      updatedAt: now,
    });
    return null;
  },
});

/** Record the last time an identity was used to authenticate a request. */
export const recordLastUsed = internalMutation({
  args: {
    id: v.id("serviceIdentities"),
    at: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const identity = await ctx.db.get(args.id);
    if (identity === null) throw new Error("service identity not found");
    await ctx.db.patch(args.id, {
      lastUsedAt: args.at ?? Date.now(),
    });
    return null;
  },
});

/** Retrieve a service identity by document id. */
export const getById = internalQuery({
  args: { id: v.id("serviceIdentities") },
  returns: v.union(v.null(), serviceIdentityViewValidator),
  handler: async (ctx, args) => {
    return await ctx.db.get(args.id);
  },
});

/** List service identities for a tenant. Bounded. */
export const listByTenant = internalQuery({
  args: {
    tenantId: v.id("tenants"),
    limit: v.optional(v.number()),
  },
  returns: v.array(serviceIdentityViewValidator),
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 100, 1), 500);
    return await ctx.db
      .query("serviceIdentities")
      .withIndex("by_tenant_id", (q) => q.eq("tenantId", args.tenantId))
      .take(limit);
  },
});

/** List service identities for a tenant in a given lifecycle status. Bounded. */
export const listByTenantAndStatus = internalQuery({
  args: {
    tenantId: v.id("tenants"),
    status: v.union(
      v.literal("active"),
      v.literal("suspended"),
      v.literal("revoked"),
      v.literal("disabled"),
    ),
    limit: v.optional(v.number()),
  },
  returns: v.array(serviceIdentityViewValidator),
  handler: async (ctx, args) => {
    const limit = Math.min(Math.max(args.limit ?? 100, 1), 500);
    return await ctx.db
      .query("serviceIdentities")
      .withIndex("by_tenant_id_and_status", (q) =>
        q.eq("tenantId", args.tenantId).eq("status", args.status),
      )
      .take(limit);
  },
});
