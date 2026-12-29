# Phase 2 — Backward Compatibility Checklist

**Status:** Active
**Owner:** Full Stack Tech & Solutions LLC
**Applies to:** every contract, endpoint, event, and configuration key that
Phase 2 work touches

Phase 2 adds capability. It must not break what Phase 1 already guarantees.
This checklist is the gate every Phase 2 pull request passes before merge. It
is written so a reviewer can answer each item with evidence from the diff.

---

## 1. Contracts are additive

A Phase 2 change to a Zod contract is additive only. New fields are optional or
carry a default. Existing fields keep their name, type, and meaning. A field is
never removed, renamed, or narrowed in a single step. When a field must change,
the old field stays and the new field is added alongside it, and the old field
is marked deprecated.

Evidence required: the contract diff shows only added optional fields, and the
existing contract tests still pass unchanged.

---

## 2. Versioning

Every contract carries a version. A breaking change requires a new version and
a new endpoint or event name; the old version continues to work for the
deprecation window. Consumers negotiate by version, and a service that receives
an unknown version fails closed rather than guessing.

Evidence required: the version constant is bumped, the old version remains
served, and a test covers both versions.

---

## 3. Deprecation window

A deprecated field or endpoint stays functional for at least one full release
cycle after the deprecation is announced in the changelog and in the contract
documentation. Removal happens only after the window closes and after every
known consumer has migrated.

Evidence required: a changelog entry with the deprecation date and the planned
removal date, and a list of consumers confirmed migrated.

---

## 4. Fail-closed behavior is preserved

Phase 2 must not introduce a path that degrades to an unauthenticated or
unsigned call when a credential reference is missing. A missing reference still
stops the call. A new integration point inherits the same deny-by-default
behavior as the existing ones.

Evidence required: a test that removes the credential reference and asserts the
call fails closed.

---

## 5. Idempotency and replay semantics are unchanged

New endpoints that mutate state accept an idempotency key and return
`FRESH`, `DUPLICATE`, or `CONFLICT`. Signed requests keep nonce replay
protection and the clock-skew bound. Phase 2 does not relax either.

Evidence required: a test for each new mutating endpoint covering the three
idempotency outcomes, and a replay test for each new signed endpoint.

---

## 6. Audit and receipts are preserved

Every state-changing action still produces a tamper-evident audit record and a
signed receipt. New actions produce the same record shape with the same
required fields. Phase 2 does not add a state change that skips the audit path.

Evidence required: a test that the new action emits an audit record with the
required fields and a verifiable receipt.

---

## 7. Tenant, system, and environment isolation is preserved

New queries and mutations scope by tenant, system, and environment. No Phase 2
change introduces a cross-tenant read or write, and no change lets one
environment read another's data.

Evidence required: an isolation test that a request scoped to one tenant cannot
read or write another tenant's data.

---

## 8. Cost ownership is preserved

A new cost-producing path attributes cost to its owner: the AI Hub owns model
and token cost, the API Hub owns external API, connector, webhook, and retry
cost, and REGIVANTA owns profitability, margin, and forecast. No service
computes another's cost.

Evidence required: a test that the cost event carries the correct owner and
that the wrong owner rejects it.

---

## 9. Configuration keys are additive

A new environment variable is added to `.env.example` with a blank value and a
comment describing its purpose. An existing variable is never renamed or
removed without a deprecation note. The configuration validator passes.

Evidence required: `pnpm config:validate` exits `0` and the `.env.example` diff
shows only added lines.

---

## 10. No new infrastructure without owner confirmation

Phase 2 does not add a Vercel project, a Clerk application, a new database, or a
new paid service to a headless service. New infrastructure requires the owner's
confirmation and a recorded decision.

Evidence required: the pull request states that no new infrastructure was added,
or links the owner decision that approved it.

---

## 11. Kill switches remain effective

Every new externally reachable path respects the existing kill switches and
defaults to disabled when the switch is unset. Phase 2 does not add a path that
bypasses a kill switch.

Evidence required: a test that the new path is disabled by default and stops
when the kill switch is engaged.

---

## 12. Review gate

A Phase 2 pull request is ready to merge only when every item above is answered
with evidence, the full `pnpm verify` chain passes, the secret scan is clean,
and the pull request states explicitly that it does not merge or deploy on its
own. The owner performs the merge.
