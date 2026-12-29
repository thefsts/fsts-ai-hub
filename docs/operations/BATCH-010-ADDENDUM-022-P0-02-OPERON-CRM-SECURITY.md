# Batch 010 Addendum 022 — P0-02 OPERON CRM Security Closeout

**Directive:** FSTS Master Configuration PM — Chat 2 — Addendum 022 P0-02
**Date of execution:** 2026-12-29
**Mandatory identity:** `thefsts <amorebey@gmail.com>`
**Status:** Development-only implementation and testing complete. No production migration, no forced production-session revocation, no merge, no production deploy.

---

## 1. Scope

P0-02 authorizes development-only implementation and testing of the OPERON CRM portal
credential repair, plus: backup-exposure assessment (without printing credentials),
resolution of confirmed critical dependency vulnerabilities, reconciliation of PRs #138 and
#139, and preservation of OPERON's independent geofence.

---

## 2. Implementation (PR #140, branch `security/portal-token-hashing-dec2026`)

Commit `6e29b3f` (stacked on `#138` → `#139`), files:

| File | Change |
|---|---|
| `convex/lib/portalTokens.ts` (new, 79 lines) | `hashPortalToken` (SHA-256 hex via Web Crypto), `isHashedPortalToken` (64 lowercase hex), `PORTAL_SESSION_KIND`, `LEGACY_PORTAL_LOOKUP_RETIREMENT = "2027-01-31"`, `findPortalSession` (hash-first lookup, rejects hash-shaped presented values, legacy fallback retired 2027-01-31) |
| `convex/clientPortal.ts` | Store only `hashPortalToken(token)`; `kind` + `tokenHashVersion` on every insert; `requirePortalSession` rejects hash-shaped credentials and magic-link credentials; `verifyPortalToken` rejects hash-shaped input and session-kind input; staff link revokes prior active links (rows kept, marked inactive) and mints a fresh token; new `reconcileLegacyPortalSessions` internal mutation |
| `convex/clients.ts` | `generatePortalLink` / `getPortalByToken` switched to hashed storage + `findPortalSession` |
| `convex/schema.ts` | `portalSessions.tokenHashVersion` and `portalSessions.kind` optional fields added |
| `convex/tests/chat2-portal-token-hashing.test.ts` (new, 481 lines) | 16 convex-test regression tests |

**Invariants enforced (all covered by executable assertions):**

1. Only a SHA-256 hash of a portal credential is persisted; the raw token exists only in the
   delivery channel.
2. A stored hash is **never** accepted as a credential — `requirePortalSession` and
   `verifyPortalToken` reject any presented value shaped like a stored hash before lookup.
3. Magic links are single-purpose (cannot be used as a session) and single-use (cannot be
   verified twice); a session token cannot be exchanged for a new session.
4. Staff portal links never return the stored hash; a new link revokes prior active links
   non-destructively (rows kept, marked inactive).
5. `reconcileLegacyPortalSessions` hashes legacy rows in place, bounded (1–200 per call,
   `take(500)` scan), skips expired rows, never deletes or recreates.
6. Definite retirement point for the legacy lookup fallback: **2027-01-31** (every portal
   credential expires within 7 days: magic link 15 min, session 24 h, share link 7 d).
7. Tenant isolation, expiry and revocation enforced (client A's session cannot read client B).

---

## 3. Tests (executed this session)

| Suite | Result |
|---|---|
| `convex/tests/chat2-portal-token-hashing.test.ts` | **16 passed, 0 failed** (vitest 4.1.12 + convex-test) |
| `convex/tests/chat2-dispatch-geofence-isolation.test.ts` | **20 passed, 0 failed** |

Run against the checked-out `security/portal-token-hashing-dec2026` branch with a local
`convex-test` harness (`/workspace/op-test/node_modules`). No live services touched.

---

## 4. Backup-exposure assessment (no credentials printed)

OPERON CRM backups (from the Addendum 022A reconciliation, unchanged — not deleted or
recreated):

| Env | Deployment | Backup id | State | Bytes | Expires |
|---|---|---|---|---|---|
| dev | `nautical-buffalo-821` | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | complete | 100,346 | 2027-01-05T19:29:20Z |
| prod | `groovy-mouse-304` | `gg2aadyzrcywvby0wnr4sbc4fn8n0vt9` | complete | 156,393 | 2027-01-05T19:29:17Z |

**Exposure finding.** These snapshots were taken **before** the P0-02 repair is deployed.
At snapshot time the `portalSessions` table held **raw** portal session tokens in
`tokenHash` (the defect this workstream fixes). Therefore:

- Any snapshot of `portalSessions` taken before the repair is a **credential dump** for the
  lifetime of the tokens it contains. The exposure is **bounded by token TTL**: magic-link
  codes 15 min, portal sessions 24 h, share links 7 days — after which every token in the
  snapshot is expired and unusable.
- The snapshot itself expires **2027-01-05**, by which time all contained tokens are long
  expired (max TTL 7 days from creation, and the snapshot was taken 2026-12-29).
- **No credential value was printed, read, or recorded** in this assessment. Only metadata
  (backup id, size, expiry) was inspected.

**Mitigation path (owner-gated):** the repair is development-only. Once the owner authorizes
deployment of the P0-02 repair and runs `reconcileLegacyPortalSessions`, live rows are
hashed in place and the legacy lookup path retires 2027-01-31. Existing snapshots are not
recreated or deleted (per 022A item 2); they age out on 2027-01-05. No production migration
or forced production-session revocation was performed (not authorized).

---

## 5. Critical dependency vulnerabilities

**Confirmed critical:** `next` — GHSA-2464-fhr4-w9xw, "Unauthenticated Remote Code
Execution in Image Optimization API when SVG files are used" (vulnerable `>=10.0.0
<=15.5.27`, patched `>=15.5.28`). Current `main` lockfile pins `next@14.2.25`.

Two further criticals are already in `pnpm.auditConfig.ignoreGhsas` on `main`
(`GHSA-p293-qw3h-jr36`, `GHSA-2xp9-vwfh-vxw4` — both Next.js RCE, patched 15.5.24); these
ignores are **pre-existing** and were not added by this workstream.

**Resolution — PR #137 (`security/dependabot-remediation-dec2026`, draft, base `main`).**
PR #137 upgrades Next.js 14.2.25 → **15.5.31** across the portal, marketing and store apps
and refreshes the CRM lockfile. Verified this session by auditing PR #137's lockfile in
isolation:

```
pnpm audit --prod --audit-level critical   →  "No known vulnerabilities found"
```

So PR #137 resolves **all three** critical Next.js advisories (15.5.31 ≥ 15.5.28). The two
pre-existing `ignoreGhsas` entries become unnecessary once #137 merges and can be removed
at that point (not removed now, because `main` still carries 14.2.25).

**Reconciliation:** PR #137 touches 15 files (Next.js manifests, lockfiles, patches,
`franchise.ts`, parity script, marketing-site). The P0-02 stack (`#138`/`#139`/`#140`)
touches 10 files under `crm-platform/apps/convex/convex/`. **File overlap between #137 and
the P0-02 stack is empty** (verified with `comm -12`), so #137 can merge independently of
the P0-02 stack. Recommended order: merge #137 first (clears the critical gate), then
#138 → #139 → #140.

**Note on `main`:** the critical remains present on `main` and on the P0-02 stack until
#137 merges. #137 is a draft that requires smoke tests (React 18 compat, async route props,
auth, checkout) before merge — an owner action.

---

## 6. PR reconciliation (#138, #139, #140, #137)

| PR | Branch | Base | Commits | State |
|---|---|---|---|---|
| #138 | `security/guard-legacy-auth-actions-dec2026` | `main` | `bf2a388`, `e7115ce` | OPEN, MERGEABLE |
| #139 | `security/complete-legacy-auth-guards-dec2026` | #138's branch (stacked) | `10f9c9f`, `06ee785` | OPEN, MERGEABLE |
| #140 | `security/portal-token-hashing-dec2026` | #139's branch (stacked) | `6e29b3f` | OPEN, MERGEABLE |
| #137 | `security/dependabot-remediation-dec2026` | `main` | 6 commits (head `55308a8`) | OPEN, **draft** |

**Reconciliation result:** the three security PRs form a clean linear stack
(#138 → #139 → #140). #139 is a genuine follow-up to #138 (adds `requireLegacyAuthAllowed`
to the remaining `authActions.ts` actions — `hashPasswordAction`, `register`,
`refreshSession`, `logout`, `logoutAllSessions`, `switchOrg`, `requestPasswordReset`,
`resetPassword` — plus the public `lib/password.ts` actions and the dispatch/geofence
isolation tests). #140 adds the portal-token hashing. No duplicated or conflicting changes:
each PR adds guards to distinct functions. Merge order: #138 → #139 → #140 (GitHub
auto-retargets #139 to `main` after #138 merges, and #140 after #139 merges). #137 is
independent (empty file overlap) and should merge first to clear the critical gate.

---

## 7. OPERON independent geofence — preserved

- `convex/geofence/` contains **no** ARMA import, no ARMA table, no shared database
  reference (verified: `grep -rli arma` over the geofence module returns nothing).
- The `chat2-dispatch-geofence-isolation.test.ts` suite (20 tests, all passing) asserts:
  geofence independence, the geofence membership gate, fetch-then-authorize for
  list/getById/update/toggle/remove/getRecentTriggers, and the static invariant that every
  exported Geofence function takes `userId` and calls `requireOrgMember`.
- OPERON's geofence was **not** modified by the P0-02 portal-token work.

---

## 8. What was NOT done (and why)

- No production migration; no forced production-session revocation (not authorized).
- No merge of #137/#138/#139/#140; no production deploy.
- No backup deleted, recreated, or renamed (per 022A item 2).
- No credential value printed or recorded.
- No `ignoreGhsas` suppression added; the two pre-existing entries were left untouched.
- No ARMA geofence change; no new partner functionality.

---

## 9. Owner-only actions (exact)

1. **Smoke-test and merge PR #137** (Next.js 15.5.31) to clear the critical dependency gate;
   then remove the two now-unnecessary `ignoreGhsas` entries.
2. **Merge the security stack in order** #138 → #139 → #140.
3. **Authorize the production deployment** of the P0-02 repair and run
   `reconcileLegacyPortalSessions` (bounded, non-destructive) — this is the only step that
   touches production rows, and it is not authorized in this addendum.
4. **Provision independent development Clerk credentials** for OPERON (see P0-04) so
   preview/development can authenticate without the production Clerk key.
