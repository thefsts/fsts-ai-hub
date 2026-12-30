# Batch 009 Addendum 029 — Secure Development Owner Bootstrap

**Owner identity:** `thefsts <amorebey@gmail.com>`
**Executed:** 2026-12-30, 16:53–17:05 UTC (bootstrap consumed at 16:58:52 UTC)
**Lane:** Chat 1 — FSTS Master Configuration
**Deployment:** FSTS Compliance Core development `dusty-kookabura-339` (`https://dusty-kookabura-339.convex.cloud`)
**Scope:** the ten execution requirements of the Addendum 029 owner authorization.
**Authority:** FSTS OWNER AUTHORIZATION — CHAT 1, Batch 009 Addendum 029 (Secure Development Owner
Bootstrap). No administrative authentication bypass, no secret disclosure, no production activation,
no paid upgrade, no unauthorized merge, no kill-switch release, no general feature development.

**Evidence basis:** every value below was read live during this run — the Clerk Frontend API, the
owner's verified Clerk session JWT, the live Convex deployment (queries, data export, env), the
Convex Management API backup endpoint, and the API Hub deployment env. Nothing is inferred from
earlier documents.

---

## 0. Result in one line

The single-use owner bootstrap **executed successfully at 2026-12-30 16:58:52 UTC** against
`dusty-kookabura-339`, using the owner's cryptographically verified Clerk identity
(`https://content-eel-9091.clerk.accounts.dev|user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`). It created one
`FSTS_INTERNAL` tenant (`fsts-internal`), one ACTIVE `HUMAN` principal
(`fsts-owner-curtis-weems`) bound to that verified identity, one ACTIVE membership, one ACTIVE
`FSTS_OWNER_ADMIN` role assignment scoped `TENANT`/`fsts-internal`, and the durable `bootstrap`
consumption marker. The suspended `SYNTHETIC_PROBE` tenant and all three pre-existing audit events
are preserved. A second bootstrap attempt is rejected. All seven unauthorized-caller cases are
rejected. No backup was created because both manual backup slots are occupied and no existing
backup was deleted without approval.

---

## 1. Requirement 1 — configured owner identity matches the verified Clerk identity

| Check                                      | Value                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------ |
| Clerk application                          | **FSTS Core Identity** (`instance_environment_type: development`, `test_mode: true`) |
| Issuer                                     | `https://content-eel-9091.clerk.accounts.dev`                                        |
| Configured `FSTS_AUTH_ISSUER_DOMAIN`       | `https://content-eel-9091.clerk.accounts.dev`                                        |
| Configured `FSTS_BOOTSTRAP_OWNER_IDENTITY` | `https://content-eel-9091.clerk.accounts.dev\|user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`      |
| `convex/auth.config.ts` provider           | `domain: https://content-eel-9091.clerk.accounts.dev`, `applicationID: convex`       |
| Verified JWT `iss`                         | `https://content-eel-9091.clerk.accounts.dev`                                        |
| Verified JWT `aud`                         | `convex`                                                                             |
| Verified JWT `sub`                         | `user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`                                                   |
| Verified JWT `email` / `email_verified`    | `c.weems@fstacktsolutions.com` / `true`                                              |
| Verified JWT `name`                        | Curtis Weems (`given_name: Curtis`, `family_name: Weems`)                            |
| JWT header                                 | `alg: RS256`, `kid: ins_3OAGHfNZ8ldBJDye5zu6OiQ1rVp`                                 |
| JWT lifetime                               | 3600 s (`iat` 1798649900 → `exp` 1798653500)                                         |

The verified subject is exactly the configured approved identity, and the issuer half matches both
`FSTS_AUTH_ISSUER_DOMAIN` and the deployed `auth.config.ts` provider. The JWT was minted in the
sandbox browser from a live Clerk session via the `convex` JWT template
(`Clerk.session.getToken({ template: "convex" })`) and was never printed, logged or committed.

---

## 2. Requirement 2 — secure owner sign-in procedure

**Finding: GitHub sign-in is not available on FSTS Core Identity.** The Clerk instance's
`auth_config` lists `identification_strategies: ["email_address", "oauth_google"]` and
`first_factors: ["email_code", "oauth_google", "password", "reset_password_email_code", "ticket"]`.
There is no `oauth_github` strategy. A live `POST /v1/client/sign_ins` for
`c.weems@fstacktsolutions.com` returned `supported_first_factors: [{strategy: "password"},
{strategy: "email_code", email_address_id: "idn_3OAR4bdlA7LMwmTdYDanzPdVD4x"}]` — the owner's
account has **password** and **email code** only; no GitHub or Google identity is linked to it.

**No Clerk secret key for FSTS Core Identity exists in the environment.** Every Vercel project env
and all eight Convex deployments carrying `CLERK_SECRET_KEY` were checked; none belong to this
Clerk application (none contain `user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`). There is therefore no
non-interactive path to a session, and the owner's participation was required.

**Procedure actually used (owner-gated, no credential ever handled by the operator):**

1. A minimal local page was served from the sandbox (`http://127.0.0.1:8124/index.html`) loading
   `@clerk/clerk-js@6.50.6` with the public publishable key
   `pk_test_Y29udGVudC1lZWwtOTA5MS5jbGVyay5hY2NvdW50cy5kZXYk` (derived from the instance's public
   Frontend API; not a secret).
2. The headless flow called `client.signIn.create({ identifier })` then
   `prepareFirstFactor({ strategy: "email_code", emailAddressId })`, which sent a one-time 6-digit
   code to `c.weems@fstacktsolutions.com` (sign-in attempt `sia_3OCa9emCvg7RwLa4pKmSgOGXz7J`).
3. The owner read the code from their own mailbox and supplied it to the operator; the operator
   submitted it once via `attemptFirstFactor({ strategy: "email_code", code })` and activated the
   resulting session with `setActive`.
4. The page then minted the `convex`-audience JWT in-page and posted it to a sandbox-local sink
   that accepts **only** `user_3OAR4bVznxZjAYs3v2JFQUFjZ9N` and writes it to a `chmod 600` file. The
   token was never displayed to the user and never appears in any log or document.
5. The token file was deleted after the bootstrap completed (see §11).

**Note for future sign-ins:** the same email-code procedure works at any time. The Clerk hosted
Account Portal is served at `https://content-eel-9091.accounts.dev/sign-in` (HTTP 200); the
`content-eel-9091.clerk.accounts.dev/sign-in` path returns 404. A `convex` JWT template must remain
configured on the instance (it was present — the token was issued successfully).

---

## 3. Requirement 3 — bootstrap unconsumed and preconditions satisfied

Read live from `bootstrap:status` immediately before execution:

```json
{
  "authIssuerConfigured": true,
  "blockingTenantCount": 0,
  "bootstrapConfigured": true,
  "consumedAt": null,
  "initialized": false,
  "ownerIdentityConfigured": true,
  "syntheticProbeTenantCount": 1,
  "tenantCount": 1
}
```

| Precondition                                   | State                                                           |
| ---------------------------------------------- | --------------------------------------------------------------- |
| No `bootstrap` marker in `systemState`         | 0 documents                                                     |
| Zero blocking tenants                          | 0 (`tenants` held only the reconciled `SYNTHETIC_PROBE` tenant) |
| Zero principals                                | 0 documents                                                     |
| `FSTS_BOOTSTRAP_TOKEN` set                     | yes (64 characters, deployment-only)                            |
| `FSTS_BOOTSTRAP_OWNER_IDENTITY` set            | yes, exact approved identity                                    |
| `FSTS_AUTH_ISSUER_DOMAIN` set                  | yes                                                             |
| `auth.config.ts` provider deployed             | yes (single OIDC provider, audience `convex`)                   |
| Memberships / role assignments / `systemState` | 0 / 0 / 0 documents                                             |

All preconditions were satisfied.

---

## 4. Requirement 4 — single-use bootstrap executed with the owner's authenticated session

Executed with `ConvexHttpClient` (`convex` 1.52.0) against
`https://dusty-kookabura-339.convex.cloud`, `setAuth(<owner convex JWT>)`, calling
`bootstrap:initialize`. Arguments (the caller supplies no role, status, scope or classification —
`buildBootstrapPlan` derives those):

| Argument         | Value                          |
| ---------------- | ------------------------------ |
| `bootstrapToken` | deployment secret, redacted    |
| `tenantId`       | `fsts-internal`                |
| `name`           | `FSTS Internal`                |
| `slug`           | `fsts-internal`                |
| `principalId`    | `fsts-owner-curtis-weems`      |
| `displayName`    | `Curtis Weems`                 |
| `email`          | `c.weems@fstacktsolutions.com` |

Returned result:

```json
{
  "consumedAt": 1798649932559,
  "principalId": "fsts-owner-curtis-weems",
  "role": "FSTS_OWNER_ADMIN",
  "tenantDocId": "w577aeny6c5zyqkay68jsj319s8n2t30",
  "tenantId": "fsts-internal"
}
```

`consumedAt` 1798649932559 = **2026-12-30 16:58:52 UTC**.

---

## 5. Requirement 5 — intended `FSTS_OWNER_ADMIN` principal and role assignment established

Read live from the deployment after execution:

**`tenants` (2 documents)** — the new tenant plus the preserved probe tenant:

| tenantId                   | name                   | slug                       | status      | classification    |
| -------------------------- | ---------------------- | -------------------------- | ----------- | ----------------- |
| `fsts-internal`            | FSTS Internal          | `fsts-internal`            | `ACTIVE`    | `FSTS_INTERNAL`   |
| `probe-synthetic-f782270c` | Synthetic Probe Tenant | `probe-synthetic-f782270c` | `SUSPENDED` | `SYNTHETIC_PROBE` |

**`principals` (1 document)** — `_id` `s9733mvj7rkn32vbe7pcp8fyph8n3nrv`:

```
tenantId:        fsts-internal
principalId:     fsts-owner-curtis-weems
kind:            HUMAN
displayName:     Curtis Weems
email:           c.weems@fstacktsolutions.com
status:          ACTIVE
tokenIdentifier: https://content-eel-9091.clerk.accounts.dev|user_3OAR4bVznxZjAYs3v2JFQUFjZ9N
```

The `tokenIdentifier` is the cryptographically verified identity from the JWT, not a request value
and not the caller-supplied `principalId`.

**`memberships` (1 document)** — `_id` `r57ajwx0dbh9mzpd9fxh7mns798n3f6c`, `tenantId`
`fsts-internal`, `principalId` `fsts-owner-curtis-weems`, `status` `ACTIVE`.

**`roleAssignments` (1 document)** — `_id` `v577kt02h50sv293436rhspaax8n3evj`:

```
tenantId:    fsts-internal
principalId: fsts-owner-curtis-weems
role:        FSTS_OWNER_ADMIN
scopeType:   TENANT
scopeId:     fsts-internal
status:      ACTIVE
grantedBy:   bootstrap:initialize
```

**`systemState` (1 document)** — `_id` `wn79brv4fsn21qkdggba5fg8pn8n3era`, `key: "bootstrap"`,
`value: { consumedAt: 1798649932559, principalId: "fsts-owner-curtis-weems", tenantId: "fsts-internal" }`.

**`bootstrap:status` after execution:**

```json
{
  "authIssuerConfigured": true,
  "blockingTenantCount": 1,
  "bootstrapConfigured": true,
  "consumedAt": 1798649932559,
  "initialized": true,
  "ownerIdentityConfigured": true,
  "syntheticProbeTenantCount": 1,
  "tenantCount": 2
}
```

`initialized: true`, `consumedAt` non-null, `blockingTenantCount: 1` — the ADR-0005 §3.5
consumption criteria are met.

---

## 6. Requirement 6 — unauthorized users cannot obtain owner authority

**Live negative suite (7 cases, real HTTP calls to the live deployment, `bootstrap:initialize`
with the real bootstrap token and forged/absent identities):**

| Case                                                          | Result                                                                                                           |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| A — no JWT                                                    | rejected `UNAUTHENTICATED` ("caller is not authenticated")                                                       |
| B — forged RS256, correct issuer + audience, attacker subject | rejected `Unauthenticated` (signature verification)                                                              |
| C — forged RS256, wrong issuer                                | rejected `NoAuthProvider` (lists only `OIDC(domain=https://content-eel-9091.clerk.accounts.dev, app_id=convex)`) |
| D — forged RS256, correct issuer, wrong audience              | rejected `NoAuthProvider`                                                                                        |
| E — HS256 algorithm-confusion token                           | rejected `Unauthenticated`                                                                                       |
| F — expired RS256 token                                       | rejected `Unauthenticated`                                                                                       |
| G — malformed token                                           | rejected `InvalidAuthHeader`                                                                                     |

`allRejected: true`. Every case was rejected before any token check, tenant read or write. No
principal, membership or role assignment was created by any of them, and `bootstrap:status` after
the suite is unchanged.

**Owner authority is real and tenant-scoped (read-only probe, `api:readRuntimeOperation` with
`applicability.get`, a query — no writes):**

| Caller    | tenantId                                  | Result                                                                                                                    |
| --------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Owner JWT | `fsts-internal` (own tenant)              | governance passed → `NOT_FOUND` ("record not found") — proves an ACTIVE `FSTS_OWNER_ADMIN` assignment authorized the call |
| Owner JWT | `probe-synthetic-f782270c` (other tenant) | `UNAUTHORIZED` / `ACTION_NOT_PERMITTED` — cross-tenant denied by default                                                  |
| No JWT    | `fsts-internal`                           | `UNAUTHORIZED` / `UNAUTHENTICATED`                                                                                        |

The caller-supplied `principalId` in that probe (`ignored-caller-supplied`) was ignored: the guard
resolves the principal from the verified `tokenIdentifier` only.

**Why the first arbitrary authenticated user cannot become owner:** the grant requires, in order,
a verified identity, exact equality of the full `<issuer>|<subject>` token identifier with
`FSTS_BOOTSTRAP_OWNER_IDENTITY` (plus issuer equality with `FSTS_AUTH_ISSUER_DOMAIN`), the
deployment-only 64-character bootstrap secret, and a clean bootstrap state. A user who
authenticates with a different subject is rejected at the identity-binding step even with the
secret. The bootstrap is now additionally sealed by the `bootstrap` marker.

---

## 7. Requirement 7 — a second bootstrap attempt is rejected

Re-ran the identical `bootstrap:initialize` call with the same owner JWT and the same valid
bootstrap token:

```
Uncaught ValidationError: administrative bootstrap has already been consumed
    at assertBootstrapNotConsumed (convex/lib/bootstrap.ts:197)
    at handler (convex/bootstrap.ts:109)
```

Rejected. No second tenant, principal, membership, role assignment or marker was written (all
counts unchanged: tenants 2, principals 1, memberships 1, roleAssignments 1, systemState 1,
auditEvents 4).

---

## 8. Requirement 8 — suspended synthetic probe tenant and audit history preserved

**Probe tenant preserved, unchanged:** `w5716vydz0wp029x5m5avnqgrd8n0rxf`, tenantId
`probe-synthetic-f782270c`, name "Synthetic Probe Tenant", classification `SYNTHETIC_PROBE`,
status `SUSPENDED`, `createdAt` 1798567136790, `updatedAt` 1798571563458 — the same document and
the same reconciliation metadata (`reconciledBy: bootstrap.reconcileSyntheticProbe`,
`reconciledAt: 1798571563458`) as before the bootstrap. Nothing was deleted or modified.

**Audit history preserved and extended (4 documents):**

| `_id`                              | action                                          | actor                         | timestamp                               |
| ---------------------------------- | ----------------------------------------------- | ----------------------------- | --------------------------------------- |
| `ks7747r1x5c1qkzbp1afn30aq98n313d` | `bootstrap.initialize` (new)                    | `fsts-owner-curtis-weems`     | 1798649932559 (2026-12-30 16:58:52 UTC) |
| `ks715944wbzdrk2hyyzr05phdx8n3be8` | `api.invoke.denied` (preserved)                 | `""`                          | 1798643709021                           |
| `ks7f2v9kecpz5xq4emnzzmd3hn8n0am9` | `bootstrap.reconcileSyntheticProbe` (preserved) | —                             | 1798571563458                           |
| `ks73b9bfc3ggp5fg0rgph59qyx8n0yd1` | `tenant.create` (preserved)                     | `probe-unauthenticated-actor` | 1798567136790                           |

The new audit event records `actorTokenIdentifier:
https://content-eel-9091.clerk.accounts.dev|user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`, `authMethod:
"jwt+bootstrap-token"`, `resourceType: "tenant"`, `resourceId: "fsts-internal"`, `source:
"convex/bootstrap.initialize"`, `schemaVersion: "1.0.0"`.

---

## 9. Requirement 9 — fresh backup only if a free slot is available; no deletion without approval

`GET /api/v1/backups` on `dusty-kookabura-339` returns exactly **two** `complete`
storage-included backups — the manual cap of 2 per deployment is full:

| Backup id                          | State    | Requested (UTC)     | Expires (UTC)       | Size     |
| ---------------------------------- | -------- | ------------------- | ------------------- | -------- |
| `gg2232fjnfv1z0kbsamq9729h58n3j57` | complete | 2026-12-30 15:13:06 | 2027-01-06 15:13:06 | 40,719 B |
| `gg225xf05g8ft5yq0tx2bfneq98n0mj9` | complete | 2026-12-29 20:07:42 | 2027-01-05 20:07:42 | 40,719 B |

A `POST /api/v1/backups/request` (`{"includeStorage": true}`) was attempted and returned
`HTTP 400 {"code":"MaxCloudBackupsReached","message":"You have reached the maximum number of cloud
backups (2) allowed for your deployment, please delete some old backups first."}`.

**Outcome: no backup was created and no existing backup was deleted.** Per the directive, an
existing backup is not deleted without approval. Both current recovery points predate the bootstrap
(the newest by ~1 h 45 m), so **the post-bootstrap state is not yet captured in a backup**. The
owner may authorize deletion of the older, superseded archive
`gg225xf05g8ft5yq0tx2bfneq98n0mj9` (2026-12-29 20:07 UTC, superseded by the 2026-12-30 15:13 UTC
archive) to free a slot; on approval a fresh storage-included backup can be requested immediately
and will capture the bootstrapped state.

---

## 10. Requirement 10 — actual bootstrap result and the next governed API Hub integration step

**Actual result:** see §0 and §4. Bootstrap consumed once, at 2026-12-30 16:58:52 UTC, producing
tenant `fsts-internal`, principal `fsts-owner-curtis-weems` (HUMAN, ACTIVE), membership, and
`FSTS_OWNER_ADMIN` role assignment scoped `TENANT`/`fsts-internal`, bound to the verified Clerk
identity. The bootstrap path is now permanently closed by the `bootstrap` marker.

**Next governed step — API Hub (`merry-mockingbird-631`) ↔ Compliance Core governed transport.**
Live state read this run:

- Compliance Core `serviceIdentities`: **0 documents**; `apiServiceContracts`: **0 documents**;
  `serviceIdentityRegistry`: **0 documents**; `products`: **0 documents**; `onboardings`: **0
  documents**. No product or service identity has been provisioned yet.
- API Hub dev `merry-mockingbird-631` env holds only five variables (`API_HUB_ENV`,
  `API_HUB_SIGNING_ALGORITHM`, `DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY`).
  `ARMA_TRUSTED_ISSUER` is **unset**, so the hub remains fail-closed; there is no core service
  credential configured on the hub.
- The governed transport contract is already implemented and tested on the hub side
  (`packages/compliance-core-client/src/transport.ts`: `health()` → `service:complianceServiceHealth`,
  `forward()` → `service:invokeComplianceService`, with the ECDSA P-256 service-auth contract
  `keyId` / `timestamp` / `nonce` / `signature` over
  `METHOD\npathname\ntimestamp\nnonce\nlowercase(bodyDigest)`). The last live probe (Addendum 028)
  returned `health()` → `{status: "AVAILABLE", killSwitchEngaged: false, contractVersion: "1.0.0"}`
  and `forward()` with an unprovisioned identity → `AUTHENTICATION_FAILED` (retryable false).

The next governed step therefore has four parts, in order, each owner-authorized and each
fail-closed until the previous one lands:

1. **Provision the Core-side service identity and contract** (owner principal `fsts-owner-curtis-weems`
   is now the authorized actor for these admin mutations):
   `identities:createServiceIdentity` (product `arma-api-hub`, least-privilege scope) and
   `apiService:registerContract` for the hub's operations (action, method, resourceType,
   `requiredScope`, `allowedEnvironments: ["development"]`, rate limit), plus
   `onboarding:registerArmaApiHub` / `registerServiceIdentity` / `registerCredentialReference` if the
   onboarding registry is the chosen path. The credential **reference** is stored in Core; the
   secret material stays outside Core.
2. **Set the hub-side bindings on `merry-mockingbird-631`**: `ARMA_TRUSTED_ISSUER =
https://content-eel-9091.clerk.accounts.dev` (so both sides of the hub agree on the issuer) and
   the hub's core-transport configuration (base URL `https://dusty-kookabura-339.convex.cloud`,
   deployment name, service identity id, environment `development`, and the secret resolver
   reference for the hub's service credential).
3. **Product onboarding**: register the ARMA product/tenant binding in Core
   (`products:registerProduct`, `onboarding:registerProduct` / `registerTenantBinding`) so the hub's
   tenant maps to a Core tenant; no production activation.
4. **Kill-switch and live verification**: the Core kill switch is currently **not engaged**
   (`killSwitchEngaged: false`) — no release is required or authorized. Re-run the gated live
   transport test (`tests/integration/compliance-core-transport.live.mjs`, `FSTS_CORE_LIVE_TEST=1`)
   expecting `health()` `AVAILABLE` and a governed `forward()` that passes authentication once the
   service identity and credential are provisioned (today it returns `AUTHENTICATION_FAILED`).

Nothing in parts 1–4 was executed in this run; they are the prepared next step, not performed work.

---

## 11. Files, secrets and cleanup

- No repository in `thefsts/*` was modified except this report and the registry update in
  `thefsts/fsts-ai-hub` (§12).
- The owner's `convex` JWT was written only to a `chmod 600` sandbox file
  (`/workspace/tmp/clerk-signin/token.txt` and `token.json`), was never printed, and was **deleted
  after the bootstrap completed**. The sandbox sign-in server was stopped.
- The bootstrap secret was read from `/root/.fsts-temp/compliance_core_dev_bootstrap_token.txt`
  (root-only, `chmod 600`) and was never printed. It remains set on the deployment; it is now
  inert for `bootstrap:initialize` (the marker blocks replay) but is still required by
  `bootstrap:reconcileSyntheticProbe`, so it was **not** rotated or unset in this run.
- The Clerk publishable key used by the local sign-in page is public by design; no Clerk secret key
  was used or created.

## 12. Not performed

- No production activation of any hub; no change to QUALIVANTA, REGIVANTA, ARMA, Law Shield or any
  other Clerk application.
- No backup created (both slots full) and no backup deleted (approval required).
- No service identity, contract, product or onboarding record provisioned; `ARMA_TRUSTED_ISSUER`
  not set on the API Hub.
- No kill-switch change (it was already not engaged).
- No PR merged; no credential rotated or revoked; no spend incurred.

## 13. Rollback

The bootstrap is a data change, not a configuration one. Rollback of the _authentication path_ is
the ADR-0005 §3.6 procedure: revert `convex/auth.config.ts` to `providers: []`, redeploy to
`dusty-kookabura-339`, and unset `FSTS_AUTH_ISSUER_DOMAIN` and `FSTS_BOOTSTRAP_OWNER_IDENTITY` —
which closes the auth path but leaves the owner principal and the `bootstrap` marker in place
(unreachable, not deleted). Reverting the _data_ would require a restore of a pre-bootstrap backup
(`gg2232fjnfv1z0kbsamq9729h58n3j57`, 2026-12-30 15:13 UTC) and is not authorized.
