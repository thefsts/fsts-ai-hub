# FSTS AI Hub — Service Onboarding

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 Chat 1 (implemented and tested in the repository; not deployed)

## 1. Purpose

This document describes how a connected system onboards a machine-to-machine
service identity to the FSTS AI Hub and how it signs requests to the governed
ingress `POST /v1/executions/authorize`.

The onboarding flow is **implemented and tested** in the repository. It has not
been deployed to the Convex deployment and has not been independently verified
live. The administrative lifecycle operations are internal Convex mutations; there
is no public registration or administration API.

## 2. Trust model in one paragraph

Each service identity owns an ECDSA P-256 key pair. The service generates and
keeps the private key; the Hub stores only the public verification key (SPKI DER,
base64url) and a SHA-256 fingerprint. Requests are signed over a deterministic,
versioned canonical string and the body is bound through a SHA-256 digest. The
Hub verifies the signature, freshness, nonce, idempotency, tenant/system/
environment/scope authorization, emergency controls, and rate limits before it
returns a redacted authorization receipt. The Hub never stores the private key,
a plaintext secret, or a shared signing secret. See
`docs/decisions/0008-signed-request-cryptography.md`.

## 3. Prerequisites

Before onboarding, the following must already exist in the Hub:

- an organization (`organizations`),
- a tenant owned by that organization (`tenants`),
- a connected system owned by that tenant (`connectedSystems`).

The connected system's `environment` and the tenant's `ownershipKind` are
recorded on those rows. A tenant must belong to the organization and a connected
system must belong to the tenant; registration rejects a mismatch.

## 4. Step 1 — Generate the key pair (service side)

The service generates an ECDSA P-256 key pair in its own runtime or custody
system. The private key never leaves the service.

```js
const keyPair = await crypto.subtle.generateKey(
  { name: "ECDSA", namedCurve: "P-256" },
  true,
  ["sign", "verify"],
);

// Public verification key: SPKI DER, base64url (no padding).
const spki = await crypto.subtle.exportKey("spki", keyPair.publicKey);
const publicKey = Buffer.from(spki).toString("base64url");

// SHA-256 fingerprint of the SPKI DER bytes, lowercase hex.
const fpBytes = await crypto.subtle.digest("SHA-256", spki);
const publicKeyFingerprint = Buffer.from(fpBytes).toString("hex");
```

Keep `keyPair.privateKey` in the service's own secret custody. Never commit it,
log it, or send it to the Hub.

## 5. Step 2 — Register the service identity (Hub operator, internal)

Registration is an internal Convex mutation, invoked server-side by an operator
with deployment access:

```ts
await ctx.runMutation(internal.serviceIdentities.register, {
  organizationId,
  tenantId,
  connectedSystemId,
  environment: "production", // development | staging | production
  keyId: "svc_fsts_core_0001", // globally unique, 8–128 chars
  algorithm: "ecdsa-p256-sha256",
  publicKey, // base64url SPKI DER
  publicKeyFingerprint, // 64 lowercase hex
  scopes: ["execution:authorize"],
  expiresAt, // optional epoch ms
  registeredBy: "operator:alice",
  correlationId,
});
```

`register` enforces:

- `keyId` is globally unique (a duplicate is rejected),
- the tenant belongs to the organization,
- the connected system belongs to the tenant,
- the identity starts in `active` status at `version: 1`,
- only the public key and fingerprint are stored.

A `secretDigest` argument is accepted only for legacy compatibility and is never
used to verify a request. Do not supply one for new identities.

## 6. Step 3 — Build and sign a request

The canonical contract lives in `packages/contracts/src/signed-request.ts`. The
Convex runtime mirrors the same canonicalization in `convex/lib/canonical.ts`;
both are pinned to identical fixed vectors by tests.

### 6.1 Payload

The payload carries the execution-specific facts only. Identity and scope fields
live in the envelope so the signature covers them.

```json
{
  "aiIdentityKey": "ai_support",
  "agentVersion": "1.0.0",
  "workflowKey": "wf_intake",
  "dataClassification": "internal",
  "maximumCostMicros": 250000,
  "currency": "USD",
  "requestedAt": 1700000000000
}
```

### 6.2 Body digest

`bodyDigest` is SHA-256 over the **canonical JSON** of the payload (object keys
sorted, `undefined` members dropped, no whitespace), lowercase hex.

### 6.3 Envelope

```json
{
  "contractVersion": "1.0",
  "keyId": "svc_fsts_core_0001",
  "algorithm": "ecdsa-p256-sha256",
  "method": "POST",
  "path": "/v1/executions/authorize",
  "timestamp": 1700000000000,
  "nonce": "nonce_0123456789abcdef",
  "bodyDigest": "…64 lowercase hex…",
  "correlationId": "corr_0123456789abcdef",
  "idempotencyKey": "idem_0123456789abcdef",
  "organization": "org_fsts",
  "tenant": "tenant_fsts",
  "connectedSystem": "sys_fsts_core",
  "environment": "production",
  "requestedCapability": "execution:authorize",
  "payload": { … },
  "signature": "…128 lowercase hex…"
}
```

### 6.4 Canonical signed string

The signature covers a newline-joined string with a fixed field order and a
versioned prefix:

```
fsts-ai-hub-signed-request-v1
contractVersion
keyId
algorithm
method        (upper-cased)
path
timestamp
nonce
bodyDigest    (lower-cased)
correlationId
idempotencyKey
organization
tenant
connectedSystem
environment
requestedCapability
```

Sign the UTF-8 bytes of that string with ECDSA P-256 / SHA-256. Encode the raw
64-byte `r || s` signature as 128 lowercase hexadecimal characters.

## 7. Step 4 — Call the ingress

```
POST /v1/executions/authorize
Content-Type: application/json
```

Body: the signed envelope JSON.

Successful response (HTTP 200) is a redacted, versioned authorization receipt.
An authorization receipt proves the Hub authorized the request; it is **not**
proof that a product action executed.

### 7.1 Normalized error codes

The response carries only a normalized error code and HTTP status; specific
verification details are recorded only in the audit event. Examples:

| HTTP | Normalized code          | Typical cause                                                                                     |
| ---- | ------------------------ | ------------------------------------------------------------------------------------------------- |
| 400  | `invalid_request`        | malformed JSON, missing/invalid envelope field                                                    |
| 400  | `unsupported_algorithm`  | algorithm not in the allow-list                                                                   |
| 401  | `authentication_failed`  | unknown key, bad signature, digest mismatch, expired/revoked/suspended identity, expired rotation |
| 401  | `request_expired`        | timestamp older than the skew window                                                              |
| 401  | `request_not_yet_valid`  | timestamp too far in the future                                                                   |
| 401  | `replay_detected`        | nonce already claimed                                                                             |
| 403  | `authorization_denied`   | tenant/system/environment/scope binding or suspended scope                                        |
| 403  | `emergency_stop`         | global stop or matching emergency control                                                         |
| 409  | `idempotency_conflict`   | same idempotency key with a different request digest                                              |
| 413  | `payload_too_large`      | body exceeds the size limit                                                                       |
| 415  | `unsupported_media_type` | content type is not `application/json`                                                            |
| 429  | `rate_limited`           | a rate-limit scope is exhausted (`Retry-After` set)                                               |
| 503  | `internal_error`         | fail-closed verification or persistence failure                                                   |

## 8. Step 5 — Verify the integration

Before production use, the service should verify, against a non-production
deployment or the test suite:

- a valid signed request is accepted and returns a receipt,
- tampering with the body, method, or path is rejected,
- a stale or far-future timestamp is rejected,
- replaying the same nonce is rejected,
- replaying the same idempotency key with the same payload returns the prior
  receipt (`replayed: true`), and with a different payload returns 409,
- a request from the wrong tenant, system, or environment is rejected,
- a request missing the required capability scope is rejected.

The deterministic test suite in `convex/ingress.test.ts` exercises these cases
through the real HTTP router and real ECDSA.

## 9. Current status

| Capability                                 | Classification                        |
| ------------------------------------------ | ------------------------------------- |
| Service identity registration/lifecycle    | implemented and tested                |
| Signed request contract + canonicalization | implemented and tested                |
| Governed ingress endpoint                  | implemented and tested; not deployed  |
| Live Convex deployment of the ingress      | not started (requires authorization)  |
| Public admin/onboarding API                | not started (internal mutations only) |
