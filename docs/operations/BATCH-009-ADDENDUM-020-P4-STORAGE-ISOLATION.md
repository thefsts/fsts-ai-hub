# Batch 009 Addendum 020 — P4: QUALIVANTA / REGIVANTA Storage Isolation

**Date:** 2026-12-29
**Owner lane:** Chat 1 (FSTS Master Configuration PM)
**Scope:** QUALIVANTA (`fsts-qualivanta-production`), REGIVANTA (`fsts-regivanta-production`)
**Status:** Investigation complete; replacement **blocked on one owner-supplied credential**; shared key **not revoked**.

---

## 1. Directive requirements

| Requirement                                                                                                                             | State                                                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| Determine whether previously supplied product-scoped credentials are securely available before asking the owner to repeat configuration | **Done** — they are **not** available; see §3                                                     |
| Same-product bucket access verification                                                                                                 | **Procedure prepared and proven against the shared key**; blocked for product keys pending secret |
| Cross-product access denial verification                                                                                                | **Procedure prepared**; cross-product access by the **shared** key is **confirmed present** (§2)  |
| Safe replacement of the shared runtime credential                                                                                       | **Procedure written** (§6); not executed (no replacement secret)                                  |
| Independent environment-level credential bindings                                                                                       | **Verified**: production-only targets; staging unbound (§4)                                       |
| Synthetic / isolated development storage testing                                                                                        | **Blocked** — no non-production bucket exists; no paid upgrade permitted                          |
| Do not bind development/preview to production storage                                                                                   | **Verified satisfied** (§4)                                                                       |
| Do not revoke the shared runtime key until replacements are verified and dependent systems reconciled                                   | **Honoured** — shared key untouched                                                               |

---

## 2. Finding 1 — the shared runtime credential has cross-product access

The only R2 credential present in the sandbox is the shared `CF_R2_ACCESS_KEY_ID` / `CF_R2_SECRET_ACCESS_KEY` pair in `/root/.fsts-temp/cloudflare.env` (root-only, mode 600, never committed or printed). Access-key id sha256 prefix: `1a04ccd32e2a`.

A read-only probe (`/workspace/r2_scope_test.py`: ListObjectsV2 + HeadBucket only, no writes, no deletes) run on 2026-12-29 returned:

```
LIST fsts-qualivanta-production: ALLOWED (KeyCount=0)
LIST fsts-regivanta-production: ALLOWED (KeyCount=0)
```

**Conclusion:** one credential can list **both** product buckets. Cross-product isolation is therefore **not** achieved at the credential layer today. This is a real, confirmed finding — not an inference. Both buckets are currently empty (KeyCount=0), so no data is exposed, but the shared key must be replaced before either product stores production evidence.

---

## 3. Finding 2 — the product-scoped token secrets are not available

The owner created two product-scoped R2 tokens in a prior session:

| Token name                      | Token id                           | Scope                                      |
| ------------------------------- | ---------------------------------- | ------------------------------------------ |
| `fsts-qualivanta-production-rw` | `215fa24b2793473568f67d6b20d856b9` | single bucket `fsts-qualivanta-production` |
| `fsts-regivanta-production-rw`  | `673c6308d1534975864f07c42be5853d` | single bucket `fsts-regivanta-production`  |

Determination of availability, performed before asking the owner to repeat anything:

1. **Sandbox filesystem sweep** — `grep -rl` for both token names across `/root` and `/workspace` returns only scripts, `todo.md` and prior conversation transcripts; **no secret access-key material** exists anywhere. `/root/.fsts-temp/` contains only the shared `cloudflare.env` (plus GitHub/Convex/Vercel/Sentry/UptimeRobot/Stripe keys and deploy keys).
2. **Cloudflare API enumeration** — the stored `CF_API_TOKEN` is R2-bucket-list scoped only: `GET /accounts/{id}/r2/tokens` returns `10015 No route matches this url`, and `/user/tokens/verify` returns `Invalid API Token`. The token cannot enumerate or read R2 token secrets.
3. **Vercel** — the R2 env vars on the production projects are `type=sensitive` and API-redacted (`""`); the token also lacks decrypt scope, so the values cannot be read back.

**Conclusion:** the product-scoped access key pairs were shown once at creation and are **not recoverable** from any system available to Chat 1. They must be supplied (or rotated) by the owner. This is the single owner action blocking P4 completion.

---

## 4. Finding 3 — environment-level bindings are already correct

Verified via `GET https://api.vercel.com/v9/projects/{id}/env` on 2026-12-29:

| Vercel project              | Project id                         | R2 variables                                                                                                            | Targets             | Type      |
| --------------------------- | ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | ------------------- | --------- |
| `qualivanta-system`         | `prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP` | `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME` | **production only** | sensitive |
| `qualivanta-system-staging` | `prj_mCKDY9UuskaHa91dClaKhRoOgwXY` | **none**                                                                                                                | —                   | —         |
| `regivanta-system`          | `prj_IwRO2mNfehpcFxqzGYTvdqbS0an8` | `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME` | **production only** | sensitive |

**Conclusion:** development/preview is **not** bound to production storage — the staging project carries no R2 variables at all, and the production projects scope their R2 variables to the `production` target only. The directive's "do not bind development/preview to production storage" requirement is satisfied as-is.

---

## 5. Code-level isolation verification

**QUALIVANTA** — `apps/platform/lib/providers/cloudflare-r2.ts`:

- `R2_PRODUCTION_BUCKET_NAME = "fsts-qualivanta-production"`.
- `assertR2EnvironmentIsolation({ bucket, environment })` throws `R2EnvironmentIsolationError` whenever `environment !== "production"` and `bucket === R2_PRODUCTION_BUCKET_NAME` — a fail-closed guard that prevents a non-production environment from ever resolving the production bucket.
- `resolveR2Config`, `createR2EvidenceStorage`, `assertKeyWithinScope`, `signR2Request`, `presignR2GetUrl`, `r2Diagnostics`, `R2_RETENTION_POLICIES` present.
- Spec `apps/platform/tests/providers/cloudflare-r2.spec.ts` (Playwright) covers environment isolation, tenant/project key scope, integrity, and signed-URL TTL.
- **Not executed:** the qualivanta repo has no `node_modules` installed and disk is ~700 MB free (92 % used), so the Playwright spec was verified statically rather than run.

**REGIVANTA** — `lib/system/r2-storage-v1.ts`, `convex/r2Evidence.ts`:

- `node --test tests/r2-storage.test.ts tests/r2-sigv4-vectors.test.ts` → **32 tests pass** (re-run 2026-12-29).

---

## 6. Verification procedure (ready to run the moment the secrets arrive)

`/workspace/r2_scope_probe.py` performs a SigV4 `ListObjectsV2` on the product's own bucket and on the sibling bucket, reads credentials from environment variables only (never prints them), and exits `0` only when **own bucket is reachable AND sibling bucket is denied**.

```bash
# QUALIVANTA credential — must PASS (own allowed, regivanta denied)
R2_AK=<qualivanta key id> R2_SK=<qualivanta secret> \
R2_ENDPOINT=https://e795d72e1d78e7db7be43141e19a5c47.r2.cloudflarestorage.com \
python3 /workspace/r2_scope_probe.py \
  --own fsts-qualivanta-production --sibling fsts-regivanta-production

# REGIVANTA credential — must PASS (own allowed, qualivanta denied)
R2_AK=<regivanta key id> R2_SK=<regivanta secret> \
R2_ENDPOINT=https://e795d72e1d78e7db7be43141e19a5c47.r2.cloudflarestorage.com \
python3 /workspace/r2_scope_probe.py \
  --own fsts-regivanta-production --sibling fsts-qualivanta-production
```

Both must exit `0`. A non-zero exit on either is a finding and stops the replacement.

---

## 7. Safe replacement procedure (ordered; not yet executed)

1. Owner supplies (or rotates in the Cloudflare dashboard and supplies) the two access key pairs.
2. Run both probes in §6 against the **new** product keys. Both must exit `0`. **Do not proceed otherwise.**
3. Update only the `production` target variables on the two production projects:
   - `qualivanta-system` (`prj_ThQzdH5yZyPVI4xcWPIZAa3TmLUP`): `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY` → QUALIVANTA product key.
   - `regivanta-system` (`prj_IwRO2mNfehpcFxqzGYTvdqbS0an8`): same two variables → REGIVANTA product key.
   - Leave `CLOUDFLARE_R2_ENDPOINT` and `CLOUDFLARE_R2_BUCKET_NAME` unchanged.
4. Redeploy both production projects so the new bindings take effect.
5. Verify each product can read/write its own bucket with the new binding (synthetic object, then delete) and that the sibling bucket is denied.
6. Reconcile any other dependent system still using the shared key (search env stores; the shared key is also referenced by the R2 archival-evaluation notes).
7. **Only after both products are verified** on their product-scoped keys, revoke the shared runtime key in Cloudflare.
8. Record the rotation in `CREDENTIAL-ROTATION.md`.

**The shared key has not been revoked.** It remains the only working R2 credential and is still bound to both production projects.

---

## 8. Environment-level credential bindings — what would be needed

True environment-level isolation (separate credentials for dev/preview vs production) requires **non-production buckets** that do not currently exist. The account has exactly two buckets, both production-named:

- `fsts-qualivanta-production` (created 2026-12-21T00:58:28Z)
- `fsts-regivanta-production` (created 2026-12-21T00:57:56Z)

Creating staging/development buckets and issuing a third/fourth token pair each is a new resource decision. Per the standing owner restriction (no new spending or paid upgrades until February 2027 without explicit approval) this is **not** performed here; it is recorded as an owner decision. Until then, the correct posture is exactly what exists today: **no dev/preview R2 binding at all** (staging project unbound), which is safer than binding dev to production storage.

---

## 9. Synthetic / isolated development storage testing

Blocked on the same two items: no non-production bucket exists, and no product-scoped credential is available. Once a non-production bucket and credential exist, the isolated test is: write a synthetic object under a `synthetic/` prefix with the dev credential, verify read-back, verify the production bucket is unreachable, then delete. No production object would be touched.

---

## 10. Owner action required (single item)

Supply the access key pairs for the two existing tokens, **or** rotate them in the Cloudflare dashboard and supply the new pairs:

- `fsts-qualivanta-production-rw` (id `215fa24b2793473568f67d6b20d856b9`)
- `fsts-regivanta-production-rw` (id `673c6308d1534975864f07c42be5853d`)

Nothing else is needed from the owner for P4. No credential names need to be repeated — the tokens already exist; only their secret halves are missing.

---

## 11. Verdict

- **Storage isolation: NOT ACHIEVED** — the shared runtime key reaches both product buckets (confirmed).
- **Environment isolation: SATISFIED** — production-only bindings; staging unbound.
- **Code-level isolation: PRESENT** — QUALIVANTA fail-closed guard (static verification), REGIVANTA 32/32 tests pass.
- **Replacement: READY, NOT EXECUTED** — blocked solely on the two product-scoped secrets.
- **Shared key: NOT REVOKED** — correct, because no verified replacement exists.
