# FSTS Configuration Matrix — All Five Systems

**Batch:** 002 — Final Scope Correction (configuration only)
**Owner:** Full Stack Tech & Solutions LLC
**Machine-readable source:** `config/integrations.json`
**Standard:** `docs/operations/SHARED-CONFIG-STANDARD.md`

This is the single configuration matrix for the five primary systems. It records,
for every configuration item, whether it was completed by the owner, verified by
Ninja AI, completed by Ninja AI, not applicable, blocked by access, missing
software functionality, or a genuine owner-only action.

## Legend

| Symbol | Meaning                                                                                             |
| ------ | --------------------------------------------------------------------------------------------------- |
| 👤     | Previously completed by owner (owner-reported; not independently verified from this lane)           |
| ✔️     | Verified by Ninja AI (evidence in this repository or a readable source)                             |
| 🆕     | Completed by Ninja AI in this batch                                                                 |
| ➖     | Not applicable to this system                                                                       |
| 🔒     | Blocked by access (repository or provider not readable from this lane)                              |
| ⚠️     | Missing software functionality (configuration cannot complete until a development chat delivers it) |
| 🙋     | Genuine owner-only action                                                                           |

## 1. Access and repository state

| Configuration item                    | qualivanta                                                   | regivanta | fsts-ai-hub          | arma-api-hub       | FSTS-COMPLIANCE-CORE |
| ------------------------------------- | ------------------------------------------------------------ | --------- | -------------------- | ------------------ | -------------------- |
| Repository readable from this lane    | 🔒 404                                                       | 🔒 404    | ✔️ 200               | ✔️ 200 (read-only) | 🔒 404               |
| Repository writable from this lane    | 🔒                                                           | 🔒        | ✔️                   | 🔒 403             | 🔒                   |
| GitHub App installation includes repo | ✔️ installation `115936259`, `repo_selection: all`, 36 repos | ✔️        | ✔️                   | ✔️                 | ✔️                   |
| `main` branch SHA recorded            | 🔒                                                           | 🔒        | ✔️ `ecec63b`         | ✔️ `7b07b89`       | 🔒                   |
| Open pull requests enumerated         | 🔒                                                           | 🔒        | ✔️ 15 draft + PR #30 | ✔️ 11 draft        | 🔒                   |

## 2. GitHub and GitHub Actions

| Configuration item                                 | qualivanta | regivanta | fsts-ai-hub                                                                               | arma-api-hub                      | FSTS-COMPLIANCE-CORE |
| -------------------------------------------------- | ---------- | --------- | ----------------------------------------------------------------------------------------- | --------------------------------- | -------------------- |
| CI workflow present                                | 🔒         | 🔒        | ✔️ `.github/workflows/ci.yml` (3 jobs)                                                    | ✔️                                | 🔒                   |
| CI least privilege (`permissions: contents: read`) | 🔒         | 🔒        | ✔️                                                                                        | 🔒                                | 🔒                   |
| Secret scan wired into CI                          | 🔒         | 🔒        | ✔️ `scripts/scan-secrets.mjs`                                                             | ✔️ `scripts/secret-scan.mjs`      | 🔒                   |
| Dependency audit in CI                             | 🔒         | 🔒        | ✔️ `pnpm audit --audit-level=high`                                                        | ✔️ `scripts/dependency-check.mjs` | 🔒                   |
| Config validation in CI                            | 🔒         | 🔒        | 🆕 `config:validate` in `pnpm verify`; explicit CI step pending `workflows` permission 🙋 | 🔒                                | 🔒                   |
| Actions secrets enumerable                         | 🔒         | 🔒        | 🔒 403                                                                                    | 🔒 403                            | 🔒                   |
| Actions variables enumerable                       | 🔒         | 🔒        | 🔒 403                                                                                    | 🔒 403                            | 🔒                   |
| `vars.CONVEX_DEPLOYMENT` set                       | 🔒         | 🔒        | 🙋                                                                                        | 🙋                                | 🔒                   |
| Branch protection on `main`                        | 🔒         | 🔒        | 🙋 documented unprotected                                                                 | 🙋 unverified                     | 🔒                   |
| CODEOWNERS present                                 | 🔒         | 🔒        | ✔️                                                                                        | 🔒                                | 🔒                   |
| Environments (dev/preview/prod)                    | 🔒         | 🔒        | ➖ none configured                                                                        | ✔️ placeholder READMEs only       | 🔒                   |

## 3. Vercel

| Configuration item                     | qualivanta                            | regivanta                             | fsts-ai-hub                       | arma-api-hub                      | FSTS-COMPLIANCE-CORE              |
| -------------------------------------- | ------------------------------------- | ------------------------------------- | --------------------------------- | --------------------------------- | --------------------------------- |
| Vercel project                         | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | ➖ headless service — no frontend | ➖ headless service — no frontend | ➖ headless service — no frontend |
| Ignored build script (`ignoreCommand`) | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | ➖                                | ➖                                | ➖                                |
| Vercel environment variables           | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | ➖                                | ➖                                | ➖                                |
| Domain configuration                   | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | ➖                                | ➖                                | ➖                                |
| Duplicate-deployment prevention        | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | ➖                                | ➖                                | ➖                                |
| Vercel API reachable from this lane    | 🔒 `403 missingToken:true`            | 🔒                                    | 🔒                                | 🔒                                | 🔒                                |

**Policy applied:** no Vercel project, no Clerk application, and no frontend
scaffold is added to the three headless services. The validator fails if a
`vercel.json` appears in a headless service.

## 4. Convex

| Configuration item                          | qualivanta | regivanta | fsts-ai-hub                                                   | arma-api-hub                                                                   | FSTS-COMPLIANCE-CORE |
| ------------------------------------------- | ---------- | --------- | ------------------------------------------------------------- | ------------------------------------------------------------------------------ | -------------------- |
| Convex project / deployment identifier      | 🔒         | 🔒        | 👤 declared in `.env.example`; 🔒 deployment name unconfirmed | ✔️ team `ARMA`, project `arma-api-hub`, dev deployment `merry-mockingbird-631` | 🔒                   |
| Declarative binding (`convex.json`)         | 🔒         | 🔒        | 🆕 `{"functions":"convex/"}`                                  | ✔️ present                                                                     | 🔒                   |
| Schema deployed                             | 🔒         | 🔒        | 🔒                                                            | ✔️ dev only, 37 tables / 166 indexes                                           | 🔒                   |
| Functions                                   | 🔒         | 🔒        | ✔️ `convex/health.ts`, `convex/http.ts`, `convex/schema.ts`   | ✔️ 121 functions                                                               | 🔒                   |
| `CONVEX_DEPLOY_KEY` supplied by environment | 🔒         | 🔒        | 🙋                                                            | 🙋                                                                             | 🔒                   |
| Production deployment                       | 🔒         | 🔒        | 🙋 not provisioned                                            | 🙋 not provisioned                                                             | 🔒                   |

## 5. Clerk

| Configuration item                | qualivanta                                        | regivanta                             | fsts-ai-hub                                   | arma-api-hub                | FSTS-COMPLIANCE-CORE |
| --------------------------------- | ------------------------------------------------- | ------------------------------------- | --------------------------------------------- | --------------------------- | -------------------- |
| Clerk application                 | 👤 reported complete (test auth), 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | ➖ no Clerk application in a headless service | ➖                          | ➖                   |
| Clerk configuration in repository | 🔒                                                | 🔒                                    | ✔️ none present (confirmed)                   | ✔️ none present (confirmed) | 🔒                   |

## 6. Sentry, UptimeRobot, Resend, Cloudflare

| Configuration item            | qualivanta                            | regivanta                             | fsts-ai-hub                       | arma-api-hub                     | FSTS-COMPLIANCE-CORE |
| ----------------------------- | ------------------------------------- | ------------------------------------- | --------------------------------- | -------------------------------- | -------------------- |
| Sentry project                | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | 🔒 no config in repo; 🙋          | 🔒 no config in repo; 🙋         | 🔒                   |
| UptimeRobot monitor           | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | 🔒 no config in repo; 🙋          | 🔒 no config in repo; 🙋         | 🔒                   |
| Resend sender domain          | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | 🔒 no config in repo; 🙋          | 🔒 referenced in PR #15 only; 🙋 | 🔒                   |
| Cloudflare zone / DNS         | 👤 reported complete, 🔒 unverifiable | 👤 reported complete, 🔒 unverifiable | 🔒 no config in repo; 🙋          | 🔒 no config in repo; 🙋         | 🔒                   |
| Monitoring endpoint available | 🔒                                    | 🔒                                    | ✔️ `GET /v1/health` (secret-free) | 🔒 no HTTP health route found    | 🔒                   |

## 7. Environment variables and identifiers

| Configuration item                                 | qualivanta | regivanta | fsts-ai-hub                                                              | arma-api-hub                                                                                                                                         | FSTS-COMPLIANCE-CORE |
| -------------------------------------------------- | ---------- | --------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| `.env.example` present, names only                 | 🔒         | 🔒        | ✔️                                                                       | ✔️                                                                                                                                                   | 🔒                   |
| `.env.example` secret-free                         | 🔒         | 🔒        | ✔️ validated                                                             | ⚠️ `API_HUB_SIGNING_SECRET` and `DATABASE_URL` carry local placeholder values that fail the strict rule; needs a documented exception or blanking 🙋 | 🔒                   |
| `COMMAND_CENTER_BASE_URL` declared                 | 🔒         | 🔒        | 🆕 added (was read by `packages/config` but missing from `.env.example`) | 🔒                                                                                                                                                   | 🔒                   |
| Service identity / issuer (`AUTH_ISSUER_URL`)      | 🔒         | 🔒        | ✔️ declared, blank (fail-closed)                                         | ✔️ `ARMA_TRUSTED_ISSUER` declared, blank (fail-closed)                                                                                               | 🔒                   |
| Audience / JWKS (`AUTH_AUDIENCE`, `AUTH_JWKS_URI`) | 🔒         | 🔒        | ✔️ declared                                                              | 🔒                                                                                                                                                   | 🔒                   |
| Tenant identifiers                                 | 🔒         | 🔒        | ✔️ modelled in contracts (`tenantId`), not an env value                  | ✔️ `authorizedTenantIds` on service record                                                                                                           | 🔒                   |
| Environment identifiers                            | 🔒         | 🔒        | ✔️ `NODE_ENV` enum; `environmentId` per request                          | ✔️ `API_HUB_ENV`; `environment` per registration                                                                                                     | 🔒                   |
| Deployment identifiers                             | 🔒         | 🔒        | ✔️ `CONVEX_DEPLOYMENT`                                                   | ✔️ `CONVEX_DEPLOYMENT`                                                                                                                               | 🔒                   |

## 8. Cross-system connections

| Connection                   | Configuration item                                                                                       | Status                                                                                |
| ---------------------------- | -------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| AI Hub → API Hub             | `POST /v1/operations`, contract `v1`, `API_HUB_BASE_URL`, `API_HUB_CREDENTIAL_REF`                       | ✔️ declared + connector implemented; ⚠️ live endpoint not supplied 🙋                 |
| AI Hub → Compliance Core     | `GET /v1/policies/applicable`, contract `v1`, `COMPLIANCE_HUB_BASE_URL`, `COMPLIANCE_HUB_CREDENTIAL_REF` | ✔️ declared + connector implemented; ⚠️ live endpoint not supplied 🙋                 |
| API Hub → Compliance Core    | `compliance-core-client`, pinned `c7ac04b2d40624bef1742f819a9f7eee43e3d12c`, `FINALIZED`                 | ✔️ verified in `arma-api-hub`                                                         |
| QUALIVANTA → AI Hub          | product adapter envelope, contract `v1`                                                                  | ⚠️ adapter is interface only; QUALIVANTA connector not implemented                    |
| QUALIVANTA → API Hub         | —                                                                                                        | 🔒 source unreadable; no registration descriptor in `arma-api-hub/contracts/products` |
| QUALIVANTA → Compliance Core | —                                                                                                        | 🔒 both endpoints unreadable                                                          |
| REGIVANTA → AI Hub           | product adapter envelope, contract `v1`                                                                  | ⚠️ adapter is interface only                                                          |
| REGIVANTA → API Hub          | cost export target `REGIVANTA` modelled in `arma-api-hub` contracts                                      | 🔒 source unreadable                                                                  |
| REGIVANTA → Compliance Core  | —                                                                                                        | 🔒 both endpoints unreadable                                                          |
| QUALIVANTA → REGIVANTA       | approved release identity handoff                                                                        | 🔒 both repositories unreadable                                                       |

## 9. Configuration validation

| Configuration item                    | qualivanta | regivanta | fsts-ai-hub                                        | arma-api-hub | FSTS-COMPLIANCE-CORE |
| ------------------------------------- | ---------- | --------- | -------------------------------------------------- | ------------ | -------------------- |
| Shared Configuration Standard present | 🔒         | 🔒        | 🆕                                                 | 🔒           | 🔒                   |
| Automated config validator present    | 🔒         | 🔒        | 🆕 `scripts/validate-config.mjs`                   | 🔒           | 🔒                   |
| Integration manifest present          | 🔒         | 🔒        | 🆕 `config/integrations.json`                      | 🔒           | 🔒                   |
| Manifest validated in CI              | 🔒         | 🔒        | 🆕 via `pnpm verify` (explicit CI step pending 🙋) | 🔒           | 🔒                   |

## 10. Summary counts

| Status                              | Count                                                                                |
| ----------------------------------- | ------------------------------------------------------------------------------------ |
| Completed by Ninja AI (🆕)          | 8 configuration artifacts                                                            |
| Verified by Ninja AI (✔️)           | 30+ items across `fsts-ai-hub` and `arma-api-hub`                                    |
| Blocked by access (🔒)              | all `qualivanta`, `regivanta`, `FSTS-COMPLIANCE-CORE` items; all provider dashboards |
| Missing software functionality (⚠️) | QUALIVANTA and REGIVANTA product adapters; live connector endpoints                  |
| Genuine owner-only actions (🙋)     | 8 (see §11)                                                                          |

## 11. Genuine owner-only actions

1. Select `qualivanta`, `regivanta`, and `FSTS-COMPLIANCE-CORE` for chat sessions
   (or widen this lane's repository selection) so their configuration can be
   read and reconciled.
2. Provide a Vercel API token to the Ninja integration, or use
   `web-browser-takeover` to sign in to Vercel, or export project metadata
   (names only).
3. Enable `main` branch protection on `fsts-ai-hub` and `arma-api-hub`.
4. Confirm the production deployment provider for `arma-api-hub` and
   `fsts-ai-hub`.
5. Confirm the human IdP and set `ARMA_TRUSTED_ISSUER`.
6. Confirm the `fsts-ai-hub` Convex deployment and set the
   `CONVEX_DEPLOYMENT` Actions variable.
7. Export (names only) the current Clerk, Sentry, UptimeRobot, Resend, and
   Cloudflare state, or grant read access.
8. Apply the three-line `Config validation` step to
   `.github/workflows/ci.yml` (diff in `docs/operations/CONFIG-VALIDATION.md`),
   because the session token lacks the `workflows` permission.
