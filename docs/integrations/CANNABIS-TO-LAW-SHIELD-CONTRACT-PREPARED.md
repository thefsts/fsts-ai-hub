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

> **Addendum 022 (P0-07) correction.** The Addendum 021 draft signed only
> `${schemaVersion}`, `${orgId}`, `${matterRef}`, `${status}`, `${receivedAt}`
> and `${correlationId}`. `receiptId`, `operation`, `sender`, `recipient`,
> `idempotencyKey`, `evidenceRef`, `sha256`, `environment`, `tenantId`,
> `authorizationRef`, `policyRef` and `keyId` were outside the MAC, so any of
> them could be altered in flight or at rest without detection. The canonical
> form below covers **every security-sensitive field**.

Canonical receipt signing form (fields absent for the operation are the empty
string; a field that is not covered by the MAC is untrusted and MUST be ignored):

```
HMAC_SHA256(LAW_SHIELD_TO_CANNABIS_HMAC_SECRET,
  "${schemaVersion}\n${receiptId}\n${environment}\n${tenantId}\n${orgId}\n${matterRef}\n${evidenceRef}\n${sha256}\n${operation}\n${status}\n${receivedAt}\n${correlationId}\n${idempotencyKey}\n${authorizationRef}\n${policyRef}\n${sender}\n${recipient}\n${keyId}")
```

signed with `LAW_SHIELD_TO_CANNABIS_HMAC_SECRET` (resolved by the API Hub on the
return path; the producer holds a reference only):

```json
{
  "schemaVersion": "arma-cannabis-lawshield.v1",
  "receiptId": "rcpt_synthetic_001",
  "environment": "development",
  "tenantId": "tenant_synthetic_001",
  "orgId": "org_synthetic_cannabis_001",
  "matterRef": "CAN-2026-0001",
  "evidenceRef": "",
  "sha256": "",
  "operation": "matter:create",
  "status": "ACCEPTED",
  "receivedAt": "2026-12-29T00:00:01Z",
  "correlationId": "corr_synthetic_001",
  "idempotencyKey": "idem_synthetic_001",
  "authorizationRef": "authz_synthetic_001",
  "policyRef": "policy_synthetic_001",
  "sender": "law-shield",
  "recipient": "arma-cannabis",
  "keyId": "lsw-cannabis-2026-12",
  "signature": "<hex HMAC-SHA256 over the canonical form above>"
}
```

Receipt verification rules (producer side, fail-closed):

1. `keyId` must resolve to a configured, non-revoked key; unknown `keyId` is
   `401 UNKNOWN_KEY_ID` (never a permissive fallback).
2. The MAC is recomputed over the canonical form above. Any mismatch is a hard
   rejection; the receipt is not stored, not acknowledged, and not acted on.
3. The covered fields must equal what the producer sent: `correlationId`,
   `idempotencyKey`, `operation`, `matterRef`, `evidenceRef`, `sha256`, `orgId`,
   `tenantId`, `environment`, `sender`, `recipient`. A receipt that is validly
   signed but bound to a different request is `409 RECEIPT_BINDING_MISMATCH`.
4. A receipt is accepted at most once per `(receiptId, idempotencyKey)`; a
   replayed receipt is acknowledged idempotently but never re-applied.
5. `receivedAt` is the receiver's clock, not the producer's; the producer rejects
   a receipt whose `receivedAt` is in the future beyond skew or older than the
   receipt acceptance window (±5 min, the same skew rule as §10).

## 9. Sender / recipient / operation / correlation binding

- Every request and receipt carries `sender`, `recipient`, `operation`, and
  `correlationId`. The receiver rejects any request whose `recipient` is not
  `law-shield`, whose `sender` is not `arma-cannabis`, or whose `operation` does
  not match the path (`422`/`403`, stable code).
- `correlationId` propagates end to end through the API Hub, Compliance Hub
  references, Law Shield, and the receipt (`API-HUB.md` §6).
- The `idempotencyKey` is bound to `(path, operation, payload identity)` so a
  reused key with a different payload is `409 IDEMPOTENCY_CONFLICT`.

## 10. Freshness, replay protection and capture-time separation

> **Addendum 022 (P0-07) correction.** The Addendum 021 draft required
> `capturedAt` to fall inside the ±5 minute freshness window. That conflates
> *when the evidence was captured* with *when the request was sent*, and would
> make any evidence older than five minutes permanently untransferable. The two
> clocks are now separated.

**Request freshness (replay window) — applies to the request, not the evidence:**

- `x-arma-timestamp` must be within ±5 minutes of receiver time
  (`409 STALE_OR_FUTURE_REQUEST`).
- `x-arma-nonce` (`[A-Za-z0-9_-]{20,128}`) is burned exactly once inside the ACID
  transaction; replay → `409 NONCE_REPLAY`.
- `requestedAt` must be within the freshness window and not in the future beyond
  skew.
- Nonce burn window equals the skew window; a burned nonce is never reusable.
- The same rules apply to the **receipt** direction: receipt `receivedAt` is
  checked against the acceptance window and the producer de-duplicates on
  `(receiptId, idempotencyKey)` (§8.3).

**Evidence capture time — an evidentiary fact, not a freshness signal:**

- `capturedAt` is the time the evidence was captured at source. It may be any
  past instant; it is **never** compared to the request freshness window.
- `capturedAt` must not be in the future beyond skew (`422 CAPTURE_TIME_IN_FUTURE`).
- `capturedAt` must fall inside the matter's retention/authorization horizon
  (not before the matter was opened, not after `validUntil` of the authorizing
  authorization) — a policy bound, not a freshness bound.
- `capturedAt` and `receivedAt` are stored and receipted as **separate** fields;
  neither may be substituted for the other, and the receipt covers both (§8.3).
- Clock provenance: `capturedAt` is asserted by the producer and recorded as
  asserted; `receivedAt` is the receiver's clock and is authoritative for
  acceptance, retention and chain-of-custody ordering.

## 11. Durable idempotency

- `lawshieldReceiverIdempotency` keyed `(path, idempotencyKey)`.
- Same payload identity → return the **same deterministic receipt** (200,
  idempotent retry). Different payload identity → `409 IDEMPOTENCY_CONFLICT`.
- `receiptId = rcpt_ + hex(sha256(schemaVersion | path | idempotencyKey | bodyHash))`
  — stable across retries so a timeout/reconciliation resolves to the same
  receipt and never discloses twice.
- One ACID mutation per request: a mid-flight crash rolls back every write, so a
  retry re-runs the whole unit atomically.

## 12. Evidence content integrity (actual bytes, not metadata)

> **Addendum 022 (P0-07) correction.** The Addendum 021 draft said the receiver
> "recomputes/validates the hash against the evidence reference", which permits
> accepting a metadata claim without hashing the content. Verification is now
> defined against the **actual bytes**.

- `sha256` is a bare 64-hex or `sha256:`-prefixed digest; anything else is
  `422 INVALID_PAYLOAD_SHAPE`.
- **Producer:** computes `sha256` over the exact stored evidence object bytes
  (no re-encoding, no transcoding, no normalisation). The digest is bound to the
  object at capture time and re-verified at send time; a mismatch at send time
  aborts the transfer locally.
- **API Hub:** transports the content byte-for-byte. It must not decompress,
  re-serialise, re-encode or rewrite the evidence payload; if it cannot pass the
  bytes unchanged it must fail the operation rather than transform it.
- **Receiver:** hashes the **actual received content bytes** (streamed under a
  hard size cap) and compares the computed digest to the declared `sha256` and to
  `x-arma-content-sha256`. A mismatch is a terminal denial — no receipt, no
  custody event, no disclosure (`422 EVIDENCE_CONTENT_MISMATCH`).
- **Reference resolution:** `evidenceRef` must resolve to an evidence object
  owned by the same `tenantId`/`orgId` and bound to the same `matterRef`. A
  reference that resolves outside that scope is denied without revealing
  existence (`404 EVIDENCE_NOT_FOUND`).
- The stored `sha256Hash` is the digest the receiver **computed**, never the
  digest the caller **claimed**; the claimed value is kept only for audit.
- `x-arma-content-sha256` must match the exact request body bytes
  (`401 BODY_HASH_MISMATCH`). Body integrity and evidence-content integrity are
  two separate checks and both must pass.
- The receipt covers `sha256` and `evidenceRef` (§8.3), so the producer can
  confirm which digest the receiver actually verified.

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

> **Addendum 022 (P0-07) correction.** The Addendum 021 draft treated a legal
> hold only as an inbound gate (`403 MATTER_ON_HOLD`). A hold must also
> **preserve** evidence that is already in the firm's custody.

- **Legal hold — inbound gate:** a matter under `ON_HOLD` denies new evidence
  transfer for that matter (`403 MATTER_ON_HOLD`). The hold is a firm-human
  decision in Law Shield's own workflow, recorded with the authorizing human id,
  reason and timestamp.
- **Legal hold — preservation of existing evidence:** while a hold is active,
  every evidence object and custody event already accepted for that matter is
  preserved: retention expiry is suspended, deletion/redaction is blocked, and
  `retentionHorizonAt` does not advance the object toward destruction. Release of
  the hold requires a firm-side human action and is audited; the suspended
  retention clock resumes from the release timestamp.
- **Hold scope:** a hold on a matter covers every evidence object bound to that
  matter, including objects accepted before the hold was placed and objects
  whose `retentionHorizonAt` has already passed.
- **Retention:** receipt rows carry `retentionHorizonAt` (retention clock starts
  at `acceptedAt`, owner-configurable per firm) and `holdReference`. Destruction
  and expiry are not performed by the receiver; it flags the horizon and leaves
  action to the owner-configured retention process, which must honour the hold.
- **Revocation:** revoking an authorization or a service identity fails closed
  immediately; in-flight requests carrying the revoked reference are denied.
  Revocation never deletes evidence already accepted under a hold.
- **Partner data:** no partner records are read, exported, or backed up without
  partner authorization.

## 15. Independent firm and human authorization

> **Addendum 022 (P0-07) correction.** The Addendum 021 draft accepted a single
> `authorizationRef` issued on the producer side. That is one party authorizing
> itself. The contract now requires **two independent authorizations**: the
> originating tenant's human authorization, and the receiving firm's own human
> authorization.

- **Producer-side authorization (origin):** `authorizationRef` resolves to an
  authorization record with a non-AI `authorizedByHumanUserId`, a named
  operation (`matter:create`, `evidence:send`, `evidence:read-status`), permitted
  evidence categories, and a `validFrom`/`validUntil` window.
- **Firm-side authorization (independent):** `firmAuthorizationRef` resolves,
  inside Law Shield's own system, to an authorization issued by an **independent
  law firm** that is a distinct legal entity from the FSTS tenant. It names a
  firm-side human (`firmAuthorizedByHumanUserId`) who is a verified member of
  that firm and is **not** the same identity as `authorizedByHumanUserId`. The
  firm-side authorization names the matter, the operation and the permitted
  evidence categories, and carries its own window.
- **Neither party can substitute for the other:** the producer and the API Hub
  may not assert, mint or infer firm-side permission; they may only present a
  reference. Law Shield may not accept producer-side authorization as a
  substitute for its own. Both authorizations must be valid, in-window and
  non-revoked at the moment of the operation.
- **Non-AI actors:** AI, service and system identities can never be an
  authorizer on either side. A service identity may only *present* a human's
  authorization.
- **Firm independence:** the firm record, its membership and its authorizations
  live in Law Shield's own deployment. The FSTS side holds no firm user records
  and no firm authorization data.
- **Cross-tenant denials** do not reveal existence (`404 AUTHORIZATION_NOT_FOUND`).
- **Revocation** of either authorization fails closed immediately (§14).

## 16. Independent, fail-closed kill switches

| Switch | Owner | Scope | Effect |
| --- | --- | --- | --- |
| `CANNABIS_LAW_SHIELD_OUTBOUND_DISABLED=true` | ARMA Cannabis | its own deployment | Stops outbound at the producer. |
| `API_HUB_CANNABIS_LAWSHIELD_DISABLED=true` | API Hub | its own deployment | Stops egress at the API Hub (fail-closed). |
| `LAW_SHIELD_ARMA_INTEGRATION_DISABLED=true` | Law Shield | its own deployment | Stops inbound (`503 INTEGRATION_DISABLED`). |

- **Independence:** each switch is owned, stored and operated by exactly one
  party in its own deployment. No switch is shared, mirrored, or dependent on
  another party's configuration or availability. Any single party can stop the
  flow unilaterally, without the other parties' cooperation, and without a
  contract change.
- **No cross-dependency:** the producer's switch must not require the API Hub to
  be reachable; the API Hub's switch must not require the producer or Law Shield
  to be reachable; Law Shield's switch must not require either upstream party.
- **Default fail-closed:** absent configuration, missing secret, unreadable
  switch value or unknown state denies the operation.
- **Auditability:** each switch change is logged with actor, timestamp and prior
  state on the owning side.
- **Testability:** each side must be able to prove its own switch stops the flow
  in isolation (owner-run test), without a live partner.
- Missing signing secret → `503 RECEIVER_NOT_CONFIGURED` (never a permissive
  fallback).

## 16.1 Review record

This contract was reviewed against the seven P0-07 review points on 2026-12-29.
The findings, the defects corrected above, and the points left open for the owner
are recorded in
`docs/integrations/CANNABIS-TO-LAW-SHIELD-CONTRACT-REVIEW-ADDENDUM022.md`.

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
