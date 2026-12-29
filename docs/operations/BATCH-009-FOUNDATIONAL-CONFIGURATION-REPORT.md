# Batch 009 — Five Foundational Systems Configuration Completion

Scope: FSTS Compliance Core, FSTS API Hub, FSTS AI Hub, QUALIVANTA, REGIVANTA.
Configuration only. No feature development, no additional spending, no destructive change and no unauthorized production activation.
Batch 008's 22-project Convex inventory and duplicate-database cleanup are accepted as complete and were not restarted.

Machine-readable source of truth for every statement below: `config/integrations.json` → `batch009`.

## 1. Reconciliation of configuration evidence

### 1.1 QUALIVANTA deployment function count

The matrix said 0; the manifest said 107. The manifest was correct.

| Deployment                            | Project | Functions                 | Verdict           |
| ------------------------------------- | ------- | ------------------------- | ----------------- |
| `optimistic-caiman-593` (dev)         | 2890657 | **107** across 17 modules | live, operational |
| `helpful-woodpecker-132` (prod)       | 2890657 | 0                         | empty             |
| `vivid-pony-158` (REGIVANTA dev)      | 2873550 | 0                         | empty             |
| `perfect-ferret-465` (REGIVANTA prod) | 2873550 | 0                         | empty             |

The 107 dev functions split 66 Query / 40 Mutation / 1 Action: `evidence.js` 13, `releaseAssurance.js` 12, `compliance.js` 11, `projects.js` 8, `defects.js` 7, `webhooks.js` 7, `testRuns.js` 6, `productionVerifications.js` 5, `reports.js` 5, `testResults.js` 5, `users.js` 5, `audit.js` 4, `deploymentSnapshots.js` 4, `environments.js` 4, `integrationHealth.js` 4, `repositorySnapshots.js` 4, `references.js` 3.

New finding while reconciling: **the QUALIVANTA repository contains no `convex/` directory on any inspected branch.** The 107 deployed functions therefore have no source in the repository and the dev backend cannot be redeployed. This is a software gap (`MISS-009-04`), not a configuration gap.

REGIVANTA is the mirror image: `convex/` holds 27 modules but the package has no `convex` dependency and no `convex.json`, so the directory is orphaned and both deployments are empty (`MISS-009-03`).

### 1.2 The 49-versus-59 classification discrepancy

The per-system tables in `CONFIGURATION-CLASSIFICATION.md` total 49 items (10 + 10 + 9 + 10 + 10) and match the manifest item for item. The hand-written summary table above them summed to 59 because several items were counted twice. The summary has been regenerated from the tables: **S 2, C 4, I 21, E 6, K 0, N 8, B 8 — total 49.**

### 1.3 Four-state separation

Every one of the 49 items now carries an explicit `states` object instead of a single status. Across the 49 items:

| State         | Count | Meaning                                                         |
| ------------- | ----- | --------------------------------------------------------------- |
| configured    | 25    | the configuration exists in a manifest, repo or provider record |
| deployed      | 22    | a deployment exists and answers                                 |
| authenticated | 3     | a credential actually authenticates                             |
| operational   | 8     | the end-to-end path works today                                 |

Configured is not deployed, deployed is not authenticated, and authenticated is not operational. The eight operational items are the five Convex project/database bindings (each deployment answers `/version`), the AI Hub Convex connection variables, `API_HUB_ENV`, and the two API Hub kill switches — which are operational precisely because they are set to `true`. Operational for a Convex binding means the deployment answers and the binding resolves; it does not mean functions are loaded. Compliance Core and REGIVANTA answer but hold 0 functions, which is why they are operational as bindings and not operational as services.

### 1.4 Credential ownership from source contracts

Verified from the contracts themselves, not from inference:

- **Compliance Core** owns the verifier side: `convex/apiService.ts` resolves `FSTS_API_SECRET_<SERVICE_IDENTITY_ID>` then `FSTS_API_REFERENCE_SECRET`, returns `null` when neither is set, and fails closed with `CREDENTIAL_INVALID`. Raw signing secrets are never stored in Convex.
- **API Hub** owns `credentialVersions` (keyId, algorithm, state; lifecycle via internal mutations only), the `API_HUB_SIGNING_*` material and the provider keys `DATA_GOV_API_KEY`, `NVD_API_KEY`, `OPENSTATES_API_KEY`.
- **AI Hub** owns only references: `API_HUB_CREDENTIAL_REF`, `COMPLIANCE_HUB_CREDENTIAL_REF`, `MODEL_GATEWAY_DEFAULT_CREDENTIAL_REF`.
- **QUALIVANTA** and **REGIVANTA** each own their own Clerk, R2, Sentry, Stripe, LiveKit and Resend material inside their own Vercel projects.

Conclusion: **no credential is shared between the three hubs, and none is shared with either commercial product.**

### 1.5 Do the blocked items genuinely require owner action?

All seven do. None is a disguised software gap. Each is a policy decision, a production-affecting write, an irreversible deletion, an out-of-scope repository, or an interactive provider session. The verdict and reason are recorded per blocker in `batch009.ownerBlockers[*].genuineOwnerAction`.

## 2. Centralized hub configuration

All three Convex projects are preserved: Compliance Core 3046274, API Hub 3046278, AI Hub 3045957. Nothing was renamed, deleted or re-pointed.

### 2.1 Authentication architecture, read from the repositories

- **API Hub** — Convex `ctx.auth.getUserIdentity()` checked against `ARMA_TRUSTED_ISSUER` (`convex/lib/authz.ts`), then a durable `principalAuthorizations` row in state `ACTIVE`. ADR-0005 records that no human identity provider is approved for Phase 0, all control-plane functions are internal, and a placeholder issuer would be a fake authentication provider. `trustedIssuer()` returns `null` when unset, so every authorization check fails closed. SERVICE principals can never hold global scope.
- **AI Hub** — service-identity HMAC request signing: `keyId` (8–128), `timestamp`, `nonce` (16–128), `signature` (`/^[a-f0-9]{64}$/i`) over a canonical `method\npathname\ntimestamp\nnonce\nbodyDigest` string (`packages/contracts/src/service-auth.ts`). The contract states explicitly that no human identity provider is involved. `AUTH_ISSUER_URL`, `AUTH_AUDIENCE` and `AUTH_JWKS_URI` are declared optional in `packages/config` and consumed by no code — they must not be set to a placeholder.
- **Compliance Core** — the verifier side of the same service-identity scheme, resolving a credential reference and failing closed.

Clerk is **not** an approved hub identity provider. It is QUALIVANTA's and REGIVANTA's own product authentication.

### 2.2 Development connections verified

| Connection                                         | State                    | Evidence                                                  |
| -------------------------------------------------- | ------------------------ | --------------------------------------------------------- |
| AI Hub dev → Convex `standing-dotterel-776`        | operational              | 2 functions; `GET /v1/health` 200; `/version` 200         |
| API Hub dev → Convex `merry-mockingbird-631`       | operational              | 121 functions; `/version` 200; kill switches default true |
| Compliance Core dev → Convex `dusty-kookabura-339` | deployed-not-operational | `/version` 200 but 0 functions; 33 modules never pushed   |
| QUALIVANTA dev → Convex `optimistic-caiman-593`    | operational              | 107 functions across 17 modules                           |
| REGIVANTA dev → Convex `vivid-pony-158`            | deployed-not-operational | `/version` 200 but 0 functions                            |

Not validated, deliberately: any hub-to-hub connection (no base URL, no credential reference, no registered service identity — validating one would mean inventing an endpoint or credential) and any provider call (no provider session, and no credential value may be read).

### 2.3 Production readiness — prepared, not activated

Each hub has a `ready` / `notReady` / `failClosed` list in `batch009.productionReadiness.perHub`. No production deployment was created. Kill switches `API_HUB_OUTBOUND_DELIVERY_DISABLED` and `API_HUB_CONNECTOR_DELIVERY_DISABLED` remain `true`. No placeholder issuer was set. `ARMA_TRUSTED_ISSUER` stays unset.

## 3. QUALIVANTA and REGIVANTA

Vercel bindings were re-verified live: `qualivanta-system` (27 env vars, `apps/platform`), `qualivanta-site` (0 env vars, `apps/website`), `qualivanta-system-staging` (7 env vars, branch `integration/final-system-convergence`), `regivanta-system` (38 env vars), `regivanta-website` (13 env vars). Clerk, Convex, Cloudflare R2, Sentry, UptimeRobot and GitHub App bindings are recorded from the Batch 008 inventory; they could not be re-verified this batch because no provider session exists (`OWN-009-007`).

Environment isolation: QUALIVANTA's marketing site holds **zero** environment variables, so it cannot reach Convex, Clerk, R2 or the GitHub App. REGIVANTA's marketing project still holds 13; that asymmetry is recorded, not corrected, because changing a production project is owner-approval territory. QUALIVANTA and REGIVANTA share no Convex project, no R2 bucket, no Clerk application and no environment-variable namespace.

Prepared hub connections and Phase 1B cross-system assurance configuration are recorded in `batch009.hubConnectionReadiness` and `batch009.phase1bAssurance`. Both are `prepared-not-activated`: every target endpoint is a to-be-created production deployment, so no connection could be completed without inventing an endpoint. Phase 2 dependencies are recorded without implementing any Phase 2 feature.

## 4. Missing software dependencies

| ID          | System               | Gap                                                                                                         |
| ----------- | -------------------- | ----------------------------------------------------------------------------------------------------------- |
| MISS-009-01 | FSTS Compliance Core | 33 Convex modules exist in source but were never pushed; dev has 0 functions                                |
| MISS-009-02 | FSTS AI Hub          | No deployed HTTP route implements the service-auth contract; `convex/http.ts` exposes only `GET /v1/health` |
| MISS-009-03 | REGIVANTA            | `convex/` has 27 modules but no `convex` dependency and no `convex.json`; both deployments empty            |
| MISS-009-04 | QUALIVANTA           | 107 functions live on dev but no `convex/` source exists in the repository on any inspected branch          |
| MISS-009-05 | All three hubs       | No production deployment exists for any of them                                                             |

## 5. Genuine owner-only actions

| ID         | Provider                                       | Item                                                                                                        | Approval required                                                   |
| ---------- | ---------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| OWN-009-01 | Convex (deployment auth)                       | `ARMA_TRUSTED_ISSUER` on API Hub                                                                            | Choose the identity provider and supply the exact issuer string     |
| OWN-009-02 | Vercel                                         | `VITE_CONVEX_URL` on `arma-sentinel` and `arma-command-center` → `https://wry-starling-882.convex.cloud`    | Approve the production-affecting value change                       |
| OWN-009-03 | Vercel                                         | Duplicated 30-variable environment set on `arma-system-360-website`, `patches-website`, `safeplay-platform` | Approve removal of non-applicable variables                         |
| OWN-009-04 | Convex                                         | Production deployments for Compliance Core, AI Hub and API Hub                                              | Approve creation of the three production deployments                |
| OWN-009-05 | Vercel                                         | Retirement of the six legacy projects                                                                       | Approve retirement (evidence in `BATCH-008-RETIREMENT-EVIDENCE.md`) |
| OWN-009-06 | GitHub (Be Secure Services)                    | Revoke the three credentials exposed in `thefsts/Be-Secure-Services-/.replit`                               | Revoke and rotate                                                   |
| OWN-009-07 | Cloudflare, Clerk, Sentry, UptimeRobot, Resend | Provider sessions for authenticated-state verification                                                      | Re-authenticate the provider sessions                               |

Full detail — provider, exact configuration item, supported authentication mechanism, login link, device-authorization code, approval required, cost impact, production impact and what Ninja Work can continue while waiting — is in `batch009.ownerBlockers`. Resend remains deferred to the owner and the master PM.

## 6. PR convergence

- **PR #30** (`infra/shared-config-standard-and-validation` → `main`, draft, 13 files, +4141/−1): confidential-metadata scan clean; correct merge target. The `verify` job had failed on a Prettier format check for `docs/operations/CONFIGURATION-MATRIX.md` at head `4597cfa` (run 52400912978). Fixed with commit `4e34806`, which applies Prettier table padding only — no content change. CI re-ran and **all three checks now pass**: Verify (format, lint, typecheck, test, build, scan), Convex backend validation, Dependency audit. The padding is byte-identical to the version already on the #31 and #32 branches, so the stacked merges are conflict-free.
- **PR #31** (`infra/batch-008-configuration-corrections` → `infra/shared-config-standard-and-validation`, 5 files, +958/−180): confidential-metadata scan clean. It reports no CI checks because the workflow only triggers on pull requests targeting `main`; it will get CI once #30 merges or once it is retargeted.
- **Merge order: #30 first, then #31.** Neither merge activates production: both are configuration and documentation only, and no deployment, environment variable or provider setting is written by either.
- **PR #32** (this batch, `infra/batch-009-foundational-configuration` → `infra/batch-008-configuration-corrections`) sits on top of #31 and must merge last.

Confidential-metadata scan of all three diffs: no email addresses, no tokens or keys, no Cloudflare account id. The only key-shaped string is the Clerk publishable key `pk_test_…`, which is public by design; the Vercel team id `team_00AzAewtangFumhXtrI6kseh` was already published in earlier batches; `github_pat_` and `-----BEGIN … PRIVATE KEY-----` appear only as regex patterns inside `scripts/validate-config.mjs`.

## 7. Validation

Run locally on the branch head: `pnpm verify` (format:check, lint, typecheck, test, build — 21 tasks, config:validate, scan:secrets) all pass; `pnpm typecheck:convex` passes; `pnpm test:convex` passes 34 tests in 4 files. Config validation: 0 errors, 0 warnings. Secret scan: 178 files, 0 findings.
