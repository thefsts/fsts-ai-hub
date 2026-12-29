# Batch 009 — Addendum 022 — P0: Core Identity Architecture Reconciliation

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Analysis complete. **No production activation performed.** The dedicated Clerk
development application **FSTS Core Identity** (`https://content-eel-9091.clerk.accounts.dev`) is
recorded as **created but not enabled**. One owner action remains before hub authentication can be
turned on.

---

## 1. Scope and method

This report answers the Addendum 022 Core Identity Architecture Reconciliation directive by reading
the **actual committed implementation** of the five foundational systems rather than the design
documents that describe them. Every statement below is anchored to a file, a function, or an
environment-variable consumer that exists in the repositories as of 2026-12-29.

The five foundational systems are:

| System          | Repository                     | Convex dev deployment   | Convex prod deployment   |
| --------------- | ------------------------------ | ----------------------- | ------------------------ |
| Compliance Core | `thefsts/FSTS-COMPLIANCE-CORE` | `dusty-kookabura-339`   | not provisioned          |
| API Hub         | `thefsts/arma-api-hub`         | `merry-mockingbird-631` | not provisioned          |
| AI Hub          | `thefsts/fsts-ai-hub`          | `standing-dotterel-776` | not provisioned          |
| QUALIVANTA      | `thefsts/qualivanta`           | `optimistic-caiman-593` | `helpful-woodpecker-132` |
| REGIVANTA       | `thefsts/regivanta`            | `vivid-pony-158`        | `perfect-ferret-465`     |

The deployment inventory is the corrected Addendum 022A inventory published in
[`FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`](./FSTS-CONVEX-ENVIRONMENT-REGISTRY.md).

---

## 2. Verified authentication architecture, per system

### 2.1 Compliance Core — JWT identity + single-use bootstrap, fail-closed

`convex/auth.config.ts` is a **static** `providers: []`. Convex validates auth-config environment
references at deploy time, so a dynamic config would either fail the deploy or silently trust an
issuer that is not configured. An empty provider list means **no caller is ever authenticated**
until a real issuer is added deliberately. Every guard therefore fails closed today.

The authorization layer (`convex/lib/guards.ts`) resolves the caller from
`ctx.auth.getUserIdentity()` through `resolveAuthenticatedCaller`, looks the principal up
server-side by `tokenIdentifier` (`by_tokenIdentifier` index), and evaluates authorization against
that resolved principal. Caller-supplied principal ids are ignored — the Addendum 018
`requirePlatformOwner` guard that trusted `args.actorPrincipalId` was an impersonation hole and was
replaced. `requirePermission` delegates to `requireAuthenticatedPermission`, which reads role
assignments **in the resource tenant**, so cross-tenant access requires an explicit assignment
there and is denied by default.

The only `process.env` consumers in Compliance Core `convex/` are the three bootstrap variables:

| Variable                        | Constant in `convex/lib/bootstrap.ts` | Purpose                                                                            |
| ------------------------------- | ------------------------------------- | ---------------------------------------------------------------------------------- |
| `FSTS_BOOTSTRAP_TOKEN`          | `BOOTSTRAP_ENV_VAR`                   | Single-use bootstrap secret, minimum 32 characters (`MIN_BOOTSTRAP_SECRET_LENGTH`) |
| `FSTS_BOOTSTRAP_OWNER_IDENTITY` | `BOOTSTRAP_OWNER_IDENTITY_ENV_VAR`    | Exact `<issuer>\|<subject>` token identifier of the approved owner                 |
| `FSTS_AUTH_ISSUER_DOMAIN`       | `BOOTSTRAP_ISSUER_ENV_VAR`            | Expected issuer prefix of the verified token identifier                            |

`convex/bootstrap.ts` exports `status` (query), `initialize` (mutation) and
`reconcileSyntheticProbe` (mutation). `initialize` takes
`{bootstrapToken, tenantId, name, slug, principalId, displayName, email?}` and runs a fixed
sequence: read `ctx.auth.getUserIdentity()` → `extractTokenIdentifier` →
`assertApprovedBootstrapIdentity(verifiedTokenIdentifier, FSTS_BOOTSTRAP_OWNER_IDENTITY,
FSTS_AUTH_ISSUER_DOMAIN)` → `assertBootstrapToken(args.bootstrapToken, FSTS_BOOTSTRAP_TOKEN)` →
`assertBootstrapNotConsumed` → `buildBootstrapPlan` (role fixed to `FSTS_OWNER_ADMIN`) →
`assertBootstrapIdentityBinding` → insert tenant, principal, membership, role assignment and
`systemState` → append an audit event `bootstrap.initialize` with
`metadata: {actorTokenIdentifier, authMethod: "jwt+bootstrap-token"}`. The bootstrap state key is
`bootstrap`; a second call is refused because the state is consumed.

`status` returns `{initialized, consumedAt, tenantCount, blockingTenantCount,
syntheticProbeTenantCount, bootstrapConfigured, ownerIdentityConfigured, authIssuerConfigured}`.
`blockingTenantCount > 0` is a hard precondition: `initialize` refuses to run while any
non-synthetic blocking tenant exists. Synthetic probe tenants carry the
`probe-synthetic-` prefix and the `SYNTHETIC_PROBE` classification and are reconciled, not
deleted, by `reconcileSyntheticProbe`.

### 2.2 API Hub — durable authorization, issuer from configuration, no committed auth config

`convex/lib/authz.ts` is the whole authentication surface. `trustedIssuer()` reads
`process.env.ARMA_TRUSTED_ISSUER` and returns `null` when unset; `getVerifiedSubject(ctx)` returns
`identity.subject` only when `identity.issuer === issuer`; `resolveAuthorizationContext` reads the
durable `principalAuthorizations` record; `requireAuthorizationContext` throws `UNAUTHENTICATED`
or `FORBIDDEN`. `ARMA_TRUSTED_ISSUER` is the **only** `process.env` consumer under `convex/`.

There is deliberately **no committed `convex/auth.config.ts`** in API Hub. This is ADR-0005
§Decision 2: a committed auth config with a placeholder issuer would be a fake authentication
provider. A guardrail script fails the build if a public function ever depends on `ctx.auth`
without a committed `auth.config.ts`, so the moment a real provider is approved the configuration
must be added deliberately.

### 2.3 AI Hub — no human identity path at all

AI Hub has no `convex/auth.config.ts` and **no `process.env` usage anywhere under `convex/*.ts`**.
Its entire authentication surface is machine-to-machine: `convex/serviceIdentities.ts` (internal
lifecycle; `keyId` globally unique; revocation terminal; plaintext secrets never stored; every
state change bumps `version`/`updatedAt`), `convex/signed-request.ts` (HMAC envelope verification),
and `convex/ingress.ts` (internal `lookupIdentity`, `authorize`, `recordDenial`,
`cleanupExpired*`). `authorize` is a single serializable mutation so nonce claim, rate limit,
idempotency and audit commit together. AI Hub therefore needs **no** Clerk configuration and no
change under this reconciliation.

### 2.4 QUALIVANTA — independent Clerk application, JWT issuer from env

`convex/auth.config.ts` reads `process.env.CLERK_JWT_ISSUER_DOMAIN`, **throws** when it is unset,
and declares `providers: [{domain: clerkIssuerDomain, applicationID: "convex"}]`. QUALIVANTA
therefore already has its own independent Clerk application and does not depend on FSTS Core
Identity. Its `convex/` env consumers are: `PROVIDER_PROBE_ATTESTATION_SECRET` (9),
`QUALIVANTA_OWNER_EMAILS` (5), `QUALIVANTA_PROVIDER_VERIFIER_SECRET` (4), `PATH` (3),
`WEBHOOK_CLAIM_SECRET`, `QUALIVANTA_RUN_WORKER_TOKEN`,
`QUALIVANTA_OWNER_EMAIL_VERIFICATION_MAX_AGE_DAYS`, `OPENAI_API_KEY`, `GITHUB_TOKEN`,
`CONVEX_URL`, `CLERK_JWT_ISSUER_DOMAIN`. None of them is a Compliance Core bootstrap variable.

### 2.5 REGIVANTA — independent Clerk application plus an HMAC bridge

`convex/auth.config.ts` declares
`providers: [{domain: process.env.CLERK_JWT_ISSUER_DOMAIN ?? "", applicationID: "convex"}]`; the
JWT template must be named `convex` and carry `email` and `email_verified`. REGIVANTA already has
its own independent Clerk application.

REGIVANTA also carries the governed QUALIVANTA → REGIVANTA assurance bridge
(`convex/assuranceBridge.ts`, `convex/assuranceEvents.ts`). `ingestGoldBaseline` is an
`internalMutation` that verifies an HMAC-signed envelope with key rotation
(`QUALIVANTA_BRIDGE_KEY_ID`, `QUALIVANTA_BRIDGE_PREVIOUS_KEY_ID`,
`QUALIVANTA_BRIDGE_PREVIOUS_KEY_EXPIRES_AT`, `QUALIVANTA_BRIDGE_INBOUND_SECRET`,
`QUALIVANTA_BRIDGE_INBOUND_SECRET_PREVIOUS`, `QUALIVANTA_BRIDGE_OUTBOUND_SECRET`), enforces
freshness, claims a durable nonce, distinguishes an idempotent retry from a replay, validates the
schema and the evidence manifest, and writes an `assuranceBridgeEvents` audit row for every
outcome. Other `convex/` env consumers: `QUALIVANTA_BRIDGE_SYNTHETIC_SERVICE_IDS`,
`QUALIVANTA_BRIDGE_SYNTHETIC_KEY_IDS`, `QUALIVANTA_BRIDGE_ENDPOINT`, `FSTS_REQUIRE_VERIFIED_EMAIL`,
`FSTS_ALLOWED_EMAIL_DOMAINS`, `FSTS_ALLOWED_EMAILS`, `CONVEX_DEPLOYMENT`,
`ASSURANCE_SYNTHETIC_TEST_MODE`, `ASSURANCE_RUNTIME_ENVIRONMENT`, `FINANCE_READ_SECRET`,
`CLERK_JWT_ISSUER_DOMAIN`. Again, no Compliance Core bootstrap variable.

---

## 3. Governed machine authentication is preserved (no Clerk M2M)

Machine-to-machine authentication across the five systems is **already** governed HMAC-SHA256 over
a canonical envelope, and this reconciliation does not change it:

- Compliance Core `convex/lib/apiRequest.ts` signs and verifies `SIGNED_FIELDS` = `apiVersion,
tenantId, serviceIdentityId, productId, environment, action, resourceType, resourceId,
timestamp, nonce, requestId, correlationId, idempotencyKey, payloadHash`, with
  `DEFAULT_FRESHNESS_WINDOW_MS` = 5 minutes, `DEFAULT_FUTURE_SKEW_MS` = 30 seconds and
  `NONCE_PATTERN = /^[A-Za-z0-9._:-]{16,128}$/`. `convex/onboarding.ts` holds the
  `serviceIdentityRegistry`.
- API Hub `packages/auth/src/index.ts` models the credential lifecycle
  (`CredentialState = 'ACTIVE' | 'ROTATING' | 'REVOKED' | 'EXPIRED'`; algorithms
  `'HMAC-SHA256' | 'ED25519' | 'ECDSA-P256-SHA256'`).
- AI Hub verifies HMAC envelopes through `convex/signed-request.ts` and `convex/ingress.ts`.
- REGIVANTA verifies the QUALIVANTA bridge envelope as described in §2.5.

**Clerk M2M is not introduced.** The Clerk Hobby plan does include 2,500 M2M token creations and
100,000 verifications per month, but using it would create a second, parallel machine-authentication
mechanism alongside the existing governed HMAC contract, with no architecture decision authorizing
it. The directive explicitly forbids introducing Clerk M2M without separate architecture approval,
so the recommendation is to keep machine authentication on the existing HMAC path.

---

## 4. Can QUALIVANTA and REGIVANTA administer and verify the three hubs?

**Yes — through the existing governed service contracts, and they should.** This is the correct
answer to the directive's question and it is what avoids creating duplicate administrative
interfaces.

The three hubs are Compliance Core, API Hub and AI Hub. Each already exposes a governed
machine-facing contract:

- **Compliance Core** has an administrative and product control center
  (`convex/adminControlCenter.ts`) with `registerProduct`, `updateProductStatus`,
  `bindTenantIntegration`, `requestServiceIdentity`, `transitionServiceIdentity`,
  `setAdminRolloutControl`, `releaseAdminRolloutControl`, `recordAdminHealthProbe`,
  `recordAdminContractCompatibility`, `requestOffboarding`, `transitionOffboarding`, and the
  read-side `getAdminDashboard`, `listProductRegistry`, `listTenantIntegrations`,
  `listServiceIdentities`, `getReadinessView`, `listAdminActions`,
  `listAdminActionsByCorrelation`, `listOffboardingRequests`. Every mutation routes through
  `requirePermission` → `requireAuthenticatedPermission` → `authorize` against durable
  `principals` + `roleAssignments`, and writes to the append-only `auditEvents` ledger. The module
  header states the locked architecture explicitly: `PRODUCT -> ARMA API HUB -> GOVERNED COMPLIANCE
CORE API -> COMPLIANCE CORE`, with **no** direct product-to-Convex access.
- **API Hub** is the integration control plane. It holds system, service, tenant, customer,
  credential-metadata, webhook, connector, incident, audit and cost records, and authorizes every
  read and write from durable `principalAuthorizations` records with explicit scopes.
- **AI Hub** exposes internal `lookupIdentity`, `authorize`, `recordDenial` and cleanup functions
  behind its HMAC ingress, plus `runtimeConfig`, `emergencyControls`, `rateLimits`,
  `providerExecution` and `crons`.

QUALIVANTA and REGIVANTA are intended to be the primary operational, testing, assurance and
administrative interfaces for FSTS infrastructure. They can perform that role **without** holding
a human identity in the hubs, because the hubs already accept authenticated service callers
through their governed contracts. A service caller is bound to its server-derived service identity
and may only read or affect its own resources; supplying another service's `serviceId` is rejected
by `requireServiceBinding` even when the caller holds the `service` role.

What QUALIVANTA and REGIVANTA **cannot** do through the service contracts is create the very first
owner principal in Compliance Core, or perform emergency recovery when the durable authorization
records are themselves unavailable. That is the narrow gap FSTS Core Identity fills — see §5.

---

## 5. Is FSTS Core Identity required, and for what?

**Yes, but only for privileged bootstrap, emergency administration and recovery.** It is not the
general administrative interface, and it must not become a second one.

The reasoning is structural:

1. **Bootstrap is a chicken-and-egg problem.** `requireAuthenticatedPermission` resolves a
   principal from `ctx.auth.getUserIdentity()` and then reads `principals` and `roleAssignments`.
   Before `bootstrap:initialize` runs, those tables are empty, so no JWT-authenticated caller can
   be authorized by the normal path and no HMAC service identity has been registered yet either.
   The single-use bootstrap mutation is the only way to create the first tenant, the first
   principal and the first `FSTS_OWNER_ADMIN` role assignment. It needs a verified human identity
   from an approved issuer — that is exactly what FSTS Core Identity provides.
2. **Emergency administration and recovery need a human path independent of the service
   contracts.** If a service identity is revoked, a bridge key is rotated incorrectly, or a
   `principalAuthorizations` record is corrupted, the recovery operator cannot come in through the
   same contract that is broken. A separate, minimal human identity provider bound to one approved
   owner identity is the recovery path.
3. **It is deliberately minimal.** With `providers: []` until the owner enables it, one
   application, one approved owner identity, one single-use bootstrap token, and a role fixed to
   `FSTS_OWNER_ADMIN`, FSTS Core Identity is not a general-purpose console. General administration
   stays with QUALIVANTA and REGIVANTA over the governed service contracts.

**No duplicate administrative interface is created.** FSTS Core Identity does not add a console,
does not add a second authorization engine, and does not add a second database. It supplies a
verified human identity to the existing `requireAuthenticatedPermission` path and to the
`bootstrap:initialize` mutation, both of which already exist.

---

## 6. Reconciliation of ADR-0005 with the current implementation and owner architecture

ADR-0005 (`arma-api-hub/docs/security/ADR-0005-authentication-decision.md`, Accepted 2026-09-22)
decided that API Hub would keep every control-plane function internal until a management-console
identity provider is approved, that `convex/auth.config.ts` would intentionally not be committed,
that authorization would be server-derived from durable `principalAuthorizations` records, that the
trusted issuer would come from `ARMA_TRUSTED_ISSUER` and fail closed, and that cross-scope access
would require an explicit `global: true` grant.

The current implementation matches ADR-0005 in every particular:

| ADR-0005 decision                                         | Current implementation                                                                                                         | Verdict    |
| --------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| Control-plane data functions internal                     | API Hub `convex/**` reads/writes are internal; public surface is the governed service API                                      | Reconciled |
| `auth.config.ts` intentionally not committed              | No `convex/auth.config.ts` in API Hub; guardrail fails the build if a public function depends on `ctx.auth` without one        | Reconciled |
| Authorization server-derived, never caller-supplied       | `resolveAuthorizationContext` reads `principalAuthorizations`; caller-supplied roles/tenant/service/customer ids never trusted | Reconciled |
| Trusted issuer is configuration and fails closed          | `trustedIssuer()` reads `ARMA_TRUSTED_ISSUER`, returns `null` when unset                                                       | Reconciled |
| Cross-scope access requires explicit durable global grant | `global: true` on a `principalAuthorizations` record                                                                           | Reconciled |
| Service-identity binding                                  | `requireServiceBinding` rejects a foreign `serviceId`                                                                          | Reconciled |
| Deterministic, reactive queries                           | Guardrail fails the build if `Date.now()` appears in a query handler                                                           | Reconciled |

The one thing ADR-0005 anticipated but did not yet have is the approved identity provider. The
owner has now created the **FSTS Core Identity** Clerk development application
(`https://content-eel-9091.clerk.accounts.dev`). Creating it does **not** authorize enabling it,
and this report does not enable it. When the owner enables it, the bounded work ADR-0005 describes
is: commit `auth.config.ts`, map the issuer's claims to a verified subject, and keep the durable
`principalAuthorizations` records as the source of scope. The enforcement layer does not change.

ADR-0005 therefore stands **without amendment**. The only clarification worth recording is that
the approved provider is scoped to privileged bootstrap, emergency administration and recovery,
not to general administration, which remains with QUALIVANTA and REGIVANTA over the governed
service contracts.

---

## 7. Verification of the required security properties

| Property                          | Evidence                                                                                                                                                                                                                                                                | Verdict                |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------- |
| **Owner binding**                 | `bootstrap:initialize` calls `assertApprovedBootstrapIdentity(verifiedTokenIdentifier, FSTS_BOOTSTRAP_OWNER_IDENTITY, FSTS_AUTH_ISSUER_DOMAIN)` and then `assertBootstrapIdentityBinding`; the token identifier must equal the configured `<issuer>\|<subject>` exactly | Verified in code       |
| **Single-use bootstrap**          | `assertBootstrapNotConsumed` reads `systemState` key `bootstrap`; the state is written in the same mutation that inserts the tenant and principal                                                                                                                       | Verified in code       |
| **Least-privilege authorization** | Bootstrap role is fixed to `FSTS_OWNER_ADMIN`; every later check goes through `requireAuthenticatedPermission` against durable `roleAssignments`; API Hub resolves explicit scopes and denies by default                                                                | Verified in code       |
| **Independent audit attribution** | `bootstrap:initialize` writes an `auditEvents` row with `metadata.actorTokenIdentifier` and `metadata.authMethod = "jwt+bootstrap-token"`; API Hub and AI Hub write their own audit rows; REGIVANTA writes `assuranceBridgeEvents`                                      | Verified in code       |
| **Cross-system isolation**        | Each system has its own deployment, its own schema and its own authorization tables; QUALIVANTA and REGIVANTA each have an independent Clerk application; AI Hub has no human identity path; the QUALIVANTA → REGIVANTA bridge is HMAC-signed and nonce-protected       | Verified in code       |
| **No duplicate admin interface**  | FSTS Core Identity adds no console and no second authorization engine; it feeds the existing `requireAuthenticatedPermission` path and the existing `bootstrap:initialize` mutation                                                                                     | Verified by inspection |
| **Fail-closed posture**           | Compliance Core `providers: []`; API Hub `trustedIssuer()` returns `null` when unset; QUALIVANTA throws when `CLERK_JWT_ISSUER_DOMAIN` is unset; REGIVANTA defaults to an empty domain                                                                                  | Verified in code       |

---

## 8. Reconciliation of the proposed identity configuration against the implementation

The Addendum 021 runbook (`BATCH-009-ADDENDUM-021-P0-01-CLERK-CORE-IDENTITY.md`, Revision 2,
commit `f790eeb`) was corrected against the implementation. The corrections that matter here are:

1. The bootstrap entry point is `bootstrap:initialize`, not a script or a seed function. Its
   argument list is `{bootstrapToken, tenantId, name, slug, principalId, displayName, email?}`.
2. The three environment variables are `FSTS_BOOTSTRAP_TOKEN`, `FSTS_BOOTSTRAP_OWNER_IDENTITY` and
   `FSTS_AUTH_ISSUER_DOMAIN` on Compliance Core, and `ARMA_TRUSTED_ISSUER` on API Hub. These were
   verified independently per hub by grepping every `process.env` consumer under `convex/` in each
   repository — Compliance Core has exactly the three bootstrap variables, API Hub has exactly
   `ARMA_TRUSTED_ISSUER`, and AI Hub has none.
3. The Clerk JWT template must **not** override the auto-supplied `iss` or `sub` claims. The
   template carries only `aud` (`fsts-core`), `email` and `fsts_role`. Overriding `iss` or `sub`
   would break the `tokenIdentifier` that `FSTS_BOOTSTRAP_OWNER_IDENTITY` is compared against.
4. `convex/auth.config.ts` must be a literal
   `providers: [{domain: "https://content-eel-9091.clerk.accounts.dev", applicationID: "fsts-core"}]`,
   not a `process.env` read, because Convex validates auth-config references at deploy time.
5. Governed HMAC machine-service authentication is preserved and Clerk M2M is not introduced.
6. Hub authentication must wait for the actual Clerk application issuer **and** the approved owner
   identity (`<issuer>|<user_…>`), which the owner must supply.

---

## 9. Recommendation

1. **Do not enable FSTS Core Identity yet.** The application exists; the issuer is known; the
   approved owner identity is not. `FSTS_BOOTSTRAP_OWNER_IDENTITY` cannot be set to a placeholder,
   because `assertApprovedBootstrapIdentity` compares it exactly and a placeholder would simply
   fail closed.
2. **Keep QUALIVANTA and REGIVANTA as the administrative, testing, assurance and recovery
   interfaces** for the three hubs, over the existing governed service contracts. Do not build a
   second console.
3. **Keep machine authentication on the governed HMAC contract.** Do not introduce Clerk M2M.
4. **Keep ADR-0005 unchanged.** It already describes the target state; only the approved provider
   was missing, and it is now created.
5. **When the owner supplies the owner identity**, enable in the documented order: set the three
   Compliance Core environment variables, commit the literal `auth.config.ts`, run
   `bootstrap:status` to confirm `bootstrapConfigured`, `ownerIdentityConfigured` and
   `authIssuerConfigured` are all true and `blockingTenantCount` is zero, run
   `bootstrap:initialize` exactly once, then set `ARMA_TRUSTED_ISSUER` and commit API Hub's
   `auth.config.ts`. AI Hub needs no change.

---

## 10. Exact owner actions that remain necessary

1. **Supply the approved owner identity.** In the FSTS Core Identity Clerk dashboard, open the
   owner's user and provide the exact token identifier `<issuer>|<user_…>`, i.e.
   `https://content-eel-9091.clerk.accounts.dev|user_…`. This is the value for
   `FSTS_BOOTSTRAP_OWNER_IDENTITY`.
2. **Confirm the JWT template.** Create or confirm a Clerk JWT template named `convex` (or
   `fsts-core`) whose claims are only `aud`, `email` and `fsts_role`, with no `iss` or `sub`
   override.
3. **Confirm the authorized owner email** for `QUALIVANTA_OWNER_EMAILS` if the owner wants email
   verification on QUALIVANTA, and confirm the owner's email for the bootstrap principal.
4. **Decide whether to enable hub authentication now or defer.** Enabling requires the three
   Compliance Core environment variables and the literal `auth.config.ts`, which is a production
   configuration change and is not authorized by this report.
5. **Decide the forward-only correction of two historical REGIVANTA commit identities.** The CI
   identity gate added in `d3632ca` reports that `36d2485` (`FSTS Chat1 Config
<chat1@fsts.local>`) and `feffd7d` (`Full Stack Teck Solutions <amorebey@gmail.com>`) carry
   unauthorized identities, and the PR merge commit is authored by
   `Full Stack Teck Solutions <amorebey@gmail.com>`. Shared history must not be rewritten, so a
   forward-only correction is an owner decision.
6. **Decide the three Vercel environment mismatches** identified in Addendum 022A
   (`fsts-nextjs`, `civic-stone-tax-website`, `be-secure-services`) — no change has been made
   because they are outside the authorized narrow repairs.
7. **Decide the `ARMA_Cannabis_System` default-dev pointer.** The existing
   `dev/standalone` deployment `gregarious-seahorse-139` is a valid development candidate but
   `devDeploymentName` is `null`, so the CLI cannot resolve it as the default dev deployment.
   Address it by name or by `project-slug:reference`; do not create a duplicate project.
8. **Authorize the manual backup renewal before 2027-01-04**, and note that one backup
   (`gg2a6agab0ydrj80008w8745jh8mqfnc` on `helpful-woodpecker-132`) expires 2026-12-31 14:52 UTC.
9. **Decide whether to add `lane/security-batch13-aegis` to `LANES`** in REGIVANTA
   `scripts/check-lane-coverage.mjs` — it is a pre-existing remote development branch that the
   lane-coverage test reports as unlisted.

---

## 11. Coordination with Chat 2

Chat 2 owns the portfolio application bindings and the authorized portfolio security repairs. This
report uses the corrected Addendum 022A inventory and does not touch portfolio bindings. The three
Vercel environment mismatches in §10 item 6 are recorded for Chat 2 to action; Chat 1 has not
modified them.
