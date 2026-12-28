# ADR 0008 — Signed Request Cryptography

- Status: Accepted
- Date: 2026-12-20
- Owner: Full Stack Tech & Solutions LLC

## Context

Phase 2 Chat 1 introduces the machine-to-machine ingress boundary
`POST /v1/executions/authorize`. A connected system must prove that a request
was produced by an authorized service identity and was not modified in transit.
The Phase 1 schema carried an optional `secretDigest` field on
`serviceIdentities`, inherited from an earlier sketch of symmetric
authentication.

A one-way digest cannot verify a request signature. If the Hub stores only
`SHA-256(secret)`, it cannot recompute an HMAC over the request because it does
not hold the secret; storing the secret to make HMAC work would put a shared
signing secret in the database, where a database read or backup leak would let
an attacker forge any request for that identity. Treating `secretDigest` as a
signing key would be a security theater control, not authentication.

The Hub must select a real verification design, must not commit private keys or
shared signing secrets, must not invent a secret manager, and must document the
security and rotation tradeoffs.

## Decision

Use **asymmetric request signing with ECDSA P-256 and SHA-256**
(`ecdsa-p256-sha256`), verified with the Web Crypto API (`crypto.subtle`) in the
Convex default runtime.

- **Key custody.** Each service identity generates an ECDSA P-256 key pair
  outside the Hub. The service holds the private key. The Hub stores only the
  public verification key, encoded as SPKI DER in base64url, plus a SHA-256
  fingerprint of that public key. The private key never enters Convex, the
  repository, an audit event, or an idempotency record.
- **Signature format.** The signature is the raw 64-byte `r || s` value encoded
  as 128 lowercase hexadecimal characters. The Hub rejects any other shape.
- **Signed message.** The signature covers a deterministic canonical string
  with a fixed field order and a versioned prefix
  (`fsts-ai-hub-signed-request-v1`). The signed fields are: contract version,
  key ID, signing algorithm, HTTP method (upper-cased), canonical path,
  timestamp, nonce, body digest (lower-cased), correlation ID, idempotency key,
  organization, tenant, connected system, environment, and requested
  capability. The payload is bound through the body digest rather than signed
  directly, so the canonical string stays fixed-size.
- **Body digest.** `bodyDigest` is SHA-256 over the canonical JSON of the
  payload (sorted object keys, `undefined` dropped, no whitespace), encoded as
  64 lowercase hexadecimal characters. The Hub recomputes it and compares in
  constant time.
- **Algorithm allow-list.** The only accepted algorithm is
  `ecdsa-p256-sha256`. An envelope naming any other algorithm is rejected with
  `unsupported_algorithm` before any identity lookup or state change.
- **Algorithm binding.** The algorithm in the envelope must equal the algorithm
  recorded on the service identity. A mismatch is rejected as
  `algorithm_mismatch` (defense in depth; with a single allowed algorithm it is
  unreachable through valid input, but the check exists so adding a second
  algorithm cannot silently weaken binding).
- **`secretDigest`.** The field is retained in the schema as an optional,
  legacy, non-verification attribute. No code path reads it to verify a request.
  It is excluded from the verification material returned to the ingress handler.
  It exists only so existing documents and tests that mention it remain valid;
  it must never be treated as a signing key or a shared secret.

## Why `secretDigest` was retained but not used

- **Retained** because the Phase 1 schema and isolation tests already model the
  field, and removing a persisted optional field is a schema change with no
  security benefit. Keeping it optional preserves compatibility with existing
  documents and makes the migration additive.
- **Not used** because a digest cannot verify an HMAC. Using it would require
  storing the plaintext secret, which contradicts the credential-reference rule
  and the "never store plaintext secrets in Convex" requirement. The ingress
  handler's `lookupIdentity` returns only verification material and explicitly
  omits `secretDigest`.

## Security tradeoffs

- **Database compromise does not yield signing capability.** An attacker who
  reads `serviceIdentities` obtains public keys, which cannot forge signatures.
  This is the primary reason asymmetric signing was chosen over HMAC.
- **No shared secret to leak.** There is no symmetric key that both the Hub and
  every service must hold, so there is no single secret whose disclosure
  compromises all identities.
- **Verification cost.** Each request performs one ECDSA P-256 verification in
  the HTTP action before the authorization mutation. This is acceptable for the
  governed ingress path and keeps the mutation focused on policy and
  persistence.
- **Key management burden moves to the service.** The service operator is
  responsible for generating and protecting the private key. The Hub never
  generates, transports, or recovers it. Onboarding and rotation are documented
  in `docs/security/SERVICE-ONBOARDING.md` and
  `docs/operations/CREDENTIAL-ROTATION.md`.
- **No invented secret manager.** The Hub does not pretend to integrate with a
  secret manager it does not have. Public keys are not secrets and are stored
  directly. Private keys remain with the service operator's own custody
  mechanism.

## Rotation and revocation tradeoffs

- **Rotation is additive.** `serviceIdentities.rotate` creates a successor
  identity with new key material and records a bounded grace window
  (`rotation.graceEndsAt`) on the old identity. Both keys verify during the
  window so a service can cut over without downtime. After the grace window the
  old key is rejected with `key_rotation_expired` (HTTP 401).
- **Revocation is terminal.** A revoked identity cannot be reactivated,
  suspended, or rotated. Recovery requires registering a new identity with a new
  key ID.
- **Suspension is reversible.** A suspended identity is denied with
  `identity_suspended` (HTTP 403) and can be reactivated.
- **Expiration is server-evaluated.** `expiresAt` is compared against the
  server clock, never a caller-supplied timestamp.
- **Key IDs are globally unique.** Registration rejects a duplicate key ID, so a
  key ID cannot be silently rebound to a different tenant or system.

## Alternatives Considered

- **HMAC with a server-side secret reference.** Rejected for this phase: the
  Hub has no approved secret manager to resolve a reference, and storing the
  shared secret in Convex would make a database read equivalent to signing
  capability. It remains a possible future option only if a real secret manager
  is introduced and the reference is resolved server-side at verification time.
- **Treating `secretDigest` as an HMAC key.** Rejected: a one-way digest cannot
  verify an HMAC; this would be a fake control.
- **Ed25519.** Rejected for this phase: Web Crypto support varies across
  runtimes; ECDSA P-256 with SHA-256 is available in the Convex default runtime
  and is widely supported by client libraries.
- **Symmetric shared secret stored encrypted in Convex.** Rejected: introduces
  key-management complexity and a decryption path inside the Hub without a
  secret manager.

## Consequences

- The canonical signed-string format and canonical JSON serialization are
  versioned contracts. Changing field order, the prefix, or the algorithm list
  is a breaking change requiring a new contract version and compatibility tests.
- Fixed-vector tests in `packages/contracts/src/signed-request.test.ts` and
  `convex/signed-request.test.ts` pin the canonicalization output and digests so
  the contract package and the Convex bundle cannot drift.
- Adding a second signing algorithm requires extending the allow-list, the
  identity algorithm binding, and the verification dispatch, with tests for
  every algorithm.
