# Approval Guard Review — `cc86fae`

Owner: Full Stack Tech & Solutions LLC
Branch: `phase2/chat4-hub-integrations`
Reviewed commit: `cc86fae5bcf90c311a4299bc72bf91d448ce3c90` (`feat(integration): add Compliance Core verdict proposal and require_approval enforcement`)
Review date: 2026-12-22
Status: Review complete; two binding gaps fixed in the follow-up commit on this branch

## 1. Scope

This is a separate review of the `require_approval` guard introduced at `cc86fae`.
It asks one question only: **when the Compliance Hub returns `require_approval`,
can a human approval cause a provider call to happen directly, or does it only
permit a re-evaluation of the compliance gate?**

The review covers:

- `connectors/compliance-hub/src/approval.ts` — `verifyApprovalForRequireApproval`
- `connectors/compliance-hub/src/gate.ts` — `authorizeComplianceDecision`, `authorizationMatchesRequest`, `isIssuedComplianceAuthorization`, `computeActionFingerprint`
- `services/integration-gateway/src/provider-execution.ts` — step 4a (`require_approval`), step 5 (authorization binding), step 6 (single provider boundary)
- `services/integration-gateway/src/provider-execution.test.ts` — the `require_approval never dispatches` suite
- `connectors/compliance-hub/src/approval.test.ts`

It does not re-review the wider compliance gate, the receipt verifier, or the
API Hub delivery client; those were reviewed in earlier chats and are documented
in `docs/integrations/COMPLIANCE-HUB.md` and `docs/integrations/API-HUB.md`.

## 2. Verdict

**The guard is correct on the core invariant: a verified approval permits
re-evaluation, not direct provider dispatch.**

Walking the code path at `cc86fae`:

1. `authorizeComplianceDecision` returns a denial gate with
   `code: "require_approval"` and `authorized: false`. The gate retains the
   signed `ComplianceDecision` (`ComplianceGateDenial.decision`) so the approval
   can be bound to it.
2. Step 4a runs only when `!gate.authorized && gate.code === "require_approval"`.
   With no approval, the gateway records an `integration_failure` audit event
   (`stage: "approval_verification"`, `failureCode: "require_approval"`) and
   falls through to the generic `if (!gate.authorized)` denial. No provider call
   is reachable.
3. With an approval, `verifyApprovalForRequireApproval` must return
   `verified: true`. If it does not, the gateway records an
   `approval_not_verified` failure and returns `fail(...)`. No provider call is
   reachable.
4. If the approval verifies, the gateway builds a **new** decision request
   (`effectiveRequest`) that differs from the original only in
   `decisionRequestId`, `idempotencyKey`, and `requestedAt`, and calls
   `authorizeComplianceDecision(effectiveRequest, gateOptions)` **once**. This is
   a re-evaluation, not a bypass. If the re-evaluation still returns
   `require_approval`, the gateway fails closed with `approval_not_verified`.
5. Only after the re-evaluation does `if (!gate.authorized)` get evaluated. A
   re-evaluation that returns `deny` fails closed; only a signed `allow` (or
   `allow_with_redaction`) produces an authorization.
6. Step 5 then re-checks `isIssuedComplianceAuthorization(authorization)` (a
   module-private `WeakSet` membership test that a caller cannot forge) and
   `authorizationMatchesRequest(authorization, effectiveRequest)` (the
   authorization must be bound to the exact `effectiveRequest` — tenant,
   organization, environment, connected system, action, action fingerprint,
   data classification, policy version, correlation, idempotency key).
7. Only then does step 6 reach `options.provider.execute(...)`.

Every denial path returns before the provider boundary. The tests in
`provider-execution.test.ts` assert `result.providerCalled === false`,
`h.providerCalls.length === 0`, and (for the delivery boundary)
`h.apiHubDeliveries.length === 0` on each of them. The approval is never itself
turned into an authorization, and the approval object is never passed to the
provider.

## 3. Findings

### 3.1 Correct — re-evaluation is bound to the same action

The re-evaluation request keeps the original `action.actionFingerprint` and
`policyVersionId`. The approval is checked against
`decision.scope.actionFingerprint` (`approval.parametersIntegrityHash` must
equal it), against the decision scope (tenant, organization, environment,
connected system), and against `decision.policyVersionId`
(`approval.requiredByPolicyVersionId`). A later `allow` is therefore bound to
the same action fingerprint the approval was requested for, and
`authorizationMatchesRequest` re-checks that binding against `effectiveRequest`
before dispatch.

### 3.2 Gap fixed — the approval was not bound to the executing AI identity or agent version

`computeActionFingerprint` hashes
`{ tenantId, organizationId, environmentId, connectedSystemId, operationId,
credentialRef, actionId, dataClassification, parameters }`. It does **not**
include `aiIdentityId` or `agentVersionId`. At `cc86fae`,
`verifyApprovalForRequireApproval` checked that the approver was not the
requesting AI (`isApproverIndependent(approval.requestingAiIdentityId,
approverIdentityId)`), but it never checked that
`approval.requestingAiIdentityId` was the AI identity actually executing, nor
that `approval.agentVersionId` was the agent version actually executing. An
approval requested by a different AI identity (or for a different agent
version) that happened to share the same action fingerprint and policy version
would have verified and permitted a re-evaluation.

Fix applied in this branch:

- `ApprovalVerificationCode` gains `approval_identity_mismatch` and
  `approval_agent_version_mismatch`.
- `ApprovalVerificationInput` gains required `expectedAiIdentityId` and
  `expectedAgentVersionId`.
- `verifyApprovalForRequireApproval` checks both before the fingerprint check;
  either mismatch fails closed.
- `services/integration-gateway/src/provider-execution.ts` passes
  `expectedAiIdentityId: operation.aiIdentityId` and
  `expectedAgentVersionId: operation.agentVersionId`.
- Tests: two new unit tests in `connectors/compliance-hub/src/approval.test.ts`
  and two new gateway tests in
  `services/integration-gateway/src/provider-execution.test.ts` (identity
  mismatch and agent-version mismatch each assert zero provider calls and that
  the compliance gate was called exactly once — i.e. no re-evaluation happened).

### 3.3 Gap fixed — the approval id was not recorded in audit evidence

The `approval_verification` failure audit events and the authorized
`compliance_decision` audit event did not carry the approval id, so an auditor
could see that an approval was verified but not which approval. The payloads now
carry `approvalId` (`options.approval.request.id`, or `null` when no approval was
presented). The audit payload is redacted by `makeAuditEvent` before hashing, so
no approval content is exposed — only the opaque id.

### 3.4 Open gap (documented, not invented) — the re-evaluation request carries no approval reference

`ComplianceDecisionRequest` `v1` (strict) has no field for an approval
reference, and the proposal in
`docs/integrations/COMPLIANCE-CORE-VERDICT-PROPOSAL.md` §7 lists this as open
question #3. At `cc86fae` the re-evaluation request differs from the original
only in `decisionRequestId` (`dr_<correlationId>_approval`, capped at 128
characters), `idempotencyKey` (`<idempotencyKey>:approval`, capped at 256
characters), and `requestedAt`. The Compliance Hub therefore cannot tell from
the request itself that a verified approval exists; it re-evaluates the same
action and may return `require_approval` again, in which case the AI Hub fails
closed. This is the safe direction (a verified approval can never force an
`allow`), but it means the approval is only evidence in the AI Hub's audit
trail, not an input to the Compliance Hub's decision. **This chat did not add an
approval field to the producer contract**; the field must be defined by the
Compliance Core owner.

### 3.5 Assumption — the approver identity is caller-supplied (REMEDIATED on `phase2/chat4-hub-integrations`)

On the candidate, `options.approval.approverIdentityId` is supplied by the
caller of `executeGovernedProviderCall`. The guard checks that it is
independent of the requesting AI and that the approval is in `approved` state,
but it cannot verify that the identity is an authenticated human.

Remediation (Chat 4 branch): the caller-supplied `approverIdentityId` is
removed from `ApprovalVerificationInput` and from
`GovernedProviderCallOptions.approval`. The guard now requires an injected
`ApproverIdentityVerifier` (trusted source) and fails closed with
`approver_identity_untrusted` when the source is absent, throws, returns
`verified: false`, or returns an empty/malformed identity. The gateway fails
closed with `approval_not_verified` and performs no re-evaluation and no
provider call when the trusted source is absent or does not verify. No contract
field is invented. See `APPROVAL-GUARD-PROOF.md` §6.

### 3.6 Minor — deterministic re-evaluation identity

The derived `decisionRequestId` and `idempotencyKey` are deterministic functions
of the operation's `correlationId` and `idempotencyKey`, so a replay of the same
governed operation maps to the same re-evaluation identity. Both are truncated
to the contract's length limits. No change recommended.

## 4. Verification

`pnpm verify` on this branch: format check, lint, typecheck, tests, build, and
secret scan all pass. Test totals: **466 tests / 34 files** (up from 462 / 34 at
`cc86fae`; the four new tests are the two approval-verifier unit tests and the
two gateway tests described in §3.2).

## 5. What this review did not change

- No change to the Compliance Core producer contract or the API Hub producer
  contract.
- No live compliance-dependent execution; Compliance Core remains **mocked**.
- API Hub outbound delivery remains **disabled**
  (`API_HUB_OUTBOUND_DELIVERY_DISABLED` default `true`).
- No merge, deployment, credentials, or new spending.
