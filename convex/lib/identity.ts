/**
 * FSTS AI Hub — Service identity lookup and lifecycle helpers.
 *
 * Every read here is backed by an index. Nothing in this module trusts a
 * caller-supplied clock or scope: the caller passes the server time and the
 * resolved identity document.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { REASONS } from "./reasons";

/** Look up a service identity by its globally unique key ID. */
export async function findIdentityByKeyId(
  ctx: QueryCtx,
  keyId: string,
): Promise<Doc<"serviceIdentities"> | null> {
  return await ctx.db
    .query("serviceIdentities")
    .withIndex("by_key_id", (q) => q.eq("keyId", keyId))
    .unique();
}

/**
 * Return the specific denial reason for an identity's lifecycle state, or
 * `null` when the identity is usable at `now`.
 *
 * Order matters: a revoked identity is always revoked, a disabled identity is
 * disabled, a suspended identity is suspended, then expiry and rotation grace
 * are evaluated against the server clock.
 */
export function identityStatusReason(
  identity: Doc<"serviceIdentities">,
  now: number,
): string | null {
  if (identity.status === "revoked") return REASONS.identityRevoked;
  if (identity.status === "disabled") return REASONS.identityDisabled;
  if (identity.status === "suspended") return REASONS.identitySuspended;
  if (identity.expiresAt !== undefined && now >= identity.expiresAt) {
    return REASONS.identityExpired;
  }
  if (identity.rotation !== undefined && now > identity.rotation.graceEndsAt) {
    return REASONS.keyRotationExpired;
  }
  return null;
}

/** True when an emergency control record is currently active at `now`. */
export function isControlActive(
  control: { active: boolean; expiresAt?: number },
  now: number,
): boolean {
  if (!control.active) return false;
  if (control.expiresAt !== undefined && now >= control.expiresAt) return false;
  return true;
}
