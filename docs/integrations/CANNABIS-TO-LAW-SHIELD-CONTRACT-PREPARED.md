# ARMA Cannabis → Law Shield Integration Contract (PREPARED, RECONCILED)

> **Status:** PREPARED — contract only. **Not implemented, not deployed, not certified.**
> **Lane:** FSTS Master Configuration PM — Chat 2 (Batch 010 Addendum 021, P0-03).
> **Supersedes:** the Addendum 020 draft of this document (direct Cannabis → Law Shield topology).
> **Date:** 2026-12-29.
> **Data:** synthetic only. No partner records accessed, no evidence transferred,
> no backups taken, no partner infrastructure touched.

## 1. Purpose and reconciliation mandate

`repos/arma-cannabis-security-logistics/INTEGRATION_CONTRACTS.md` documents three
flows (A: Cannabis → Alert ARMA signed event; B: API Hub → Alert ARMA provisioning;
C: Alert ARMA → API Hub → Cannabis operational events) and states that the
standalone system **never reads another system's database and never imports another
system's backend code**. It references **no Law Shield contract**.

The Addendum 020 draft of this document proposed a **direct** signed
Cannabis → Law Shield connection. That topology conflicts with the approved
centralized architecture in which:

- the **API Hub** owns all external connectivity, provider credentials, and
  outbound integrations (`docs/integrations/API-HUB.md`), and
- the **Compliance Hub** supplies applicable policies, control references, and
  evidence requirements, which the platform **enforces** (`docs/integrations/COMPLIANCE-HUB.md`).

This revision reconciles the contract with that architecture. The direct
topology is **withdrawn** and replaced by a governed egress path through the API
Hub. Any direct partner connection is now documented as an **explicit
architectural exception requiring owner approval** (§3), not as the default design.

The existing **`arma-lawshield.v1`** integration (ARMA System 360 → Law Shield
inbound receiver) is **preserved unchanged** (§4).

## 2. Reconciled topology (contract-only, no shared database)

```
ARMA Cannabis (standalone)            FSTS API Hub                Law Shield (independent partner)
  producer / approval gate  ──────▶  governed egress  ──────▶   /v1/* receiver (perfect-capybara-241)
  (no provider secret)               credential ref only          one ACID mutation
                                     short-lived service token    (matters / evidence / custody)
        ▲                                    │                            │
        │                                    │  Compliance Hub            │
        │                                    │  policy / control /        │
        │                                    ▼  evidence references       │
        │                            Compliance Hub  ◀────────────────────┘
        └────────────── signed receipt (via API Hub) ─────────────────────┘
```

- **ARMA Cannabis** is a standalone system (Convex project 3096074). It holds no
  Law Shield credential and never calls Law Shield directly under this contract.
- **API Hub** is the single governed egress: it resolves the credential
  reference, mints the short-lived service token, propagates the correlation ID
  and idempotency key, redacts the response, and fails closed on any contract
  violation (`API-HUB.md` §3–§6).
- **Compliance Hub** supplies the applicable policy/control/evidence references
  for the tenant, connected system, and data classification (`COMPLIANCE-HUB.md`
  §4). It never executes the transfer.
- **Law Shield** is an **independent partner system** with its own Clerk
  instance (`clerk.app.armalawshield.com`, `ins_3IgDQQAggIvxHnSS4c2508O2Bav`)
  and its own Convex deployments (`perfect-capybara-241` production,
  `modest-aardvark-280` development, project 3095920). It performs its **own**
  independent authorization (§15).
- **No shared database. No direct cross-system Convex function calls.**

### 2.1 Contract identity

| Field | Value |
| --- | --- |
| Contract name | `arma-cannabis-lawshield.v1` (proposed, new) |
| Existing contract | `arma-lawshield.v1` — **unchanged** (§4) |
| Producer | ARMA Cannabis standalone server |
| Egress owner | FSTS API Hub (governed) |
| Policy source | FSTS Compliance Hub (references only) |
| Receiver | Law Shield inbound `/v1/*` |
| Transport | API Hub operation request/response envelope (§8) |

## 3. Architectural exception register (direct connection)

The Addendum 020 draft proposed a direct Cannabis → Law Shield signed POST. Under
the approved centralized architecture this is **not permitted by default**. It is
recorded here as an explicit exception so that, if the owner ever wants it, the
decision is deliberate and auditable.

| Field | Value |
| --- | --- |
| Exception ID | `EXC-CANNABIS-LAWSHIELD-DIRECT-001` |
| Proposal | Direct signed Cannabis → Law Shield connection bypassing the API Hub |
| Status | **NOT GRANTED — withdrawn as default.** Requires explicit owner approval. |
| Default path | Cannabis → API Hub → Law Shield (§2) |
| Approval authority | Owner only (FSTS Master Configuration PM) |
| Conditions if ever granted | (a) written owner approval naming the exception; (b) documented reason the API Hub cannot serve the flow; (c) the direct path must still satisfy every requirement in §5–§16; (d) a review date; (e) fail-closed kill switch on both sides. |
| Current decision | The default governed path is the only proposed design. No direct connection is implemented, configured, or tested. |

## 4. Preservation of the existing `arma-lawshield.v1` integration

The existing ARMA System 360 ↔ Law Shield receiver contract
(`repos/lawshield/docs/integrations/arma-receiver-v1.md`) is **preserved
unchanged**. This document does not alter it in any way. For reference, the
frozen wire contract it defines is:

- **Headers:** `x-arma-schema-version: arma-lawshield.v1`, `x-arma-timestamp`
  (epoch ms), `x-arma-nonce`, `x-arma-signature` = HMAC-SHA256 over
  `${schemaVersion}\n${timestamp}\n${nonce}\n${bodyHash}`,
  `x-arma-content-sha256`; ±5 min skew; 1 MiB body cap.
- **Bodies:** closed shapes for `POST /v1/matters` (`MatterHandoffPayload`),
  `POST /v1/evidence` (`EvidenceTransferPayload`),
  `POST /v1/evidence/status` (status query body).
- **Responses:** deterministic `receiptId` + `status` + `acceptedAt`; stable
  sanitized error codes; `409 IDEMPOTENCY_CONFLICT`, `409 NONCE_REPLAY`.
- **Pipeline:** kill switch → secret presence → header/schema/skew → body hash +
  HMAC → closed-shape validation → nonce burn → idempotency resolve →
  authorization chain → matter binding → persistence → minimum-necessary gate →
  receipt → audit.

The Cannabis contract below is a **distinct, additive** contract. It reuses the
same canonical signing form and the same receiver semantics, but it is carried
over the API Hub envelope and adds the requirements in §5–§16. It must not be
implemented by editing `arma-lawshield.v1` code paths or payload shapes.

## 5. Governed service identity and environment binding

| Requirement | Rule |
| --- | --- |
| Service identity | The caller is the **API Hub**, presenting a short-lived service token (`API-HUB.md` §3). ARMA Cannabis holds only a **credential reference**, never a secret value. |
| Credential reference | The API Hub request carries a credential reference, never a credential value (`API-HUB.md` §4). The reference resolves inside the API Hub. |
| Environment binding | Every request is bound to an explicit environment (`development` \| `preview` \| `production`). The API Hub rejects any request whose environment does not match the resolved credential's environment. |
| Tenant binding | Every request carries `tenantId` and `orgId`; the API Hub and Law Shield both reject any mismatch against the provisioned tenant/firm binding. |
| No browser path | The browser never signs, never holds a secret, never calls the API Hub or Law Shield for this flow. Server-to-server only. |
| Key rotation | Service tokens are short-lived; the signing secret (`CANNABIS_TO_LAW_SHIELD_HMAC_SECRET` resolved by the API Hub) is server-side env only and rotatable without a contract change (the receiver accepts a `keyId`). |

## 6. Verified human authorization

Every matter or evidence operation must be traceable to a **verified human**
authorization, not an automated or AI actor.

| Requirement | Rule |
| --- | --- |
| Human authorizer | `authorizationRef` resolves to an authorization record with a non-AI `authorizedByHumanUserId`. |
| Verified identity | The human identity is verified by the originating system's authentication (Clerk session / verified membership). AI or service actors cannot self-authorize. |
| Scope | The authorization names the operation (`matter:create`, `evidence:send`, `evidence:read-status`) and the permitted evidence categories. |
| Time window | `validFrom` / `validUntil` bound the authorization; the receiver denies outside the window (`403 AUTHORIZATION_WINDOW`). |
| Revocation | A revoked authorization fails closed immediately (§14). |

## 7. Per-matter and per-evidence authorization

- **Per-matter:** a matter handoff requires an ACTIVE authorization bound to that
  matter. The receiver never mints a matter from the wire — a firm-side human
  must pre-create the matter and its authorization (§4, step 9).
- **Per-evidence:** each evidence transfer requires its own authorization and
  must fall within the matter's recorded `permittedEvidenceCategories`
  (minimum-necessary ceiling, enforced receiver-side — §4, step 11).
- **No bulk or speculative transfer.** No wildcard matter or evidence scope.
- **Cross-tenant isolation:** an authorization whose tenant/firm does not match
  the payload is denied without revealing existence (`404 AUTHORIZATION_NOT_FOUND`).

## 8. Versioned signed request and receipt contracts

### 8.1 Envelope (over the API Hub)

The API Hub operation request carries the `API-HUB.md` §4 fields: contract
version, operation ID, tenant/organization/environment/connected system,
credential reference (never value), validated operation parameters, data
classification, correlation ID + idempotency key, timeout, request timestamp.
The response carries the `API-HUB.md` §5 fields: contract version, correlation
ID, outcome, status code, redacted payload, error code, retryable flag,
completion timestamp.

### 8.2 Signed request (synthetic fixture)

Signature canonical form (identical to `arma-lawshield.v1`):

```
HMAC_SHA256(secret, "${schemaVersion}\n${timestamp}\n${nonce}\n${bodyHash}")
```

`POST /v1/matters` (synthetic):

```json
{
  "schemaVersion": "arma-cannabis-lawshield.v1",
  "environment": "development",
  "tenantId": "tenant_synthetic_001",
  "orgId": "org_synthetic_cannabis_001",
  "matterRef": "CAN-2026-0001",
  "requestedAt": "2026-12-29T00:00:00Z",
  "summary": "SYNTHETIC — security incident referral",
  "authorizationRef": "authz_synthetic_001",
  "authorizedByHumanUserId": "user_synthetic_human_001",
  "policyRef": "policy_synthetic_001",
  "correlationId": "corr_synthetic_001",
  "idempotencyKey": "idem_synthetic_001",
  "sender": "arma-cannabis",
  "recipient": "law-shield",
  "operation": "matter:create"
}
```

`POST /v1/evidence` (synthetic):

```json
{
  "schemaVersion": "arma-cannabis-lawshield.v1",
  "environment": "development",
  "tenantId": "tenant_synthetic_001",
  "orgId": "org_synthetic_cannabis_001",
  "matterRef": "CAN-2026-0001",
  "evidenceRef": "ev_synthetic_001",
  "sha256": "0000000000000000000000000000000000000000000000000000000000000000",
  "capturedAt": "2026-12-29T00:00:00Z",
  "authorizationRef": "authz_synthetic_001",
  "authorizedByHumanUserId": "user_synthetic_human_001",
  "policyRef": "policy_synthetic_001",
  "correlationId": "corr_synthetic_002",
  "idempotencyKey": "idem_synthetic_002",
  "sender": "arma-cannabis",
  "recipient": "law-shield",
  "operation": "evidence:send"
}
```

### 8.3 Signed receipt (synthetic fixture)

```
${schemaVersion}\n${orgId}\n${matterRef}\n${status}\n${receivedAt}\n${correlationId}
```

signed with `LAW_SHIELD_TO_CANNABIS_HMAC_SECRET` (resolved by the API Hub on the
return path):

```json
{
  "schemaVersion": "arma-cannabis-lawshield.v1",
  "receiptId": "rcpt_synthetic_001",
  "orgId": "org_synthetic_cannabis_001",
  "matterRef": "CAN-2026-0001",
  "status": "ACCEPTED",
  "receivedAt": "2026-12-29T00:00:01Z",
  "correlationId": "corr_synthetic_001",
  "operation": "matter:create",
  "sender": "law-shield",
  "recipient": "arma-cannabis"
}
```

## 9. Sender / recipient / operation / correlation binding

- Every request and receipt carries `sender`, `recipient`, `operation`, and
  `correlationId`. The receiver rejects any request whose `recipient` is not
  `law-shield`, whose `sender` is not `arma-cannabis`, or whose `operation` does
  not match the path (`422`/`403`, stable code).
- `correlationId` propagates end to end through the API Hub, Compliance Hub
  references, Law Shield, and the receipt (`API-HUB.md` §6).
- The `idempotencyKey` is bound to `(path, operation, payload identity)` so a
  reused key with a different payload is `409 IDEMPOTENCY_CONFLICT`.

## 10. Freshness and replay protection

- `x-arma-timestamp` must be within ±5 minutes of receiver time
  (`409 STALE_OR_FUTURE_REQUEST`).
- `x-arma-nonce` (`[A-Za-z0-9_-]{20,128}`) is burned exactly once inside the ACID
  transaction; replay → `409 NONCE_REPLAY`.
- `requestedAt` / `capturedAt` must be within the freshness window and not in the
  future beyond skew.
- Nonce burn window equals the skew window; a burned nonce is never reusable.

## 11. Durable idempotency

- `lawshieldReceiverIdempotency` keyed `(path, idempotencyKey)`.
- Same payload identity → return the **same deterministic receipt** (200,
  idempotent retry). Different payload identity → `409 IDEMPOTENCY_CONFLICT`.
- `receiptId = rcpt_ + hex(sha256(schemaVersion | path | idempotencyKey | bodyHash))`
  — stable across retries so a timeout/reconciliation resolves to the same
  receipt and never discloses twice.
- One ACID mutation per request: a mid-flight crash rolls back every write, so a
  retry re-runs the whole unit atomically.

## 12. Evidence hash verification

- `sha256` is a bare 64-hex or `sha256:`-prefixed digest; anything else is
  `422 INVALID_PAYLOAD_SHAPE`.
- The receiver recomputes/validates the hash against the evidence reference and
  stores `sha256Hash`; a mismatch is a terminal denial (no disclosure).
- The `x-arma-content-sha256` header must match the exact body bytes
  (`401 BODY_HASH_MISMATCH`).

## 13. Chain-of-custody events

- Each accepted matter/evidence write emits a chain-of-custody event with:
  `eventId`, `occurredAt`, `actor` (verified human user id), `serviceIdentity`
  (API Hub), `operation`, `matterRef`, `evidenceRef` (when applicable),
  `sha256`, `correlationId`, `receiptId`.
- Custody attribution is derived from the **verified caller identity**, never
  from a caller-supplied actor field.
- Custody events are append-only and reference-only for audit; they never carry
  raw body bytes or secrets.

## 14. Legal holds, retention and revocation

- **Legal hold:** a matter under `ON_HOLD` is a hard receiver gate — evidence
  transfer for that matter is denied `403 MATTER_ON_HOLD`. The hold is a
  firm-human decision in Law Shield's own workflow.
- **Retention:** receipt rows carry `retentionHorizonAt` (retention clock starts
  at `acceptedAt`, owner-configurable per firm) and `holdReference`. Destruction
  and expiry are not performed by the receiver; it flags the horizon and leaves
  action to the owner-configured retention process.
- **Revocation:** revoking an authorization or a service identity fails closed
  immediately; in-flight requests carrying the revoked reference are denied.
- **Partner data:** no partner records are read, exported, or backed up without
  partner authorization.

## 15. Independent partner authorization

- Law Shield performs its **own** authorization chain independent of ARMA
  Cannabis and the API Hub: it resolves `authorizationRef`, checks tenant/firm
  binding, status, window, capability scope, and non-AI human authorizer.
- ARMA Cannabis and the API Hub may not assert Law Shield-side permission; they
  may only present references. Law Shield's denial is final.
- Cross-tenant denials do not reveal existence.

## 16. Fail-closed inbound and outbound kill switches

| Switch | Owner | Effect |
| --- | --- | --- |
| `CANNABIS_LAW_SHIELD_OUTBOUND_DISABLED=true` | ARMA Cannabis | Stops outbound at the producer. |
| `API_HUB_CANNABIS_LAWSHIELD_DISABLED=true` | API Hub | Stops egress at the API Hub (fail-closed). |
| `LAW_SHIELD_ARMA_INTEGRATION_DISABLED=true` | Law Shield | Stops inbound (`503 INTEGRATION_DISABLED`). |

- Every switch defaults to **fail-closed**: absent configuration, missing secret,
  or unknown state denies the operation.
- Missing signing secret → `503 RECEIVER_NOT_CONFIGURED` (never a permissive
  fallback).

## 17. What is explicitly NOT done

1. No endpoint implemented in any repository (Cannabis, API Hub, or Law Shield).
2. No secret created, rotated, or shared.
3. No synthetic payload transmitted to the live Law Shield receiver.
4. No partner record, evidence, or backup accessed.
5. No merge, deploy, or production activation.
6. No change to the existing `arma-lawshield.v1` integration.
7. No direct Cannabis → Law Shield connection implemented or configured; the
   exception in §3 is **not granted**.

## 18. Activation gate (owner only)

Certification requires, before any claim: (1) owner approval of this reconciled
contract; (2) API Hub governed egress configured with credential references;
(3) Compliance Hub policy/control/evidence references seeded for the synthetic
tenant; (4) HMAC secrets set on the resolved sides; (5) Law Shield firm-side
authorization seed data; (6) an authorised signed end-to-end test with synthetic
data through the API Hub. Until then: **PRODUCTION READY: NO.**
