# Approval Guard — Exact Commits and Proof Status

This record identifies the exact commits in draft PR #9
(`phase2/integration-candidate`, head `27ac904e66dc2d361b22fb0f27b999f35f97f359`)
that implement the `require_approval` approval guard, and states, claim by
claim, what is proven by the committed source and tests and what is **not**
proven.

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

**Status: NOT PROVEN. This is an open defect (R3), not a satisfied property.**

The guard cannot establish that `approverIdentityId` belongs to an
authenticated human. It receives the value from its caller and can only compare
strings:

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

- **R3** — approver provenance is caller-supplied (Claim A is not provable
  today).
- **R4** — the re-evaluation request carries no approval reference; the contract
  has no such field and none is invented here.
- **R5** — consumer-side receipt verification lacks freshness and `receiptHash`
  recomputation (see `API-HUB-GOVERNED-INGRESS-AND-RECEIPT.md`).
- Compliance Core remains **mocked**; live outbound delivery remains
  **disabled** (`API_HUB_OUTBOUND_DELIVERY_ENABLED` default `false`).
