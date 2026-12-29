# Batch 010 Addendum 014 — P0 — Law Shield Partner Integration Configuration

**Date:** December 29, 2026
**Addendum:** 014
**Subject:** P0 — Law Shield Partner Integration Configuration
**Prepared by:** FSTS Master Configuration PM — Chat 2
**Handoff to:** Chat 1 (master configuration consolidation)
**Machine-readable evidence:** `config/pricing-evidence-chat2-batch010-addendum014.json`
**Stale-reference patches:** `docs/operations/BATCH-010-ADDENDUM-014-STALE-REFERENCE-CORRECTION-PATCHES.md`
**Approval gate:** CLOSED. No Stripe catalogue object created. No price invented, approved or activated. No production integration activation. No new spending. No destructive change. No Resend change. No corporate website work. No general feature development.

> **Ownership note.** Law Shield is an independent partner system belonging to Lisa. It is **not** an FSTS-owned commercial product. FSTS owns the integration and its configuration, not the product line. Every reference in this report treats Law Shield as a partner system.

---

## 0. Executive summary

This addendum verifies the Law Shield partner integration end to end against live provider state and reports nine results, matching the nine sections of the directive. The single most important correction is to the prior record that Law Shield's production receiver was inert. It is not: the `/v1/*` routes on `perfect-capybara-241` are deployed and **armed**. A request with no security headers returns `400 MISSING_SECURITY_HEADERS`; a request with the full `x-arma-*` header set and a zeroed signature returns `401 INVALID_SIGNATURE`. Because the receiver checks the method, then the kill switch, then the secret, then the headers, then the signature, a `401 INVALID_SIGNATURE` proves that `LAW_SHIELD_ARMA_INTEGRATION_DISABLED` is not `'true'` and that `ARMA_TO_LAW_SHIELD_HMAC_SECRET` is present on production. The production receiver is armed. The policy gate nonetheless remains CLOSED, and being armed is not the same as being activated or certified.

A second correction concerns Addendum 013. That addendum concluded ARMA production `wry-starling-882` was "not functionally ready" because every function path returned a bare `Server Error`. Live probing shows this is a Convex **production error-redaction behaviour**, not a broken function layer: `monitoring/health:pingDatabase` returns `{"ok":true,"timestamp":1798561266885}` and `monitoring/health:getSystemHealth` returns a full healthy component report. Production Convex redacts every thrown error — including "function not found" — to a bare `[Request ID: ...] Server Error`, while development deployments return the structured message. ARMA production is functionally responsive.

On the configuration side, the authoritative identifiers are confirmed: repository `thefsts/lawshield` (private, `main` at `8154fa2`), Convex project `3095920` / slug `law-shield` with production `perfect-capybara-241` and development `modest-aardvark-280`, Vercel project `lawshield-system` serving `app.armalawshield.com`, and an independent Law Shield Clerk application in live mode at `clerk.app.armalawshield.com`. The `arma-lawshield.v1` contract is reused without creating a duplicate integration API. The durable processor is live and enforces processor-token auth. 451 deterministic tests and three type-checks pass.

The open blockers are real and are recorded as eight blocker IDs. The Law Shield development deployment `modest-aardvark-280` is stale and empty (no public functions, HTTP actions disabled). The `lawshield-system` Vercel project has nine environment variables, all production-only, with no preview or development environment. There is no `convex/auth.config.ts` in the Law Shield repository, so Convex cannot validate Law Shield Clerk JWTs. There is no Law Shield Sentry project and no Law Shield UptimeRobot monitor. The hub endpoints (API Hub, Compliance Core, AI Hub, QUALIVANTA, REGIVANTA) are not operationally connected. Twelve stale references to the deleted deployment `abundant-hummingbird-953` remain, and their correction patches are prepared but not applied because the available GitHub token has write access only to `thefsts/fsts-ai-hub`.

No provider configuration was written in this addendum: zero Vercel writes, zero Convex writes, zero Stripe writes, zero Clerk writes, zero DNS writes. The production integration activation gate and the Stripe gate both remain CLOSED.

---

## 1. Configuration completed

Nothing in this addendum required a new provider write to complete, because the directive's unblocked configuration corrections turned out to be either documentation corrections that require repository write access this workstream lacks, or changes that are gated behind owner-only decisions. The work that *was* completed is the verification, reconciliation, evidence and patch-preparation work:

- All authoritative identifiers were verified against live provider state (section 3 below).
- The five integration pull requests (#3, #8, #9, #24, #27) were reconciled against `main` and each classified as integrated, superseded or additive.
- The receiver source `convex/arma_receiver/`, the `convex/http.ts` route registration and the durable processor were verified in source and by live probe.
- The `arma-lawshield.v1` contract was verified and confirmed reused with no duplicate integration API.
- The six named environment variables were reconciled, and two prior records were corrected.
- The security and legal-evidence model was verified in source and by live probe, and the full deterministic test suite was run (451/451 pass).
- The centralized hub connections were verified from the Law Shield side.
- Monitoring resources were checked on both Sentry and UptimeRobot.
- All published Law Shield pricing was recovered and classified into the four required categories.
- Twelve stale `abundant-hummingbird-953` references were located and prepared as exact, line-anchored correction patches.

The machine-readable record of all of this is `config/pricing-evidence-chat2-batch010-addendum014.json`.

---

## 2. Configuration corrected

Two prior records were corrected, and one prior addendum's conclusion was corrected.

**Prior record 1 — "`LAW_SHIELD_INTEGRATION_PROCESSOR_URL` and `_TOKEN` are present but empty."** This was an unverified inference. Vercel `sensitive` environment variables are write-only; they read back as `valueLen=0` even with `decrypt=true`. Emptiness is therefore unverifiable from the Vercel API. What *is* provable is that both keys exist and target production. The `integrations.json` note and the `lawshield-to-arma-system-360` connection are corrected to state exactly that.

**Prior record 2 — "Law Shield production receiver is inert / no outbound delivery is possible."** Live probing shows the production receiver is armed: `/v1/matters`, `/v1/evidence` and `/v1/evidence/status` return `400 MISSING_SECURITY_HEADERS` without headers and `401 INVALID_SIGNATURE` with a zeroed signature. The kill switch is off and the HMAC secret is present. The connection status is corrected accordingly, while the policy gate stays CLOSED.

**Addendum 013 conclusion — "ARMA production is not functionally ready."** Corrected. The bare `Server Error` is Convex production error redaction, not a broken function layer. `monitoring/health:pingDatabase` and `monitoring/health:getSystemHealth` succeed on `wry-starling-882`. The correction is recorded in the evidence JSON under `correctionOfAddendum013Finding`.

**Stale references.** Twelve references to the deleted deployment `abundant-hummingbird-953` were found — six in `thefsts/lawshield` and six in the ARMA repository. `greedy-heron-832` appears nowhere. The exact patches are in the companion patch document. They are not applied, because the GitHub token has write access only to `thefsts/fsts-ai-hub`. The deleted duplicate project 2533419 is not recreated.

---

## 3. Verified development and production bindings

**Repository.** `thefsts/lawshield`, private, default branch `main`, HEAD `8154fa2`, 102 commits after unshallowing. Verified.

**Convex.** Project `3095920`, slug `law-shield`, team `ARMA` (447824). Production `perfect-capybara-241` and development `modest-aardvark-280` both return `/version` 200 with `20261221T010119Z-bbaa04ba5dc8`. The deleted duplicate project 2533419 owned `abundant-hummingbird-953` and `greedy-heron-832`, both of which return 404. Production has 54 functions. Development `modest-aardvark-280` is stale: it returns `Could not find public function` for every path and its HTTP actions are not enabled.

**Vercel.** Team `fullstacksolutions`. Application project `lawshield-system` (`prj_KxtUIBywtzeSOMtJt10FbLQnhA67`) serves `lawshield-system.vercel.app` and `app.armalawshield.com`; marketing project `law-shield-website` (`prj_EV9SdRaifUx8kHABZRxApemGnWcI`) serves `armalawshield.com`, `www.armalawshield.com` and `law-shield-website.vercel.app`. The application project has exactly nine environment variables, all targeting production only: `LAW_SHIELD_INTEGRATION_PROCESSOR_TOKEN`, `LAW_SHIELD_TO_ARMA_HMAC_SECRET`, `ARMA_TO_LAW_SHIELD_HMAC_SECRET`, `LAW_SHIELD_INTEGRATION_PROCESSOR_URL`, `LAW_SHIELD_ARMA_INTEGRATION_DISABLED` (all sensitive) and `VITE_CONVEX_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` (all encrypted). There is no preview or development environment. `LAW_SHIELD_PROCESSOR_CONVEX_HTTP_ENDPOINT` and `CONVEX_HTTP_ENDPOINT` are absent, so the processor store endpoint is unconfigured.

**Clerk.** The Law Shield Clerk application is independent and live. `clerk.app.armalawshield.com/v1/environment` returns 200 with `display_config.application_name = "LawShield (Partner System)"` and `home_url = https://app.armalawshield.com`. The publishable key is `pk_live_` and decodes to `clerk.app.armalawshield.com$`. `/.well-known/jwks.json` returns 200 with kid `ins_3IgDQQAggIvxHnSS4c2508O2Bav`. This is distinct from ARMA's test-mode Clerk instance `prepared-molly-42.clerk.accounts.dev`. No Clerk secret is shared between the two systems. The Law Shield repository has no `convex/auth.config.ts`, so the Convex deployment has no Clerk issuer binding — a confirmed gap.

**ARMA side.** ARMA production `wry-starling-882` and development `striped-lemur-561` both return `/version` 200. ARMA's `convex/auth.config.ts` binds the ARMA Clerk issuer (`CLERK_JWT_ISSUER_DOMAIN ?? https://prepared-molly-42.clerk.accounts.dev`, applicationID `convex`). ARMA's `convex/http.ts` registers eight routes, none of which is a Law Shield route; the outbound path is the `sendLawShieldRequest` internal action in `convex/lawshield/gatewayActions.ts`, which reads `ARMA_LAW_SHIELD_GATEWAY_URL` and `ARMA_TO_LAW_SHIELD_HMAC_SECRET`. ARMA Convex env is not readable with the supplied credentials (BLK-014-01), so the live ARMA-side gateway values are unverified.

**Isolation verdict.** Development/preview/production separation is **not** fully verified. Law Shield has production-only env and a stale development deployment. Development integration testing — which must use ARMA dev plus Law Shield dev with synthetic data only — is blocked by the stale Law Shield dev deployment and the missing dev env. No database, Clerk secret or production deployment credential is shared between the systems.

---

## 4. Integration contract verification

The contract is `arma-lawshield.v1`, defined in ARMA at `convex/lawshield/capabilityScopes.ts:203` (`LAW_SHIELD_PROTOCOL_VERSION = "arma-lawshield.v1"`) and mirrored in Law Shield at `convex/arma_receiver/contract.ts` (`RECEIVER_SCHEMA_VERSION`). It is reused; no duplicate integration API was created. The contract carries eight capability scopes (`matter:create`, `evidence:send`, `export:request`, `attorney-review:submit`, `matter:read-status`, `evidence:read-status`, `receipt:read`, `intelligence:request`), nine evidence categories and four authorization states (`PENDING`, `ACTIVE`, `REVOKED`, `EXPIRED`).

The wire contract uses five headers (`x-arma-schema-version`, `x-arma-timestamp`, `x-arma-nonce`, `x-arma-signature`, `x-arma-content-sha256`), an HMAC-SHA256 hex signature over `${schemaVersion}\n${timestamp}\n${nonce}\n${bodyHash}`, a 1 MiB body cap and a ±5 minute clock skew window.

**Inbound receiver.** `convex/arma_receiver/http.ts` enforces a fail-closed order verified at lines 120–200: method POST (else 405), then the `LAW_SHIELD_ARMA_INTEGRATION_DISABLED` kill switch (else 503 `INTEGRATION_DISABLED`), then `ARMA_TO_LAW_SHIELD_HMAC_SECRET` presence (else 503 `RECEIVER_NOT_CONFIGURED`), then the five headers (else 400 `MISSING_SECURITY_HEADERS`), then schema version (else 415), then nonce shape (else 400), then timestamp skew (else 409), then content-type, body cap, body hash and HMAC (else 401 `INVALID_SIGNATURE`), then JSON parse and closed-shape validation (else 422). `convex/http.ts` (27 lines) registers the receiver routes and the processor routes. Live probes confirm the production routes are armed as described in the executive summary, and `GET /v1/matters` correctly returns 404 (POST-only).

**Durable processor.** `/arma/processor` is live and returns `401 {accepted:false, error:INVALID_PROCESSOR_TOKEN}` for both unauthenticated and bogus-bearer requests.

**Pull-request reconciliation.** PR #8 (head `a2e7575`, merged 2026-09-28, merge `a8439b4b11f8`) is the receiver that landed on `main` and is an ancestor of `main`. PR #24 (head `c702cef`, merged 2026-09-28, merge `5c6928092a31`) renamed `convex/arma-receiver/` to `convex/arma_receiver/` and is an ancestor of `main`. PR #3 (head `faa889b`, 14 files) was closed unmerged and is superseded. PR #9 (head `c1f23fb`, 16 files) was closed unmerged; its diff is identical to #8 and its content is byte-identical to `main` except a comment-only path rename in `contract.ts` and `auditChain.ts`, so it is a duplicate. PR #27 (head `351864b`, 15 files) is open and adds `packages/compliance-onboarding/`, which is not on `main`; it is additive and isolated and not part of the receiver.

**Consumers.** Only `apps/web-command-center` consumes the integration, through `packages/lawshield-status` (`listEvidenceTransferStatusForMatter`, `listEvidenceReceiptsForMatter`, `listAuthorizationsForMatter`). ARMA Sentinel has zero files. ARMA Alert has zero files. ARMA Domus has one marketing reference (`apps/web-domus/src/App.tsx:472`). The mobile apps call a separate Express route `artifacts/api-server/src/routes/attorney.ts:287` (`POST /attorney/intake`), not a Convex route. ARMA Cannabis mentions `lawshield/` only in comments listing protected cores; it is a separately authorized partner connection and has no live connection configured. ARMA Cannabis is not conflated with the Law Shield integration.

---

## 5. Security and isolation test results

**Source-verified controls.** Human-authorized evidence disclosure is modeled and is not automatic. Tenant and legal-matter isolation is enforced by `convex/frontend/readModels.ts`, where `requireCallerFirm` throws `LAW_SHIELD_FRONTEND_UNBOUND_CALLER` and every read model is firm-scoped (`listMattersForFirm`, `getMatterDetail`, `listClientsForFirm`, `listAttorneyReviewsForFirm`, `getFirmSummary`). Attorney authorization and revocation use the four authorization states. Replay protection and idempotency use nonce shape, ±5 minute timestamp skew and an idempotency key on every handoff. Durable evidence receipts are exposed through `listEvidenceReceiptsForMatter` and the live processor. Chain of custody is a tamper-evident audit chain in `convex/arma_receiver/auditChain.ts`. Legal holds, retention, destruction and secure exports are modeled in the schema and runbook. Law Shield operates independently when ARMA is unavailable, because it has its own Convex project, Clerk instance and Vercel project.

**Live security probes.** On `perfect-capybara-241`, `/v1/matters`, `/v1/evidence` and `/v1/evidence/status` return `400 MISSING_SECURITY_HEADERS` without headers and `401 INVALID_SIGNATURE` with a zeroed signature. `GET /v1/matters` returns 404. `/arma/processor` returns 401 `INVALID_PROCESSOR_TOKEN`.

**Deterministic test suite.** Run in `/workspace/repos/lawshield` after `npm install --no-audit --no-fund --engine-strict=false` (Node v22.23.5 against a `>=24 <25` engine field produced only an EBADENGINE warning). Results: `test:integration` 186/186, `test:evidence` 56/56, `test:legal-lifecycle` 37/37, `test:boundary` 38/38, `test:frontend` 26/26, `test:e2e-seed` 37/37, `test:operational` 71/71 — **451/451 pass, 0 fail**. `type-check`, `type-check:convex` and `type-check:receiver` all exit 0.

**Legal boundary.** No automatic attorney access to ARMA customer information was found. No privileged legal records are copied into any centralized hub without an explicitly authorized policy and contract; the API Hub connector is a reference-only delivery record that binds a payload hash and never raw legal evidence.

---

## 6. Missing software functionality

The following are genuine software gaps, distinct from configuration gaps:

- `convex/auth.config.ts` (Clerk issuer binding) is absent from `thefsts/lawshield`, so the Convex deployment cannot validate Law Shield Clerk JWTs (BLK-014-02).
- The Law Shield development deployment `modest-aardvark-280` is stale and empty — no public functions, HTTP actions disabled (BLK-014-03).
- `LAW_SHIELD_PROCESSOR_CONVEX_HTTP_ENDPOINT` / `CONVEX_HTTP_ENDPOINT` are absent, so `api/_armaConvexStore.js` has no processor store endpoint (part of BLK-014-07).
- No preview or development environment exists in the `lawshield-system` Vercel project (BLK-014-07).
- No Law Shield Sentry project and no Law Shield UptimeRobot monitors (BLK-014-06).
- API Hub, Compliance Core, AI Hub, QUALIVANTA and REGIVANTA hub endpoints are not configured (BLK-014-08).
- ARMA has no `convex/http.ts` route for Law Shield; outbound traffic uses the gateway action. This is informational and not necessarily a defect.

---

## 7. Genuine owner-only actions

These cannot be completed by this workstream and are recorded as OWN-014-01 through OWN-014-08 in the evidence JSON:

1. **OWN-014-01** — Apply the twelve stale-reference correction patches in `thefsts/lawshield` and the ARMA repository; this requires write access the workstream lacks.
2. **OWN-014-02** — Confirm whether the two certification-wording patches (§1.3 and §1.6 of the patch document) are approved, because they alter certification language rather than only an identifier.
3. **OWN-014-03** — Provision a Convex management/deploy key the CLI accepts, so Convex env can be read and the development deployment redeployed.
4. **OWN-014-04** — Decide whether to redeploy the stale Law Shield development deployment `modest-aardvark-280`.
5. **OWN-014-05** — Add Law Shield preview and development env to the `lawshield-system` Vercel project.
6. **OWN-014-06** — Create a Law Shield Sentry project and UptimeRobot monitors, which requires write tokens and spending approval.
7. **OWN-014-07** — Configure the hub endpoints (API Hub, Compliance Core, AI Hub, QUALIVANTA, REGIVANTA) with the appropriate service credentials.
8. **OWN-014-08** — Obtain partner (Lisa) approval for any production integration activation and for any published pricing or revenue-sharing.

---

## 8. Partner approval requirements

Four items require the Law Shield partner's approval: production integration activation; confirmation of the authoritative production deployment identifiers used in documentation; a decision on whether partner legal-service charges or revenue-sharing are to be published; and agreement on the shared HMAC secret rotation procedure and the production activation window.

---

## 9. Readiness verdict

**CONFIGURATION VERIFIED WITH OPEN BLOCKERS — PRODUCTION ACTIVATION GATE CLOSED.**

All authoritative identifiers were verified against live provider state. The `arma-lawshield.v1` contract is reused and verified in source. The production Law Shield receiver is deployed and armed, and the durable processor is live. 451 deterministic tests and three type-checks pass. Against that, the Law Shield development deployment is stale, the Vercel project has no preview or development env, the Clerk issuer binding is missing, monitoring is absent, hub endpoints are unconfigured, and twelve stale references remain uncorrected pending owner write access. Production integration activation stays CLOSED pending verification and PM approval, and the Stripe gate stays CLOSED. No general feature development was resumed.

**Pricing recovery summary (four required categories):** the ARMA Law Shield add-on subscription is **Published but unverified** (beta $15 single-system / $25 two-system, production $25 single-system / $35 two-system, entitlement keys `addon.legal_single` and `addon.legal_two_system`, and the $79.99/mo Premium tier bundles Law Shield). The standalone Law Shield subscription is **Published but unverified** (attorney plans: Civil Rights $149/mo or $1490/yr, Criminal Defense $129/mo or $1290/yr, Car Crash/PI $119/mo or $1190/yr, 14-day trial, ~17% yearly discount). Partner legal-service charges are **Not published after verified investigation**. Any proposed partner revenue-sharing is **Not published after verified investigation** — only bracketed template placeholders (`[15-25]%` referral fee, `[20-30]%` reseller margin) exist in the partnership agreement template. No price was invented, approved or activated.

**Blockers:** BLK-014-01 Convex env unreadable; BLK-014-02 `convex/auth.config.ts` missing; BLK-014-03 Law Shield dev deployment stale; BLK-014-04 production receiver armed (policy gate still closed); BLK-014-05 stale-reference patches not applied; BLK-014-06 no Law Shield monitoring; BLK-014-07 no preview/dev env; BLK-014-08 hub endpoints not configured.

---

**Identifiers:** repository `thefsts/fsts-ai-hub`; branch `infra/batch-010-addendum-014-law-shield-partner-integration`; base `infra/batch-010-addendum-013-arma-verification-operon-recovery @ 76b7d5c`; commit `958d8f9`; pull request #44 — https://github.com/thefsts/fsts-ai-hub/pull/44
