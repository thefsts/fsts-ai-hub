# FSTS AI Hub — QA and Operations Ownership Reconciliation (Phase 2 P0)

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat5-qa-regulatory`
Status: AI Hub-side contracts and guards only — no live external integration

## 1. Purpose

This document records the Phase 2 P0 architecture reconciliation for Chat 5
(QA and operations). It states the ownership boundary between the AI Hub,
QUALIVANTA, and REGIVANTA, the two AI Hub-side surfaces that cross that
boundary (authorized retest requests and operational acknowledgements), and the
exact blocker preventing reconciliation against Bridge V1.

The systems remain independently deployed and never share databases,
deployments, or authorization boundaries. No merge, production deployment, new
spending, or claim of enterprise certification is made here.

## 2. Ownership boundary

| Capability                                  | System of record      | AI Hub role                           |
| ------------------------------------------- | --------------------- | ------------------------------------- |
| QA evidence, release assurance, GOLD        | QUALIVANTA            | Consumes decisions; never grants GOLD |
| Operational monitoring                      | REGIVANTA             | Consumes monitoring; never duplicates |
| Authorized QUALIVANTA retesting (requested) | QUALIVANTA            | Routes an authorized request only     |
| Regulatory acknowledgement / approval       | REGIVANTA / regulator | Validates; never decides approval     |

These boundaries are recorded as constants in
`packages/contracts/src/qa-operations.ts`:

- `QUALIVANTA_OWNED_CAPABILITIES = ["qa_evidence", "release_assurance", "gold"]`
- `REGIVANTA_OWNED_CAPABILITIES = ["operational_monitoring"]`
- `REGIVANTA_REQUESTABLE_CAPABILITIES = ["authorized_qualivanta_retesting"]`

## 3. GOLD is QUALIVANTA-owned

GOLD is a QUALIVANTA-owned release-assurance designation. The AI Hub never
grants or asserts GOLD itself; only a QUALIVANTA decision may carry it.

- `GoldDesignationSourceSchema` accepts only `"qualivanta"`.
- `isGoldDesignationOwnedByQualivanta(source)` returns `true` only for
  `"qualivanta"`.
- `assertGoldDesignationOwnedByQualivanta(source)` throws
  `gold_designation_not_qualivanta_owned` for any other source.

## 4. Authorized QUALIVANTA retest requests

REGIVANTA owns operational monitoring and may **request** authorized QUALIVANTA
retesting. REGIVANTA never performs QA retesting itself, and the AI Hub does not
perform retesting either — it validates and routes an authorized request.

`QualivantaRetestRequest` (`contractVersion: "v1"`) requires:

- `requestingSystem: "regivanta"`;
- a non-AI `requestedBy` actor;
- an explicit, non-AI `RetestAuthorization` (`scope: "qualivanta_retest"`,
  `authorizationReference`, `authorizedBy`, `authorizedAt`);
- binding to the exact governed artifact (`commitSha` + versions) and to
  tenant/organization/environment/connected-system scope;
- `targetCertificationId`, `reason`, `correlationId`, `traceId`,
  `idempotencyKey`, `requestedAt`.

`evaluateQualivantaRetestRequest(request, expected)` fails closed with reason
codes: `retest_requester_untrusted`, `retest_authorization_missing`,
`retest_authorization_untrusted`, `retest_self_authorized`,
`retest_scope_mismatch`, `retest_artifact_mismatch`. The
`services/qa-certification` `buildQualivantaRetestRequest` /
`evaluateQualivantaRetestRequest` delegate to the same contract guard.

## 5. An operational acknowledgement is not regulatory approval

A REGIVANTA operational-monitoring acknowledgement
(`OperationalAcknowledgementSchema`, `source: "regivanta_operational_monitoring"`)
records that operational monitoring observed a handoff. It is explicitly **not**
a `RegulatoryApproval`:

- `OPERATIONAL_ACKNOWLEDGEMENT_IS_NOT_REGULATORY_APPROVAL = true`;
- `canSatisfyRegulatoryApproval(record)` returns `false` for an operational
  acknowledgement and only `true` for an explicit, approved, non-AI
  `RegulatoryApproval`;
- `assertOperationalAcknowledgementIsNotRegulatoryApproval` in
  `services/regulatory-handoff` fails closed if a caller tries to use one as
  approval;
- the regulatory execution gate's approval state is unchanged by an operational
  acknowledgement (proven in tests: the gate stays closed with
  `approvalState: "pending"` when approval is required).

## 6. Bridge V1 reconciliation blocker (exact)

The regulatory handoff must be reconciled against **Bridge V1** before any
handoff change. Bridge V1 is **unavailable** with scoped read-only access:

- no Bridge V1 document or contract exists in `thefsts/fsts-ai-hub`;
- the Bridge V1 repository is not resolvable with the scoped token
  (`GraphQL: Could not resolve to a Repository`).

This is recorded as `BRIDGE_V1_RECONCILIATION_BLOCKER`
(`code: "bridge_v1_unavailable"`, `status: "unreconciled"`). Because the
counterpart contract is unavailable, the regulatory handoff contract is
**frozen at v1** — no handoff field or state change is made — and the blocker
is reported rather than inventing a counterpart contract.

The freeze is enforced in code: `REGULATORY_HANDOFF_FROZEN_VERSION = "v1"`,
`isRegulatoryHandoffFrozenAtV1(version)`, and
`assertRegulatoryHandoffFrozenAtV1(version)` (throws
`regulatory_handoff_frozen_at_v1` for any other version).

### 6a. Request to the QUALIVANTA and REGIVANTA owners

The versioned Bridge V1 contract and producer-owned fixtures are requested from
the QUALIVANTA and REGIVANTA owners (also recorded as
`BRIDGE_V1_REQUESTED_ARTIFACTS` in `packages/contracts/src/qa-operations.ts`):
the versioned producer contract, supported operations, envelope field
semantics, status states and transitions, receipt/provenance/signing payload
and trusted signer keys, approval semantics and expiry, identity and scope
requirements, version negotiation, failure mapping, and producer-owned
fixtures.

The full request, the enumerated PR #9 comparison baseline, and the exact
difference status are in
[`BRIDGE-V1-RECONCILIATION.md`](./BRIDGE-V1-RECONCILIATION.md). No exact
differences can be computed until the counterpart contract is received; none
are asserted and no counterpart contract is invented.

## 7. What this does not change

- No handoff schema or state change (frozen at v1 pending Bridge V1).
- No live QUALIVANTA or REGIVANTA connection; both connectors remain disabled
  by default.
- No merge, production deployment, new spending, or enterprise-certification
  claim.
- No shared database, deployment, or authorization boundary.
