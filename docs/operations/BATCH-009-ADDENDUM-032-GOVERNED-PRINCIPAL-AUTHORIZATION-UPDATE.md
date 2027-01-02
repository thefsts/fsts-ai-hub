# Batch 009 Addendum 032 — Governed Principal-Authorization Update Path

**Date:** 2026-12-30
**Owner:** FSTS Master Configuration PM (Chat 1)
**Identity:** `thefsts <amorebey@gmail.com>`
**Status:** COMPLETE — candidate PR open, CI green, deployed to dev, verified.

---

## 0. Result

Addendum 032 closes the Addendum 031 §6 item 2 blocker: there was no governed update path for an
existing ACTIVE `principalAuthorizations` binding in the FSTS API Hub. `principalAuthorizations:create`
fails `CONFLICT` on a duplicate ACTIVE binding, so the QUALIVANTA and REGIVANTA product service
principals — both ACTIVE with empty `tenantIds` — could not be tenant-scoped without a destructive
revoke-and-recreate.

A new internal `principalAuthorizations:update` mutation now provides the governed in-place path.
It is deployed to the API Hub dev deployment and verified. Tenant scoping itself remains an
owner-gated decision (the owner must choose the development tenant IDs).

---

## 1. Repair implemented

**Repository:** `thefsts/arma-api-hub`
**Branch:** `feat/batch009-addendum032-principal-authorization-update`
**Commit:** `4cd7506` — "feat(api-hub): Addendum 032 governed principal-authorization update path"
**PR:** #25 (stacked on the Addendum 031 candidate branch; base
`feat/batch009-addendum019-compliance-core-transport`, head
`feat/batch009-addendum032-principal-authorization-update`, DRAFT, unmerged).

### 1.1 `convex/principalAuthorizations.ts` — new `update` mutation

Internal mutation that patches an existing ACTIVE, non-global binding in place. Mutable fields:
`roles`, `systemIds`, `serviceIds`, `tenantIds`, `customerRefs`, `capabilities`, `environments`.

Fail-closed invariants:

| Condition                              | Result              |
| -------------------------------------- | ------------------- |
| Unknown principal                      | `NOT_FOUND`         |
| Global binding (bootstrap-only)        | `CONFLICT`          |
| Non-ACTIVE binding (SUSPENDED/REVOKED) | `CONFLICT`          |
| SERVICE principal granted `admin`      | `VALIDATION_FAILED` |
| Empty `roles`                          | `VALIDATION_FAILED` |
| No mutable field supplied (no-op)      | `VALIDATION_FAILED` |

Every successful update emits a `principalAuthorization.update` audit event carrying the
`changedFields` list and the caller-supplied `reason`.

### 1.2 `convex/lib/redaction.ts` — allow-list `changedFields`

`changedFields` (the names of the fields changed, never their values) was added to
`ALLOWED_METADATA_KEYS` so the audit metadata survives redaction. No secret material is ever
accepted or stored.

### 1.3 `tests/security/principal-authorization-update.test.ts` — 8 deterministic tests

Covers: in-place tenant scoping of an ACTIVE SERVICE binding + audit; refusal on global bindings;
refusal on non-ACTIVE bindings; refusal of SERVICE+admin; refusal of empty roles; refusal of a no-op
update; `NOT_FOUND` on an unknown principal; and immediate effectiveness in `getByPrincipalId`.

---

## 2. Verification

| Check                                                | Result         |
| ---------------------------------------------------- | -------------- |
| New tests (`principal-authorization-update.test.ts`) | **8/8 pass**   |
| Existing bootstrap tests                             | **21/21 pass** |
| Full API Hub suite                                   | **243 pass**   |
| `tsc -p convex/tsconfig.json --noEmit`               | clean          |
| Prettier                                             | clean          |
| CI run `52849675997` on `4cd7506`                    | **success**    |

Note: one API Hub test file (`apps/api/src/index.ts`) fails to collect in this sandbox only because
`fastify` is not installed locally; it is a pre-existing environment limitation, not related to this
change, and CI (which installs dependencies) is green.

CI was dispatched manually (`workflow_dispatch`) because the repository CI triggers only on PRs to
`main`, and PR #25 is a stacked PR whose base is the Addendum 031 candidate branch.

---

## 3. Deployment

The API Hub dev deployment `merry-mockingbird-631` (`ARMA/FSTS_API_Hub`, dev/`amorebey`) was
redeployed from `4cd7506` at 22:10 UTC via the deployment deploy key.

Non-destructive probe after deploy:

```
principalAuthorizations:update {"principalId":"__addendum032_probe__"}
→ ConvexError NOT_FOUND "Authorization binding not found." (principalId __addendum032_probe__)
```

This proves the new mutation is reachable on the deployment and fails closed on an unknown
principal, with no state change.

---

## 4. Binding pre-state (read-only, 22:10 UTC)

| Principal                            | Type    | Roles   | State  | tenantIds       |
| ------------------------------------ | ------- | ------- | ------ | --------------- |
| `svc-fsts-ai-hub`                    | SERVICE | service | ACTIVE | `fsts-internal` |
| `svc-regivanta-production-assurance` | SERVICE | service | ACTIVE | _(empty)_       |
| `svc-qualivanta-release-assurance`   | SERVICE | service | ACTIVE | _(empty)_       |

`svc-fsts-ai-hub` is already scoped to `fsts-internal`. QUALIVANTA and REGIVANTA remain unscoped —
the owner must choose their development tenant IDs.

---

## 5. Standing restrictions honoured

No merge, no kill-switch release, no production activation, no paid AI execution, no backup
deletion, no new spending, no Stripe changes. Both API Hub kill switches remain **engaged**; AI Hub
outbound delivery remains **disabled**; paid model execution remains **disabled**.

---

## 6. Next owner-gated step (unchanged from Addendum 031 §7)

1. Owner chooses the development tenant ID(s) for QUALIVANTA and REGIVANTA.
2. Owner authorizes a single governed `principalAuthorizations:update` call per product to set
   `tenantIds`.
3. Only then proceed to the Addendum 031 §7 kill-switch release sequence (steps 2–5).

The governed update path required for step 2 is now implemented, CI-green, and deployed to dev.
