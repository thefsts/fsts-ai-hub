# Approval Guard — Exact Commits and Proof Status

This record identifies the exact commits in draft PR #9
(`phase2/integration-candidate`) that implement the `require_approval` approval
guard, and states, claim by claim, what is proven by the committed source and
tests and what is **not** proven. The guard first reached the candidate at
`27ac904` (later `1c352df` with the guard files unchanged); the R3 trusted
approver-identity remediation (§6) landed at candidate head
`fd227e3c447372d7982ef860799938fb326f34e9`.

Nothing here changes a producer contract, enables live outbound delivery, or
invents a verdict operation or an approval-reference field.

## 1. Exact commits in PR #9

The candidate head is `27ac904`. The approval guard reached it through two
commits that **re-apply** the content of the Chat 4 branch commits:

| Candidate commit | Subject                                                                                                                   | Origin (not an ancestor of `27ac904`) |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- |
| `9e41619`        | `feat(integration): add Compliance Core verdict proposal and require_approval enforcement`                                | re-applies `cc86fae`                  |
| `27ac904`        | `fix(integration): bind approval to executing identity/agent; document API Hub governed ingress and Core contract status` | re-applies `0721104`                  |

Ancestry check on the candidate:

- `git merge-base --is-ancestor cc86fae 27ac904` → **NO**
- `git merge-base --is-ancestor 0721104 27ac904` → **NO**
- `git merge-base --is-ancestor 9750fc5 27ac904` → **YES**

The re-applied files are byte-identical to the originals:
`git diff cc86fae 9e41619 -- connectors/compliance-hub/src/approval.ts
connectors/compliance-hub/src/approval.test.ts
services/integration-gateway/src/provider-execution.ts
services/integration-gateway/src/provider-execution.test.ts` is empty, and the
same holds for `git diff 0721104 27ac904` over the same paths.

Supporting commits already in the candidate:

- `9750fc5` (merged by `0f32253`) — single governed provider path
  (`provider-execution.ts`) and API Hub receipt verification.
- `b39671e` — merges PR #6 (`phase2/chat4-hub-integrations` @ `cb7e7bc`).

Files that carry the guard:

- `connectors/compliance-hub/src/approval.ts` — `verifyApprovalForRequireApproval`
  (introduced by `9e41619`, extended by `27ac904`).
- `connectors/compliance-hub/src/approval.test.ts` — 12 unit tests.
- `connectors/compliance-hub/src/gate.ts` — retains the validated decision on a
  `require_approval` denial so the approval can be bound to it.
- `services/integration-gateway/src/provider-execution.ts` — the
  `require_approval` branch.
- `services/integration-gateway/src/provider-execution.test.ts` — 52 tests, of
  which 16 are the approval / zero-call cases.

## 2. Claim A — a caller cannot assert a human approver identity

**Status on candidate `27ac904` / `1c352df`: NOT PROVEN (open defect R3).
Status on the Chat 4 branch `phase2/chat4-hub-integrations`: REMEDIATED — see
§6.**

On the candidate, the guard cannot establish that `approverIdentityId` belongs
to an authenticated human. It receives the value from its caller and can only
compare strings:

- `packages/contracts/src/approvals.ts:51` `ApprovalRequestSchema` has **no
  signature / attestation field**.
- `packages/contracts/src/approvals.ts:81` `ApprovalDecisionSchema` has **no
  signature / attestation field**.
- `packages/contracts/src/approvals.ts:105` `isApproverIndependent` is
  `requestingAiIdentityId !== approverIdentityId` — a string inequality, not an
  identity proof.
- `connectors/compliance-hub/src/approval.ts:87` trusts
  `approval.state === "approved"` as supplied.
- `connectors/compliance-hub/src/approval.ts:95` uses `isApproverIndependent`
  to reject self-approval only.

What the guard **does** reject: self-approval, pending/rejected approvals,
expired approvals, approvals for a different action fingerprint, tenant,
organization, environment, connected system, policy version, AI identity, or
agent version. What it **cannot** reject: a caller that fabricates an
`approverIdentityId` distinct from the requesting AI and sets
`approval.state = "approved"`.

This is documented in `docs/integrations/APPROVAL-GUARD-REVIEW-cc86fae.md`
§3.5 ("Assumption — the approver identity is caller-supplied"). The trust must
come from the caller's authenticated context (approval engine / identity
provider), which is outside this module and is not present in the candidate.

## 3. Claim B — verified approval permits only a fresh compliance evaluation

**Status: PROVEN (by source and by executed tests).**

A verified approval never authorizes a provider call directly. In
`services/integration-gateway/src/provider-execution.ts`:

- The `require_approval` branch builds a **new** decision request with a fresh
  identity and timestamp (`decisionRequestId = dr_<correlationId>_approval`,
  `idempotencyKey = <idempotencyKey>:approval`, `requestedAt = now()`) and calls
  `authorizeComplianceDecision` again. No cached verdict is reused.
- Dispatch still requires the re-evaluation to return a signed `allow` bound to
  the same action fingerprint; `isIssuedComplianceAuthorization` and
  `authorizationMatchesRequest` re-check the gate-issued authorization before
  `options.provider.execute(...)`.
- A verified approval that re-evaluates to `require_approval` again fails closed
  (`approval_not_verified`) with zero provider calls.

Tests in `services/integration-gateway/src/provider-execution.test.ts`:

- `:521` `require_approval + verified approval: re-evaluates once and dispatches
only on allow` — asserts the gate is called twice and the provider once.
- `:542` `... still returns require_approval: zero provider calls`.
- `:556` `... re-evaluates to deny: zero provider calls`.

## 4. Claim C — denial, unverifiable result, or another `require_approval` yields zero provider calls

**Status: PROVEN (by source and by executed tests).**

Every non-`allow` outcome returns before `options.provider.execute(...)`:

- `provider-execution.test.ts:312` compliance denial → zero provider calls,
  zero API Hub deliveries.
- `:332` compliance timeout → zero.
- `:349` invalid decision → zero.
- `:364` unverifiable signature → zero.
- `:377` policy-version mismatch → zero.
- `:438` `require_approval` with no approval → zero.
- `:453` pending approval → zero.
- `:471` self-approved → zero.
- `:485` expired → zero.
- `:504` approval for a different action → zero.
- `:542` verified approval that still returns `require_approval` → zero.
- `:556` verified approval that re-evaluates to deny → zero.
- `:577` approval requested by a different AI identity → zero, and the gate is
  called only once (no re-evaluation).
- `:599` approval for a different agent version → zero, gate called once.

The audit trail records `approval_not_verified` with the `approvalId` and
returns `providerCalled: false`.

## 5. What remains open

- **R3** — approver provenance was caller-supplied before `fd227e3` (Claim A
  was not provable there). Remediated on candidate `fd227e3` — see §6. The
  verifier interface is not proof of a trusted production source: no live
  source is wired, so the path fails closed and stays disabled until one is.
- **R4** — the re-evaluation request carries no approval reference; the contract
  has no such field and none is invented here.
- **R5** — consumer-side receipt verification lacks freshness and `receiptHash`
  recomputation (see `API-HUB-GOVERNED-INGRESS-AND-RECEIPT.md`).
- Compliance Core remains **mocked**; live outbound delivery remains
  **disabled** (`API_HUB_OUTBOUND_DELIVERY_ENABLED` default `false`).

## 6. R3 remediation — trusted approver-identity source (candidate `fd227e3`)

Landed on candidate `fd227e3` (focused follow-up brought forward from
`phase2/chat4-hub-integrations`). No contract field is invented:
`ApprovalRequest` and `ApprovalDecision` in `packages/contracts/src/approvals.ts`
are unchanged and still carry no signature/attestation field.

The caller-supplied `approverIdentityId` is **removed** from both the guard
input and the gateway option. The identity can now only come from an injected
trusted source:

- `connectors/compliance-hub/src/approval.ts` — new
  `ApproverIdentityVerifier` interface (`verify({ approval, decision })` →
  `{ verified: true, approverIdentityId, source }` or `{ verified: false,
reason }`). `ApprovalVerificationInput` no longer has an `approverIdentityId`
  field; it requires `approverIdentityVerifier`. `verifyApprovalForRequireApproval`
  is now async and resolves the approver identity from the verifier before the
  independence / expiry / binding checks. A missing verifier, a thrown error, a
  `verified: false` result, or an empty/malformed identity all fail closed with
  the new code `approver_identity_untrusted`. The resolved identity and source
  are returned on the result (`approverIdentityId`, `approverSource`) so the
  audit trail records provenance.
- `services/integration-gateway/src/provider-execution.ts` —
  `GovernedProviderCallOptions.approval` no longer accepts `approverIdentityId`;
  it accepts `approverIdentityVerifier`. If the verifier is absent, the gateway
  fails closed with `approval_not_verified` **before** any re-evaluation: zero
  compliance re-evaluations and zero provider calls. The authorized audit event
  records `approverIdentityId` and `approverSource` from the verified result.
- Tests: `connectors/compliance-hub/src/approval.test.ts` (20 tests, +8) covers
  unverified source, throwing source, empty identity, missing source id,
  malformed result, a spoofed `approverIdentityId` smuggled onto the approval
  payload being ignored, and async sources.
  `services/integration-gateway/src/provider-execution.test.ts` (25 tests, +5)
  asserts `calls === 1` (no re-evaluation) and `providerCalls` length 0 when the
  trusted source is absent, returns unverified, throws, or resolves the
  requesting AI as approver, and asserts approver provenance in the audit trail.

The trust boundary is the injected `ApproverIdentityVerifier`. In production it
must be wired to a system that authenticates the approver (Compliance Core
approval record or the identity provider); this repository still has no such
live source, so the guard fails closed until one is wired. Live outbound
delivery remains disabled.
