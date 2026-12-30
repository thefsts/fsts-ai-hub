# Batch 009 Addendum 027 — P0 Execution and Foundational Completion Report

Owner: Full Stack Tech & Solutions LLC
Date: 2026-12-29
Baseline: Addendum 025 closeout + `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` (no new discovery pass)

This report returns only: actual corrections implemented, configuration changes applied, tests
executed and results, remaining genuine blockers, exact owner decisions still required, and final
candidate commits. Live authentication remains disabled; bootstrap has not been executed; no
production activation, no new spending, no credential revocation.

---

## 1. Actual corrections implemented

| #   | System          | Correction                                                                                                                                                                                                                                                                                                                                 | Evidence                                                                                                             |
| --- | --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------- |
| 1   | Compliance Core | FSTS Core Identity **activation candidate**: `convex/auth.config.ts` now declares the single approved Clerk provider (`domain: https://content-eel-9091.clerk.accounts.dev`, `applicationID: convex`). Live `dusty-kookabura-339` is **not** deployed to and still runs `providers: []`.                                                   | PR #53, commit `b02ba1a` (code at `e19f28b`)                                                                         |
| 2   | Compliance Core | Two structural tests updated to assert the single approved provider; **new** `tests/phase10-bootstrap-security.test.mjs` proves an arbitrary authenticated user cannot become platform owner (exact `issuer                                                                                                                                | subject`match, secret still required, fixed`FSTS_OWNER_ADMIN` grant, single-use enforcement, structural guarantees). | `npm test` 1375 pass / 0 fail |
| 3   | Compliance Core | **ADR-0005 amendment** (`docs/security/ADR-0005-FSTS-CORE-CLERK-IDP.md`) with the approved provider values and the secure single-use bootstrap procedure (not executed).                                                                                                                                                                   | PR #53                                                                                                               |
| 4   | QUALIVANTA      | **Staging ambiguity corrected.** Decrypted `qualivanta-system-staging` `NEXT_PUBLIC_CONVEX_URL` = `https://optimistic-caiman-593.convex.cloud` (verified development backend). The shared preview+production entry was split into two explicit entries so separation is verifiable; preview/staging cannot reach `helpful-woodpecker-132`. | Vercel env `42RH5YUc4Et73yj9` (prod) + `DZKdWujEEq9xyNVO` (preview)                                                  |
| 5   | AI Hub          | Ephemeral development signing credential **persisted** to root-only authorised secret storage (`/root/.fsts-temp/aihub_dev_signing_key.json`, `chmod 600`); `/tmp` copy removed. Only `keyId`/fingerprint recorded in docs.                                                                                                                | keyId `dev-live-aihub-key-0001`, fingerprint `5708ff1a…`                                                             |
| 6   | Backups         | Five stale dev deployments refreshed after their re-deploys (OPERON, TAYA, ARMA Cannabis, API Hub, AI Hub) — all `complete`, storage-included, expiring 2027-01-05 23:20 UTC. Prior recovery points preserved.                                                                                                                             | 26 backups / 19 deployments (§3)                                                                                     |
| 7   | Registry        | `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` updated: three changed last-deploy times, new §2.2 (Clerk configuration + repository revision), QUALIVANTA staging resolution, REGIVANTA preview Clerk blocker, refreshed backup register.                                                                                                           | commit `registry` (this push)                                                                                        |

## 2. Configuration changes applied

| Change                                                                                                                                                                    | Target                                                                                                                 | Reversible    |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- | ------------- |
| Split `NEXT_PUBLIC_CONVEX_URL` into preview-only (`DZKdWujEEq9xyNVO`) and production-only (`42RH5YUc4Et73yj9`) entries, both `https://optimistic-caiman-593.convex.cloud` | Vercel `qualivanta-system-staging`                                                                                     | Yes           |
| Requested 5 fresh storage-included Convex backups                                                                                                                         | `nautical-buffalo-821`, `clean-marlin-94`, `gregarious-seahorse-139`, `merry-mockingbird-631`, `standing-dotterel-776` | n/a (backups) |
| Persisted AI Hub dev signing key to root-only storage                                                                                                                     | `/root/.fsts-temp/aihub_dev_signing_key.json`                                                                          | Yes           |

**Deliberately NOT changed:** `dusty-kookabura-339` `auth.config.ts` not deployed; `FSTS_AUTH_ISSUER_DOMAIN` /
`FSTS_BOOTSTRAP_OWNER_IDENTITY` not set; bootstrap not executed (token unconsumed); API Hub
`ARMA_TRUSTED_ISSUER` left unset (fail closed); both API Hub kill switches remain engaged; no R2
credential touched or revoked; no paid provider execution enabled; no production deployment.

## 3. Tests executed and results

| Suite                                                              | Result                                                                                                                                                                       |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Compliance Core `npm test` (full)                                  | **1375 pass / 0 fail**                                                                                                                                                       |
| Compliance Core targeted bootstrap + caller-identity tests         | 63 pass / 0 fail                                                                                                                                                             |
| Compliance Core `npm run typecheck`                                | exit 0                                                                                                                                                                       |
| Compliance Core `npm run build` (validators + test + typecheck)    | exit 0                                                                                                                                                                       |
| Compliance Core CI — PR #53 `pull_request` run `52636598965`       | see §6 (pull_request diff scan)                                                                                                                                              |
| AI Hub live signed-request contract (real endpoint, prior session) | allow + replay/scope/tamper/unknown-key/tenant/system/environment denials all correct                                                                                        |
| Backup integrity                                                   | 26 backups on 19 deployments, all `state: complete`                                                                                                                          |
| R2 scoped-credential validation (§5.3, 2026-12-30)                 | **4/4 steps PASS for both products** — own-bucket list, put/get/delete `fsts-selftest/*`, cross-bucket `AccessDenied`, no dev/preview credential reaches a production bucket |

Note: a `workflow_dispatch` run (`52636214344`) failed only in the **full-history** gitleaks job
(40 pre-existing test-fixture false positives in 2026-12-21 commits, `tests/phase9-*.test.mjs` and
`todo.md`), not in the quality job and not introduced by this work. The `pull_request` event scans
only the PR diff (as PR #52 did, which passed).

## 4. Remaining genuine blockers

| Id  | Blocker                                                                                                                                                                                                                                                                                                            | Owner action                |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| B1  | **RESOLVED 2026-12-30** — owner delivered both product-scoped credential sets; all four §5.3 validation steps PASS for both products (registry §4.4).                                                                                                                                                              | Closed (was D1)             |
| B2  | Core Identity activation on `dusty-kookabura-339` (deploy `auth.config.ts` + set 2 env vars) awaits owner authorisation.                                                                                                                                                                                           | Authorise (D2)              |
| B3  | Bootstrap execution with a real owner Clerk JWT (and synthetic-probe reconciliation) awaits owner authorisation.                                                                                                                                                                                                   | Authorise (D3)              |
| B4  | Partner/client deployments (16 with no backup, plus renewal) need separate written authorisation per system.                                                                                                                                                                                                       | Authorise per system (D5)   |
| B5  | **ELIGIBLE** — §5.3 validation now PASSES (2026-12-30); shared credential `FSTS-Ninja-Cloudflare-Temp` retained (not revoked) pending owner authorisation of the cutover.                                                                                                                                          | Authorise cutover (D4)      |
| B6  | **REGIVANTA preview** shares the live Clerk publishable key (`pk_live_…clerk.app.regivanta.com`) and `CLERK_SECRET_KEY` with production, while dev backend `vivid-pony-158` validates against dev Clerk `vast-bluejay-5262`. Preview sign-in fails closed. Needs REGIVANTA **dev** Clerk publishable key + secret. | Deliver dev Clerk keys (D7) |
| B7  | API Hub `ARMA_TRUSTED_ISSUER` (one env var on `merry-mockingbird-631`) is gated by the same Core Identity activation hold.                                                                                                                                                                                         | Bundled with D2             |

## 5. Exact owner decisions still required

| Id  | Decision                                                                                                                                                                                                                              |
| --- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | ~~Re-deliver the two R2 product-scoped secret access keys once (B1).~~ **DONE 2026-12-30** — delivered and validated (steps 1–4 PASS).                                                                                                |
| D2  | Authorise Core Identity activation — deploy `convex/auth.config.ts` + set `FSTS_AUTH_ISSUER_DOMAIN` and `FSTS_BOOTSTRAP_OWNER_IDENTITY` on `dusty-kookabura-339` (B2), and set `ARMA_TRUSTED_ISSUER` on `merry-mockingbird-631` (B7). |
| D3  | Authorise bootstrap execution with a real owner Clerk JWT, and the synthetic-probe reconciliation (B3).                                                                                                                               |
| D4  | Authorise the R2 shared-credential cutover and later revocation — validation now PASSES (2026-12-30), so this is actionable (B5).                                                                                                     |
| D5  | Authorise any action on partner/client deployments (B4).                                                                                                                                                                              |
| D6  | Merge the five candidate PRs (§6). PR #53 supersedes PR #52 (contains all 7 commits of #52 + the Core Identity candidate).                                                                                                            |
| D7  | Deliver the REGIVANTA development Clerk publishable key and secret to fix preview (B6).                                                                                                                                               |

## 6. Final candidate commits

| System          | Repository                     | PR   | Head commit | CI                                                                                   |
| --------------- | ------------------------------ | ---- | ----------- | ------------------------------------------------------------------------------------ |
| Compliance Core | `thefsts/FSTS-COMPLIANCE-CORE` | #53  | `b02ba1a`   | pull_request run `52636598965` (base `main`)                                         |
| API Hub         | `thefsts/arma-api-hub`         | #24  | `9935f62`   | SUCCESS `52626215163`                                                                |
| AI Hub          | `thefsts/fsts-ai-hub`          | #50  | `781cb41`   | SUCCESS `52769911795` (docs; prior `5fb40a3` `52636884934`, `4a7eaa5` `52633284604`) |
| QUALIVANTA      | `thefsts/qualivanta`           | #101 | `55b482e`   | SUCCESS `52623134380`                                                                |
| REGIVANTA       | `thefsts/regivanta`            | #63  | `06edf02`   | SUCCESS `52622748853`                                                                |

All five PRs are OPEN and MERGEABLE. No merge is proposed to trigger a production deployment: the
Compliance Core, API Hub and AI Hub PRs touch only development configuration/code; QUALIVANTA #101
and REGIVANTA #63 target their integration branches and no production Convex deployment has ever
been deployed to (`helpful-woodpecker-132` and `perfect-ferret-465` both report "never").
