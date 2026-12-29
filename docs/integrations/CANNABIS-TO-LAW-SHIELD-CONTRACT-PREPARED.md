# ARMA Cannabis → Law Shield Integration Contract (PREPARED)

> **Status:** PREPARED — contract only. **Not implemented, not deployed, not certified.**
> **Lane:** FSTS Master Configuration PM — Chat 2 (Batch 010 Addendum 020, P0-07).
> **Date:** 2026-12-29.
> **Data:** synthetic only. No partner records accessed, no evidence transferred,
> no backups taken, no partner infrastructure touched.

## 1. Why this document exists

`repos/arma-cannabis-security-logistics/INTEGRATION_CONTRACTS.md` documents three
flows (A: Cannabis → Alert ARMA signed event; B: API Hub → Alert ARMA provisioning;
C: Alert ARMA → API Hub → Cannabis operational events) and explicitly states the
standalone system **never reads another system's database and never imports another
system's backend code**. It references **no Law Shield contract** (confirmed finding).

This document prepares the missing contract using the same contract-only pattern,
so that when the owner authorises it, implementation is a bounded, reviewable change.

## 2. Topology (contract-only, no shared database)

```
ARMA Cannabis standalone server  ──signed POST──▶  Law Shield receiver (/v1/*)
        (producer)                                  (perfect-capybara-241)
                                                          │
                                     one ACID mutation ───┘
                                     (matters / evidence / custody)

Law Shield receiver  ──signed receipt──▶  ARMA Cannabis server
```

- Law Shield is an **independent partner system** with its own Clerk instance
  (`clerk.app.armalawshield.com`, `ins_3IgDQQAggIvxHnSS4c2508O2Bav`) and its own
  Convex deployments (`perfect-capybara-241` production, `modest-aardvark-280`
  development, project 3095920).
- ARMA Cannabis is a standalone system with its own Convex project (3096074).
- **No shared database. No direct cross-system Convex function calls.**

## 3. Authorization boundaries

| Boundary | Rule |
| --- | --- |
| Caller identity | Server-to-server only. Browser never signs, never holds a secret, never calls Law Shield directly. |
| Signing | `HMAC_SHA256(secret, "${timestamp}\n${nonce}\n${bodyHash}")` — identical canonical form to the ARMA↔Law Shield contract (`arma-lawshield.v1`). |
| Secrets | `CANNABIS_TO_LAW_SHIELD_HMAC_SECRET` (producer) and `LAW_SHIELD_TO_CANNABIS_HMAC_SECRET` (receipt signing). Server-side env only. |
| Kill switches | `LAW_SHIELD_ARMA_INTEGRATION_DISABLED=true` stops inbound; `CANNABIS_LAW_SHIELD_OUTBOUND_DISABLED=true` stops outbound. |
| Tenant scope | Every payload carries `orgId`; Law Shield rejects any payload whose `orgId` does not match a provisioned firm authorisation. |
| Evidence | Evidence transfer requires an explicit, per-matter authorization record on the Law Shield side. No bulk or speculative transfer. |
| Partner data | No partner records are read, exported, or backed up without partner authorisation. |

## 4. Synthetic message shapes (frozen for review)

### 4.1 `POST /v1/matters` (Cannabis → Law Shield)

```json
{
  "orgId": "org_synthetic_cannabis_001",
  "matterRef": "CAN-2026-0001",
  "requestedAt": "2026-12-29T00:00:00Z",
  "summary": "SYNTHETIC — security incident referral",
  "authorizationRef": "authz_synthetic_001"
}
```

### 4.2 `POST /v1/evidence` (Cannabis → Law Shield)

```json
{
  "orgId": "org_synthetic_cannabis_001",
  "matterRef": "CAN-2026-0001",
  "evidenceRef": "ev_synthetic_001",
  "sha256": "0000000000000000000000000000000000000000000000000000000000000000",
  "capturedAt": "2026-12-29T00:00:00Z",
  "authorizationRef": "authz_synthetic_001"
}
```

### 4.3 Receipt (Law Shield → Cannabis)

```
${orgId}\n${matterRef}\n${status}\n${receivedAt}
```
signed with `LAW_SHIELD_TO_CANNABIS_HMAC_SECRET`.

## 5. What is explicitly NOT done

1. No endpoint implemented in either repository.
2. No secret created, rotated, or shared.
3. No synthetic payload transmitted to the live Law Shield receiver.
4. No partner record, evidence, or backup accessed.
5. No merge, deploy, or production activation.
6. The existing ARMA System 360 ↔ Law Shield integration (`arma-lawshield.v1`) is
   **preserved unchanged**.

## 6. Activation gate (owner only)

Certification requires, before any claim: (1) owner approval of this contract;
(2) HMAC secrets set on both sides; (3) Law Shield firm-side authorisation seed
data; (4) an authorised signed end-to-end test with synthetic data. Until then:
**PRODUCTION READY: NO.**
