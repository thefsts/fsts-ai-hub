# Batch 009 — Addendum 021 — P0-01: FSTS Core Identity (Clerk) Owner Setup Runbook

**Revision 2 — corrected under Batch 009 Addendum 022 (2026-12-29).**
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Preparation only. **No hub authentication path is enabled.** Every hub remains
fail-closed. Creating the Clerk application does **not** authorize enabling it.

> **What changed in revision 2.** Revision 1 was written before the Compliance Core bootstrap
> implementation (commit `06d2ffb`) was re-read line by line. It named a bootstrap mutation that
> does not exist (`bootstrap:bindPlatformOwner`), invented six environment variable names that no
> code reads, told the owner to override the `iss` and `sub` claims in the Clerk JWT template, and
> proposed Clerk M2M machine tokens as a second machine-authentication system. All four are
> corrected below against the actual code. Nothing in revision 1 was ever executed.

---

## 0. Verified implementation baseline (what the code actually does)

This runbook is reconciled against the following, read directly from the repositories on
2026-12-29.

| System          | Commit                                                                | What exists                                                                                                                                                        | What it reads from the environment                                                                        |
| --------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- |
| Compliance Core | `06d2ffb` (`fix/batch009-addendum018-tenant-bootstrap-authorization`) | `convex/auth.config.ts` (static `providers: []`), `convex/bootstrap.ts` (`status`, `initialize`, `reconcileSyntheticProbe`), `convex/lib/bootstrap.ts`             | **Only** `FSTS_BOOTSTRAP_TOKEN`, `FSTS_BOOTSTRAP_OWNER_IDENTITY`, `FSTS_AUTH_ISSUER_DOMAIN`               |
| ARMA API Hub    | `b94fcc1` (`feat/batch009-addendum019-compliance-core-transport`)     | `convex/lib/authz.ts`; **no** committed `convex/auth.config.ts` (deliberate, ADR-0005 §Decision 2); `docs/security/ADR-0005-authentication-decision.md`            | **Only** `ARMA_TRUSTED_ISSUER`                                                                            |
| AI Hub          | `integration/batch009-addendum019-ai-hub-reconciliation`              | No `convex/auth.config.ts`; **no** `process.env` reads anywhere under `convex/`; governed HMAC ingress (`convex/signed-request.ts`, `convex/serviceIdentities.ts`) | None                                                                                                      |
| QUALIVANTA      | `4f717c1`                                                             | Own Clerk application; `apps/platform/convex/auth.config.ts`; product-user authentication                                                                          | `CLERK_JWT_ISSUER_DOMAIN` and product-specific variables (`QUALIVANTA_OWNER_EMAILS`, provider secrets, …) |
| REGIVANTA       | `31d2c22`                                                             | Own Clerk application; `convex/auth.config.ts`; product-user authentication                                                                                        | `CLERK_JWT_ISSUER_DOMAIN`, `FSTS_ALLOWED_EMAILS`, bridge secrets, …                                       |

**Consequences that revision 1 got wrong and this revision fixes:**

1. The Compliance Core bootstrap mutation is **`bootstrap:initialize`**, not
   `bootstrap:bindPlatformOwner`. There is no `bindPlatformOwner` function anywhere.
2. The only environment variables any hub identity path reads are
   `FSTS_BOOTSTRAP_TOKEN`, `FSTS_BOOTSTRAP_OWNER_IDENTITY`, `FSTS_AUTH_ISSUER_DOMAIN`
   (Compliance Core) and `ARMA_TRUSTED_ISSUER` (API Hub). Variables such as
   `CLERK_JWT_ISSUER_DOMAIN`, `FSTS_CORE_JWT_AUDIENCE`, `FSTS_CORE_ISSUER`,
   `FSTS_CORE_OWNER_TOKEN_IDENTIFIER` and `FSTS_CORE_M2M_*` are **not** read by Compliance Core,
   API Hub or AI Hub. Setting them would have no effect.
3. `convex/auth.config.ts` in Compliance Core is **static** (`providers: []`), not
   environment-driven. Convex validates auth-config environment references at deploy time and
   refuses the push when a referenced variable is unset, so an env-driven config cannot be
   deployed in the fail-closed state. Enabling authentication is an explicit, reviewed, one-line
   change naming the literal issuer.
4. Clerk automatically supplies `iss`, `sub`, `exp`, `iat`, `nbf` and `jti` on every token. A JWT
   template **must not** try to override `iss` or `sub`; doing so either fails validation or is
   ignored, and it would break the `<issuer>|<subject>` token identifier that the bootstrap
   compares against.
5. Machine-to-machine authentication stays on the existing **governed HMAC service-identity**
   architecture. Clerk M2M is **not** introduced. See §7.

---

## 1. Free-account allowance verification (retrieved 2026-12-29 from clerk.com/pricing)

| Item                         | Clerk **Hobby (Free)**                            | Sufficient for FSTS Core Identity?        |
| ---------------------------- | ------------------------------------------------- | ----------------------------------------- |
| Price                        | $0                                                | Yes — no paid plan required               |
| Dashboard seats              | up to 3                                           | Yes (owner + 2)                           |
| Applications                 | unlimited                                         | Yes — the dedicated app is free           |
| Monthly retained users (MRU) | 50,000 per app                                    | Yes (a single owner user)                 |
| Custom JWT templates         | included                                          | Yes — needed for the `aud` claim          |
| Session lifetime             | fixed 7 days                                      | Acceptable for a development instance     |
| Custom domain                | included                                          | Yes (not used in this phase)              |
| MFA / SMS / SSO              | not included                                      | Not required for a single-owner bootstrap |
| M2M tokens                   | 2,500 creations / 100,000 verifications per month | **Not used** — see §7                     |

**Conclusion:** the **Hobby (Free)** plan satisfies every requirement. **Do not upgrade to Pro
($25/mo) or Business ($300/mo).** No spending is authorized until February 2027 with explicit
owner approval.

---

## 2. The application that exists

The owner has created the dedicated development application:

| Parameter        | Value                                         |
| ---------------- | --------------------------------------------- |
| Application name | **FSTS Core Identity**                        |
| Issuer (`iss`)   | `https://content-eel-9091.clerk.accounts.dev` |
| Instance type    | Development                                   |

This application is **dedicated** to FSTS Core identity. It must not be the QUALIVANTA or
REGIVANTA product application, and it must not be the ARMA development instance. It is **not**
enabled on any hub: the issuer value is recorded here so the runbook stops using a placeholder,
but no hub reads it until the owner completes §8.

> **Never invent an issuer or a subject.** The issuer above is the real value Clerk issued. The
> subject (`user_…`) must come from the owner's actual Clerk user record and has not yet been
> supplied.

---

## 3. Issuer, audience and subject

| Parameter        | Value                                                               | Source                                |
| ---------------- | ------------------------------------------------------------------- | ------------------------------------- |
| Issuer (`iss`)   | `https://content-eel-9091.clerk.accounts.dev`                       | Clerk dashboard, FSTS Core Identity   |
| Audience (`aud`) | `fsts-core`                                                         | Chosen once; set in the JWT template  |
| JWKS             | `https://content-eel-9091.clerk.accounts.dev/.well-known/jwks.json` | Clerk development instance            |
| Subject (`sub`)  | Clerk user id (`user_…`)                                            | **Owner must supply** — not yet known |
| Token identifier | `<issuer>                                                           | <subject>`                            | Derived by Convex: `ctx.auth.getUserIdentity().tokenIdentifier` |

Convex verifies the signature, `iss`, `aud` and `exp` against the instance JWKS. The `domain` in
`convex/auth.config.ts` must equal the issuer, and the `applicationID` must equal the token's
`aud` claim (`fsts-core`).

---

## 4. JWT template (corrected)

In _Clerk Dashboard → FSTS Core Identity → JWT Templates → New template_:

- **Name:** `fsts-core`
- **Audience:** `fsts-core` (must match the `applicationID` in `convex/auth.config.ts`)
- **Claims (JSON):** only custom claims. Do **not** include `iss`, `sub`, `exp`, `iat`, `nbf` or
  `jti` — Clerk supplies them and they must not be overridden.

```json
{
  "aud": "fsts-core",
  "email": "{{user.primary_email_address}}",
  "fsts_role": "{{user.public_metadata.fsts_role}}"
}
```

- Leave allowed origins and expiry at Clerk defaults (development session lifetime is 7 days).
- `fsts_role` is populated from `user.public_metadata.fsts_role`, which is set to
  `platform_owner` for the single owner user and left unset for everyone else. Absence of the
  claim must be treated as **no authority** (fail-closed). Note that Compliance Core does not
  read `fsts_role` today: the bootstrap compares the full `<issuer>|<subject>` token identifier,
  and API Hub resolves authorization from the durable `principalAuthorizations` table. The claim
  is recorded for future human-console use only.

---

## 5. Owner identity binding

1. In _Clerk Dashboard → Users_, the owner user must exist with the verified email
   `amorebey@gmail.com` (the same identity used for GitHub `thefsts`).
2. Record the user's Clerk id (`user_…`). The bound owner identity is the exact token identifier
   `https://content-eel-9091.clerk.accounts.dev|<user_…>`.
3. That string is the value of `FSTS_BOOTSTRAP_OWNER_IDENTITY` on the Compliance Core
   deployment. It is compared with `timingSafeEqual` against the verified token identifier of the
   caller, so it must match exactly — no wildcards, no partial issuer.
4. Every other authenticated principal is rejected by the bootstrap. Authorization for API Hub
   is not derived from the token at all: it is resolved from a durable `principalAuthorizations`
   record keyed by the verified subject, with `state = ACTIVE`.

**Owner action outstanding:** supply the `user_…` subject so the exact token identifier can be
recorded. Without it, `FSTS_BOOTSTRAP_OWNER_IDENTITY` cannot be set and the bootstrap stays
disabled.

---

## 6. Single-use bootstrap (corrected: `bootstrap:initialize`)

`convex/bootstrap.ts` exports three functions: `status` (query), `initialize` (mutation) and
`reconcileSyntheticProbe` (mutation).

**`bootstrap:initialize` arguments**

```
{
  bootstrapToken: string,   // must equal FSTS_BOOTSTRAP_TOKEN
  tenantId: string,
  name: string,
  slug: string,
  principalId: string,
  displayName: string,
  email?: string
}
```

**What it does, in order**

1. Requires a cryptographically verified caller identity. `ctx.auth.getUserIdentity()` returns
   `null` while `providers: []`, so the mutation fails closed today.
2. Compares the verified token identifier against `FSTS_BOOTSTRAP_OWNER_IDENTITY` and the
   identity's issuer against `FSTS_AUTH_ISSUER_DOMAIN` (`assertApprovedBootstrapIdentity`).
3. Compares `args.bootstrapToken` against `FSTS_BOOTSTRAP_TOKEN` in constant time; the secret
   must be at least 32 characters (`MIN_BOOTSTRAP_SECRET_LENGTH`).
4. Refuses to run if the bootstrap marker exists **or if any non-synthetic tenant or any
   principal already exists** (`assertBootstrapNotConsumed`).
5. Builds a fixed plan: one tenant, one `HUMAN` principal, one membership, one role assignment
   with the fixed role **`FSTS_OWNER_ADMIN`**, and a durable `systemState` marker keyed
   `bootstrap`. The caller cannot supply a role, status or scope.
6. Writes an audit event `bootstrap.initialize` with
   `metadata: { actorTokenIdentifier, authMethod: "jwt+bootstrap-token" }`.

**Precondition check — read this before planning the call.** Because step 4 refuses when any
non-synthetic tenant exists, the bootstrap can only succeed on a deployment that has no real
tenant data. Call `bootstrap:status` first and read:

- `initialized` — true when the marker exists **or** a blocking tenant exists;
- `consumedAt`, `tenantCount`, `blockingTenantCount`, `syntheticProbeTenantCount`;
- `bootstrapConfigured`, `ownerIdentityConfigured`, `authIssuerConfigured`.

If `blockingTenantCount > 0`, the deployment already holds real tenant data and
`bootstrap:initialize` will refuse. That is correct behaviour, not a fault. The owner must then
decide whether the owner principal is provisioned by a different reviewed path on that
deployment, or whether bootstrap belongs on a fresh deployment. `bootstrap:reconcileSyntheticProbe`
exists only to mark the Addendum 018 probe tenant (`probe-synthetic-…`) as `SYNTHETIC_PROBE` and
`suspend` it, non-destructively, under the same approved identity plus bootstrap token; it is not
a general-purpose cleanup and must not be used to clear real tenants.

**Until `initialize` succeeds, every hub authorization path denies.**

---

## 7. Machine authentication stays on governed HMAC service identities

Clerk M2M is **not** part of this design and must not be introduced without separate architecture
approval. The existing machine-authentication architecture is preserved as-is:

- **Compliance Core** — `convex/lib/apiRequest.ts` defines a governed request envelope signed
  with HMAC-SHA256 over a fixed field list (`apiVersion, tenantId, serviceIdentityId, productId,
environment, action, resourceType, resourceId, timestamp, nonce, requestId, correlationId,
idempotencyKey, payloadHash`). It enforces a 5-minute freshness window, 30-second future skew
  tolerance and a `^[A-Za-z0-9._:-]{16,128}$` nonce. The signing secret is resolved server-side
  and is never persisted in Convex. Service identities are registered in
  `serviceIdentityRegistry` (`convex/onboarding.ts`).
- **API Hub** — `packages/auth/src/index.ts` models service-identity credential lifecycle with
  key **references only** (never key material), states `ACTIVE | ROTATING | REVOKED | EXPIRED`,
  and algorithms `HMAC-SHA256 | ED25519 | ECDSA-P256-SHA256`.
- **AI Hub** — `convex/signed-request.ts` and `convex/serviceIdentities.ts` implement the same
  governed HMAC ingress; no JWT path exists.

Each service identity is per-system and per-environment. QUALIVANTA and REGIVANTA administer and
verify the hubs through these governed service contracts — their own service identity, their own
scoped capability set, their own secret — not through a Clerk machine token and not through a
shared credential.

---

## 8. Enabling sequence (owner-gated, in order)

Nothing below has been executed. Each step requires the previous one.

**Step 1 — owner supplies the missing identity facts.**
The Clerk user id (`user_…`) for `amorebey@gmail.com`. That is the only input still missing.

**Step 2 — owner sets the Compliance Core environment variables.**

| Variable                        | Value                                                 | Notes                                |
| ------------------------------- | ----------------------------------------------------- | ------------------------------------ |
| `FSTS_AUTH_ISSUER_DOMAIN`       | `https://content-eel-9091.clerk.accounts.dev`         | Exact issuer, no trailing slash      |
| `FSTS_BOOTSTRAP_OWNER_IDENTITY` | `https://content-eel-9091.clerk.accounts.dev\|user_…` | Exact `<issuer>\|<subject>`          |
| `FSTS_BOOTSTRAP_TOKEN`          | 32+ character random secret                           | Deployment-side secret; never in Git |

**Step 3 — reviewed one-line change to `convex/auth.config.ts` (Compliance Core).**
Replace the static empty providers array with the literal issuer. It is deliberately not
environment-driven:

```ts
export default {
  providers: [
    {
      domain: "https://content-eel-9091.clerk.accounts.dev",
      applicationID: "fsts-core",
    },
  ],
};
```

**Step 4 — deploy Compliance Core, then call `bootstrap:status`.**
Confirm `bootstrapConfigured`, `ownerIdentityConfigured` and `authIssuerConfigured` are true and
`blockingTenantCount` is 0 before proceeding.

**Step 5 — call `bootstrap:initialize` once** with the bootstrap token and the tenant/principal
details. Record the returned `consumedAt`. A second call is rejected.

**Step 6 — API Hub (only when a human administrative console is actually needed).**
Set `ARMA_TRUSTED_ISSUER=https://content-eel-9091.clerk.accounts.dev` on the API Hub deployment
and commit a `convex/auth.config.ts` naming the same issuer and `applicationID: "fsts-core"`. The
API Hub guardrail script fails the build if a public function depends on `ctx.auth` without a
committed `auth.config.ts`, so the two must land together. Authorization is still resolved from
`principalAuthorizations`; the issuer only establishes that the subject is real.

**Step 7 — AI Hub.** No change. It has no `convex/auth.config.ts` and no `process.env` reads in
`convex/`; its machine ingress is governed HMAC. Do not add a Clerk path to it without a separate
architecture decision.

---

## 9. Rotation and rollback

**Owner session / JWT template:** rotate by re-issuing a Clerk session. Clerk signing keys rotate
through the JWKS automatically; no hub redeploy is needed for key rotation.

**Bootstrap token (`FSTS_BOOTSTRAP_TOKEN`):** the token is single-use and the bootstrap is
self-disabling once consumed. After a successful `initialize`, rotate the token to a new 32+
character value (or remove it) so the pre-consumption secret is not retained. Rotation is safe
because `assertBootstrapNotConsumed` blocks any replay regardless of the token value.

**Owner identity change:** update `FSTS_BOOTSTRAP_OWNER_IDENTITY` only while the bootstrap is
unconsumed. After consumption, owner authorization is governed by `principalAuthorizations` and
`roleAssignments` records, not by the bootstrap variables.

**Rollback (any stage):**

1. Set `convex/auth.config.ts` back to `providers: []` and redeploy — every JWT-authenticated
   path fails closed immediately.
2. On API Hub, unset `ARMA_TRUSTED_ISSUER` and remove the committed `auth.config.ts` — the
   issuer becomes `null` and `trustedIssuer()` denies every caller.
3. Rotate `FSTS_BOOTSTRAP_TOKEN` if the bootstrap has not been consumed.
4. No production data is affected; the owner binding record can be left inert.

---

## 10. Owner-only actions checklist (corrected)

- [x] Create Clerk application **FSTS Core Identity** (Hobby, development instance) — done by
      owner; issuer `https://content-eel-9091.clerk.accounts.dev`.
- [ ] Create JWT template **fsts-core** with `aud: fsts-core` and only the custom claims in §4
      (no `iss`/`sub` overrides).
- [ ] Confirm the single owner user (`amorebey@gmail.com`) and supply its Clerk `user_…` subject.
- [ ] Set `FSTS_AUTH_ISSUER_DOMAIN`, `FSTS_BOOTSTRAP_OWNER_IDENTITY`, `FSTS_BOOTSTRAP_TOKEN` on
      the Compliance Core deployment (§8 step 2).
- [ ] Approve the reviewed one-line `convex/auth.config.ts` change and deploy (§8 step 3–4).
- [ ] Run `bootstrap:initialize` once (§8 step 5).
- [ ] Decide whether API Hub human authentication is needed now; if so, set `ARMA_TRUSTED_ISSUER`
      and commit its `auth.config.ts` (§8 step 6).
- [ ] **Do not** create Clerk M2M tokens. Machine authentication remains governed HMAC (§7).

**Nothing in this runbook has been executed beyond the owner creating the Clerk application. All
hubs remain fail-closed.**
