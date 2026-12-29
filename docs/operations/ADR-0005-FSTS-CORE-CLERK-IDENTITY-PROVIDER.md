# ADR-0005 Addendum — Dedicated FSTS Core Clerk Identity Provider (Configuration Proposal)

**Status:** PROPOSED — awaiting owner approval. Not configured, not activated.
**Batch:** 009 Addendum 020, P1.
**Date:** 2026-12-29.
**Owner:** FSTS Master Configuration PM (Chat 1).
**Applies to:** FSTS Compliance Core (`thefsts/FSTS-COMPLIANCE-CORE`, dev deployment `dusty-kookabura-339`) and, by reference, the FSTS API Hub trusted-issuer binding (`ARMA_TRUSTED_ISSUER`).

---

## 1. Why this document exists

ADR-0005 records that **no human identity provider is approved for the hub control plane**, that a placeholder issuer is forbidden, and that the identity provider used by QUALIVANTA / REGIVANTA (Clerk, customer-facing product users) is **not** an approved hub identity provider and must not be reused without authorization.

The Batch 009 Addendum 020 P1 correction bound the Compliance Core one-time bootstrap to a single approved verified identity (`FSTS_BOOTSTRAP_OWNER_IDENTITY`) in addition to the single-use bootstrap token, and made `convex/auth.config.ts` fail closed (`providers: []`). That work is complete and deployed; the remaining blocker is the owner decision on **which issuer** supplies that verified identity.

This document prepares a **dedicated FSTS Core Clerk** identity provider as the recommended candidate, records the verified account allowances and the exact configuration requirements, and defines the precise approval the owner is being asked to give. **Nothing in this document has been applied.**

---

## 2. Decision requested

> Approve the creation of a **dedicated FSTS Core Clerk application** (separate from the QUALIVANTA and REGIVANTA product Clerk instances), on the Clerk **Hobby (free)** plan, as the single approved human identity issuer for the FSTS hub control plane, and authorize setting the three matching values below on the Compliance Core development deployment only.

Explicitly **not** requested here: production activation, any paid Clerk plan, reuse of a customer-facing Clerk instance, or any change to QUALIVANTA / REGIVANTA authentication.

---

## 3. Verified Clerk account allowances (retrieved 2026-12-29 from clerk.com/pricing)

| Plan | Price | Included | Relevance to FSTS Core |
|---|---|---|---|
| **Hobby** | **Free** | Up to **3 dashboard seats**; unlimited applications; 50,000 MRU per app; custom domain; **fixed 7-day session lifetime**; **custom JWT templates**; M2M tokens (2,500 creations / 100,000 verifications per month); **no MFA, no SMS, no SSO** | Sufficient for a single-owner control plane at zero cost. Custom JWT templates are what Convex requires. 7-day fixed session lifetime is acceptable for a bootstrap/control-plane identity. |
| Pro | $25/mo ($20/mo billed annually) | 50,000 MRU included; MFA; custom session lifetime; 1 SSO connection; 7-day app logs | **Not requested.** Would be a new recurring cost, deferred under the no-new-spending restriction until February 2027 at the earliest. |
| Business | $300/mo ($250/mo annual) | — | Not relevant. |

**Allowance conclusion:** the **Hobby (free)** plan provides every capability the Compliance Core bootstrap requires (custom JWT template, JWKS-verifiable tokens, unlimited applications so a dedicated app can be created without touching product apps). No paid upgrade is needed for the proposed configuration, and none is being requested.

---

## 4. Exact configuration requirements (verified against docs.convex.dev/auth/clerk)

A dedicated Clerk application is required so that the hub control plane's identity provider is independent of QUALIVANTA / REGIVANTA product users. Clerk issues a **Frontend API / issuer domain** per application:

- Development instance issuer format: `https://<adjective-noun-NN>.clerk.accounts.dev`
- Production instance issuer format: `https://clerk.<domain>.com` (not used in this proposal)

Three values must agree exactly. They are the only configuration surface:

| # | Location | Variable / field | Value (dev) | Purpose |
|---|---|---|---|---|
| 1 | Compliance Core `convex/auth.config.ts` | `providers[0].domain` | the dedicated FSTS Core Clerk dev issuer host | Convex fetches `<domain>/.well-known/jwks.json` and verifies signature, `iss`, `exp`. |
| 2 | Compliance Core `convex/auth.config.ts` | `providers[0].applicationID` | `"convex"` (the Clerk JWT template `aud` claim) | Convex enforces the `aud` claim equals this value. |
| 3 | Compliance Core Convex deployment env | `FSTS_AUTH_ISSUER_DOMAIN` | same issuer host as #1 | Bootstrap enforces the verified token's `iss` equals this value. |
| 4 | Compliance Core Convex deployment env | `FSTS_BOOTSTRAP_OWNER_IDENTITY` | `"<issuer>|<subject>"` of the one approved owner | Bootstrap enforces the verified `tokenIdentifier` equals this value exactly. |
| 5 | Compliance Core Convex deployment env | `FSTS_BOOTSTRAP_TOKEN` | already set (64-byte secret, never in Git) | Single-use bootstrap secret, checked **after** identity approval. |
| 6 | Clerk dashboard (dedicated app) | JWT template named `convex` | default Convex template | Produces the `aud: "convex"` claim Convex validates. |

### 4.1 The `auth.config.ts` shape once approved

The file currently ships fail-closed:

```ts
export default { providers: [] };
```

On approval, and only on approval, it becomes:

```ts
export default {
  providers: [
    {
      domain: "<approved FSTS Core Clerk issuer host>",
      applicationID: "convex",
    },
  ],
};
```

Convex validates the provider at deploy time and rejects an unresolved `env.*` reference, which is why the issuer is written literally into `auth.config.ts` and mirrored into `FSTS_AUTH_ISSUER_DOMAIN`. The three agreeing values (auth.config `domain`, `FSTS_AUTH_ISSUER_DOMAIN`, and the issuer half of `FSTS_BOOTSTRAP_OWNER_IDENTITY`) are the reconciliation the Addendum 020 P1 correction requires.

### 4.2 Identity verification boundaries (already enforced in code)

The following boundaries are implemented and covered by `tests/phase10-bootstrap-identity-binding.test.mjs` (9 tests, all passing) plus the existing security suites (1364 total):

- **Issuer** — the verified token's `iss` must equal `FSTS_AUTH_ISSUER_DOMAIN`; a mismatch raises `BOOTSTRAP_IDENTITY_NOT_APPROVED`.
- **Subject** — the verified `tokenIdentifier` (`"<issuer>|<subject>"`) must equal `FSTS_BOOTSTRAP_OWNER_IDENTITY` exactly; every other authenticated identity is rejected.
- **Audience** — enforced by Convex against `applicationID: "convex"`.
- **Expiration** — `exp` is enforced by Convex JWKS verification; an expired token yields no identity and the bootstrap fails closed at `caller is not authenticated`.
- **Authorization boundary** — the verified subject is the only source of the principal's identity binding; it is never accepted as a request argument. The bootstrap grants exactly one tenant and one `HUMAN` `FSTS_OWNER_ADMIN` principal; the caller cannot supply a role, status, or scope.
- **Replay boundary** — `assertBootstrapNotConsumed` now also refuses when any principal already exists (`existingPrincipalCount > 0` → `BOOTSTRAP_ALREADY_CONSUMED`), so the bootstrap cannot be replayed after recovery even if the marker were lost.
- **Synthetic probe reconciliation** — `bootstrap:reconcileSyntheticProbe` now requires a verified caller identity plus the approved-identity check before the token check, so it cannot be invoked anonymously.

### 4.3 Live verification of the fail-closed state (2026-12-29, `dusty-kookabura-339`)

- `bootstrap:status` → `ownerIdentityConfigured: false`, `authIssuerConfigured: false`, `bootstrapConfigured: true`, `initialized: false`, `tenantCount: 1`, `syntheticProbeTenantCount: 1`, `blockingTenantCount: 0`. The suspended synthetic probe tenant and its audit evidence are preserved.
- `bootstrap:initialize` (unauthenticated, valid arguments) → `caller is not authenticated` at `extractTokenIdentifier`, before any token comparison.
- `bootstrap:reconcileSyntheticProbe` (unauthenticated) → `caller is not authenticated`.

---

## 5. Steps that would follow owner approval (development only)

1. Owner creates a **dedicated** Clerk application named e.g. `FSTS Core` on the Hobby plan, and confirms the dev issuer domain and the `convex` JWT template.
2. Owner supplies the approved owner's `tokenIdentifier` (`"<issuer>|<subject>"`), or the owner signs in once so the subject can be read.
3. Set `FSTS_AUTH_ISSUER_DOMAIN` and `FSTS_BOOTSTRAP_OWNER_IDENTITY` on `dusty-kookabura-339` via the team token (`env set`), never via a deploy key.
4. Update `convex/auth.config.ts` with the single provider, redeploy to `dusty-kookabura-339`.
5. Re-run the security, impersonation, replay and cross-tenant suites; re-verify `bootstrap:status` now reports both flags `true`.
6. Only then, and only with the owner present, run `bootstrap:initialize` once to create the initial platform-owner principal.
7. Mirror the same issuer into the API Hub `ARMA_TRUSTED_ISSUER` on development (separate approval item, same issuer).

**Rollback:** unset `FSTS_AUTH_ISSUER_DOMAIN` / `FSTS_BOOTSTRAP_OWNER_IDENTITY` and restore `providers: []`; the deployment fails closed again. No data is destroyed by rollback.

---

## 6. What is explicitly NOT authorized by this proposal

- Reusing the QUALIVANTA or REGIVANTA Clerk instance or its users.
- Any production Clerk instance, production issuer, or production activation.
- Any paid Clerk plan (Pro/Business) — deferred to February 2027 at the earliest, with explicit owner approval.
- Any change to customer-facing product authentication.
- Any placeholder or invented issuer.

---

## 7. Cost and risk

- **Cost:** none on Hobby. No new spending.
- **Risk:** medium only in that the first authenticated caller matching the approved identity can perform the one-time bootstrap; mitigated by the single-use token, the exact-identity binding, the replay guard, and the fact that the bootstrap is performed with the owner present.
- **Rollback:** fail closed by unsetting the two env vars and restoring `providers: []`.
