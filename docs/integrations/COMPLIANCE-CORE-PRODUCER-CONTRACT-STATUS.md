# Compliance Core Producer Contract and Fixtures — Status (issue #11)

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat4-hub-integrations`
Status: **Blocked** — producer repository still inaccessible (HTTP 404); no producer export received; Compliance Core remains **mocked**; live compliance-dependent execution **disabled**
Reference date: 2026-12-22
Re-checked: 2026-12-23 — `thefsts/FSTS-COMPLIANCE-CORE` still returns HTTP 404
to this workspace's token; `gh api orgs/thefsts/repos` also 404; repository
search returns no Compliance Core repository. No producer export or fixture
bundle has been delivered. The ARMA API Hub's vendored projection
(`contracts/compliance-core/core-invocation-contract.json`, blob
`19fae1a9270d2c2fb674c2cfc19db4adaea526ed` @ `356822c8`) remains the only
available evidence and is not independent verification.

## 1. What issue #11 asks for

Issue #11 (`Blocker — Compliance Core producer contract not verified (live
compliance-dependent execution)`) asks Chat 4 to obtain the current producer
contract and conformance fixtures from the Compliance Core PM through scoped
read-only access or a versioned producer export, and to return six things:

1. supported operations
2. decision semantics
3. identity and scope requirements
4. version negotiation
5. failure mapping
6. producer-owned fixtures

The rules on the issue are: do not invent a `/v1/decisions` verdict endpoint, do
not treat a 2xx as permission, keep outbound disabled, and do not merge,
deploy, request credentials, or spend.

## 2. Access status (still blocked)

Re-checked at 2026-12-22T22:11Z: `thefsts/FSTS-COMPLIANCE-CORE` still returns
HTTP 404 to the workspace token, which is scoped to `thefsts/fsts-ai-hub` only.
No producer export (archive, fixture bundle, or versioned contract file) has
been delivered into the workspace. Per the repository-access policy, this lane
does not attempt to work around the 404.

The only producer-side material available is the **projection** that the ARMA
API Hub publishes from its own vendored Core registry tree
(`thefsts/arma-api-hub`, public; `contracts/compliance-core/core-handoff/` and
`contracts/compliance-core/core-invocation-contract.json`, contractVersion
`1.0.0`, referenceDate 2026-12-22, `reviewedAgainst` main
`7b07b89f142d272c72abf4356b58b5ddc6d78e9f`, convergenceCandidate
`b0920cb8c7ea5576a843d48f56611b82cdff13ef`). That projection is derived from a
vendored copy, not read from the producer repository, so it is evidence of what
the Hub believes the producer contract is — **not** independent verification.

## 3. Current producer contract evidence (from the ARMA projection)

### 3.1 Service identity and invocation surface

- Service contract id: `FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0.
- Invocation surface: `CONVEX_SERVICE_FUNCTION`. The projection declares **no
  HTTP endpoints** (`httpEndpointsDeclared: false`, `declaredHttpPaths: []`).
- Declared entrypoints: `service.invokeComplianceService` (invoke),
  `service.describeComplianceService` (describe),
  `service.getComplianceServiceContract` (contract),
  `service.complianceServiceHealth` (health),
  `service.complianceServiceReadiness` (readiness),
  `service.registerComplianceServiceContracts` (register contracts).
- Configured entrypoints must equal the declared entrypoints
  (`CORE_ENTRYPOINT_NOT_PERMITTED`). No HTTP path is invented.

There is **no compliance verdict operation** in the registry, and no
`/v1/decisions` endpoint. The AI Hub's `ComplianceHubConnector` still targets
`POST /v1/decisions`; that mismatch is unchanged and is documented in
`docs/integrations/COMPLIANCE-CORE-CONTRACT-COMPARISON.md`.

### 3.2 Supported operations (26) and governed actions (11)

The registry lists 26 operations: `applicability.record`, `applicability.get`,
`activation.record`, `activation.get`, `controlRuntimeState.record`,
`verification.plan.create`, `verification.execution.submit`,
`verification.execution.get`, `verification.result.record`, `evidence.record`,
`evidence.get`, `evidence.candidate.propose`, `observation.record`,
`observation.get`, `exception.request`, `exception.decide`, `exception.get`,
`remediation.create`, `remediation.action.record`, `remediation.close`,
`remediation.reopen`, `remediation.get`, `readiness.snapshot.record`,
`readiness.snapshot.get`, `drift.record`, `drift.get`.

The 11 governed actions are `compliance.applicability.read`,
`compliance.controls.read`, `compliance.verification.submit`,
`compliance.evidence.metadata.write`, `compliance.assessment.read`,
`compliance.drift.read`, `compliance.policy.distribute`,
`compliance.adoption.receipt.submit`, `compliance.rollback.request`,
`compliance.legal.change.read`, and `compliance.health.read`. Five of the eleven
delegate to other governed APIs (`convex/lifecycleApi.ts`,
`convex/legalApi.ts`, `convex/service.ts`) rather than to a registry operation.

### 3.3 Scopes and routability

22 core scopes and 8 Hub scopes (`compliance.read`, `compliance.write`,
`verification.submit`, `evidence.metadata.write`, `policy.distribute`,
`adoption.receipt.submit`, `rollback.request`, `telemetry.write`). 19 operations
are routable through a Hub scope; 7 are unroutable (empty hub scopes):
`exception.request`, `exception.decide`, `remediation.create`,
`remediation.action.record`, `remediation.close`, `remediation.reopen`,
`readiness.snapshot.record`. No unmapped operation was activated.

### 3.4 Identity, scope, and credential requirements

- The Hub authenticates to Core as the Hub principal
  (`CoreEndpointContract.serviceIdentityId`); the originating signed identity
  travels as attribution metadata
  (`CoreInvocationRequest.originatingServiceIdentityId`).
- Approved originating identities are trusted configuration
  (`approvedOriginatingIdentities: [{ serviceIdentityId, tenantIds[] }]`), never
  caller assertions. An unapproved identity is `AUTHENTICATION_FAILED`; an
  unapproved tenant is `TENANT_DENIED`; a malformed binding throws
  `CORE_ORIGINATING_BINDING_INVALID` at construction. When
  `approvedOriginatingIdentities` is omitted, the signed identity must equal
  `endpoint.serviceIdentityId` (fail closed).
- The invoker receives: entrypoint, Hub principal `serviceIdentityId`,
  `originatingServiceIdentityId`, `tenantId`, `credentialReference`,
  `correlationId`, `requestId`.
- The credential is an opaque `credentialReference` name only; secret material
  is rejected at validation (`CREDENTIAL_REFERENCE_PATTERN`) and resolved
  out-of-band by the invoker owner. Expired/revoked credentials are
  `CREDENTIAL_EXPIRED` / `CREDENTIAL_REVOKED` (Core-side, terminal).
- Environments: `DEVELOPMENT`, `PREVIEW`, `PRODUCTION`; the envelope environment
  must equal the endpoint environment (`ENVIRONMENT_DENIED` otherwise). A
  non-DEVELOPMENT endpoint must be HTTPS (`CORE_ENDPOINT_TLS_REQUIRED`);
  redirects are rejected (`REDIRECT_DENIED`).

### 3.5 Version negotiation

`contractVersion: "1.0.0"`, `apiVersion: "v1"`, supported API versions `["v1"]`,
`wireToCoreVersion: { "1.0.0": "v1", "1.1.0": "v1" }`. Unsupported versions fail
closed (`UNSUPPORTED_VERSION`, `CORE_CONTRACT_VERSION_UNSUPPORTED`,
`CORE_API_VERSION_UNSUPPORTED`) with no silent downgrade or implicit upgrade.

### 3.6 Failure mapping

18 failure codes in the taxonomy (17 mandated): `AUTHENTICATION_FAILED`,
`AUTHORIZATION_DENIED`, `TENANT_DENIED`, `PRODUCT_DENIED`, `ENVIRONMENT_DENIED`,
`SCOPE_DENIED`, `INTEGRATION_INACTIVE`, `REPLAY_DENIED`, `STALE_REQUEST`,
`INTEGRITY_FAILED`, `IDEMPOTENCY_CONFLICT`, `RATE_LIMITED`,
`UNSUPPORTED_VERSION`, `UNKNOWN_OPERATION`, `VALIDATION_FAILED`,
`DEPENDENCY_UNAVAILABLE`, `INTERNAL_FAILURE`, `NOT_FOUND`.

Receipt signing in the projection: `signedReceiptSchema` with `verifySignedReceipt`
/ `buildSignedReceipt` / `computeReceiptHash`, HMAC-SHA256, issuer
`arma-compliance-core`, fixture key id `core-fixture-key-0001` (synthetic
material only), overlapping rotation required, 11 receipt failure reasons, and
`acceptanceIsNotCompletion: true` / `acceptanceIsNotVerdict: true`.

### 3.7 What the projection does not establish

- It is not read from the producer repository, so it is not independent
  verification.
- It contains no decision/verdict operation, so the `allow` / `deny` /
  `require_approval` semantics remain a **Core-owned proposal** in
  `docs/integrations/COMPLIANCE-CORE-VERDICT-PROPOSAL.md`, not an agreed
  contract.
- The live Core receipt issuer, key id, and rotation are unconfirmed
  (`CORE-46-RECEIPT-KEY`).

## 4. Blockers (from the ARMA projection)

| Blocker                         | Owner              | Detail                                                                                                                                                                                                                                                                                   |
| ------------------------------- | ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `CORE-46-DEPLOYMENT`            | Compliance Core PM | Approved development environment is Convex ARMA / `arma-api-hub` / `merry-mockingbird-631` (PM-confirmed 2026-12-22). The canonical Core development deployment `dusty-kookabura-339` reports "Never deployed". The Core PM must confirm the sanctioned target and invocation mechanism. |
| `CORE-46-AUTH-CONFIRM`          | Compliance Core PM | Confirm Core-side acceptance of the Hub principal, `originatingServiceIdentityId`/`tenantId` audit fields, and `approvedOriginatingIdentities`.                                                                                                                                          |
| `CORE-46-CREDENTIAL-RESOLUTION` | Compliance Core PM | Confirm the credential-reference resolution mechanism and rotation procedure.                                                                                                                                                                                                            |
| `CORE-46-RECEIPT-KEY`           | Compliance Core PM | Confirm the live Core receipt issuer, key id, and overlapping rotation.                                                                                                                                                                                                                  |

## 5. Producer-owned fixtures requested

The AI Hub has asked for the producer-side equivalents of the vendored
`core-handoff` registry files, so they can be diffed against the copies the ARMA
API Hub projects:

- `registry/service/contract.json`, `operation-registry.json`,
  `scope-registry.json`, `failure-taxonomy.json`, `version-negotiation.json`,
  `idempotency-semantics.json`, `health-readiness-contract.json`
- `handoff-manifest.json` and the conformance fixture set referenced by
  `intake-manifest.json`
- For the proposed verdict operation (see the verdict proposal §6):
  `verdict-request.allow.json`, `verdict-request.deny.json`,
  `verdict-request.require-approval.json`, the matching
  `verdict-response.*.json` fixtures, and negative fixtures (expired verdict,
  scope mismatch, policy mismatch, bad signature, replayed verdict, unverified
  approval, self-approval)

None of these has been received. They remain requested, not assumed.

## 6. Status

Compliance Core is **mocked**. Live compliance-dependent execution is
**disabled**. API Hub outbound delivery is **disabled**
(`API_HUB_OUTBOUND_DELIVERY_DISABLED` default `true`). The `require_approval`
guard is enforced as a denial for execution, and a verified approval permits
only a re-evaluation of the gate (see
`docs/integrations/APPROVAL-GUARD-REVIEW-cc86fae.md`). Neither producer contract
has been changed.

The next step is a Core PM response to issue #11: either scoped read-only access
to `thefsts/FSTS-COMPLIANCE-CORE` or a versioned producer export containing the
contract files and fixtures above, plus answers to the five open questions in
`docs/integrations/COMPLIANCE-CORE-VERDICT-PROPOSAL.md` §7.

## 7. Re-check — 2026-12-23 (later in session)

- `thefsts/FSTS-COMPLIANCE-CORE` still returns HTTP 404 to this chat; access
  remains blocked (#11).
- ARMA PR #10 head `62b8f5d7` republishes the Compliance Core invocation
  projection unchanged from `4b089260`: `confirmationStatus`
  `PARTIALLY_CONFIRMED_FAIL_CLOSED`, `liveInteroperability: NOT PROVEN`,
  Core main `71221103`, no HTTP endpoint, six Convex service-function
  entrypoints, and the four `CORE-46-*` blockers still open.
- Compliance Core remains **mocked**; no contract field was invented.
