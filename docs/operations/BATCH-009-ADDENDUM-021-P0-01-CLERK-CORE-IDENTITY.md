# Batch 009 — Addendum 021 — P0-01: FSTS Core Identity (Clerk) Owner Setup Runbook

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Preparation only. **No Clerk account created, no paid plan, no hub auth path enabled.**
All hubs remain fail-closed (`convex/auth.config.ts` → `providers: []`) until the owner approves
and completes the steps below.

> **Governance note (ADR-0005).** ADR-0005 records that no human identity provider is approved
> for the hub control plane and forbids a placeholder issuer. Clerk is currently used by
> QUALIVANTA and REGIVANTA for their own _product_ users; it is **not** an approved hub identity
> provider. This runbook is the proposal for owner approval of a **dedicated** Clerk application
> used solely for FSTS Core identity. Do not reuse the QUALIVANTA/REGIVANTA Clerk applications
> for hub control-plane authentication.

---

## 1. Free-account allowance verification (retrieved 2026-12-29 from clerk.com/pricing)

| Item                         | Clerk **Hobby (Free)**                            | Sufficient for FSTS Core Identity?          |
| ---------------------------- | ------------------------------------------------- | ------------------------------------------- |
| Price                        | $0                                                | Yes — no paid plan required                 |
| Dashboard seats              | up to 3                                           | Yes (owner + 2)                             |
| Applications                 | unlimited                                         | Yes — dedicated app is free                 |
| Monthly retained users (MRU) | 50,000 per app                                    | Yes (single owner + machine identities)     |
| Custom JWT templates         | included                                          | Yes — needed for `aud` control              |
| Session lifetime             | fixed 7 days                                      | Acceptable for dev instance                 |
| M2M (machine) tokens         | 2,500 creations / 100,000 verifications per month | Yes — ample for hub service identities      |
| Custom domain                | included                                          | Yes                                         |
| MFA / SMS / SSO              | not included                                      | Not required for the single owner bootstrap |

**Conclusion:** the **Hobby (Free)** plan satisfies every requirement. **Do not upgrade to Pro
($25/mo) or Business ($300/mo).** No spending is authorised until February 2027 with explicit
owner approval.

## 2. Required instance

- Create **one** Clerk **application** named exactly **`FSTS Core Identity`** inside the existing
  FSTS Clerk dashboard (Hobby plan).
- Use its **Development** instance for this phase. Do **not** create a production instance or a
  custom domain yet.
- After creation, copy the instance **Issuer / Frontend API URL** from
  _Clerk Dashboard → FSTS Core Identity → API Keys → Issuer_ (development instances have the form
  `https://<instance-slug>.clerk.accounts.dev`).

> **Never invent this value.** The issuer is whatever Clerk displays for the new application. The
> placeholder `<instance-slug>` below is replaced only with the real value Clerk issues.

## 3. Issuer and audience configuration requirements

| Parameter        | Value                                                              | Source                                          |
| ---------------- | ------------------------------------------------------------------ | ----------------------------------------------- |
| Issuer (`iss`)   | `https://<instance-slug>.clerk.accounts.dev`                       | Copied from Clerk dashboard (dev instance)      |
| Audience (`aud`) | `fsts-core` (a fixed, non-placeholder string)                      | Chosen once; stored in `FSTS_CORE_JWT_AUDIENCE` |
| JWKS             | `https://<instance-slug>.clerk.accounts.dev/.well-known/jwks.json` | Clerk dev instance                              |
| Subject (`sub`)  | Clerk user id (`user_…`)                                           | Clerk                                           |

Convex verifies signature, `iss`, `aud`, and `exp` against the instance JWKS. The Convex
`applicationID` must equal the JWT template `aud` (`fsts-core`).

## 4. Required JWT template configuration

In _Clerk Dashboard → FSTS Core Identity → JWT Templates → New template_:

- **Name:** `fsts-core`
- **Token audience (`aud`):** `fsts-core` (must match `FSTS_CORE_JWT_AUDIENCE`)
- **Claims (JSON):**

```json
{
  "aud": "fsts-core",
  "sub": "{{user.id}}",
  "email": "{{user.primary_email_address}}",
  "email_verified": "{{user.email_verified}}",
  "iss": "https://<instance-slug>.clerk.accounts.dev",
  "role": "{{user.public_metadata.fsts_role}}"
}
```

- **Allowed origins / expiry:** leave Clerk defaults (dev session lifetime 7 days).
- The `role` claim is populated from `user.public_metadata.fsts_role`, which is set to
  `platform_owner` for the single owner user (see §5) and left unset for everyone else. Absence
  of `role` must be treated as **no authority** (fail-closed).

## 5. Verified platform-owner identity binding

1. In _Clerk Dashboard → Users_, create exactly one user for the owner with email
   `amorebey@gmail.com` (the same identity used for GitHub `thefsts`).
2. Set `public_metadata.fsts_role = "platform_owner"` on that user **only**.
3. Record the resulting `tokenIdentifier` = `<issuer>|<subject>` (Convex's
   `ctx.auth.getUserIdentity().tokenIdentifier`). This is the single bound owner principal.
4. All other authenticated principals (any other Clerk user, or any principal without
   `role === "platform_owner"`) receive **no** hub authority. Authorization checks must compare
   against the recorded `tokenIdentifier`, not merely "is authenticated".

## 6. Single-use bootstrap procedure

The bootstrap grants the owner binding exactly once and then cannot be reused:

1. Owner creates the `FSTS Core Identity` app, the `fsts-core` JWT template, and the single
   owner user (§3–§5).
2. Owner sets the two Convex environment variables on each hub deployment that will verify
   tokens (see §7): `CLERK_JWT_ISSUER_DOMAIN` and `FSTS_CORE_JWT_AUDIENCE`.
3. Owner obtains a short-lived session token for the owner user from Clerk (dashboard → user →
   "Create session" → copy the JWT) and calls the hub's **bootstrap** mutation once:
   `bootstrap:bindPlatformOwner` with `{ tokenIdentifier, expectedIssuer, expectedAudience }`.
4. The bootstrap mutation:
   - verifies `iss` = configured issuer, `aud` = configured audience, `exp` valid, and
     `role === "platform_owner"`;
   - writes the single owner binding record;
   - **marks the bootstrap as consumed** (idempotent: a second call is rejected with
     `BOOTSTRAP_ALREADY_CONSUMED`).
5. After success, the bootstrap mutation is disabled (fail-closed) and the owner authenticates
   normally through the JWT template.

Until step 4 succeeds, every hub authorization path returns **deny** (no implicit allow, no
deployment-admin bypass).

## 7. Required environment variable names per hub

Set these on each Convex deployment that participates in Core identity. **Values are filled only
after Clerk issues them** — do not pre-populate with guesses.

| Variable                           | Purpose                                            | Hubs                             |
| ---------------------------------- | -------------------------------------------------- | -------------------------------- |
| `CLERK_JWT_ISSUER_DOMAIN`          | Convex auth-config provider domain (issuer URL)    | API Hub, AI Hub, Compliance Core |
| `FSTS_CORE_JWT_AUDIENCE`           | Expected `aud` (`fsts-core`)                       | API Hub, AI Hub, Compliance Core |
| `FSTS_CORE_ISSUER`                 | Canonical issuer string for tokenIdentifier checks | API Hub, AI Hub, Compliance Core |
| `FSTS_CORE_OWNER_TOKEN_IDENTIFIER` | `<issuer>                                          | <subject>` of the bound owner    | API Hub, AI Hub, Compliance Core |
| `FSTS_CORE_M2M_<HUB>_CLIENT_ID`    | Machine identity client id per hub                 | per-hub                          |
| `FSTS_CORE_M2M_<HUB>_SECRET`       | Machine identity secret (sensitive)                | per-hub                          |

`convex/auth.config.ts` for each hub stays as:

```ts
export default {
  providers: [], // fail-closed until owner approval + verified configuration
};
```

Only after owner approval is the provider block switched on:

```ts
export default {
  providers: [
    {
      domain: process.env.CLERK_JWT_ISSUER_DOMAIN,
      applicationID: process.env.FSTS_CORE_JWT_AUDIENCE, // "fsts-core"
    },
  ],
};
```

## 8. Independent machine service-identity provisioning

Each hub (API Hub, AI Hub, QUALIVANTA, REGIVANTA) gets its **own** machine identity — never a
shared credential:

1. In _Clerk Dashboard → FSTS Core Identity → Machine Tokens (M2M)_, create one machine token per
   hub, named `fsts-<hub>-service`.
2. Scope each token to the `fsts-core` audience and record its client id/secret in the hub's own
   secret store (never in Git, reports, or logs).
3. The machine token's `sub` is the machine identity; hub authorization maps it to a fixed,
   least-privilege scope set (e.g. `core:read`, `core:probe`, `core:audit:write`). No machine
   identity receives `platform_owner`.
4. Store per-hub: `FSTS_CORE_M2M_<HUB>_CLIENT_ID`, `FSTS_CORE_M2M_<HUB>_SECRET`.
5. Machine tokens are independent of the owner user — revoking one hub's token does not affect
   the owner or other hubs.

## 9. Credential rotation and rollback

**Rotation (M2M token):**

1. Create a new machine token for the hub in Clerk (old token stays valid during overlap).
2. Update `FSTS_CORE_M2M_<HUB>_SECRET` on the hub deployment.
3. Verify the hub authenticates with the new token.
4. Revoke the old token in Clerk.

**Rotation (owner session / JWT template):** rotate by re-issuing a Clerk session; the JWT
template signing keys rotate automatically via JWKS. No hub redeploy required for key rotation.

**Rollback (any stage):**

1. Set `convex/auth.config.ts` back to `providers: []` and redeploy → all hub auth paths fail
   closed immediately.
2. Clear `CLERK_JWT_ISSUER_DOMAIN` / `FSTS_CORE_JWT_AUDIENCE` if reverting fully.
3. Revoke any newly created machine tokens.
4. No production data is affected; the owner binding record can be left inert.

## 10. Owner-only actions checklist

- [ ] Create Clerk application **FSTS Core Identity** (Hobby, development instance).
- [ ] Create JWT template **fsts-core** with `aud: fsts-core` and the claims in §4.
- [ ] Create the single owner user (`amorebey@gmail.com`) with `fsts_role = platform_owner`.
- [ ] Copy the real issuer URL from Clerk (do not invent).
- [ ] Set the per-hub environment variables (§7) and run the single-use bootstrap (§6).
- [ ] Approve enabling the Convex auth provider (ADR-0005 amendment).
- [ ] Create per-hub M2M tokens (§8).

**Nothing in this runbook has been executed. All hubs remain fail-closed.**
