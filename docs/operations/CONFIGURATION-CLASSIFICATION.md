# FSTS Configuration Classification Inventory

**Batch 008 Addendum 003 — Shared Configuration Standard and Independent System Isolation**

The owner's confirmed architecture: **Centralized services. Standardized configuration. Independent system security and data boundaries.**

Every applicable configuration item is classified into one of seven categories. The five priority systems — FSTS Compliance Core, FSTS AI Hub, FSTS API Hub, QUALIVANTA and REGIVANTA — are classified first and in full. The classification is also recorded machine-readably in `config/integrations.json` under `configurationClassification`.

## Categories

| Code  | Category                              | Meaning                                                                                           |
| ----- | ------------------------------------- | ------------------------------------------------------------------------------------------------- |
| **S** | Shared configuration standard         | Defined once in the shared standard and consumed by every system.                                 |
| **C** | Centralized service configuration     | Configuration of a centralized service (Compliance Core, AI Hub, API Hub) or a connection to one. |
| **I** | Independent system configuration      | Owned by one independent system or product; never shared.                                         |
| **E** | Independent environment configuration | Environment-specific binding (dev / preview / production) for one system.                         |
| **K** | Customer-specific configuration       | Customer- or tenant-specific configuration.                                                       |
| **N** | Not applicable                        | Not applicable to this system, or explicitly deferred (Resend).                                   |
| **B** | Blocked                               | Blocked by missing software, missing permission, or an owner decision.                            |

## Architecture rules applied

The three centralized hubs share a common configuration standard and authorized cross-system integration model, but each retains its own Convex project and database, deployment credentials, service identity, authorization scopes, environment bindings and operational configuration. No database is consolidated and no unrestricted credential is copied between systems. Systems reference credentials; they do not embed them.

Independent commercial products (QUALIVANTA, REGIVANTA, ARMA System 360, ARMA Cannabis System, OPERON CRM, PATCHES) keep independent product configuration: their own databases, authentication, customer and tenant isolation, deployment environments, domains, credential references, billing configuration, data retention policies and monitoring identification.

Independent internal systems (TAYA, SERVEXA, FSTS Corporate Website) keep their own configuration while consuming authorized centralized services. OPERON CRM may integrate with these systems without unrestricted cross-system database access.

## 1. FSTS Compliance Core — priority 1

Convex project `3046274`, dev deployment `dusty-kookabura-339`, no production deployment.

| Configuration item                                                                                                            | Class | Status         | Note                                                                                                                                           |
| ----------------------------------------------------------------------------------------------------------------------------- | ----- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Convex project + database (`3046274` / `dusty-kookabura-339`)                                                                 | **I** | verified       | Own Convex project and database; authoritative Compliance Core database; not shared.                                                           |
| Contract versions (`API_CONTRACT_VERSION` 1.0.0, `DELIVERY_API_HUB_CONTRACT_VERSION` 1.0.0, `SERVICE_CONTRACT_VERSION` 1.0.0) | **S** | verified       | Declared as constants in `convex/lib`; consumed through the shared contract standard.                                                          |
| Service handoff identity (`FSTS-COMPLIANCE-CORE-LIVE-SERVICE` v1.0.0)                                                         | **S** | verified       | Shared service-identity contract for cross-system handoff.                                                                                     |
| `FSTS_API_REFERENCE_SECRET`                                                                                                   | **I** | prepared       | Reference-consumer key resolved from the deployment environment; never persisted in Convex; fails closed with `CREDENTIAL_INVALID` when unset. |
| `FSTS_API_SECRET_<SERVICE_IDENTITY_ID>`                                                                                       | **I** | prepared       | Per-identity key looked up before the shared reference key; enables per-consumer isolation.                                                    |
| Service health / readiness / describe queries (`service.complianceServiceHealth`, etc.)                                       | **C** | verified       | Centralized compliance capability surface consumed by other systems.                                                                           |
| Authorization / identity provider                                                                                             | **B** | blocked        | No human identity provider approved for Phase 0 (ADR-0005); authorization fails closed.                                                        |
| Production Convex deployment                                                                                                  | **B** | blocked        | No production deployment; 33 Convex modules never pushed (0 functions on dev); requires approved backend candidate deployment.                 |
| Sentry / UptimeRobot monitoring                                                                                               | **N** | not-applicable | No production deployment yet; the QUALIVANTA/REGIVANTA pattern is reusable once production exists.                                             |
| Resend email                                                                                                                  | **N** | deferred       | Resend remains deferred to the owner and master PM.                                                                                            |

## 2. FSTS AI Hub — priority 2

Convex project `3045957`, dev deployment `standing-dotterel-776`, no production deployment.

| Configuration item                                                           | Class | Status   | Note                                                                                                                                                                  |
| ---------------------------------------------------------------------------- | ----- | -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Convex project + database (`3045957` / `standing-dotterel-776`)              | **I** | verified | Own Convex project and database; 2 functions (`health.js:status`, `GET /v1/health`); not shared.                                                                      |
| `CONVEX_URL` / `CONVEX_SITE_URL` / `CONVEX_DEPLOYMENT` / `CONVEX_DEPLOY_KEY` | **E** | verified | Independent environment bindings for the AI Hub backend.                                                                                                              |
| `AUTH_ISSUER_URL` / `AUTH_AUDIENCE` / `AUTH_JWKS_URI`                        | **B** | blocked  | Service-to-service identity; no identity provider approved for Phase 0.                                                                                               |
| `API_HUB_BASE_URL` / `API_HUB_CREDENTIAL_REF`                                | **C** | blocked  | Centralized connector to the API Hub. Connector code and tests exist; live binding blocked because the API Hub has no production endpoint. Do not invent an endpoint. |
| `COMPLIANCE_HUB_BASE_URL` / `COMPLIANCE_HUB_CREDENTIAL_REF`                  | **C** | blocked  | Centralized connector to the Compliance Core; blocked on the Compliance Core production deployment.                                                                   |
| `MODEL_GATEWAY_APPROVED_PROVIDERS` / `MODEL_GATEWAY_DEFAULT_CREDENTIAL_REF`  | **C** | blocked  | Model gateway: provider keys are owned by the API Hub and referenced here, never stored; blocked on API Hub production.                                               |
| `COMMAND_CENTER_BASE_URL`                                                    | **I** | prepared | Optional operator surface base URL; not a secret; independent system configuration.                                                                                   |
| `OTEL_EXPORTER_OTLP_ENDPOINT` / `OTEL_SERVICE_NAME`                          | **E** | prepared | Telemetry endpoint and service name for monitoring identification.                                                                                                    |
| Production Convex deployment                                                 | **B** | blocked  | No production deployment; requires approved backend candidate deployment.                                                                                             |
| Resend email                                                                 | **N** | deferred | Resend remains deferred to the owner and master PM.                                                                                                                   |

## 3. FSTS API Hub — priority 3

Convex project `3046278`, dev deployment `merry-mockingbird-631`, no production deployment.

| Configuration item                                                                | Class | Status         | Note                                                                                                                                                                         |
| --------------------------------------------------------------------------------- | ----- | -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Convex project + database (`3046278` / `merry-mockingbird-631`)                   | **I** | verified       | Own Convex project and database; 121 functions, all internal; control plane only; not shared.                                                                                |
| `DATA_GOV_API_KEY` / `NVD_API_KEY` / `OPENSTATES_API_KEY`                         | **I** | verified       | Provider credentials owned by the API Hub; other systems reference them through credential references, never copy them.                                                      |
| `ARMA_TRUSTED_ISSUER`                                                             | **B** | blocked        | Trusted issuer for server-derived authorization; unset means fail closed; ADR-0005 forbids a placeholder issuer; owner must approve the identity provider and issuer string. |
| `API_HUB_ENV`                                                                     | **E** | verified       | Environment identifier (development / production); independent environment binding.                                                                                          |
| `API_HUB_SIGNING_KEY_ID` / `API_HUB_SIGNING_ALGORITHM` / `API_HUB_SIGNING_SECRET` | **I** | prepared       | HMAC-SHA256 signing material; provisioned through the secrets manager, never committed.                                                                                      |
| `API_HUB_OUTBOUND_DELIVERY_DISABLED` / `API_HUB_CONNECTOR_DELIVERY_DISABLED`      | **E** | verified       | Fail-closed kill switches; default `true`; independent environment configuration.                                                                                            |
| Production Convex deployment                                                      | **B** | blocked        | No production deployment; requires approved backend candidate deployment.                                                                                                    |
| Sentry / UptimeRobot monitoring                                                   | **N** | not-applicable | No production deployment yet; pattern reusable from QUALIVANTA/REGIVANTA once production exists.                                                                             |
| Resend email                                                                      | **N** | deferred       | Resend remains deferred to the owner and master PM.                                                                                                                          |

## 4. QUALIVANTA — priority 4 (reference implementation)

Convex project `2890657`, dev `optimistic-caiman-593`, prod `helpful-woodpecker-132`.

| Configuration item                                                                     | Class | Status         | Note                                                                                                                                                                                   |
| -------------------------------------------------------------------------------------- | ----- | -------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Convex project + database (`2890657`)                                                  | **I** | verified       | Independent product database; **107 functions on dev** (`optimistic-caiman-593`, 17 modules), 0 on prod. Corrected in Batch 009.                                                       |
| Clerk (`CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`)                        | **I** | verified       | Independent product authentication; reference implementation for the Clerk pattern.                                                                                                    |
| Cloudflare R2 (`fsts-qualivanta-production`)                                           | **I** | verified       | Independent product storage bucket on the shared company Cloudflare account; reference implementation for the R2 pattern.                                                              |
| Sentry (`SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN`) | **I** | verified       | Independent product monitoring identification; reference implementation for the Sentry pattern.                                                                                        |
| UptimeRobot (`QUALIVANTA_UPTIMEROBOT_API_KEY`, `QUALIVANTA_UPTIMEROBOT_MONITOR_IDS`)   | **I** | verified       | Independent product uptime monitors; reference implementation for the UptimeRobot pattern.                                                                                             |
| GitHub App (`GITHUB_APP_ID`, `GITHUB_APP_INSTALLATION_ID`, `GITHUB_APP_PRIVATE_KEY`)   | **I** | verified       | Independent product GitHub integration.                                                                                                                                                |
| `QUALIVANTA_ENV` / `QUALIVANTA_REQUIRE_AUTH` / `QUALIVANTA_NOTIFICATION_*`             | **E** | verified       | Independent environment and operational configuration.                                                                                                                                 |
| Billing (Stripe)                                                                       | **N** | not-applicable | QUALIVANTA has no billing configuration; REGIVANTA is the billing reference.                                                                                                           |
| Resend (`RESEND_API_KEY`, `QUALIVANTA_NOTIFICATION_FROM`)                              | **N** | deferred       | Resend remains deferred to the owner and master PM.                                                                                                                                    |
| Production backend functions                                                           | **B** | blocked        | Dev has 107 functions; prod (`helpful-woodpecker-132`) has 0. The source is also absent from the repository, so the dev backend cannot be redeployed. Software gap, not configuration. |

## 5. REGIVANTA — priority 5 (reference implementation)

Convex project `2873550`, dev `vivid-pony-158`, prod `perfect-ferret-465`.

| Configuration item                                                                                                                                                            | Class | Status   | Note                                                                                                |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----- | -------- | --------------------------------------------------------------------------------------------------- |
| Convex project + database (`2873550`)                                                                                                                                         | **I** | verified | Independent product database; 0 functions on both deployments (27 modules, no `convex` dependency). |
| Clerk (`CLERK_SECRET_KEY`, `CLERK_WEBHOOK_SECRET`, `NEXT_PUBLIC_CLERK_*`)                                                                                                     | **I** | verified | Independent product authentication with webhook verification.                                       |
| Cloudflare R2 (`fsts-regivanta-production`)                                                                                                                                   | **I** | verified | Independent product storage bucket on the shared company Cloudflare account.                        |
| Sentry (`SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN`)                                                                                        | **I** | verified | Independent product monitoring identification.                                                      |
| UptimeRobot (`UPTIMEROBOT_API_KEY`)                                                                                                                                           | **I** | verified | Independent product uptime monitors.                                                                |
| Stripe billing (`STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`, `STRIPE_PRICE_ID_PREMIUM`, `STRIPE_PRICE_ID_VIP`, `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`, `PLATFORM_FEE_PERCENT`) | **I** | verified | Independent product billing configuration; reference implementation for the billing pattern.        |
| LiveKit (`LIVEKIT_API_KEY`, `LIVEKIT_API_SECRET`, `NEXT_PUBLIC_LIVEKIT_URL`, `LIVE_VIDEO_ENABLED`)                                                                            | **I** | verified | Independent product live-video configuration.                                                       |
| `CONVEX_DEPLOY_KEY` / `NEXT_PUBLIC_CONVEX_URL`                                                                                                                                | **E** | verified | Independent environment bindings.                                                                   |
| Resend (`RESEND_API_KEY`, `EMAIL_FROM`, `FSTS_ALERT_*_EMAIL`, `REGIVANTA_DEMO_*_EMAIL`)                                                                                       | **N** | deferred | Resend remains deferred to the owner and master PM.                                                 |
| Production backend functions                                                                                                                                                  | **B** | blocked  | Both deployments have 0 functions; the backend is missing software, not configuration.              |

## Reusable provider patterns from QUALIVANTA and REGIVANTA

QUALIVANTA and REGIVANTA are the reference implementations. The pattern is: **same provider account and naming convention, independent values per system.** No value is copied between systems.

| Provider       | Pattern established by | Reuse for the hubs                                                                                            |
| -------------- | ---------------------- | ------------------------------------------------------------------------------------------------------------- |
| Clerk          | QUALIVANTA, REGIVANTA  | Per-system Clerk application once an identity provider is approved. Independent keys per system.              |
| Sentry         | QUALIVANTA, REGIVANTA  | `SENTRY_ORG`, `SENTRY_PROJECT`, `SENTRY_AUTH_TOKEN`, `NEXT_PUBLIC_SENTRY_DSN` — same org, per-system project. |
| UptimeRobot    | QUALIVANTA, REGIVANTA  | API key plus per-system monitor ids.                                                                          |
| Cloudflare R2  | QUALIVANTA, REGIVANTA  | Shared company account, per-system bucket (`fsts-<system>-production`).                                       |
| Stripe billing | REGIVANTA              | Per-product Stripe configuration where the product bills.                                                     |
| Resend         | QUALIVANTA, REGIVANTA  | Deferred to the owner and master PM.                                                                          |

## Summary counts (five priority systems)

Corrected in Batch 009. An earlier hand-written summary summed to 59; the
authoritative count is **49** items, matching the per-system tables above
(10 + 10 + 9 + 10 + 10) and `configurationClassification.items` in the manifest.
The 59 figure double-counted and has been regenerated from the manifest.

| Class                                     | Count  |
| ----------------------------------------- | ------ |
| S — Shared configuration standard         | 2      |
| C — Centralized service configuration     | 4      |
| I — Independent system configuration      | 21     |
| E — Independent environment configuration | 6      |
| K — Customer-specific configuration       | 0      |
| N — Not applicable / deferred             | 8      |
| B — Blocked                               | 8      |
| **Total**                                 | **49** |

### Four-state separation

Every item now carries four independent states — configured, deployed,
authenticated, operational — recorded in the manifest under each item's
`states` object. Across the 49 items: **configured 25, deployed 22,
authenticated 3, operational 8**. Configuration is broadly present and deployed,
but authenticated and operational states are sparse: no cross-system credential
has been verified, so every hub-to-hub connection remains unauthenticated by
design (fail-closed).

## Production deployment preparation (the three core hubs)

Prepared, not activated. Each hub gets its own production Convex deployment, its own deploy key and its own environment; no database or credential is shared. Full detail is recorded in `config/integrations.json` under `hubProductionPreparation`.

**FSTS Compliance Core** — push the 33 Convex modules to a production deployment, set `FSTS_API_REFERENCE_SECRET` (credential reference) and any per-identity `FSTS_API_SECRET_<ID>` keys, confirm the three contract versions, then wire monitoring using the QUALIVANTA/REGIVANTA pattern. Blocked by owner approval and missing software (never pushed).

**FSTS AI Hub** — create the production deployment with `CONVEX_URL` / `CONVEX_SITE_URL` / `CONVEX_DEPLOYMENT` / `CONVEX_DEPLOY_KEY`; set `API_HUB_BASE_URL` and `COMPLIANCE_HUB_BASE_URL` only once those production endpoints exist (do not invent); set `MODEL_GATEWAY_*` referencing API Hub-owned provider keys; set `OTEL_*` for monitoring. Blocked by owner approval and the API Hub / Compliance Core production endpoints.

**FSTS API Hub** — create the production deployment with `API_HUB_ENV=production`, set `ARMA_TRUSTED_ISSUER` once the identity provider is approved, provision the signing material through the secrets manager, carry the three provider credentials to production (the API Hub owns them), and keep the kill switches default `true` until activation is approved. Blocked by owner approval and the identity provider decision.

## Genuine owner-only actions

1. Approve the three core hubs' production backend candidate deployments.
2. Decide the identity provider and the exact `ARMA_TRUSTED_ISSUER` value for the FSTS API Hub.
3. Approve the `VITE_CONVEX_URL` correction on `arma-sentinel` and `arma-command-center`.
4. Approve removal of non-applicable variables from the duplicated 30-variable environment set.
5. Revoke the three exposed credentials in `thefsts/Be-Secure-Services-/.replit`.
6. Re-authenticate Cloudflare, Clerk, Sentry, UptimeRobot and Resend (sessions dead or absent).
7. Resend remains deferred to the owner and master PM.
