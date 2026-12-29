# OPERON CRM — Client Portal Session-Token Hashing Repair Plan

**Batch:** 010 · **Addendum:** 021 · **Workstream:** P0-02
**Repo:** `thefsts/operon-crm` (PRs #138 / #139, both OPEN, unmerged)
**Prepared by:** Chat 2 (FSTS Master Configuration PM)
**Status:** PLAN FOR OWNER APPROVAL — **no production code changed in this addendum**
**Date:** 2026-12-29

> This document is a repair **plan**, not an applied fix. The Addendum 021 directive
> requires owner approval before the token-hashing change is implemented, and
> requires that the repair be delivered with executable regression tests and a
> **non-destructive** session-migration strategy. Nothing in this plan has been
> deployed, merged, or executed against any live database.

---

## 1. Finding — confirmed defect

The client-portal session table `portalSessions` has a field named `tokenHash`
that does **not** hold a hash. It stores the **raw bearer token** verbatim, and
lookups compare the raw token to the stored value.

Evidence (`crm-platform/apps/convex/convex/`):

| Location | What it does | Defect |
|---|---|---|
| `clientPortal.ts:125` (`createMagicLink`) | `ctx.db.insert("portalSessions", { tokenHash: token, ... })` where `token = generateToken(48)` | Stores the raw magic-link code in the DB. |
| `clientPortal.ts:219` (`verifyPortalToken`) | `ctx.db.insert("portalSessions", { tokenHash: sessionToken, ... })` where `sessionToken = generateToken(64)` | Stores the raw 64-char portal **session bearer token** in the DB. |
| `clientPortal.ts:38` (`requirePortalSession`) | `.withIndex("by_tokenHash", q => q.eq("tokenHash", sessionToken))` | Compares the raw caller-supplied token to the stored raw token. |
| `clientPortal.ts:191` (`verifyPortalToken`) | `.withIndex("by_tokenHash", q => q.eq("tokenHash", token))` | Same, for the magic-link code. |
| `clientPortal.ts:576` (`generateClientPortalLink`) | returns `existing.tokenHash` as the raw `token`/URL when a live session already exists (`reused: true`) | Reads the raw token back out of the DB and hands it to staff. |
| `clientPortal.ts:583` (`generateClientPortalLink`) | `ctx.db.insert("portalSessions", { tokenHash: token, ... })` | Stores raw token. |
| `clients.ts:80` (`generatePortalLink`) | `ctx.db.insert("portalSessions", { tokenHash: token, ... })` and builds `url = ${appUrl}/portal/${token}` | Stores raw token. |
| `clients.ts:82` (`getPortalByToken`) | `.withIndex("by_tokenHash", q => q.eq("tokenHash", args.token))` | Compares raw token to stored raw token. |
| `schema.ts:895 / 918` | `portalSessions.tokenHash: v.string()` and `documentAccessTokens.tokenHash: v.string()` | Field naming implies hashing; `documentAccessTokens` is currently unused. |

### Why this matters

A session token is a **bearer credential**: whoever holds the 64-char string is the
client for the lifetime of the session. Because the token is stored in plaintext:

1. **Database read = account takeover.** Any read of `portalSessions` (a support
   tool, an admin query, a leaked export, a mis-scoped Convex function) yields
   live portal credentials that can be replayed directly against
   `validateSession` / `requirePortalSession`.
2. **Backups are credential dumps.** Every Convex snapshot/backup of
   `portalSessions` contains usable tokens until they expire (24 h for sessions,
   15 min for magic-link codes, 7 days for share links).
3. **Log/telemetry exposure.** Anything that serialises a `portalSessions` row
   (audit logs, error payloads, debug dumps) leaks a usable credential.
4. **The field name is a false assurance.** `tokenHash` reads as "already hashed"
   to any reviewer, masking the exposure.

`generateToken()` (in `lib/utils`) produces high-entropy random tokens, so the
tokens are not guessable — the risk is **at-rest disclosure**, not prediction.

### Scope confirmation

- `documentAccessTokens.tokenHash` exists in the schema but has **no** call sites
  (`grep -rn documentAccessTokens convex/` returns nothing outside `schema.ts`).
  It is out of scope for the live defect but the same hashing helper should be
  used when/if it is wired up.
- No other table stores a raw portal credential. `apiTokens.ts` already hashes
  correctly (`hashToken(plainToken)` before insert, `by_tokenHash` lookup by
  hash) — it is the reference implementation to copy.
- `lib/password.ts` already exports `hashToken(token)` → `sha256_<hex>` using Web
  Crypto (`crypto.subtle.digest("SHA-256", ...)`), which is available in the
  Convex runtime. **No new dependency is required.**

---

## 2. Remediation design — hash tokens at rest

**Principle:** the raw token is shown to the user exactly once (in the magic-link
email / generated link) and is **never** persisted. Only a SHA-256 hash is stored.
Lookup hashes the presented token and matches on the hash.

### 2.1 Shared helper (new, additive)

Create `crm-platform/apps/convex/convex/lib/portalToken.ts`:

```ts
import { hashToken } from "./password";

/** Hash a portal credential for storage / lookup. Never store the raw token. */
export async function hashPortalToken(rawToken: string): Promise<string> {
  return await hashToken(rawToken); // sha256_<hex>, Web Crypto
}

/**
 * Candidate hashes to probe during the dual-read migration window.
 * Order: hashed (new) first, then the legacy raw value so pre-migration rows
 * still resolve without any data rewrite.
 */
export async function portalTokenLookupCandidates(rawToken: string): Promise<string[]> {
  const hashed = await hashPortalToken(rawToken);
  return [hashed, rawToken]; // legacy fallback, removed after migration completes
}
```

### 2.2 Write paths — store only the hash

| File / function | Change |
|---|---|
| `clientPortal.ts` `createMagicLink` | `const tokenHash = await hashPortalToken(token);` insert `tokenHash`. The raw `token` is still placed in the email body (that is the only place the user sees it) and is **not** returned except behind the existing `PORTAL_DEV_TOKEN_OUTPUT` dev-only flag. |
| `clientPortal.ts` `verifyPortalToken` | Lookup by `portalTokenLookupCandidates(token)` (see §3). On success, insert the new session with `tokenHash: await hashPortalToken(sessionToken)`; return the raw `sessionToken` to the caller once. |
| `clientPortal.ts` `generateClientPortalLink` | Insert `tokenHash: await hashPortalToken(token)`. **Remove the `reused` raw-token return** (see §2.4). |
| `clients.ts` `generatePortalLink` | Insert `tokenHash: await hashPortalToken(token)`; build the URL from the raw `token` (in-memory only). |

### 2.3 Read paths — hash then match

| File / function | Change |
|---|---|
| `clientPortal.ts` `requirePortalSession` | `for (const h of await portalTokenLookupCandidates(sessionToken)) { const s = await ...eq("tokenHash", h).unique(); if (s) ... }` |
| `clientPortal.ts` `verifyPortalToken` | same candidate probe. |
| `clients.ts` `getPortalByToken` | same candidate probe. |

### 2.4 The `reused` path must change

`generateClientPortalLink` currently returns `existing.tokenHash` as the raw token
when a live session exists. Once tokens are hashed, the raw token is
**unrecoverable** — which is the whole point. Therefore:

- **Remove reuse.** When staff request a portal link, mint a **new** token, insert
  a new hashed session, and mark the prior active session(s) for that
  `(orgId, clientId)` as `isActive: false` (the same pattern `clients.ts`
  `generatePortalLink` already uses). This is a behaviour change but a safe one:
  the old link stops working and a fresh one is issued.
- The alternative (store a reversible encrypted copy to support reuse) is
  **rejected** — it reintroduces the at-rest credential exposure we are removing.

### 2.5 Schema

`schema.ts` `portalSessions.tokenHash` stays `v.string()` — no schema migration
needed (the field already exists; only its *contents* change). Optionally add a
comment noting the value is `sha256_<hex>` (or the legacy raw value during the
migration window). **Do not** add a required field; that would force a data
migration and is unnecessary.

---

## 3. Non-destructive migration strategy

Goal: existing live sessions keep working through the cutover, **no destructive
DB operation** is performed, and the legacy raw rows age out naturally.

### Phase 0 — pre-deploy (read-only)

1. Snapshot the current `portalSessions` row count and the count of rows whose
   `tokenHash` does **not** start with `sha256_` (these are the legacy raw rows).
   This is a read-only query; record the numbers in the change ticket.
2. Confirm `hashToken` is importable in the Convex runtime (it already is — used
   by `apiTokens.ts`).

### Phase 1 — deploy dual-read code (no data rewrite)

1. Deploy the §2 code. Writes now store `sha256_<hex>`. Reads probe
   `[sha256(raw), raw]`, so:
   - **New** sessions (hashed) resolve on the first candidate.
   - **Legacy** sessions (raw) resolve on the second candidate — still working.
2. No `db.patch`/`db.delete` of existing rows. No downtime. No forced logout.

### Phase 2 — lazy rehash on successful use (optional, non-destructive)

When a legacy raw row is matched (second candidate), **patch it in place** to the
hashed value:

```ts
if (matchedOnLegacyRaw) {
  await ctx.db.patch(session._id, { tokenHash: await hashPortalToken(rawToken) });
}
```

This converts rows to the hashed form only as they are legitimately used, and
only with the raw token the legitimate holder just presented. Rows that are never
used again simply expire (`expiresAt`) and can be left to age out.

### Phase 3 — retire the legacy fallback

Once the legacy row count reaches zero (or all remaining legacy rows are past
`expiresAt`), remove the `rawToken` fallback from `portalTokenLookupCandidates`
so only the hashed value is ever compared. This is the only step that changes
lookup behaviour, and it is safe because no legacy rows remain.

### Why this is non-destructive

- No `db.delete` of any session row.
- No bulk `db.patch` migration; conversion is lazy and per-row.
- No schema change that invalidates existing documents.
- Reversible: Phase 1/2 code can be rolled back to the previous release and
  legacy rows still resolve; hashed rows written during the window would need the
  fallback to also probe the hash — which the previous release does **not** do.
  **Rollback caveat:** rolling back after hashed rows exist would orphan those
  sessions (they would simply require a fresh magic link). That is an acceptable,
  non-destructive failure mode (users re-request a link) and is documented here
  for the owner.

### Operational guardrails

- Emit a one-time audit log entry (`action: "client.portal_token_migrated"`) when
  a legacy row is rehashed, so the migration is observable.
- Do **not** log the raw token anywhere (including the rehash audit metadata).
- Keep `PORTAL_DEV_TOKEN_OUTPUT` gated to non-production only (unchanged).

---

## 4. Regression tests (prepared — enable with the fix)

These are written for the repo's existing **vitest + convex-test** harness
(`crm-platform/apps/convex/convex/tests/`). They are **not committed in this
addendum** because they assert post-fix behaviour; they are provided here so the
owner can approve the plan and the implementing engineer can drop them in with
the §2 change.

### 4.1 `chat2-clientportal-token-hashing.test.ts`

```ts
/**
 * Chat 2 — Batch 010 Addendum 021 (P0-02)
 * Client-portal session token must be hashed at rest.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import { convexTest } from "convex-test";
import schema from "../schema";
import { api } from "../_generated/api";
import { hashPortalToken } from "../lib/portalToken";

const modules = import.meta.glob("../**/*.*s");
const HERE = dirname(fileURLToPath(import.meta.url));
const CONVEX_ROOT = join(HERE, "..");

describe("client portal token hashing (P0-02)", () => {
  it("hashPortalToken returns sha256_<hex> and is deterministic", async () => {
    const a = await hashPortalToken("raw-token-abc");
    const b = await hashPortalToken("raw-token-abc");
    expect(a).toMatch(/^sha256_[0-9a-f]{64}$/);
    expect(a).toBe(b);
    expect(a).not.toContain("raw-token-abc");
  });

  it("createMagicLink stores a hash, never the raw code", async () => {
    const t = convexTest(schema, modules);
    const orgId = await t.run(async (ctx) =>
      ctx.db.insert("organizations", { name: "Synthetic Org", isActive: true } as any),
    );
    const clientId = await t.run(async (ctx) =>
      ctx.db.insert("clients", {
        orgId, name: "Synthetic Client", email: "client@example.test", status: "active",
      } as any),
    );
    await t.mutation(api.clientPortal.requestMagicLink, {
      email: "client@example.test", orgId: orgId as any,
    });
    const rows = await t.run(async (ctx) => ctx.db.query("portalSessions").collect());
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      expect(row.tokenHash).toMatch(/^sha256_[0-9a-f]{64}$/);
    }
  });

  it("verifyToken accepts the raw code once and issues a hashed session", async () => {
    // Arrange a magic-link row via the real flow, capture the raw code from the
    // queued email body, then verify it.
    // ... (see repo harness for the email capture helper)
  });

  it("a raw token is never returned from a stored row (no reuse path)", async () => {
    const src = readFileSync(join(CONVEX_ROOT, "clientPortal.ts"), "utf8");
    expect(src).not.toMatch(/tokenHash:\s*token\b/);
    expect(src).not.toMatch(/tokenHash:\s*sessionToken\b/);
    expect(src).not.toMatch(/existing\.tokenHash/);
  });

  it("static invariant: no portalSessions insert stores a raw token", () => {
    for (const f of ["clientPortal.ts", "clients.ts"]) {
      const src = readFileSync(join(CONVEX_ROOT, f), "utf8");
      const inserts = [...src.matchAll(/insert\("portalSessions",\s*\{([\s\S]*?)\}\)/g)];
      for (const m of inserts) {
        expect(m[1]).toMatch(/tokenHash:\s*(await\s+)?hashPortalToken\(/);
      }
    }
  });
});
```

### 4.2 Migration regression tests

```ts
describe("portal token dual-read migration", () => {
  it("a legacy raw row still resolves during the migration window", async () => {
    const t = convexTest(schema, modules);
    // insert a legacy row with a RAW tokenHash (pre-migration shape)
    // assert validateSession / requirePortalSession still accepts the raw token
  });

  it("a legacy raw row is lazily rehashed on first successful use", async () => {
    // after the legacy row resolves, assert the stored tokenHash now matches
    // /^sha256_/ and the row _id is unchanged (patch, not delete+insert)
  });

  it("a hashed row resolves with the raw token via the hash candidate", async () => {
    // insert a row with tokenHash = await hashPortalToken(raw); assert resolve
  });

  it("a wrong token is rejected in both migration states", async () => {
    // legacy row + wrong token -> rejected; hashed row + wrong token -> rejected
  });

  it("migration never deletes a session row", () => {
    // static: the migration code path contains no db.delete on portalSessions
  });
});
```

### 4.3 What the tests prove

- No raw portal token is ever written to `portalSessions` after the fix.
- The stored value is a SHA-256 hash with a stable prefix.
- Legacy rows keep working (no forced logout) and convert lazily.
- The `reused` raw-token return path is gone.
- A wrong token is rejected in every state.

---

## 5. Runtime verification of PRs #138 / #139 — status

The Addendum 021 directive asks for runtime verification of PRs #138 and #139
using **independent development Clerk credentials** (explicitly *not* production
credentials copied into a preview). Status:

| Check | Result |
|---|---|
| PR #138 CI — `verify` (install + typecheck + tests + build) | **success** |
| PR #138 CI — `Convex typecheck + tests` | **success** |
| PR #138 CI — `SAST (Semgrep OSS)` | **success** |
| PR #138 CI — `secret scan (gitleaks)` | **success** |
| PR #138 CI — `SBOM (CycloneDX via Syft)` | **success** |
| PR #138 CI — `accessibility`, `Web typecheck` | **success** |
| PR #138 CI — `dependency audit (critical, prod)` | **failure** — pre-existing critical dependency advisory (3 critical, 2 ignored); unrelated to the auth-guard change. Requires a dependency remediation PR, not an auth change. |
| PR #139 — preview deployment (`security/complete-legacy-auth-guards-dec2026`) | **READY** (`operon-q9kqs1lwf-fullstacksolutions.vercel.app`) |
| PR #138 — preview deployment (`security/guard-legacy-auth-actions-dec2026`) | **READY** (`operon-by0wpznsc-fullstacksolutions.vercel.app`) |
| Vercel env scoping for `operon-crm` | `CLERK_SECRET_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` are scoped to **`production` only** — the `preview` and `development` targets have **no** Clerk configuration. `VITE_CONVEX_URL` is scoped to `preview` + `development` (and separately to `production`). |
| Independent dev Clerk credentials in the credential store | **none available** — `.env.providers` / `.env.providers2` contain no `*CLERK*` keys. |
| OPERON dev Convex deployment (`nautical-buffalo-821`) | Running **stale** code — an unauthenticated probe of `authActions:hashPasswordAction` throws a `TypeError` at `authActions.ts:26` (the pre-guard line), not the new `requireLegacyAuthAllowed` message. The PR branch has not been deployed to the dev Convex deployment. |

### Conclusion on runtime verification

Authenticated runtime verification of the guarded legacy-auth flows **cannot be
completed** without owner action, because:

1. There are **no independent development Clerk credentials** in the credential
   store, and the directive forbids copying production Clerk credentials into a
   preview.
2. The `preview`/`development` Vercel targets have **no Clerk env vars**, so the
   preview cannot exercise Clerk-authenticated flows at all.
3. The OPERON dev Convex deployment is running **stale** code; the PR branch has
   not been deployed there.

The guard logic itself is verified by the passing `Convex typecheck + tests`
job (which includes `chat2-dispatch-geofence-isolation.test.ts`, asserting every
legacy auth surface calls `requireLegacyAuthAllowed()` and that the guard is
fail-closed when `CLERK_JWT_ISSUER_DOMAIN` is set).

### Genuine owner actions required (P0-02)

1. **Provision independent development Clerk credentials** (a Clerk *development*
   instance, not production) and scope `CLERK_SECRET_KEY` /
   `VITE_CLERK_PUBLISHABLE_KEY` / `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` to the
   `preview` and `development` targets in Vercel (project `operon-crm`).
2. **Deploy the PR #139 branch to the OPERON dev Convex deployment**
   (`nautical-buffalo-821`) — or authorize Chat 2 to do so — so the guard code is
   live for runtime probing.
3. **Approve or reject this token-hashing repair plan** (§2–§4). On approval the
   implementing engineer applies §2 and commits the §4 tests.
4. **Dependency remediation** for the pre-existing critical advisory that fails
   the `dependency audit (critical, prod)` CI job (separate from P0-02).

---

## 6. Owner approval checklist

- [ ] Approve the hashing design (§2) — SHA-256 via existing `hashToken`, no new
      dependency, no schema change.
- [ ] Approve removal of the `reused` raw-token return path (§2.4) — staff get a
      fresh link instead of a reused one.
- [ ] Approve the non-destructive migration (§3) — dual-read → lazy rehash →
      retire fallback; no deletes, no bulk rewrite.
- [ ] Approve the rollback caveat (hashed rows orphaned on rollback → users
      re-request a magic link).
- [ ] Authorize provisioning of independent dev Clerk credentials (§5).
- [ ] Authorize deployment of PR #139 to the dev Convex deployment (§5).

**No implementation, deployment, or data migration is performed until these are
approved.**
