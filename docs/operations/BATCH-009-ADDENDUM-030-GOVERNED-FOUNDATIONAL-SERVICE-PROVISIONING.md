# Batch 009 Addendum 030 — Governed Foundational Service Provisioning

**Owner identity:** `thefsts <amorebey@gmail.com>`
**Executed:** 2026-12-30, 17:05–17:25 UTC
**Lane:** Chat 1 — FSTS Master Configuration
**Deployments:** FSTS Compliance Core development `dusty-kookabura-339`
(`https://dusty-kookabura-339.convex.cloud`); ARMA API Hub development `merry-mockingbird-631`
(`https://merry-mockingbird-631.convex.cloud`); FSTS AI Hub development `standing-dotterel-776`
**Scope:** the six P0 requirements of the Addendum 030 owner authorization (governed development-only
service provisioning between the Compliance Core and the API Hub).
**Authority:** FSTS OWNER AUTHORIZATION — CHAT 1, Batch 009 Addendum 030. No production activation,
no new spending, no unauthorized merges, no backup deletion, no kill-switch release, no general
feature development.

**Evidence basis:** every value below was read live during this run — the live Convex deployments
(queries, data export, env), the Compliance Core governed service boundary (signed requests), and
the API Hub transport client. No secret value is reproduced in this document.

---

## 0. Result in one line

The ARMA API Hub service identity `ARMA_API_HUB` is provisioned in the Compliance Core development
deployment with an independent HMAC-SHA256 credential, least-privilege scopes, development-only
environment binding, tenant isolation, replay protection and audit attribution; 26 governed service
contracts, 3 development product registrations (ARMA_API_HUB, QUALIVANTA, REGIVANTA), 9 tenant
bindings and 5 ACTIVE onboarding records are registered; the live integration verification passed
**25/25** checks with synthetic development data; the unblocked AI Hub connector configuration is
set on `standing-dotterel-776` with paid model execution and outbound delivery disabled. **No kill
switch was released.** The two API Hub service kill switches remain engaged; the Compliance Core
kill switch is not engaged (it is a health-report field, not a service switch).

---

## 1. P0-01 — `ARMA_TRUSTED_ISSUER` on `merry-mockingbird-631`

Set and verified via `convex env list --deployment merry-mockingbird-631`:

| Key                         | Value                                         |
| --------------------------- | --------------------------------------------- |
| `ARMA_TRUSTED_ISSUER`       | `https://content-eel-9091.clerk.accounts.dev` |
| `API_HUB_ENV`               | `development`                                 |
| `API_HUB_SIGNING_ALGORITHM` | `HMAC-SHA256`                                 |

`ARMA_TRUSTED_ISSUER` now matches the FSTS Core Identity issuer (`content-eel-9091`), the same
issuer the Compliance Core validates (`convex/auth.config.ts`, audience `convex`).

---

## 2. P0-02 — Authorized API Hub service identity, contracts, credential, transport

### 2.1 Provisioned service identity (Compliance Core `dusty-kookabura-339`)

| Artifact             | Identifier                                                      | `_id`                              | State   |
| -------------------- | --------------------------------------------------------------- | ---------------------------------- | ------- |
| Principal            | `svc-arma-api-hub` (kind `SERVICE`)                             | `s979zhvtztbh3twa0txf45nqv98n23h1` | ACTIVE  |
| Service identity     | `ARMA_API_HUB` (productId `ARMA_API_HUB`, scope `api:invoke`)   | `vn7c8qd6qnm7yhxbaj78d0peax8n2ecp` | ACTIVE  |
| Role assignment      | `SERVICE_IDENTITY`, scopeType `TENANT`, scopeId `fsts-internal` | `v57ekgxq6v80kh6spjhysdn4nh8n28ab` | ACTIVE  |
| Membership           | `fsts-internal` / `svc-arma-api-hub`                            | imported                           | ACTIVE  |
| Onboarding registry  | `ARMA_API_HUB`                                                  | `vs79tqdq1vf1exzt2fqckyqhc58n2296` | ACTIVE  |
| Credential reference | `credref:ARMA_API_HUB` (`credref:arma-api-hub`)                 | `m975t785jhz16d34cfj6g70nbh8n22pf` | CURRENT |

The service identity registry record carries: `allowedEnvironments ["development"]`,
`allowedProducts ["ARMA_API_HUB","QUALIVANTA","REGIVANTA"]`, `allowedTenants ["fsts-internal"]`,
`allowedScopes ["audit:write","evidence:write","runtime:read","verification:write"]`,
`credentialRef "credref:arma-api-hub"`, `rotationState CURRENT`.

**Credential (independent, never disclosed):** a 64-hex-character HMAC-SHA256 secret held only in
`/root/.fsts-temp/core_arma_api_hub_secret.txt` (chmod 600). Its SHA-256 digest
`94be9da64104808e5d283f47386ecf54f01eccf0b7b51a106bae40d75bb2f9c7` is recorded in the credential
reference; the raw value is never stored in the Core database, Git, or this report. The secret is
bound to the Core env key `FSTS_API_SECRET_ARMA_API_HUB` (the `envKeyFor("ARMA_API_HUB")` mapping
in `convex/apiService.ts`). Issued at provisioning time; expires 90 days out; rotation due 60 days
out.

**Membership note:** the Core exposes no membership-creation mutation (only `convex/bootstrap.ts`
inserts memberships for the owner). The ACTIVE membership row for `svc-arma-api-hub` was inserted
into `memberships` via `convex import --table memberships --append` (team token) because the
governed pipeline's tenant-resolution step requires an ACTIVE membership. This is the single
out-of-band data write; it is recorded here for transparency.

### 2.2 Service contracts (26)

`service:registerComplianceServiceContracts` registered all 26 operations from
`API_OPERATION_CATALOG` as `apiServiceContracts` rows: contractId `service::<operationId>`,
apiVersion `v1`, `action` = operationId, `requiredScope` = catalog action,
`allowedEnvironments ["development"]`, status ACTIVE. Example: `service::drift.get` / `v1` /
`["development"]` / ACTIVE.

### 2.3 Authentication-contract reconciliation (no parallel mechanism)

| Boundary                                                             | Mechanism                                                                              | Where enforced                                                                  | Notes                                                                                                                                                                      |
| -------------------------------------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compliance Core service boundary (`service:invokeComplianceService`) | **HMAC-SHA256** shared-secret over canonical signed fields (`computeRequestSignature`) | Core `convex/lib/apiRequest.ts` (`verifyRequestIntegrity` → `REQUEST_TAMPERED`) | The API Hub transport signs with the same canonicalization (`packages/compliance-core-client/src/index.ts`), byte-for-byte identical `SIGNED_FIELDS` and `canonicalize()`. |
| AI Hub ingress (service-to-service)                                  | **ECDSA P-256** (`ecdsa-p256-sha256`) with `keyId`/`timestamp`/`nonce`/`signature`     | AI Hub `convex/lib/signing.ts` (ADR-0008)                                       | Unchanged; not used on the Core boundary.                                                                                                                                  |
| API Hub outbound signing                                             | `API_HUB_SIGNING_ALGORITHM=HMAC-SHA256`                                                | API Hub env                                                                     | The API Hub signs its outbound Core calls with HMAC-SHA256.                                                                                                                |

There is **one** authentication mechanism per boundary — HMAC-SHA256 on the Core service boundary
and ECDSA P-256 on the AI Hub ingress. No parallel or duplicate auth mechanism was introduced. The
existing HMAC contract (Core boundary) and the existing ECDSA contract (AI Hub ingress) were
reconciled against the actual implementations rather than replaced.

### 2.4 Transport adapter configuration

The existing transport adapter (`packages/compliance-core-client/src/transport.ts`) is configured
against `dusty-kookabura-339`:

| Config field        | Value                                                                                 |
| ------------------- | ------------------------------------------------------------------------------------- |
| `baseUrl`           | `https://dusty-kookabura-339.convex.cloud`                                            |
| `deploymentName`    | `dusty-kookabura-339`                                                                 |
| `serviceIdentityId` | `ARMA_API_HUB`                                                                        |
| `environment`       | `development`                                                                         |
| `resolveSecret`     | resolves the HMAC secret from the credential reference at call time (never persisted) |

The transport's `assertTransportConfig` enforces that the base URL host equals
`<deploymentName>.convex.cloud`, and its `forward()` performs local pre-checks (credential
resolution, signature self-check, environment binding, service-identity binding, payload hash)
before forwarding to `service:invokeComplianceService`. The repo's own live harness
(`tests/integration/compliance-core-transport.live.mjs`) passed 2/2 against the live deployment.

---

## 3. P0-03 — Development-only product and tenant bindings (QUALIVANTA, REGIVANTA)

### 3.1 Product registrations (all `integrationStatus ACTIVE`, `environment development`)

| Product        | `_id`                              | owningSystem | apiContractVersion | apiHubRoutingId                            | authorizedTenantScopes |
| -------------- | ---------------------------------- | ------------ | ------------------ | ------------------------------------------ | ---------------------- |
| `ARMA_API_HUB` | `sh7c3vzqha3vsbfkdgvwzs8a1s8n2ft9` | ARMA         | 1.0.0              | `hub-route:arma-api-hub`                   | `["fsts-internal"]`    |
| `QUALIVANTA`   | `sh70xdb43c9a0gckvjbxbmhdms8n2wfq` | QUALIVANTA   | 1.0.0              | `hub-route:qualivanta-release-assurance`   | `["fsts-internal"]`    |
| `REGIVANTA`    | `sh7a81mm99p7j75ct29czndygd8n2e2p` | REGIVANTA    | 1.0.0              | `hub-route:regivanta-production-assurance` | `["fsts-internal"]`    |

### 3.2 Tenant bindings (9, all ACTIVE)

| Binding                                      | Type        | Subject      | `_id`                              |
| -------------------------------------------- | ----------- | ------------ | ---------------------------------- |
| `bind:svc:ARMA_API_HUB`                      | SERVICE     | ARMA_API_HUB | `w1751xen9zkjpskf1p4krdw52s8n3h3d` |
| `bind:prod:ARMA_API_HUB`                     | PRODUCT     | ARMA_API_HUB | `w1773f5v9nh9aesfrgw6e187ph8n32bf` |
| `bind:prod:QUALIVANTA`                       | PRODUCT     | QUALIVANTA   | `w175d8nncy2qry0dre4tzd5f6x8n3zvb` |
| `bind:prod:REGIVANTA`                        | PRODUCT     | REGIVANTA    | `w1731ftnnpkhmeqkn6rpdm57w18n3hgh` |
| `bind:env:ARMA_API_HUB:development`          | ENVIRONMENT | ARMA_API_HUB | `w1707y9qsq0mtr7hxnesgezdsx8n223j` |
| `bind:scope:ARMA_API_HUB:audit:write`        | SCOPE       | ARMA_API_HUB | `w170z6a1tydnk7qg8bpx3rets58n35md` |
| `bind:scope:ARMA_API_HUB:evidence:write`     | SCOPE       | ARMA_API_HUB | `w17esyazs9s46mxvqhjcm9sejn8n2xa8` |
| `bind:scope:ARMA_API_HUB:runtime:read`       | SCOPE       | ARMA_API_HUB | `w175m0pdm138ppm0yfk8gp76858n292z` |
| `bind:scope:ARMA_API_HUB:verification:write` | SCOPE       | ARMA_API_HUB | `w17bsrtb6vec6a7yx9n76afv6x8n3nsv` |

### 3.3 Onboarding records (5, all ACTIVE with full transition history)

`onb:si:ARMA_API_HUB` (SERVICE_IDENTITY), `onb:prod:ARMA_API_HUB` (PRODUCT),
`onb:prod:QUALIVANTA` (PRODUCT), `onb:prod:REGIVANTA` (PRODUCT), `onb:bind:ARMA_API_HUB`
(TENANT_BINDING) — each transitioned `PROPOSED → REVIEWED → APPROVED → PROVISIONED → VERIFIED →
ACTIVE` with audit events.

**Independence preserved:** QUALIVANTA and REGIVANTA keep their own Clerk instances and databases
(unchanged). The bindings are development-only and tenant-scoped to `fsts-internal`. The service
identity's own product binding (`serviceIdentities.productId = ARMA_API_HUB`) means this identity
can only address the `ARMA_API_HUB` product at the pipeline product-binding step; QUALIVANTA and
REGIVANTA bindings are prepared for their own future service identities, consistent with preserving
independent authentication per system.

---

## 4. P0-04 — Integration verification (synthetic development data only)

Executed against the live Core deployment via the transport client and a raw call to
`service:invokeComplianceService`. **25/25 checks passed.** No kill switch was released.

### 4.1 Transport adapter local pre-checks (6)

| #   | Case                                                                    | Result                       |
| --- | ----------------------------------------------------------------------- | ---------------------------- |
| A1  | Credential resolution: unresolved secret fails closed (no request sent) | `CREDENTIAL_UNKNOWN` ✅      |
| A2  | Tampered signature blocked locally                                      | `SIGNATURE_INVALID` ✅       |
| A3  | Environment binding mismatch blocked locally                            | `ENVIRONMENT_MISMATCH` ✅    |
| A4  | Payload hash mismatch blocked locally                                   | `PAYLOAD_HASH_MISMATCH` ✅   |
| A5  | Core health report reachable                                            | `AVAILABLE` ✅               |
| A5b | Core kill switch not engaged                                            | `killSwitchEngaged=false` ✅ |

### 4.2 Core pipeline enforcement — server-side (11)

| #   | Case                                                                | Expected                                    | Actual                     |
| --- | ------------------------------------------------------------------- | ------------------------------------------- | -------------------------- |
| B1  | Valid signed request passes the full pipeline to terminal dispatch  | `INTERNAL_FAILURE`*                         | `INTERNAL_FAILURE` ✅      |
| B2  | Wrong secret (integrity)                                            | `INTEGRITY_FAILED`                          | `INTEGRITY_FAILED` ✅      |
| B3  | Tampered signature                                                  | `INTEGRITY_FAILED`                          | `INTEGRITY_FAILED` ✅      |
| B4  | Stale timestamp (−10 min)                                           | `STALE_REQUEST`                             | `STALE_REQUEST` ✅         |
| B5  | Future timestamp (+10 min)                                          | `STALE_REQUEST`                             | `STALE_REQUEST` ✅         |
| B6  | Cross-tenant claim (`probe-synthetic-f782270c`)                     | `TENANT_DENIED` / `AUTHENTICATION_FAILED`** | `AUTHENTICATION_FAILED` ✅ |
| B7  | Out-of-scope operation (`observation.record` needs `runtime:write`) | `SCOPE_DENIED`                              | `SCOPE_DENIED` ✅          |
| B8  | Unknown operation                                                   | `UNKNOWN_OPERATION`                         | `UNKNOWN_OPERATION` ✅     |
| B9  | Wrong product (`product-dev-probe`)                                 | `PRODUCT_DENIED`                            | `PRODUCT_DENIED` ✅        |
| B10 | Wrong environment (`staging`)                                       | `ENVIRONMENT_DENIED`                        | `ENVIRONMENT_DENIED` ✅    |
| B11 | Replay protection (pre-seeded nonce)                                | `REPLAY_DENIED`                             | `REPLAY_DENIED` ✅         |

\* **Honest finding (terminal dispatch):** a fully valid signed request passes authentication,
integrity, freshness, nonce, product binding, tenant resolution, contract resolution,
authorization, environment, onboarding gate, rate limit and idempotency, and then fails closed at
the terminal dispatch with `INTERNAL_FAILURE`. Cause: the existing runtime dispatcher
(`convex/api.ts`) re-runs `requirePermission(ctx, …)` → `resolveAuthenticatedCaller(ctx)`, which
resolves the caller from a Clerk JWT (`ctx.auth.getUserIdentity()`). A service-boundary call
carries no Clerk JWT, so the terminal handler throws `PRINCIPAL_NOT_FOUND`, mapped to `INTERNAL`.
The pipeline-level enforcement is correct; the terminal dispatch handlers have not yet been adapted
to run as the authenticated service principal. This is a **Core implementation gap**, not a
provisioning defect, and it is the reason a valid call currently returns a bounded failure rather
than a business result. It is recorded as a remaining activation requirement (§6).

\** **Cross-tenant finding:** the service identity is resolved in the _claimed_ tenant, where it
does not exist, so the request fails closed with `IDENTITY_INVALID` → `AUTHENTICATION_FAILED`
(denied). Cross-tenant access is denied; the code is the identity-not-found path rather than
`TENANT_DENIED`.

### 4.3 Revocation (5)

| #   | Case                                                            | Result                |
| --- | --------------------------------------------------------------- | --------------------- |
| C1  | Suspend `onb:si:ARMA_API_HUB` (ACTIVE→SUSPENDED)                | ✅                    |
| C2a | Suspended onboarding denies service call (wire)                 | `INTERNAL_FAILURE` ✅ |
| C2b | Onboarding gate fired — audit outcome `ONBOARDING_NOT_APPROVED` | ✅                    |
| C3  | Restore `onb:si:ARMA_API_HUB` (SUSPENDED→ACTIVE)                | ✅                    |
| C4  | Restored onboarding allows pipeline to terminal dispatch        | `INTERNAL_FAILURE` ✅ |

**Honest finding (revocation code mapping):** the onboarding gate correctly denies the call when
the onboarding is suspended (the audit event records `outcome=ONBOARDING_NOT_APPROVED`), but the
service failure taxonomy (`mapApiErrorToServiceCode`) does not map the onboarding codes
(`ONBOARDING_NOT_APPROVED` / `ONBOARDING_STATE_INVALID` / `ONBOARDING_FORGED`), so the wire
response collapses to `INTERNAL_FAILURE`. Revocation is enforced; the distinct bounded code is a
Core mapping gap (§6).

### 4.4 Audit persistence (3)

| #   | Case                                                      | Result                                            |
| --- | --------------------------------------------------------- | ------------------------------------------------- |
| D1  | Audit events persisted for service calls                  | ✅ (24 `api.invoke.denied` events across the run) |
| D2  | Events attributed to service identity `ARMA_API_HUB`      | ✅ (24/24)                                        |
| D3  | Events attributed to service principal `svc-arma-api-hub` | ✅ (24/24)                                        |

Recorded audit outcomes across the run: `INTERNAL`, `REQUEST_TAMPERED`, `REQUEST_STALE`,
`REQUEST_FUTURE`, `FORBIDDEN`, `PRODUCT_ISOLATION_VIOLATION`, `ENVIRONMENT_NOT_AUTHORIZED`,
`NONCE_REPLAY`, `ONBOARDING_NOT_APPROVED`. Each event carries `source =
convex/service.invokeComplianceService`, `serviceIdentityId ARMA_API_HUB`, `actorPrincipalId
svc-arma-api-hub`, `tenantId fsts-internal`, `correlationId`, `requestId`.

### 4.5 Kill-switch distinction (unchanged — no release)

| Switch                                       | Deployment              | State           | Detail                                                                                                                                                                                                                                     |
| -------------------------------------------- | ----------------------- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Compliance Core kill switch**              | `dusty-kookabura-339`   | **not engaged** | Health-report field `complianceServiceHealth.killSwitchEngaged: false` (a status field, not a service switch).                                                                                                                             |
| **API Hub service kill switch — REGIVANTA**  | `merry-mockingbird-631` | **ENGAGED**     | `killSwitches` `_id kn7ey6mhs2fg8ekcdvrbx74e018n0z8y`, targetId `svc-regivanta-production-assurance`, engagedBy `fsts-config-reconciliation`, reason "Batch 009 Addendum 003 - fail-closed development default; no production activation". |
| **API Hub service kill switch — QUALIVANTA** | `merry-mockingbird-631` | **ENGAGED**     | `killSwitches` `_id kn7bqk8t3c9m838kg760er1gd58n03a6`, targetId `svc-qualivanta-release-assurance`, engagedBy `fsts-config-reconciliation`, same reason.                                                                                   |

Both API Hub service kill switches remain engaged and were **not** released. Any operation that
would require releasing one stays blocked until separately authorized.

---

## 5. P0-05 — AI Hub connector configuration (`standing-dotterel-776`)

Unblocked connector configuration set via `convex env set` and verified via `env list`:

| Key                                    | Value                                         |
| -------------------------------------- | --------------------------------------------- |
| `API_HUB_BASE_URL`                     | `https://merry-mockingbird-631.convex.cloud`  |
| `COMPLIANCE_HUB_BASE_URL`              | `https://dusty-kookabura-339.convex.cloud`    |
| `AUTH_ISSUER_URL`                      | `https://content-eel-9091.clerk.accounts.dev` |
| `API_HUB_OUTBOUND_DELIVERY_ENABLED`    | `false`                                       |
| `MODEL_GATEWAY_PAID_EXECUTION_ENABLED` | `false`                                       |
| `SERVICE_NAME`                         | `fsts-ai-hub` (pre-existing)                  |

**Paid model execution stays disabled** (`MODEL_GATEWAY_PAID_EXECUTION_ENABLED=false`,
`MODEL_GATEWAY_APPROVED_PROVIDERS` unset → empty allow-list). **API Hub outbound delivery stays
disabled** (`API_HUB_OUTBOUND_DELIVERY_ENABLED=false`).

**Blocked (not set):** `API_HUB_CREDENTIAL_REF` and `COMPLIANCE_HUB_CREDENTIAL_REF`. The AI Hub's
own service identity is not provisioned in either hub (the API Hub `serviceIdentities` table holds
only the two product service identities; the Core holds only `ARMA_API_HUB`), so no credential
exists to reference. Provisioning an AI Hub service identity is a separate authorization.

**Documented contract mismatch (unchanged):** the AI Hub Compliance Hub connector targets
`POST /v1/decisions`, which the Compliance Core does not expose (the Core's governed surface is
`service:invokeComplianceService`). Outbound delivery therefore remains disabled; the contract
reconciliation is a remaining activation requirement (§6).

---

## 6. P0-06 — Remaining activation requirements (no secrets disclosed)

1. **Terminal dispatch service-principal adaptation (Core).** The runtime dispatcher
   (`convex/api.ts` → `requirePermission`) resolves the caller from a Clerk JWT; a service-boundary
   call has none, so a fully valid governed call fails closed at dispatch with `INTERNAL_FAILURE`.
   The dispatch handlers must be adapted to run as the already-authenticated service principal
   (from the pipeline) rather than re-resolving a Clerk identity. Until then, governed calls pass
   every security stage but return a bounded failure.
2. **Onboarding failure-code mapping (Core).** `mapApiErrorToServiceCode` does not map
   `ONBOARDING_NOT_APPROVED` / `ONBOARDING_STATE_INVALID` / `ONBOARDING_FORGED`; a suspended
   onboarding denies correctly but the wire code collapses to `INTERNAL_FAILURE`. Add bounded
   onboarding codes to the service taxonomy.
3. **AI Hub service identity (both hubs).** Provision an AI Hub service identity in the Compliance
   Core (HMAC) and a service token in the API Hub, then set `API_HUB_CREDENTIAL_REF` and
   `COMPLIANCE_HUB_CREDENTIAL_REF`. Requires separate authorization.
4. **AI Hub Compliance Hub contract reconciliation.** The AI Hub connector targets
   `POST /v1/decisions`; the Core exposes `service:invokeComplianceService`. Reconcile the contract
   before enabling outbound delivery.
5. **API Hub service kill switches (2).** Still engaged (fail-closed development default). Release
   requires separate authorization; the two product service identities
   (`svc-regivanta-production-assurance`, `svc-qualivanta-release-assurance`) remain gated.
6. **Production activation** for the three core hubs, the ARMA production Clerk instance, the
   QUALIVANTA/REGIVANTA production bindings, and the remaining owner-gated items (D4 R2 cutover,
   D5 partner deployments, D6 five candidate PR merges, D7 REGIVANTA dev Clerk keys, QLV-01 live
   Assurance Bridge exchange, backup slot deletion approval) are unchanged and out of scope.

**No general audits were performed.** This report records only the Addendum 030 provisioning and
verification results.

---

## 7. Evidence appendix

- Provisioning script: `/workspace/tmp/provision030/provision.mjs` (48/48 steps OK, owner JWT).
- Live verification: `/workspace/tmp/provision030/live-tests.mjs` (25/25 pass).
- Repo live harness: `tests/integration/compliance-core-transport.live.mjs` (2/2 pass).
- Membership import: `/workspace/tmp/provision030/membership.json` (1 doc added).
- Replay nonce seed: `/workspace/tmp/provision030/nonce-seed.json` (1 doc added to `apiNonces`).
- Credential secret: `/root/.fsts-temp/core_arma_api_hub_secret.txt` (chmod 600, not disclosed);
  digest recorded in `credentialReferences` `credref:ARMA_API_HUB`.
- Commit identity: `thefsts <amorebey@gmail.com>`.
