# Batch 010 Addendum 010 — Portfolio Configuration Execution and System Isolation

**Date:** December 29, 2026
**Addendum:** 010
**Subject:** Portfolio Configuration Execution and System Isolation (P0)
**Prepared by:** FSTS Master Configuration PM — Chat 2
**Handoff to:** Chat 1 (master configuration consolidation)
**Machine-readable evidence:** `config/pricing-evidence-chat2-batch010-addendum010.json`
**Approval gate:** Stripe catalogue writes PROHIBITED. Production activation NOT AUTHORISED. New spending NOT AUTHORISED. Resend changes NOT AUTHORISED. Corporate website work NOT AUTHORISED.

> **Date note.** All configuration work in this addendum was executed on December 29, 2026. The sandbox clock read `Tue Dec 29 06:44 UTC 2026` at the start of the session. Addendum 009 carried an incorrect report date of 2026-05-29; that has been corrected (see section 0).

---

## 0. Corrections applied to Addendum 009

Three defects identified during review of Addendum 009 were corrected in this addendum. Each correction is recorded as an object in `addendum009Corrections` in the evidence JSON and is reproduced below.

**COR-010-01 — report date.** The Addendum 009 report was dated 2026-05-29. That date was wrong. The report header now reads December 29, 2026 and a correction-notice blockquote at the head of the document points at this addendum's evidence JSON. No other content of the Addendum 009 report was altered by this correction.

**COR-010-02 — contradictory GitHub scope statements.** Addendum 009 section 1.1 asserted in one paragraph that the token exposes 36 repositories and that all eight workstream repositories were cloned, and in another paragraph that the token is scoped to `thefsts/fsts-ai-hub` only. Both statements were true of different credentials, and presenting them as one credential was wrong. Section 1.1 has been rewritten to distinguish the two credentials explicitly: `GITHUB_TOKEN` is the chat-scoped credential with 11 visible repositories including `thefsts/fsts-ai-hub`, and it is the only credential used for commits, branches and pull requests; `GITHUB_TOKEN2` is a broader read credential with 36 visible repositories covering all eight workstream repositories, used for read-only inspection and cloning only. Neither credential can create, delete, rename or fork repositories, or change repository settings. Section 6 item 5 was rewritten for the same reason, separating the read-access request from the write-scope constraint.

**COR-010-03 — Cloudflare token request.** Addendum 009 section 6 item 7 requested a Cloudflare token on the basis that the supplied Cloudflare account holds zero zones, implying that Cloudflare owns DNS for the portfolio domains. That inference was wrong. Authoritative nameserver queries show that the portfolio domains are delegated to `ns1.vercel-dns.com` and `ns2.vercel-dns.com` and are managed inside the Vercel account. No Cloudflare token is required. The item is restated as the unregistered `arma360system.com` domain entry, which is a registrar problem, not a DNS-provider problem.

---

## 1. Provider access verified

Every provider below was exercised with a live API call in this session. The evidence recorded here is the observed response, not an assumption.

### 1.1 GitHub

Two credentials were exercised separately.

| Credential | Visible repositories | Write use | Can create/delete/rename/fork | Can change settings |
| --- | --- | --- | --- | --- |
| `GITHUB_TOKEN` | 11 (includes `thefsts/fsts-ai-hub`) | Commits, branches and pull requests on `thefsts/fsts-ai-hub` only | No | No |
| `GITHUB_TOKEN2` | 36 (all eight workstream repositories) | None — read and clone only | No | No |

`GITHUB_TOKEN2` reports `admin`, `maintain`, `push`, `triage` and `pull` permission metadata on each of the eight workstream repositories. That metadata describes the token owner's membership of the repository, not the token's granted scope: the credential itself is read-only, and no write was attempted with it. The eight workstream repositories are `thefsts/thefsts-arma-system-360-platform`, `thefsts/PATCHES`, `thefsts/operon-crm`, `thefsts/arma-cannabis-security-logistics`, `thefsts/lawshield`, `thefsts/TAYA`, `thefsts/PortalServexa` and `thefsts/thefsts-arma-system-360-website`.

`fstechsolutions/fs-cannabis-dashboard-app` returns HTTP 404 under both credentials, and the organisation listing for `fstechsolutions` returns an empty array. That is a repository-access block, not a missing implementation (see section 5).

### 1.2 Vercel

Full management access is available. The token belongs to user `thefsts` (`VV4KlALZqIgnizHROya1FGBg`) in team `fullstacksolutions` (`team_00AzAewtangFumhXtrI6kseh`). 57 projects and 27 domains are visible. Management capability was demonstrated, not inferred: `PATCH`, `POST` and `DELETE` on project environment variables and project domains all succeeded during this session (CFG-010-01 through CFG-010-10).

### 1.3 Convex — NO MANAGEMENT ACCESS

Only an opaque deployment key is available. The Convex CLI rejects both the key in `.env.providers2` and the per-environment keys stored in Vercel with the message "Please set CONVEX_DEPLOY_KEY to a new key which you can find on your Convex dashboard." The Vercel-stored keys are `{"v","c","k"}` envelopes that the CLI does not accept. Project-level management — creating a development deployment, listing tables, documents and storage — is therefore not possible with the supplied credentials. Every Convex action in this addendum is recorded as an owner-only action, and Convex deployment state was established from public `/version` endpoints and repository configuration only.

### 1.4 Sentry — read scope, no project management

Organisation `full-stack-tech-solutions` ("Full Stack Tech & Solutions") is readable. Two projects exist: `qualivanta-system` (id 4512636499001344, created 2026-12-20) and `regivanta-system` (id 4511976284946432, created 2026-08-26). Granted scopes are `alerts:read`, `event:read`, `event:write`, `member:read`, `org:read`, `project:read`, `project:releases`, `replay:read` and `team:read`. There is no `project:write` and no `project:admin`, so no Sentry project can be created. `/organizations/.../members/` returns 403 and organisation plan and quota return null for this token, so plan capacity cannot be checked before creating a project. Both existing projects have issued client keys (DSNs), so error-reporting instrumentation is live for QUALIVANTA and REGIVANTA only.

### 1.5 UptimeRobot — read-only monitor key

`getMonitors` returns `stat: ok` with four monitors, all status 2 (up) at a 300-second interval: QUALIVANTA System (`https://app.qualivanta.tech`), QUALIVANTA Website (`https://www.qualivanta.tech`), REGIVANTA System (`https://app.regivanta.com`) and REGIVANTA Website (`https://www.regivanta.com`). `getAccountDetails` returns `stat: fail` with "You are not allowed to perform this request". The supplied key is a read-only monitor key, not a Main API key. No monitor can be created and plan capacity cannot be checked.

### 1.6 Clerk — no API credentials supplied

No Clerk API credential is present in the provider files. Two applications are known from environment variables and from the owner directive:

- **ARMA System 360** — instance `prepared-molly-42.clerk.accounts.dev`, publishable key prefix `pk_test_`. The instance is visible through `CLERK_JWT_ISSUER_DOMAIN` and `VITE_CLERK_PUBLISHABLE_KEY` on `arma-sentinel`, `arma-command-center`, `arma-alert`, `arma-domus`, `arma-attorney-portal`, and now on `arma360-admin`, `arma360-partner` and `arma360-schools` after CFG-010-06 to CFG-010-08.
- **ARMA Cannabis System** — application `app_3O8U4ENmrcB9JfEa5tc5du37MmY`, instance `ins_3O8U4I83wWq8xbQbSZDKW5JynA7`. Instance type, auth wiring and tenant isolation are recorded as "Not investigated — requires Clerk credentials". The credential request is deferred until the exact bindings are established, which they now are (see section 5).

### 1.7 Cloudflare — zero zones, not the DNS provider

Account `e795d72e1d78e7db7be43141e19a5c47` holds zero zones. Cloudflare does not host any portfolio zone. No Cloudflare token is required for any DNS work in this portfolio. This is the factual basis for COR-010-03.

### 1.8 Stripe — test account, empty catalogue, writes prohibited

Account `acct_1TGTcD9BDJqAz1O3` in test mode holds zero catalogue objects. No Stripe object was created or modified in this addendum. Stripe catalogue writes remain prohibited pending approval of the pricing matrix (D-010-15).

### 1.9 DNS ownership

DNS ownership was determined from authoritative nameserver queries plus the Vercel domain-config API (`GET /v6/domains/{domain}/config`) and Vercel project-domain bindings (`GET /v9/projects/{id}/domains`), not from a Vercel 404 response.

| Domain | Nameservers | configuredBy | misconfigured | Notes |
| --- | --- | --- | --- | --- |
| `arma360systems.com` | ns1/ns2.vercel-dns.com | A | false | registrar zeit.world, expires 2027-07-02 |
| `operoncrm.com` | ns1/ns2.vercel-dns.com | A | false | |
| `patchesdefense.com` | ns1/ns2.vercel-dns.com | A | false | |
| `portalservexa.com` | ns1/ns2.vercel-dns.com | A | false | |
| `matayarma.com` | ns1/ns2.vercel-dns.com | A | false | registered, DNS-configured, bound to no project → 404 |
| `armalawshield.com` | ns1/ns2.vercel-dns.com | A | false | |
| `qualivanta.tech` | ns1/ns2.vercel-dns.com | A | false | |
| `regivanta.com` | ns1/ns2.vercel-dns.com | A | false | |
| `arma360system.com` | none | null | true | **not registered** — RDAP 404, `boughtAt` null, `expiresAt` null, `serviceType` na, `zone` false |

**Conclusion.** All portfolio production domains are delegated to Vercel DNS and managed inside the Vercel account (registrar `zeit.world`, team `team_00AzAewtangFumhXtrI6kseh`). DNS is not on Cloudflare and no Cloudflare token is required.

**A Vercel deployment-not-found response is not automatically a DNS failure.** This was confirmed in practice: every 404 investigated in this addendum resolved to a specific routing or binding defect while the nameservers were Vercel DNS and the domain config reported `configuredBy: A, misconfigured: false`. The two hostnames that returned 404 had concrete binding defects (CFG-010-09 and CFG-010-10), and the two that could not resolve at all had a registration defect (`arma360system.com`) or no project binding (`matayarma.com`, `app.arma360systems.com`).

---

## 2. Configurations actually applied

Ten changes were applied live. Each is recorded in `configurationApplied` in the evidence JSON with the HTTP status of the provider call.

| ID | System | Action | Target | Verified |
| --- | --- | --- | --- | --- |
| CFG-010-01 | ARMA System 360 | DELETE | `arma-sentinel` env `paHkR0KbbMJ8BC1g` — `VITE_CONVEX_URL` on preview and development (value `https://wry-starling-882.convex.cloud`) | 200 |
| CFG-010-02 | ARMA System 360 | DELETE | `arma-command-center` env `YAoBgKrVQ6bgAyIA` — `VITE_CONVEX_URL` on preview and development (same value) | 200 |
| CFG-010-03 | ARMA System 360 | PATCH | `arma-alert` env `zBTI5hLXozb9Autq` — target narrowed to `[production]` only | 200 |
| CFG-010-04 | ARMA System 360 | PATCH | `arma-domus` env `nyRowwIEnatM8QtC` — target narrowed to `[production]` only | 200 |
| CFG-010-05 | ARMA System 360 | PATCH | `arma-attorney-portal` env `YZwrxnXQwazRqR0x` — target narrowed to `[production]` only | 200 |
| CFG-010-06 | ARMA System 360 | POST | `arma360-admin` — added `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY` on `[production]` | yes |
| CFG-010-07 | ARMA System 360 | POST | `arma360-partner` — same two variables on `[production]` | yes |
| CFG-010-08 | ARMA System 360 | POST | `arma360-schools` — same two variables on `[production]` | yes |
| CFG-010-09 | SERVEXA | POST | DNS record in the Vercel-managed `portalservexa.com` zone: `app` ALIAS → `cname.vercel-dns-016.com`, ttl 60 (uid `rec_7e3c0e4d8413450a1f73fc73`) | yes |
| CFG-010-10 | ARMA System 360 | POST then DELETE | `arma360-healthcare` — added `app.healthcare.arma360systems.com` (verified true); removed the `healthcare.arma360systems.com` binding added moments earlier | yes |

**CFG-010-06 to CFG-010-08 detail.** `arma360-admin`, `arma360-partner` and `arma360-schools` had **zero** environment variables. `apps/web-admin/src/main.tsx` constructs `new ConvexReactClient(import.meta.env.VITE_CONVEX_URL)` and wraps the app in `ClerkProvider` with `VITE_CLERK_PUBLISHABLE_KEY`, so the live production bundles were built with an undefined Convex URL — the string `happy-otter-123.convex.cloud`, which is the placeholder that appears in the ConvexReactClient error message, not a real deployment. The variables are now set on production only. **No redeploy was performed**: the values take effect only on the next production build, which requires owner approval (D-010-03).

**CFG-010-09 detail.** `app.portalservexa.com` was bound to `portal-servexa-system` and marked verified by Vercel, but returned NODATA. The root cause was that the name `app` exists in the zone as an **empty non-terminal** because Clerk subdomains sit beneath it (`clerk.app`, `accounts.app`, `clkmail.app`, `clk._domainkey.app`, `clk2._domainkey.app`), so the existing wildcard ALIAS does not match `app` itself. A random subdomain resolved while `app` did not, which proved the empty-non-terminal condition. After the ALIAS record was created, `dig @ns1.vercel-dns.com` returns 216.150.1.193 and 216.150.16.193, the Vercel domain config reports `configuredBy: A, misconfigured: false`, and HTTPS returns 307 to `/portal` with a valid certificate.

**CFG-010-10 detail.** `arma360-healthcare` was bound only to `app.healthcare.arma360system.com`, a subdomain of the **unregistered** `arma360system.com` domain, so it could never resolve. A CNAME record `app.healthcare → a4cbeb18c2189faa.vercel-dns-016.com` already existed in the `arma360systems.com` zone, indicating the intended hostname. The project was rebound to that existing hostname. The Vercel domain config now reports `configuredBy: CNAME, misconfigured: false`, the certificate is issued with CN `app.healthcare.arma360systems.com`, and HTTPS returns 200.

**Domain sweep.** A sweep of all 54 non-`vercel.app` hostnames across the 57 Vercel projects found exactly one unresolvable hostname — `app.healthcare.arma360system.com` — which CFG-010-10 fixed. Every other hostname resolved and served a response.

**What was deliberately not done.** No Vercel production deployment was triggered. No Convex deployment was created. No Stripe object was created or modified. No DNS record outside the Vercel-managed zones was touched. No repository outside `thefsts/fsts-ai-hub` was written to.

---

## 3. ARMA environment-isolation correction

### 3.1 The defect

Addendum 009 created `VITE_CONVEX_URL` entries on `arma-sentinel` and `arma-command-center` with target `[preview, development]` pointing at `https://wry-starling-882.convex.cloud`, the shared production backend. That connected preview and development builds to the production database. The directive states this is not acceptable without verified environment and data isolation.

### 3.2 What was done

Both entries were deleted (CFG-010-01, CFG-010-02). A sweep of all 57 Vercel projects then looked for the same pattern elsewhere and found it on three further ARMA projects — `arma-alert`, `arma-domus` and `arma-attorney-portal` — where the production backend URL was also exposed to preview and development. Those three entries were narrowed to target `[production]` only (CFG-010-03 to CFG-010-05).

### 3.3 After-state

Every ARMA Vercel project now has exactly one `VITE_CONVEX_URL` entry and its target is `[production]` only.

| Project | `VITE_CONVEX_URL` target | Value |
| --- | --- | --- |
| `arma-sentinel` | `[production]` | `https://joyous-jellyfish-974.convex.cloud` |
| `arma-command-center` | `[production]` | `https://joyous-jellyfish-974.convex.cloud` |
| `arma-alert` | `[production]` | `https://wry-starling-882.convex.cloud` |
| `arma-domus` | `[production]` | `https://wry-starling-882.convex.cloud` |
| `arma-attorney-portal` | `[production]` | `https://wry-starling-882.convex.cloud` |

No ARMA preview or development environment is bound to a Convex deployment.

### 3.4 There is no approved development backend

The ARMA repository documents only two live deployments: Platform (`wry-starling-882`, `CONVEX_DEPLOY_KEY_PLATFORM`) and Legal (`abundant-hummingbird-953`, `CONVEX_DEPLOY_KEY_LEGAL`). No development deployment is documented in `docs/infrastructure/DEPLOYMENT_RUNBOOK.md` or `.agents/memory/arma-deployments.md`. The Legal deployment and the legacy `joyous-jellyfish-974` and `acoustic-snake-288` endpoints all return HTTP 404. Preview and development environments are therefore left unbound rather than pointed at production.

### 3.5 Isolated development deployment proposal

Full text in `docs/operations/ARMA-ENVIRONMENT-ISOLATION-PROPOSAL.md`. Summary:

- **Constraint:** the development deployment must be created **inside the existing ARMA System 360 Convex project** (project 1799071, slug `arma-platform`). No duplicate Convex project is to be created.
- **Steps:** the owner or an agent with Convex management access creates a development deployment inside project 1799071; records its name and `CONVEX_DEPLOY_KEY`; sets preview and development `VITE_CONVEX_URL` on `arma-sentinel`, `arma-command-center`, `arma-alert`, `arma-domus` and `arma-attorney-portal` to the new development deployment URL, leaving the production entry untouched; replaces the per-environment `CONVEX_DEPLOY_KEY` entries on preview and development with the development key, leaving the production key unchanged; runs the repository deploy pipeline against the development deployment only and confirms zero writes to `wry-starling-882`; adds a data-isolation guard so that preview and development builds fail closed if `VITE_CONVEX_URL` resolves to `wry-starling-882`.
- **Rollback:** delete the preview and development `VITE_CONVEX_URL` and `CONVEX_DEPLOY_KEY` entries. Production entries are never modified by this proposal.
- **Blocked by:** Convex management access is not available with the supplied credentials (D-010-02).

### 3.6 Production correction PROP-010-01 — prepared, not applied

`arma-sentinel` (env `A8zAmlrWmFH7knri`) and `arma-command-center` (env `ZzCh1Cb6agIZovxd`) still hold `VITE_CONVEX_URL = https://joyous-jellyfish-974.convex.cloud` on production. That endpoint returns HTTP 404 on `/version`. It is a dead endpoint, and the directive forbids restoring a dead endpoint as the final configuration.

**Proposed change:** set both variables to `https://wry-starling-882.convex.cloud`, then redeploy production.

**Why `wry-starling-882`:** the ARMA repository names it as the shared production backend in `scripts/deploy_pipeline.sh` (`CONVEX_DEPLOYMENT="wry-starling-882"`, `CONVEX_URL="https://wry-starling-882.convex.cloud"`) and in `docs/infrastructure/DEPLOYMENT_RUNBOOK.md`. Endpoint checks: `wry-starling-882` → 200; `joyous-jellyfish-974` → 404; `acoustic-snake-288` → 404.

**Live evidence that the defect is real:** the production bundle at `https://sentinel.arma360systems.com/assets/index-Ww1UPW-S.js` contains one occurrence of `joyous-jellyfish-974` and zero occurrences of `wry-starling-882`; the bundle at `https://command.arma360systems.com/assets/index-CqMLKdz9.js` is the same.

**Authenticated smoke tests to run after approval and redeploy:**

1. Unauthenticated: `GET https://wry-starling-882.convex.cloud/version` returns 200 and a version string (observed `20261221T010119Z-bbaa04ba5dc8`).
2. Unauthenticated: after redeploy, fetch the production bundles of `sentinel.arma360systems.com` and `command.arma360systems.com` and assert that each contains `wry-starling-882` and does not contain `joyous-jellyfish-974`.
3. Authenticated (requires a Clerk test user for instance `prepared-molly-42`): sign in to `sentinel.arma360systems.com`, confirm the Convex websocket connects to `wry-starling-882`, load a read-only query such as the incident list, and confirm no "Could not find public function" or 404 errors.
4. Authenticated: repeat for `command.arma360systems.com` and load the command map, which calls `api.geofence.geofenceEngine.listZones`.
5. Authenticated write-isolation check: confirm the signed-in test user cannot see or mutate production tenant data beyond its own organisation scope.
6. Regression: confirm `arma-alert`, `arma-domus` and `arma-attorney-portal` are unaffected and continue to report `wry-starling-882`.

**Rollback:** PATCH the two environment variables back to `https://joyous-jellyfish-974.convex.cloud` and redeploy the previous production deployment from the Vercel dashboard. No data migration is involved because the current endpoint is dead and serves no traffic.

**Risk:** low. The current value points at a 404 endpoint, so the applications cannot be functioning against it today.

**Blocked by:** owner approval and a production redeploy, neither of which is authorised in this addendum (D-010-01).

---

## 4. Existing Geofence implementation and OPERON reuse evidence

### 4.1 The engine exists

`thefsts/thefsts-arma-system-360-platform`, `convex/geofence/geofenceEngine.ts` (6,370 bytes). Exports: `createZone`, `updateZone`, `deleteZone`, `listZones`, `getZone`, `evaluatePosition`, `processLocationUpdate`. Backing table `geofence_zones` (`convex/schema.ts` line 3518). Zone types: `SITE_BOUNDARY`, `RESTRICTED_AREA`, `SAFE_ZONE`, `PATROL_PERIMETER`, `SCHOOL_CAMPUS`, `HOME_ZONE`, `CUSTOM`. Authorisation: `requireAuth`, `requireOrgMembership`, `requireRole([ADMIN, OPERATOR, SECURITY_COMPANY_ADMIN])`.

### 4.2 Where it is actually consumed

**Command Center — wired.** `apps/web-command-center/src/pages/CommandMap.tsx:10` and `apps/web-command-center/src/components/SafetyZoneAlertsPanel.tsx:5`.

**Sentinel — NOT wired.** No reference to `geofenceEngine` in `convex/sentinel` or `apps/web-sentinel`. The only geofence string in `web-sentinel` is a display label "Geofence Breach" in `apps/web-sentinel/src/pages/incidents/VehicleIncidentReviewPage.tsx:22`.

**Domus — NOT wired to the engine.** No import. Related but separate code exists: `convex/guardian/guardianMode.ts` (`GEOFENCE_BREACH` literal, line 486), `convex/guardian/parentGuard.ts` (`safeZoneIds`, `GEOFENCE_EXIT`), `convex/family/familyNetwork.ts` (`GEOFENCE_ALERT` / `GEOFENCE_EXIT` / `GEOFENCE_ENTRY`), `convex/family/teenDriverScoring.ts` (`GEOFENCE_BREACH`, −35 points).

**Child Watch — NOT wired.** **Teen Driver Protection — NOT wired** (`teenDriverScoring.ts` scores a `GEOFENCE_BREACH` event but does not call the engine). **Elder Guardian — NOT wired.**

**Other consumers of geofence concepts:** `convex/engines/presenceEngine.ts` (`verificationMethod GEOFENCE`), `convex/patrol/patrolUnits.ts` (`geofenceEnter`/`geofenceExit`, `geofenceStatus INSIDE`/`OUTSIDE_PROPERTY`), `convex/patrol/remoteActivation.ts`, `convex/engines/rere.ts`, `convex/alert/cannabisTransport.ts`, `convex/alert/cannabisTransportSchema.ts`.

### 4.3 Finding against the owner's expectation

The owner confirms Geofence "should already be coded into Sentinel". The repository shows it is not: the engine is implemented and consumed only by Command Center. This is a **software blocker**, not a configuration blocker. The wiring is missing in the repository and cannot be created by configuration. No feature development is authorised in this batch. Recorded as D-010-05.

### 4.4 OPERON CRM reuse — no evidence of reuse or code transfer

The question was whether OPERON CRM previously reused the ARMA geofence technology for commercial geofencing.

**Finding: no evidence of reuse or code transfer.** The evidence:

- `operon-crm/crm-platform/apps/convex/convex/geofence/` contains 7 files and 1,351 lines: `engine.ts` (319), `schema.ts` (127), `campaigns.ts` (263), `geofences.ts` (255), `triggers.ts` (291), `engine.test.ts` (81), `index.ts` (15).
- The OPERON `engine.ts` is a native pure-TypeScript implementation exporting `isValidCoordinate`, `haversineMeters`, `pointInPolygon`, `accuracyConfidence`, `evaluateGeofenceLocation` and `impossibleTravel`, with `EARTH_RADIUS_METERS 6371008.8` and `DEFAULT_MAX_USABLE_ACCURACY_METERS 250`. It supports polygons and circles.
- The OPERON `schema.ts` declares its own tables `geofences`, `geofenceCampaigns`, `geofenceTriggers` and `locationHistory`, all scoped to `v.id('organizations')`.
- **Zero occurrences of "arma"** anywhere in the OPERON geofence module.
- The OPERON geofence is a **Geofence Marketing** module (Mapbox, campaigns, CRM audiences), certified in `operon-crm/docs/reports/GEOFENCE_FINAL_CERTIFICATION_REPORT.md`, merged as PR #77, commit `08abe14`.
- The ARMA engine is a **security-zone** engine (`SITE_BOUNDARY`, `PATROL_PERIMETER`, `SCHOOL_CAMPUS`) with no campaign or marketing concepts.
- Branch comparison: the OPERON working clone is depth-1 on `main` at commit `f1ecfeb60c18b03002af3bbc5ca8329180186647` (2026-09-29). No ARMA geofence code exists on that branch, and no OPERON branch containing ARMA geofence code was found.

**Conclusion.** The two implementations are independent and were written separately. No transfer or deployment of ARMA geofence code into OPERON completed, and none is required: OPERON already has a working, certified geofence module. The independent OPERON database (`groovy-mouse-304`) and the ARMA database (`wry-starling-882`) are preserved and must remain separate.

### 4.5 Retirement evidence for project 1824179 / `precise-roadrunner-520`

Full document: `docs/operations/ARMA-GEOFENCE-PROJECT-1824179-RETIREMENT-EVIDENCE.md`. Summary:

- `/version` returns HTTP 200 with version `20261221T010119Z-bbaa04ba5dc8`.
- No public function is reachable: `POST /api/query` for `geofence/geofenceEngine:listZones`, `geofence/geofenceEngine:createZone`, `zones:list`, `test:hello` and `health:check` all return "Could not find public function".
- `https://precise-roadrunner-520.convex.site` returns HTTP 404 — no HTTP router deployed.
- Zero occurrences of `precise-roadrunner-520` or `1824179` in any of the eight cloned repositories.
- Zero occurrences in the environment variables of all 57 Vercel projects.
- No deployment key for `precise-roadrunner-520` exists in `.env.providers`, `.env.providers2` or any Vercel project environment.
- Documents and storage are not enumerable because Convex management access is not available; no function exists that could read or write a document, so no live data path is exposed.

**Recommendation:** the project is an empty shell with no functions, no HTTP actions and no consumers. It is safe to retire. Deletion is an owner action because Convex management access is not available to the agent (D-010-04).

---

## 5. ARMA Cannabis repository and authentication status

### 5.1 Bindings now established

| Layer | Identifier | Source |
| --- | --- | --- |
| Clerk application | `app_3O8U4ENmrcB9JfEa5tc5du37MmY` | owner directive |
| Clerk instance | `ins_3O8U4I83wWq8xbQbSZDKW5JynA7` | owner directive |
| Convex project | `3096074` | owner directive |
| Convex production deployment | `proficient-marmot-12` | `/version` 200, version `20261221T010119Z-bbaa04ba5dc8` |
| Vercel project | `prj_vMlRBamHJeB1OdXizWGSgH2sC0WP` (`arma-cannabis-security-logistics`) | Vercel API |
| Vercel production branch | `master` | Vercel API |

These five identifiers are now established from live provider APIs, so the Clerk credential request is properly scoped. No duplicate Clerk application, Convex project or Vercel project is to be created.

### 5.2 Vercel project state

Framework `nextjs`, linked repository `fstechsolutions/fs-cannabis-dashboard-app` (private, repoId 722091802), production branch `master`, `sourceless: true`, created 2023-11-23, **zero environment variables**, **no custom domains**. Production deployment `dpl_HFKjBkmNYdzsPpT7hHbRdJZhJdVu` is READY, created 2023-11-24, with aliases `fs-cannabis-dashboard-app.vercel.app`, `fs-cannabis-dashboard-app-fullstacksolutions.vercel.app` and `fs-cannabis-dashboard-app-git-master-fullstacksolutions.vercel.app`. A preview deployment `dpl_6afvB2a8oEzV4hDoGuT2AMLn7Ekh` on branch `update/components-added` is STAGED.

### 5.3 Convex state

`proficient-marmot-12` `/version` returns 200. `https://proficient-marmot-12.convex.site` returns 404. A function probe on `POST /api/query` returns a bare "Server Error" rather than "Could not find public function", which indicates deployed functions exist but error on unauthenticated or malformed input. Management access is not available, so the function set cannot be enumerated.

### 5.4 Repository status — Blocked by repository access

`fstechsolutions/fs-cannabis-dashboard-app` returns HTTP 404 under both `GITHUB_TOKEN` and `GITHUB_TOKEN2`, and the `fstechsolutions` organisation listing returns an empty array. `thefsts/arma-cannabis-security-logistics` contains only `.gitignore` and `README.md`.

**The absence of application code in the reachable repository is not evidence that the implementation is missing.** The implementation is presumed to live in the unreachable private repository. Classification: **Blocked by repository access**.

**Exact access required:** read access to `fstechsolutions/fs-cannabis-dashboard-app` (repoId 722091802), or confirmation that a different repository is authoritative plus read access to it. Additionally: Clerk credentials for `app_3O8U4ENmrcB9JfEa5tc5du37MmY` and Convex management access for project `3096074`.

### 5.5 What cannot be verified yet

Instance type (production vs development), auth wiring, tenant isolation, required environment variable names and Convex compatibility all remain "Not investigated — requires Clerk credentials and repository access". No pricing evidence was recovered and no price is invented. Recorded as D-010-06.

---

## 6. Monitoring configured

### 6.1 Existing resources preserved

No existing monitoring resource was modified, renamed or deleted. Sentry projects `qualivanta-system` and `regivanta-system` are intact with active client keys. All four UptimeRobot monitors are intact and reporting status 2 (up) at 300-second intervals.

### 6.2 Configured this addendum: nothing

No monitoring resource was created. Both providers block creation with the supplied credentials:

- **Sentry:** the token has read scope plus `event:write` and `project:releases` only. It has no `project:write` or `project:admin`, so no project can be created. Organisation plan and quota are not readable with this token, so plan capacity cannot be checked before creating a project.
- **UptimeRobot:** the key is a read-only monitor key. `getAccountDetails` returns "You are not allowed to perform this request", so no monitor can be created and plan capacity cannot be checked.

### 6.3 Gaps

- No Sentry project exists for ARMA System 360, OPERON CRM, PATCHES, TAYA, SERVEXA, Law Shield or ARMA Cannabis.
- No UptimeRobot monitor exists for any of the seven systems. Only QUALIVANTA and REGIVANTA are monitored.
- SERVEXA has `SENTRY_*` environment variables configured but the corresponding Sentry project does not exist, so error reports will be rejected.
- No ARMA, OPERON, PATCHES, TAYA or Law Shield Vercel project carries a `NEXT_PUBLIC_SENTRY_DSN`.

### 6.4 The three monitoring distinctions

- **Website uptime:** UptimeRobot HTTP checks. Currently QUALIVANTA and REGIVANTA only, 300-second interval, all up.
- **Authenticated functional readiness:** not measured anywhere. No monitor performs an authenticated check.
- **Error-reporting instrumentation:** Sentry projects exist only for QUALIVANTA and REGIVANTA, and both have active client keys.

### 6.5 Proposed targets (not created)

UptimeRobot HTTP checks: ARMA System 360 (`sentinel.`, `command.`, `alert.`, `domus.`, `www.arma360systems.com`), OPERON CRM (`app.operoncrm.com`, `www.operoncrm.com`), PATCHES DEFENCE (`app.patchesdefense.com`, `www.patchesdefense.com`), ARMA Cannabis (`fs-cannabis-dashboard-app.vercel.app`), TAYA (`app.fstsclientsystem.com`), SERVEXA (`app.portalservexa.com`), Law Shield (`app.armalawshield.com`).

Proposed Sentry projects: `arma-system-360`, `operon-crm`, `patches`, `taya`, `servexa`, `lawshield`, `arma-cannabis`.

Existing projects and endpoints were checked before proposing anything; no duplicate resource is proposed. No upgrade was purchased. Recorded as D-010-12.

---

## 7. Complete commercial pricing evidence

Classification vocabulary used throughout: **Not investigated / Blocked by repository access / Published but unverified / Historical pricing / Owner-approved pricing / Custom quote / Not published after verified investigation.**

### 7.1 ARMA System 360 — Owner-approved pricing

Source: `thefsts-arma-system-360-platform/convex/entitlements/pricingTiers.ts` (621 lines), Version 1, dated March 24, 2026, owner Full Stack Tech & Solutions LLC.

**ALERT ARMA** — beta: Starter 15.99, Professional 29.99, Enterprise 79.99. Production: Starter 19.00, Professional 49.00, Enterprise 89.00.

**Sentinel** (per building) — beta: Single Site 125, Multi Site 250, Enterprise 500. Production: Single Site 199, Multi Site 2,150 (10% multi-site discount applied), Enterprise 399 (10% discount applied), Contract 799 (contract tier with 15% discount).

**Domus** — beta: Starter 15.99, Professional 29.99, Enterprise 79.99. Production: Starter 19.99, Professional 49.99, Enterprise 99.99.

**Add-ons** — Elder Guardian 100 per year (age 66+ or documented medical need; requires `DOMUS_ANY` or `SENTINEL_ANY`); Parent Guard 12.99 per month (requires `DOMUS_PRO` or `DOMUS_FULL_SYSTEM`); Legal Protection beta 15/25, production 25/35.

**Attorney Portal** — 14-day trial, 17% yearly discount. Civil Rights 149/mo, 1,490/yr. Criminal Defense 129/mo, 1,290/yr. Car Crash PI 119/mo, 1,190/yr.

**CRM POS** — beta 39.99; production tier 1 69.99, tier 2 89.99.

**Billing configuration** — cycles monthly and yearly; yearly discount range 10–15%; beta customer lock period 2 years; bundle discount Alert ARMA + Domus 5%; beta customers do not receive yearly discounts.

**Future add-ons — Not published after verified investigation.** `ADVANCED_THREAT_DETECTION`, `FLEET_MONITORING`, `SECURITY_COMPANY_DISPATCH`, `SMART_CITY_INTEGRATION`, `MUNICIPAL_SAFETY_GRID`, `BUSINESS_SECURITY_MODULE` are all declared with `priceTBD`. There is no separate municipal or enterprise price list beyond Sentinel Enterprise (799+ contract) and the `MUNICIPAL_SAFETY_GRID` placeholder.

**Published marketing** (`thefsts-arma-system-360-website/src/pages/pricing.tsx`, `add-ons.tsx`): Individual/Family 15.99, Professional/Family+ 29.99, Enterprise 79.99; ARMA Alert PATCHES 29.99, ARMA Domus Home Ghost 39.99, ARMA Total Ghost 59.99. The page publishes the beta ALERT_ARMA ladder as a single three-tier ladder and labels itself "Beta Pricing Phase". The PATCHES add-on prices match `armaAddOns` in PATCHES `packages/privacy-core/src/plans.ts`.

**Owner-confirmed technology assignments (preserved verbatim):** Weapons Detection → Sentinel; Teen Driver → Domus; Child Watch with Geofence → Domus; Elderly Family Protection → Domus; Home Ghost → PATCHES technology through Domus; Ghost Perimeter → PATCHES technology through Domus; Traffic Stop Mode → PATCHES technology through Alert; Law Shield → optional partner integration.

**Open question:** these seven capabilities are owner-confirmed as technology assignments, but the source does not state which are tier-included capabilities and which are separately billed add-ons. No price exists for them in `pricingTiers.ts`. This must be resolved before any Stripe mapping (D-010-10).

### 7.2 PATCHES DEFENCE — Owner-approved consumer tiers; device ladder NOT owner-approved

Three sources disagree: `convex/stripe/priceCatalog.ts` (canonical, `ANNUAL_DISCOUNT_RATE 0.1`), `packages/privacy-core/src/plans.ts` (divergent) and `apps/web/app/plans/page.tsx` (published marketing).

| Plan | Canonical monthly | Canonical annual | Divergent monthly | Divergent annual | Devices (divergent) |
| --- | --- | --- | --- | --- | --- |
| essential | 1,499 | 16,189 | 1,499 | 14,900 | 1 |
| protect | 2,499 | 26,989 | 2,999 | 29,900 | 2 |
| ghost | 3,999 | 43,189 | 4,999 | 49,900 | 3 |
| ghost_guard | 5,999 | 64,789 | 6,999 | 69,900 | 5 |
| black | 8,999 | 97,189 | 9,999 | 99,900 | 7 |
| family_guard | 12,999 | 140,389 | 12,999 | 129,900 | 8 |

**Discrepancy:** four of six monthly prices differ (protect 2,499 vs 2,999, ghost 3,999 vs 4,999, ghost_guard 5,999 vs 6,999, black 8,999 vs 9,999) and every annual figure differs because `plans.ts` uses 12× monthly with no discount while `priceCatalog.ts` applies the approved 10% annual-prepay discount. Published marketing at `patchesdefense.com/plans` matches `priceCatalog.ts` amounts exactly. Which table is authoritative is D-010-07.

**Device allowance ladder — NOT OWNER-APPROVED.** The 1/2/3/5/7/8 ladder appears in `packages/privacy-core/src/plans.ts` and on the published plans page. The owner has not approved it. It must not be used to create entitlements or Stripe metadata (D-010-08).

**Proposed family option — recorded, price pending.** Available beginning with Protect, up to six total eligible devices. Final price pending owner approval. **Not implemented:** family administration functionality must not be implemented or activated in this configuration batch (D-010-09).

**ARMA add-ons:** `alert_patches` 2,999/mo (requires `arma_alert`), `domus_home_ghost` 3,999/mo (requires `arma_domus`), `total_ghost` 5,999/mo (requires `arma_alert` + `arma_domus`).

**Enterprise / business / OEM / partner-API licensing — Custom quote.** `apps/web/app/plans/page.tsx` states: "Business, enterprise, OEM and partner/API licensing use approved commercial agreements rather than provisional public pricing." The Executive tier is "available through a separately approved commercial agreement". `docs/BILLING_ENTITLEMENTS.md` lists plan keys `executive`, `business` and `enterprise` with no price. No price exists in the repository and none is invented.

### 7.3 OPERON CRM — Published but unverified against owner approval

Sources: `crm-platform/apps/convex/convex/pricingConfig.ts` (954 lines) and `crm-platform/apps/web/src/config/pricing.ts`. No owner approval record was found in the repository for these amounts.

**Global plans.** In `pricing.ts` the `annualPrice` field is the **effective monthly rate** when billed annually, not the annual invoice total. The annual invoice total is computed here for clarity.

| Plan | Monthly | Effective monthly if annual | Annual invoice total |
| --- | --- | --- | --- |
| starter | 49 | 39 | 468 |
| professional | 69 | 55 | 660 |
| growth | 99 | 79 | 948 |
| business | 150 | 120 | 1,440 |
| enterprise | 299 | 239 | 2,868 |

**Vertical plans.** The same five price points (49/69/99/150/299) are reused across six industries: realEstate, mortgage, titleCompanies, health, legal, services.

**Industry editions.** Small Business: 29/49/79/99, white label 199 (20 licences). Restaurant & Retail: 69/99/150/199, white label 199 (20). Professional: self-employed 49, small business 69, growth 99, business 149, white label 299 (20). Social Media: 29/49/149/249, white label 249 (20).

**Reputation plans.** basic 99 (79 effective monthly if annual), professional 150 (120), enterprise 199 (159).

**Module add-ons.** In `pricingConfig.ts` the `annualPrice` field is an **annual invoice total**, not an effective monthly rate. commerce 25/250; leadGen 15/150; reputation 20/200; posSystem 49/490; inventoryAdvanced 35/350; accountingFull 45/450; supplierOrdering 25/250; marketingAutomation 39/390; socialMediaMarketing 149/1,490; socialMediaMarketingWhiteLabel 249/2,490; advancedAutomation 29/290; advancedIntegrations 19/190; multiBusiness 25/250 (legacy flat rate superseded by `getAdditionalBusinessMonthlyPrice()`: additional standard businesses cost 50% of the selected CRM plan, additional White Label businesses 75 USD per month); hipaaMode 0/0 (free for healthcare organisations).

**Geofencing pricing — Not published after verified investigation.** No geofencing add-on price exists in `pricingConfig.ts` or `pricing.ts`. The OPERON geofence module is a marketing feature with no published price.

**Managed-service add-ons — Not published after verified investigation.** No managed-service add-on price exists in either pricing file. `VERTICAL_ADDONS` lists "Lead Generation / Prospecting" and "AI Voice Assistant" as "Contact for pricing".

**Founding Beta — preserved separately.** 99 USD per month, flat. Source: `crm-platform/apps/convex/convex/pilot/foundingBeta.ts` line 7, `const FOUNDING_BETA_PRICE_CENTS = 9900`. Related: `convex/lib/betaUsage.ts` `FOUNDING_BETA_DEFAULT_LIMITS` and `FOUNDING_BETA_AI_BUDGET_CENTS = 2000`. The Founding Beta is a flat 99 USD per month programme and must not be merged into the global plan ladder.

**Annual convention conflict.** `pricing.ts` expresses `annualPrice` as an effective monthly rate while `pricingConfig.ts` expresses `annualPrice` as an annual invoice total. One convention must be chosen before any Stripe mapping (D-010-11).

### 7.4 Law Shield — Custom quote

`lawshield/src/MarketingSite.tsx` publishes no consumer price. The site states: "Law Shield is an independent legal-technology and attorney-network platform licensed for integration with ARMA System 360." App URL `https://app.armalawshield.com`. Partner-owned; optional partner integration per the owner-confirmed assignment.

### 7.5 TAYA and SERVEXA — internal systems

Both are internal systems, not standalone commercial software products (owner directive). No commercial price ladder applies. Classification: **Not applicable**.

### 7.6 ARMA Cannabis — Blocked by repository access

No pricing evidence recovered. No price invented.

### 7.7 Delivery to Chat 1

All pricing evidence is in `config/pricing-evidence-chat2-batch010-addendum010.json` under `commercialPricing`, structured per system with a `classification` field drawn from the seven-term vocabulary. Chat 1 should consume the JSON rather than re-key the tables.

---

## 8. Owner decisions still required

| ID | Decision |
| --- | --- |
| D-010-01 | Approve the ARMA production correction PROP-010-01: `arma-sentinel` and `arma-command-center` `VITE_CONVEX_URL` from `joyous-jellyfish-974` (dead, 404) to `wry-starling-882`, followed by a production redeploy and the smoke tests in section 3.6. |
| D-010-02 | Approve the isolated ARMA development deployment inside the existing Convex project `arma-platform` (1799071), and grant Convex management access so it can be created. No duplicate project is proposed. |
| D-010-03 | Approve a production redeploy of `arma360-admin`, `arma360-partner` and `arma360-schools` so the environment variables added in CFG-010-06 to CFG-010-08 take effect. Redeploying ships the current `main` branch, which is a production code change. |
| D-010-04 | Approve deletion of Convex project 1824179 (`arma-geofence`) and development deployment `precise-roadrunner-520`. |
| D-010-05 | Confirm whether the ARMA geofence engine should be wired into Sentinel, Domus, Child Watch, Teen Driver Protection and Elder Guardian. The owner expects Sentinel to already have it; the repository shows it does not. This is feature development and is out of scope for this batch. |
| D-010-06 | Grant read access to `fstechsolutions/fs-cannabis-dashboard-app` (repoId 722091802) or confirm the authoritative ARMA Cannabis repository, and supply Clerk credentials for `app_3O8U4ENmrcB9JfEa5tc5du37MmY` plus Convex management access for project 3096074. |
| D-010-07 | Confirm which PATCHES price table is authoritative: `priceCatalog.ts` (1,499/2,499/3,999/5,999/8,999/12,999 with a 10% annual discount) or `packages/privacy-core/src/plans.ts` (1,499/2,999/4,999/6,999/9,999/12,999 with no annual discount). |
| D-010-08 | Approve or reject the PATCHES device allowance ladder (1/2/3/5/7/8 devices). It is currently NOT owner-approved. |
| D-010-09 | Set the price for the PATCHES family option (available beginning with Protect, up to six total eligible devices). No family administration functionality will be implemented until approved. |
| D-010-10 | Confirm which ARMA capabilities are tier-included and which are separately billed add-ons: Weapons Detection, Teen Driver, Child Watch, Elderly Family Protection, Home Ghost, Ghost Perimeter, Traffic Stop Mode. No prices exist for them. |
| D-010-11 | Confirm the OPERON CRM annual discount basis. `pricing.ts` expresses `annualPrice` as an effective monthly rate while `pricingConfig.ts` expresses it as an annual invoice total. One convention must be chosen before any Stripe mapping. |
| D-010-12 | Issue a Sentry token with `project:write` and `org:read`, or create the seven missing Sentry projects, and issue an UptimeRobot Main API key so monitors can be created. |
| D-010-13 | Decide which project should own `matayarma.com`. The domain is registered and DNS-configured in the Vercel account but bound to nothing and returns 404. |
| D-010-14 | Approve removal of the unregistered `arma360system.com` domain entry from the Vercel account and the stale `app.healthcare.arma360system.com` binding from `arma360-healthcare`. Neither can resolve because the domain is not registered. |
| D-010-15 | Approve Stripe catalogue creation once the pricing matrix is approved. Stripe catalogue writes remain prohibited until then. |

---

## 9. Configuration blockers and software blockers

These are kept separate because they require different remedies: configuration blockers are resolved with credentials, permissions or provider settings; software blockers require code changes and are out of scope for this batch.

### 9.1 Configuration blockers

1. **Convex management access is not available.** The supplied deploy key is rejected by the Convex CLI and the Vercel-stored keys are envelope format the CLI does not accept. This blocks creating the isolated development deployment, enumerating documents and storage for the geofence retirement, and verifying Convex project 3096074.
2. **Sentry token lacks `project:write`.** No Sentry project can be created for the seven systems.
3. **UptimeRobot key is read-only.** No monitor can be created.
4. **Clerk API credentials were not supplied**, so Clerk instance type, auth wiring and tenant isolation could not be verified for any application.
5. **The ARMA Cannabis repository `fstechsolutions/fs-cannabis-dashboard-app` is not reachable** with either credential.
6. **Encrypted Vercel environment values cannot be read** with `decrypt=false`, so the Convex deployment targeted by OPERON preview and development, and by PATCHES `EXPO_PUBLIC_CONVEX_URL`, could not be confirmed. This is a residual isolation risk to verify with Convex management access.

### 9.2 Software blockers

1. **The ARMA geofence engine is not wired into Sentinel, Domus, Child Watch, Teen Driver Protection or Elder Guardian.** It is consumed only by Command Center. This contradicts the owner's expectation that Geofence is already coded into Sentinel.
2. **`arma360-admin`, `arma360-partner` and `arma360-schools` production bundles were built without `VITE_CONVEX_URL`**, so `ConvexReactClient` is constructed with an undefined URL and the applications cannot initialise. Environment variables are now set but a redeploy is required.
3. **`arma-sentinel` and `arma-command-center` production bundles are built against the dead endpoint `joyous-jellyfish-974`.**
4. **SERVEXA has `SENTRY_*` variables but no corresponding Sentry project exists**, so error reports will be rejected.
5. **No error-reporting instrumentation exists** for ARMA System 360, OPERON CRM, PATCHES, TAYA, SERVEXA or Law Shield.
6. **`arma360-healthcare`, `arma360-municipal`, `arma360-admin`, `arma360-partner` and `arma360-schools` had zero environment variables before this addendum.** `web-healthcare` and `web-municipal` are static placeholder apps that read no environment variables at all.

---

## 10. Exact repos, branches, PRs, commits

### 10.1 Repositories inspected (read-only)

| Repository | Default branch | Last push | Access |
| --- | --- | --- | --- |
| `thefsts/thefsts-arma-system-360-platform` | main | 2026-12-28 | read (`GITHUB_TOKEN2`) |
| `thefsts/PATCHES` | main | 2026-12-21 | read |
| `thefsts/operon-crm` | main | 2026-12-21 | read |
| `thefsts/arma-cannabis-security-logistics` | main | 2026-09-28 | read — README only |
| `thefsts/lawshield` | main | 2026-10-19 | read |
| `thefsts/TAYA` | main | 2026-12-28 | read |
| `thefsts/PortalServexa` | main | 2026-09-08 | read |
| `thefsts/thefsts-arma-system-360-website` | main | 2026-12-28 | read |
| `fstechsolutions/fs-cannabis-dashboard-app` | — | — | **404 — not accessible** |

No repository other than `thefsts/fsts-ai-hub` was written to. No branch was created in any product repository. No pull request was opened against any product repository.

### 10.2 This addendum's deliverable commit

| Field | Value |
| --- | --- |
| Repository | `thefsts/fsts-ai-hub` |
| Branch | `infra/batch-010-addendum-010-portfolio-configuration-execution` |
| Base | `infra/batch-010-addendum-009-provider-access-and-pricing` at `bf72e06` |
| Pull request | see the PR number recorded in section 12 |
| Commit | see the commit id recorded in section 12 |

### 10.3 Prior addendum identifiers

Addendum 009: branch `infra/batch-010-addendum-009-provider-access-and-pricing`, PR #38, commits `8a25fa3` and `bf72e06`. The three corrections in section 0 were applied to that report on this branch, so the corrected Addendum 009 report ships with this addendum.

---

## 11. Readiness by system

| System | Configuration state | Readiness |
| --- | --- | --- |
| **ARMA System 360** | Environment isolation corrected on five projects; three projects given missing backend and Clerk bindings; one broken domain rebound; production endpoint correction prepared but not applied | Blocked on D-010-01, D-010-02, D-010-03, D-010-05 |
| **OPERON CRM** | Live at `app.operoncrm.com` against `groovy-mouse-304`. No correction required. Preview and development Convex target unverified. | Ready for pricing approval subject to D-010-11 |
| **PATCHES DEFENCE** | Live at `app.patchesdefense.com`. No correction applied. Two divergent price tables. | Blocked on D-010-07, D-010-08, D-010-09 |
| **ARMA Cannabis System** | Vercel project has zero environment variables and no custom domain. Clerk application and Convex project exist. | Blocked by repository access and Clerk credentials — D-010-06 |
| **TAYA** | Live at `app.fstsclientsystem.com` against `uncommon-cobra-336`. `matayarma.com` unbound. | Ready except D-010-13 |
| **SERVEXA** | DNS defect fixed (CFG-010-09); `app.portalservexa.com` now serves 307 to `/portal`. Sentry project missing. | Ready except monitoring |
| **Law Shield** | Live at `app.armalawshield.com` against `perfect-capybara-241`. ARMA integration present but switched off. | Ready — partner-owned |

### 11.1 Per-system configuration detail

**ARMA System 360.** Twelve Vercel projects: `arma-sentinel`, `arma-command-center`, `arma-alert`, `arma-domus`, `arma-attorney-portal`, `arma360-admin`, `arma360-partner`, `arma360-schools`, `arma360-municipal`, `arma360-healthcare`, `arma-system-360-platform`, `arma-system-360-website`. Convex `wry-starling-882` (production, shared); no development deployment exists. Clerk `prepared-molly-42.clerk.accounts.dev` with a `pk_test_` publishable key. Domain status: `sentinel.`, `command.`, `alert.`, `domus.`, `admin.`, `partner.`, `app.schools.`, `municipal.`, `www.` and the apex all return 200; `app.healthcare.` returns 200 after CFG-010-10; `app.arma360systems.com` returns 404 because no project is bound to that hostname; `arma-attorney-portal` has no custom domain and serves only `arma-attorney-portal.vercel.app`. No R2 or storage binding on any ARMA project. No Sentry DSN on any ARMA project. Not monitored by UptimeRobot.

**OPERON CRM.** Project `operon-crm` (`prj_bAOFwWFG4eNNCSBlt3VAvae7AHeS`), framework vite, domains `app.operoncrm.com` and `operon-crm.vercel.app`. Environment: `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_CONVEX_URL`, `VITE_PUBLIC_APP_NAME`. Marketing project `operon-marketing` serves `operoncrm.com` and `www.operoncrm.com`. Convex `groovy-mouse-304` is live and confirmed present in the production bundle at `app.operoncrm.com`. `VITE_CONVEX_URL` targets production, preview and development; the value is an encrypted envelope and cannot be read with `decrypt=false`, so the preview and development targets could not be confirmed as pointing at a non-production deployment — a residual isolation risk. No Sentry, no UptimeRobot.

**PATCHES DEFENCE.** Project `patches-system` (`prj_KYgDSVjVQTnLfAECpS6tdrrfkPgu`), framework nextjs, domains `app.patchesdefense.com` and `patches-o539.vercel.app`. Marketing project `patches-website` serves `patchesdefense.com` and `www.patchesdefense.com`; its latest production deployments are CANCELED by "Ignored Build Step command returned exit code 0", though the site serves 200. Environment: `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY`, `EXPO_PUBLIC_CONVEX_URL`, `ARMA_PARTNER_CLIENT_ID`, `ARMA_PARTNER_CLIENT_SECRET`, `NEXT_PUBLIC_SITE_URL`, `VERCEL_PREVIEW_FEEDBACK_ENABLED`. `NEXT_PUBLIC_CONVEX_URL` is on production only; `EXPO_PUBLIC_CONVEX_URL` is on production and preview and its value is sensitive and cannot be read. No Sentry, no UptimeRobot.

**TAYA.** Project `taya-system` (`prj_zQ7iyIhAOw5SyIaQp5xu3Oy101W1`), domains `app.fstsclientsystem.com` and `preview.app.fstsclientsystem.com`. Environment: `CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PROXY_URL`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_CONVEX_URL`. Convex `uncommon-cobra-336` is live and confirmed in the production bundle; the repository pins production to `uncommon-cobra-336` in `.github/workflows/manual-convex-prod-deploy.yml`. Website project `taya-website` serves `fstsclientsystem.com` and `www.fstsclientsystem.com`. `matayarma.com` is registered in the Vercel account with a wildcard DNS record but is not bound to any project and returns 404. Internal system — not a standalone commercial product. No Sentry, no UptimeRobot.

**SERVEXA.** Project `portal-servexa-system` (`prj_CDUyecieFiCJThcvhuu51oHRm3dh`), framework nextjs, 22 environment variables including `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `NEXT_PUBLIC_CONVEX_URL`, `CLERK_SECRET_KEY`, `NEXT_PUBLIC_SENTRY_DSN`, `SENTRY_AUTH_TOKEN`, `SENTRY_ORG`, `SENTRY_PROJECT`, `RESEND_API_KEY`, `FSTS_ALERT_FROM_EMAIL`, `FSTS_ALERT_TO_EMAIL`, `REGIVANTA_DEMO_FROM_EMAIL`, `REGIVANTA_DEMO_TO_EMAIL`, `GITHUB_ACCESS_TOKEN`, `CLERK_JWT_ISSUER_DOMAIN`, the four `NEXT_PUBLIC_CLERK_*_URL` entries, `CONVEX_DEPLOYMENT`, `FSTS_DEFAULT_TENANT_SLUG`, `FSTS_PLATFORM_OWNER_EMAIL` and `NEXT_PUBLIC_APP_URL`. The `SENTRY_*` variables are present but the Sentry organisation contains only `qualivanta-system` and `regivanta-system`, so the SERVEXA Sentry project does not exist yet. Internal system — not a standalone commercial product. DNS fixed by CFG-010-09. No UptimeRobot.

**Law Shield.** Project `lawshield-system` (`prj_KxtUIBywtzeSOMtJt10FbLQnhA67`), domains `app.armalawshield.com` and `lawshield-system.vercel.app`. Environment: `ARMA_TO_LAW_SHIELD_HMAC_SECRET`, `CLERK_SECRET_KEY`, `LAW_SHIELD_ARMA_INTEGRATION_DISABLED`, `LAW_SHIELD_INTEGRATION_PROCESSOR_TOKEN`, `LAW_SHIELD_INTEGRATION_PROCESSOR_URL`, `LAW_SHIELD_TO_ARMA_HMAC_SECRET`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `VITE_CLERK_PUBLISHABLE_KEY`, `VITE_CONVEX_URL`. Convex `perfect-capybara-241` is live and confirmed in the production bundle. The HMAC-signed ARMA integration variables are on production only and `LAW_SHIELD_ARMA_INTEGRATION_DISABLED` is set, so the integration is present but switched off. Website project `law-shield-website` serves `armalawshield.com` and `www.armalawshield.com`. Partner-owned; Custom quote. No Sentry, no UptimeRobot.

---

## 12. Evidence and rollback procedures

### 12.1 Evidence files

| File | Purpose |
| --- | --- |
| `config/pricing-evidence-chat2-batch010-addendum010.json` | Complete machine-readable evidence: provider access, DNS ownership, configuration applied, environment isolation, geofence reconciliation, Cannabis bindings, per-system configuration, monitoring, commercial pricing, owner decisions, blockers, readiness, identifiers. |
| `docs/operations/BATCH-010-ADDENDUM-010-PORTFOLIO-CONFIGURATION-EXECUTION-AND-SYSTEM-ISOLATION-REPORT.md` | This report. |
| `docs/operations/ARMA-GEOFENCE-PROJECT-1824179-RETIREMENT-EVIDENCE.md` | Retirement evidence for Convex project 1824179 / `precise-roadrunner-520`. |
| `docs/operations/ARMA-ENVIRONMENT-ISOLATION-PROPOSAL.md` | Isolated development deployment proposal and production correction PROP-010-01. |
| `docs/operations/CONVEX-PROJECT-INVENTORY.md` | Updated with the addendum 010 Convex findings. |
| `docs/operations/BATCH-010-ADDENDUM-009-PROVIDER-ACCESS-AND-COMMERCIAL-INVENTORY-REPORT.md` | Corrected in place (date, GitHub scope, Cloudflare item). |
| `config/integrations.json` | `batch010Addendum010` block added. |

### 12.2 Rollback per change

| ID | Rollback |
| --- | --- |
| CFG-010-01 | Re-create `VITE_CONVEX_URL` with target `[preview, development]` on `arma-sentinel`. Not recommended: this restores the isolation defect. |
| CFG-010-02 | Re-create `VITE_CONVEX_URL` with target `[preview, development]` on `arma-command-center`. Not recommended. |
| CFG-010-03 | PATCH env `zBTI5hLXozb9Autq` target back to `[production, preview, development]`. |
| CFG-010-04 | PATCH env `nyRowwIEnatM8QtC` target back to `[production, preview, development]`. |
| CFG-010-05 | PATCH env `YZwrxnXQwazRqR0x` target back to `[production, preview, development]`. |
| CFG-010-06 | DELETE the `VITE_CONVEX_URL` and `VITE_CLERK_PUBLISHABLE_KEY` entries from `arma360-admin`. |
| CFG-010-07 | DELETE the same two entries from `arma360-partner`. |
| CFG-010-08 | DELETE the same two entries from `arma360-schools`. |
| CFG-010-09 | DELETE DNS record uid `rec_7e3c0e4d8413450a1f73fc73` from the `portalservexa.com` zone. |
| CFG-010-10 | DELETE the domain `app.healthcare.arma360systems.com` from `arma360-healthcare` and re-add `app.healthcare.arma360system.com`. Not recommended: the domain cannot resolve. |

### 12.3 Verification method

Every applied change was verified by reading the provider state back after the write. Environment-variable changes were verified by `GET /v9/projects/{id}/env?decrypt=false` and confirmed to show exactly one `VITE_CONVEX_URL` per ARMA project with target `[production]`. The DNS change was verified by authoritative `dig @ns1.vercel-dns.com`, by `GET /v6/domains/{domain}/config` reporting `misconfigured: false`, and by an HTTPS request returning the expected redirect or 200 with a matching certificate CN. The domain rebinding was verified by the same three checks. Production bundle contents were verified by fetching the bundle URL and counting occurrences of the endpoint strings.

### 12.4 Commit and pull request

- Repository: `thefsts/fsts-ai-hub`
- Branch: `infra/batch-010-addendum-010-portfolio-configuration-execution`
- Base: `infra/batch-010-addendum-009-provider-access-and-pricing` (`bf72e06`)
- Pull request: **#40** — https://github.com/thefsts/fsts-ai-hub/pull/40
- Content commit: **`4955138`** — "config(batch-010): addendum 010 - portfolio configuration execution and system isolation"
- Identifier-recording commit: the commit that adds this section's PR number and commit id to the report and to `identifiers` in the evidence JSON; it follows `4955138` on the same branch.

---

**End of Addendum 010 report.**
