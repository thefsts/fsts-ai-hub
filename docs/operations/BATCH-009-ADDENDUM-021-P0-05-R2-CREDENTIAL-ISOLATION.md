# Batch 009 — Addendum 021 — P0-05: R2 Credential Isolation

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Procedure prepared (carried from Addendum 020 P4). Replacement keys not yet available;
shared key **not revoked**. Neither product activated.

---

## 1. Current state (verified, unchanged since Addendum 020 P4)

- The shared Cloudflare R2 credential (key-id sha256[:12] = `1a04ccd32e2a`) can **list both**
  production buckets: `fsts-qualivanta-production` and `fsts-regivanta-production`
  (`LIST … ALLOWED (KeyCount=0)` for both).
- Two **product-scoped** R2 tokens exist in Cloudflare but their secrets are **not retrievable**
  through any available interface:
  - `fsts-qualivanta-production-rw` — token id `215fa24b2793473568f67d6b20d856b9`
  - `fsts-regivanta-production-rw` — token id `673c6308d1534975864f07c42be5853d`
- `CF_API_TOKEN` is R2-bucket-list scoped only (`/accounts/{id}/r2/tokens` → `10015 No route
matches this url`); Vercel env values are `type=sensitive` and API-redacted.
- Vercel R2 bindings are **production-only**; staging/preview are unbound (no dev/preview →
  production bucket binding).
- QUALIVANTA `assertR2EnvironmentIsolation` verified statically; REGIVANTA R2 tests 32/32 pass.

## 2. Replacement procedure (prepared, awaiting secrets)

The full ordered procedure is in
`docs/operations/BATCH-009-ADDENDUM-020-P4-STORAGE-ISOLATION.md` §"Ordered replacement". Summary:

1. Owner retrieves the two product-scoped token secrets from the Cloudflare dashboard
   (API Tokens → R2 tokens) and stores them only in the respective product's secret store.
2. Bind each product to its own token:
   - QUALIVANTA → `fsts-qualivanta-production-rw`
   - REGIVANTA → `fsts-regivanta-production-rw`
3. Validate with the probe (`r2_scope_probe.py`) using `R2_AK`/`R2_SK`/`R2_ENDPOINT`:
   - `--own <own-bucket>` → **allowed**
   - `--sibling <other-bucket>` → **denied**
   - Probe exits 0 only when own-allowed **and** sibling-denied.
4. Reconcile consumers (Vercel env vars per project) before any revocation.
5. Only after both products validate with their scoped keys and all consumers are reconciled,
   revoke the shared key.

## 3. Verification status

| Check                                        | Status                                                                                 |
| -------------------------------------------- | -------------------------------------------------------------------------------------- |
| Shared credential still valid (not revoked)  | Yes — retained deliberately                                                            |
| Product-scoped secrets available             | **No** — not retrievable via available interfaces                                      |
| Permitted/denied probe with replacement keys | **Not yet executed** — blocked on secrets                                              |
| Dev/preview → production binding             | None (verified)                                                                        |
| Production cutover                           | Prepared, **not activated**                                                            |
| Rollback                                     | Revert env var to prior credential reference; shared key still valid during transition |

## 4. Cutover and rollback (without activating either product)

- **Cutover:** swap the env var credential reference on each product's production project to its
  own scoped token, then run the scope probe. No deployment activation or traffic switch is
  required to validate.
- **Rollback:** point the env var back to the shared credential (still valid) and redeploy the
  config. Because the shared key is not revoked until step 5, rollback is always available.

## 5. Constraints respected

- Shared key **not revoked** before replacement validation and consumer reconciliation.
- No secrets recorded in GitHub, reports, or logs (only token names/ids and key-id hash prefixes).
- No development/preview binding to production buckets.
- Neither product activated.

## 6. Owner-only actions

- Retrieve the two product-scoped token secrets from Cloudflare and place them in each product's
  secret store.
- Authorize running the scope probe with the replacement keys.
- Authorize revocation of the shared key **only after** both probes pass and consumers are
  reconciled.
