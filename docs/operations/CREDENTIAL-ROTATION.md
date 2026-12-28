# FSTS AI Hub — Credential Rotation and Revocation

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 Chat 1 (implemented and tested in the repository; not deployed)

## 1. Purpose

This runbook describes how to rotate, revoke, suspend, reactivate, and expire a
machine-to-machine service identity in the FSTS AI Hub. It covers the
asymmetric signing model selected in
`docs/decisions/0008-signed-request-cryptography.md`.

All lifecycle operations are internal Convex mutations
(`convex/serviceIdentities.ts`). There is no public administration API. They are
invoked server-side by an operator with deployment access.

## 2. Key facts

- **Asymmetric signing.** The service holds an ECDSA P-256 private key; the Hub
  stores only the public verification key and its fingerprint. Rotating a key
  means registering new public key material and retiring the old key material.
- **Key IDs are globally unique.** A key ID cannot be rebound to a different
  tenant or system.
- **Rotation is additive with a bounded grace window.** A successor identity is
  created with new key material; the old identity enters a grace window during
  which both keys verify. After the grace window the old key is rejected with
  `key_rotation_expired` (HTTP 401).
- **Revocation is terminal.** A revoked identity cannot be reactivated,
  suspended, or rotated. Recovery requires registering a new identity.
- **Suspension is reversible.** A suspended identity is denied with
  `identity_suspended` (HTTP 403) and can be reactivated.
- **Expiration is server-evaluated.** `expiresAt` is compared against the server
  clock, never a caller-supplied timestamp.

## 3. Rotation procedure (planned, no downtime)

### 3.1 Prepare

1. The service generates a new ECDSA P-256 key pair and exports the new SPKI DER
   public key (base64url) and its SHA-256 fingerprint. The new private key stays
   in the service's custody.
2. Choose a successor key ID (globally unique) and a grace window end time
   (`graceEndsAt`, epoch ms). The grace window should be long enough for the
   service to deploy the new key and for in-flight requests to drain, and short
   enough to bound the exposure of the old key.

### 3.2 Rotate

Invoke the internal mutation server-side:

```ts
const successorId = await ctx.runMutation(internal.serviceIdentities.rotate, {
  id: oldIdentityId,
  successorKeyId: "svc_fsts_core_0002",
  newPublicKey,
  newPublicKeyFingerprint,
  graceEndsAt,
  correlationId,
});
```

`rotate`:

- rejects a revoked identity,
- rejects a successor key ID that already exists,
- creates the successor identity in `active` status with the same organization,
  tenant, connected system, environment, scopes, and expiration as the old
  identity,
- records `rotation = { rotatedAt, successorKeyId, graceEndsAt }` on the old
  identity and bumps its `version`.

### 3.3 Cut over

1. Deploy the new key to the service and switch it to sign with the successor
   key ID.
2. During the grace window both the old and new key IDs verify, so requests do
   not fail mid-cutover.
3. After the grace window, requests signed with the old key ID are rejected with
   `key_rotation_expired` (HTTP 401). Verify the service is fully on the new key
   before the window closes.

### 3.4 Retire

Once the grace window has passed and the old key is no longer used, revoke the
old identity to make its terminal state explicit (see section 4). Revoking after
the grace window is optional but recommended for audit clarity.

## 4. Revocation procedure (immediate, terminal)

Use revocation when a key is known or suspected to be compromised, or when an
identity is no longer needed.

```ts
await ctx.runMutation(internal.serviceIdentities.revoke, {
  id: identityId,
  reason: "suspected private key compromise",
  correlationId,
});
```

- Revocation sets `status: "revoked"`, records `revokedAt` and `revokedReason`,
  and bumps `version`.
- A revoked identity is denied on the ingress with `identity_revoked` (HTTP 401).
- Revocation is terminal: `activate`, `suspend`, and `rotate` all reject a
  revoked identity. To restore service, register a new identity with a new key
  ID.
- Revocation is idempotent: revoking an already-revoked identity is a no-op.

## 5. Suspension and reactivation (reversible)

Use suspension for a temporary hold that does not require a new key.

```ts
await ctx.runMutation(internal.serviceIdentities.suspend, {
  id: identityId,
  reason: "temporary hold pending review",
  correlationId,
});

await ctx.runMutation(internal.serviceIdentities.activate, {
  id: identityId,
  correlationId,
});
```

- A suspended identity is denied with `identity_suspended` (HTTP 403).
- `activate` clears suspension metadata and returns the identity to `active`.
- `activate` rejects a revoked identity.

## 6. Expiration

Set `expiresAt` at registration (or inherit it on rotation). The ingress compares
`expiresAt` against the server clock and denies an expired identity with
`identity_expired` (HTTP 401). Expiration is a server-side check; a caller can
never extend its own validity. `serviceIdentities.expire` is available for an
operator to mark an identity expired explicitly.

## 7. Emergency controls vs. credential lifecycle

Credential lifecycle changes the identity's own state. Emergency controls
(`emergencyControls`) suspend access at the global, tenant, connected-system, or
service-identity scope without changing the identity document. A global stop
overrides rate-limit allowances and denies with `emergency_stop` (HTTP 403). See
`docs/operations/EMERGENCY-SHUTDOWN.md`.

## 8. Audit and verification

- Every lifecycle mutation bumps `version` and `updatedAt`.
- Registration and rotation record `auditMetadata` (`registeredBy`,
  `correlationId`).
- The ingress writes an `auditEvents` row for every accepted or denied request,
  with a per-tenant `previousHash`/`integrityHash` chain.
- After any rotation or revocation, confirm the old key is rejected and the
  successor (if any) is accepted, using the ingress tests as the reference
  behavior.

## 9. Current status

| Capability                                | Classification                        |
| ----------------------------------------- | ------------------------------------- |
| Register / activate / suspend / expire    | implemented and tested                |
| Rotate with grace window                  | implemented and tested                |
| Revoke (terminal)                         | implemented and tested                |
| Old-key rejection after grace window      | implemented and tested                |
| Live deployment of lifecycle mutations    | not started (requires authorization)  |
| Human-facing admin UI / API for lifecycle | not started (internal mutations only) |
