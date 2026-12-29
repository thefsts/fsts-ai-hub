# ARMA Cannabis → Law Shield Prepared Contract — Review Record (Addendum 022, P0-07)

**Status:** review complete; corrections applied to the prepared contract.
**Contract reviewed:** [`CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md`](./CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md)
**Reviewer:** FSTS Master Configuration PM — Chat 2
**Date:** 2026-12-29
**Branch:** `infra/batch-010-addendum-022-security-remediation-closeout`

---

## 1. Scope and constraints observed

This review was limited to the **prepared contract text**. Per P0-07:

- No new partner functionality was implemented.
- No Law Shield partner records were accessed. The Law Shield Convex project
  (`modest-aardvark-280` dev / `perfect-capybara-241` prod, team project
  `3095920`) remains **excluded from backup work** pending written partner
  authorization, and no query was issued against it.
- The existing **ARMA System 360 → Law Shield `arma-lawshield.v1`** integration
  is preserved unchanged. The prepared contract governs only the proposed
  **ARMA Cannabis → FSTS API Hub → Compliance Core → Law Shield** path and
  explicitly does not share a database with the ARMA System 360 integration
  (§2, §4 of the contract).
- Nothing was activated. §18 of the contract remains an owner-only activation
  gate.

## 2. The seven P0-07 review points and their disposition

| # | Review point | Finding | Disposition |
|---|---|---|---|
| 1 | Complete signed receipt integrity (all security-sensitive fields) | **Defect.** The Addendum 021 draft MAC covered only 6 fields (`schemaVersion`, `orgId`, `matterRef`, `status`, `receivedAt`, `correlationId`). `receiptId`, `operation`, `sender`, `recipient`, `idempotencyKey`, `evidenceRef`, `sha256`, `environment`, `tenantId`, `authorizationRef`, `policyRef` and `keyId` were outside the MAC and therefore tamperable. | **Corrected** — contract §8.3 rewritten: canonical form now covers every security-sensitive field, plus 5 fail-closed verification rules (key resolution, MAC recompute, request binding, single acceptance, receiver-clock window). |
| 2 | Replay + idempotency enforcement | **Partially present, incomplete.** §11 required durable idempotency for requests but said nothing about replayed *receipts*, and §8.3 had no `idempotencyKey` binding. | **Corrected** — §8.3 rule 4 makes receipt acceptance at-most-once per `(receiptId, idempotencyKey)`; a replayed receipt is acknowledged idempotently but never re-applied. §9 binds `idempotencyKey` to `(path, operation, payload identity)` with `409 IDEMPOTENCY_CONFLICT`. |
| 3 | Actual evidence-content integrity verification | **Defect.** The draft verified `sha256` against the *metadata record*, not against the *bytes received*. A party could alter the payload while keeping the declared hash. | **Corrected** — §12 rewritten to require hashing of the actual received bytes and comparison to the signed `sha256`; metadata is not a trust anchor. Mismatch is a hard reject with no partial storage. |
| 4 | Independent firm + human authorization | **Defect.** The draft accepted a single producer-side `authorizationRef` with no requirement that the firm and the human be independently represented. | **Corrected** — §15 requires an independent firm authorization reference (`firmAuthorizationRef`) plus a separate human authorization, both bound into the signed request and the receipt's `authorizationRef`; neither may be self-asserted by the sending system. |
| 5 | Preservation of evidence under legal hold | **Defect.** Legal hold existed only as an *inbound gate* (blocking new transfers). Existing evidence already held was not explicitly preserved from deletion or mutation when a hold is raised. | **Corrected** — §14 now requires that raising a hold preserves **existing** evidence as well as blocking new operations; evidence under hold may not be deleted, mutated, or expired by retention until the hold is released by an authorized human. |
| 6 | Separation of evidence capture time from request freshness | **Defect.** The draft required `capturedAt` to fall inside the ±5 minute freshness window, which conflates *when evidence was captured* with *when the request was sent* and would make any evidence older than five minutes permanently untransferable. | **Corrected** — §10 now separates the two clocks: freshness (±5 min) applies only to request issue time / `requestedAt`; `capturedAt` is an evidence property that may be arbitrarily old and is carried, signed, and preserved but not bounded by the freshness window. |
| 7 | Independent integration kill switches | **Partially present.** §16 had a single kill switch; it was not stated to be independent per party or to fail closed per direction. | **Corrected** — §16 now specifies independent, per-party, per-direction kill switches: either party can stop its own direction without the other's cooperation, and a tripped switch fails closed. |

## 3. Defects corrected in the contract text

All corrections were applied in place to
`CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md` (352 → 495 lines), each marked
with an inline **"Addendum 022 (P0-07) correction"** note so the change is
auditable against the Addendum 021 draft:

- **§8.3** — canonical receipt signing form covering all security-sensitive
  fields + 5 verification rules.
- **§10** — capture-time vs request-freshness separation.
- **§12** — evidence content integrity verified against actual bytes.
- **§14** — legal hold preserves existing evidence, not only blocks new.
- **§15** — independent firm + human authorization.
- **§16** — independent, per-party, fail-closed kill switches.
- **§16.1** — this review record referenced.

## 4. What was deliberately NOT changed

- `arma-lawshield.v1` (the existing ARMA System 360 integration) — untouched.
- The reconciled topology and the "no shared database" rule (§2) — unchanged.
- The architectural exception register (§3) — unchanged.
- The activation gate (§18) — still owner-only; no activation performed.
- No new operations, endpoints, or partner-facing functionality were added.

## 5. Owner decisions still open

These require the owner (they cannot be resolved by configuration work):

1. **Activation.** Whether and when to activate the ARMA Cannabis → Law Shield
   path at all (§18). Not activated.
2. **Partner authorization.** Written Law Shield authorization is still required
   before any Law Shield partner record is read or any Law Shield backup is
   included. Until then the Law Shield project stays excluded from backup work.
3. **Legal-hold release authority.** The contract now requires an authorized
   human to release a hold; the specific named role(s) permitted to do so are an
   owner decision.
4. **Kill-switch ownership.** The contract requires independent per-party
   switches; the named operators authorized to trip each side's switch are an
   owner decision.
5. **Key rotation cadence.** `keyId` resolution and revocation are specified;
   the rotation schedule and the custodian of
   `LAW_SHIELD_TO_CANNABIS_HMAC_SECRET` are an owner decision.

## 6. Evidence

- Contract file: `docs/integrations/CANNABIS-TO-LAW-SHIELD-CONTRACT-PREPARED.md`
  (patched, 495 lines, `git diff` shows +143 / −13 against the Addendum 021
  draft).
- Patch script: `/workspace/patch_contract_022.py` (applied successfully;
  output `contract patched`).
- No partner records accessed; no partner functionality implemented; no
  activation performed.
