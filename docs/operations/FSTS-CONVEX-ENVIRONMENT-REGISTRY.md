# FSTS Convex Environment Registry (authoritative)

**Owner identity:** `thefsts <amorebey@gmail.com>`
**Team:** Convex team `447824` (`ARMA`)
**Verified:** 2026-12-29 against the live Convex Management API; **re-verified 2026-12-30**
(Addendum 028) for deployment state, Clerk bindings and backups; **re-verified 2026-12-30 19:28 UTC**
(Addendum 031) for core deployment revisions, kill-switch state and AI Hub connector configuration;
**re-verified 2026-12-30 22:10 UTC** (Addendum 032) for the governed principal-authorization update
path and API Hub binding pre-state; **re-verified 2027-01-02 01:30 UTC** (Addendum 033A) for the
owner-approved development tenant authorization of QUALIVANTA and REGIVANTA and a live backup
re-inventory; **re-verified 2027-01-02 02:00 UTC** (Batch 011) for the Compliance Core bootstrap
resolution, the executed backup rotation, the 36-deployment / 29-backup inventory, the Chat 2
Addendum 029 handoff and the provider/activation states
**Supersedes:** every earlier inventory in Addendum 020/021 operational documents, and the
"previous environment assignment" column of the Addendum 022A correction report.

This file is the single centralized registry for Convex projects, deployments, environment
assignments, Vercel bindings and backup identity. Any operational document that disagrees with
this file is stale and must be corrected rather than cited.

## 1. Verification method

Every row below was read from the live API on 2026-12-29, not inferred from documentation:

- `GET https://api.convex.dev/v1/teams/447824/projects` — 22 projects, each with
  `devDeploymentName`, `prodDeploymentName`, `devDeploymentReference`, `prodDeploymentReference`.
- `GET https://api.convex.dev/v1/deployments/{name}` — 35 deployments, each with
  `deploymentType` (`dev` | `prod`), `reference` (`dev/amorebey` | `dev/standalone` |
  `production`), `isDefault`, `projectId`, `id`, `createTime`, `lastDeployTime`, `region`,
  `deploymentUrl`.
- `GET https://{deployment}.convex.cloud/api/v1/backups` — backup identity, state, size and
  expiration for all 35 deployments.
- `GET https://api.vercel.com/v9/projects` + `/v9/projects/{id}/env` — 57 Vercel projects and
  their Convex/Clerk environment variables and targets.
- `GET https://api.vercel.com/v13/deployments/{id}` — the `build.env` list actually wired into
  each deployment build.

There is **no** team-wide deployment listing endpoint in the Convex Management API
(`/v1/projects/{id}/deployments`, `/v1/teams/{id}/deployments` and `/v1/deployments?projectId=`
all return 404). Enumeration is therefore project-by-project plus per-deployment lookup.

## 2. Corrected environment assignment — 22 projects, 36 deployments

The 12 systems in the owner's corrected inventory are rows 1–12. Rows 13–22 are the remaining
team projects, included so the registry is complete. `—` means **not provisioned**.

| #   | Project (slug)                                 | projectId | Dev deployment            | Dev ref                        | Dev last deploy      | Prod deployment             | Prod last deploy     |
| --- | ---------------------------------------------- | --------- | ------------------------- | ------------------------------ | -------------------- | --------------------------- | -------------------- |
| 1   | FSTS Compliance Core (`fsts-compliance-core`)  | 3046274   | `dusty-kookabura-339`     | `dev/amorebey`                 | 2026-12-30 18:23 UTC | —                           | —                    |
| 2   | FSTS API Hub (`FSTS_API_Hub`)                  | 3046278   | `merry-mockingbird-631`   | `dev/amorebey`                 | 2026-12-29 22:09 UTC | —                           | —                    |
| 3   | FSTS AI Hub (`fsts-ai-hub`)                    | 3045957   | `standing-dotterel-776`   | `dev/amorebey`                 | 2026-12-30 18:12 UTC | —                           | —                    |
| 4   | FSTS QUALIVANTA (`qualivanta`)                 | 2890657   | `optimistic-caiman-593`   | `dev/amorebey`                 | 2026-12-29 16:58 UTC | `helpful-woodpecker-132`    | never                |
| 5   | FSTS REGIVANTA (`fsts-REGIVANTA`)              | 2873550   | `vivid-pony-158`          | `dev/amorebey`                 | 2026-12-29 16:55 UTC | `perfect-ferret-465`        | never                |
| 6   | ARMA System 360 (`arma-platform`)              | 1799071   | `striped-lemur-561`       | `dev/amorebey`                 | 2026-12-29 23:29 UTC | `wry-starling-882`          | 2026-09-29 13:55 UTC |
| 7   | FSTS OPERON CRM (`operon-crm`)                 | 1818848   | `nautical-buffalo-821`    | `dev/amorebey`                 | 2026-12-29 23:16 UTC | `groovy-mouse-304`          | 2026-09-29 07:55 UTC |
| 8   | PATCHES DEFENCE (`patches`)                    | 2888066   | `combative-peacock-959`   | `dev/amorebey`                 | 2026-12-29 23:19 UTC | `handsome-gopher-116`       | 2026-09-29 04:03 UTC |
| 9   | ARMA Cannabis System (`ARMA_Cannabis_System`)  | 3096074   | `gregarious-seahorse-139` | `dev/standalone` (non-default) | 2026-12-29 22:45 UTC | `proficient-marmot-12`      | never                |
| 10  | FSTS TAYA (`Taya`)                             | 2527710   | `clean-marlin-94`         | `dev/amorebey`                 | 2026-12-29 22:45 UTC | `uncommon-cobra-336`        | 2026-09-22 00:42 UTC |
| 11  | FSTS SERVEXA (`SERVEXA`)                       | 2866614   | `wooden-eel-922`          | `dev/amorebey`                 | 2026-12-30 14:42 UTC | `whimsical-ibex-864`        | never                |
| 12  | Law Shield (Partner System) (`law-shield`)     | 3095920   | `modest-aardvark-280`     | `dev/amorebey`                 | never                | `perfect-capybara-241`      | 2026-09-29 05:14 UTC |
| 13  | APEX TRIBUTUM AI (`apex-tributum-ai`)          | 1809949   | `cheery-jaguar-311`       | `dev/amorebey`                 | never                | `ceaseless-hummingbird-357` | never                |
| 14  | ARMA Core Secure (`arma-core-secure`)          | 1824171   | `robust-jaguar-701`       | `dev/amorebey`                 | never                | —                           | —                    |
| 15  | ARMA Geofence (`arma-geofence`)                | 1824179   | `precise-roadrunner-520`  | `dev/amorebey`                 | never                | —                           | —                    |
| 16  | Be Secure Services (`be-secure-services`)      | 2484756   | `doting-puffin-606`       | `dev/amorebey`                 | 2026-06-29 03:31 UTC | —                           | —                    |
| 17  | Civic Stone Tax (`civiv-stone-tax-site`)       | 1924841   | —                         | —                              | —                    | `cautious-peacock-467`      | never                |
| 18  | Euphoric LS (`euphoric-ls`)                    | 1818887   | `elated-chameleon-623`    | `dev/amorebey`                 | never                | —                           | —                    |
| 19  | FSTS Corporate Website Leads (`fsts-with-crm`) | 1818837   | `tidy-dachshund-729`      | `dev/amorebey`                 | never                | `vivid-toad-57`             | 2026-05-15 20:32 UTC |
| 20  | Goodie Box (`goodie-box`)                      | 2069538   | —                         | —                              | —                    | `laudable-parakeet-367`     | never                |
| 21  | LoanExis Website (`loanexis-website`)          | 1825700   | `gregarious-stoat-477`    | `dev/amorebey`                 | never                | `chatty-octopus-520`        | 2026-04-08 00:10 UTC |
| 22  | SafePlay Network (`safeplay-network`)          | 1897771   | `handsome-ox-126`         | `dev/amorebey`                 | 2026-04-01 11:29 UTC | `lovable-mastiff-231`       | never                |

### 2.1 ARMA Cannabis System — the standalone development deployment

`ARMA_Cannabis_System` (projectId `3096074`) has `devDeploymentName: null` and
`devDeploymentReference: null`. It nevertheless has a real development deployment that is **not**
attached to the project's default dev reference:

- `gregarious-seahorse-139` — `deploymentType: "dev"`, `reference: "dev/standalone"`,
  `isDefault: false`, `id: 5760128`, `projectId: 3096074`, `region: aws-us-east-1`,
  `class: s16`, `createTime` 2026-09-28, `lastDeployTime` 2026-09-28 20:35 UTC,
  `deploymentUrl: https://gregarious-seahorse-139.convex.cloud`.

This deployment is the existing Cannabis development candidate. It must not be recreated, and no
duplicate Cannabis project or development deployment may be created. See
`BATCH-009-ADDENDUM-022A-ENVIRONMENT-INVENTORY-CORRECTION.md` §5 for its inspected schema,
function surface and deployment history.

### 2.2 Clerk configuration and repository revision (Addendum 026, verified 2026-12-29)

Clerk identity binding per core deployment (read live from Convex env):

| System          | Dev deployment          | Dev Clerk issuer / state                                                                                                                                                                                                                                                                                                                                       | Prod deployment          | Prod Clerk issuer                                   |
| --------------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | --------------------------------------------------- |
| Compliance Core | `dusty-kookabura-339`   | **ACTIVATED 2026-12-30** \u2014 `auth.config.ts` live with `https://content-eel-9091.clerk.accounts.dev` (audience `convex`); `FSTS_AUTH_ISSUER_DOMAIN` + `FSTS_BOOTSTRAP_OWNER_IDENTITY` set; **bootstrap EXECUTED 2026-12-30 16:58:52 UTC** \u2014 tenant `fsts-internal`, principal `fsts-owner-curtis-weems` (`FSTS_OWNER_ADMIN`, ACTIVE), marker consumed | \u2014                   | \u2014                                              |
| API Hub         | `merry-mockingbird-631` | `ARMA_TRUSTED_ISSUER` = `https://content-eel-9091.clerk.accounts.dev` (Addendum 030); no `auth.config.ts` (all functions internal)                                                                                                                                                                                                                             | \u2014                   | \u2014                                              |
| AI Hub          | `standing-dotterel-776` | no Clerk binding \u2014 service-to-service ECDSA P-256 signed requests; Addendum 030 connector env set (`API_HUB_BASE_URL`, `COMPLIANCE_HUB_BASE_URL`, `AUTH_ISSUER_URL`; outbound delivery false, paid model execution false)                                                                                                                                 | \u2014                   | \u2014                                              |
| QUALIVANTA      | `optimistic-caiman-593` | `https://premium-alien-8453.clerk.accounts.dev` (dev instance)                                                                                                                                                                                                                                                                                                 | `helpful-woodpecker-132` | `https://clerk.app.qualivanta.tech` (live instance) |
| REGIVANTA       | `vivid-pony-158`        | `https://vast-bluejay-5262.clerk.accounts.dev` (dev instance)                                                                                                                                                                                                                                                                                                  | `perfect-ferret-465`     | `https://clerk.app.regivanta.com` (live instance)   |

**Compliance Core Core Identity activation (2026-12-30, owner-authorized).** On
`dusty-kookabura-339` the approved provider is live. **Addendum 029 (2026-12-30 16:58:52 UTC): the
single-use owner bootstrap was executed** with the owner's verified Clerk JWT
(`https://content-eel-9091.clerk.accounts.dev|user_3OAR4bVznxZjAYs3v2JFQUFjZ9N`, audience `convex`).
`bootstrap:status` now reports `authIssuerConfigured: true`, `ownerIdentityConfigured: true`,
`initialized: true`, `consumedAt: 1798649932559`, `blockingTenantCount: 1`,
`syntheticProbeTenantCount: 1`, `tenantCount: 2`. Created: tenant `fsts-internal` (`FSTS_INTERNAL`,
ACTIVE), principal `fsts-owner-curtis-weems` (HUMAN, ACTIVE, bound to the verified token
identifier), membership, `FSTS_OWNER_ADMIN` role assignment (`TENANT`/`fsts-internal`), `bootstrap`
marker, and one `bootstrap.initialize` audit event. The suspended `SYNTHETIC_PROBE` tenant
(`probe-synthetic-f782270c`) and the three earlier audit events are preserved. A replay is rejected
(`administrative bootstrap has already been consumed`); the seven live unauthorized-caller cases
remain rejected. `serviceIdentities`, `apiServiceContracts`, `serviceIdentityRegistry`, `products`
and `onboardings` are still empty and `ARMA_TRUSTED_ISSUER` is still unset on
`merry-mockingbird-631` — the next governed step. No backup was created (both manual slots full);
no production activation; no other Clerk application touched. See
`docs/operations/BATCH-009-ADDENDUM-029-SECURE-DEVELOPMENT-OWNER-BOOTSTRAP.md` and ADR-0005 §3.7 in
`thefsts/FSTS-COMPLIANCE-CORE`.

**Addendum 030 (2026-12-30, governed development-only service provisioning).** On
`dusty-kookabura-339` the ARMA API Hub service identity `ARMA_API_HUB` is provisioned: principal
`svc-arma-api-hub` (SERVICE, ACTIVE), service identity `ARMA_API_HUB` (product `ARMA_API_HUB`,
scope `api:invoke`, ACTIVE), `SERVICE_IDENTITY` role assignment scoped `TENANT`/`fsts-internal`,
ACTIVE membership, onboarding registry record (`allowedEnvironments ["development"]`,
`allowedProducts ["ARMA_API_HUB","QUALIVANTA","REGIVANTA"]`, `allowedTenants ["fsts-internal"]`,
`allowedScopes ["audit:write","evidence:write","runtime:read","verification:write"]`), an
independent HMAC-SHA256 credential reference `credref:ARMA_API_HUB` (digest recorded; secret in
`FSTS_API_SECRET_ARMA_API_HUB`, never disclosed), 26 `apiServiceContracts` (`service::<op>`, v1,
`allowedEnvironments ["development"]`), 3 product registrations (ARMA_API_HUB, QUALIVANTA,
REGIVANTA), 9 tenant bindings and 5 ACTIVE onboarding records. The transport adapter is configured
against `dusty-kookabura-339`; the live integration verification passed **25/25** checks
(authentication, integrity, freshness, replay, cross-tenant denial, scope enforcement, product and
environment binding, revocation, audit persistence) with synthetic development data. The Compliance
Core kill switch is not engaged (health-report field `killSwitchEngaged: false`); the two API Hub
service kill switches (`svc-regivanta-production-assurance`, `svc-qualivanta-release-assurance`)
remain **ENGAGED** and were not released. On `standing-dotterel-776` the unblocked AI Hub connector
env is set (`API_HUB_BASE_URL`, `COMPLIANCE_HUB_BASE_URL`, `AUTH_ISSUER_URL`,
`API_HUB_OUTBOUND_DELIVERY_ENABLED=false`, `MODEL_GATEWAY_PAID_EXECUTION_ENABLED=false`); the AI
Hub credential refs remain unset (no AI Hub service identity provisioned). Honest findings: a fully
valid governed call passes every security stage but fails closed at the terminal dispatch
(`INTERNAL_FAILURE`) because the runtime dispatcher re-resolves a Clerk identity; the onboarding
denial code is not mapped in the service taxonomy (collapses to `INTERNAL_FAILURE`). See
`docs/operations/BATCH-009-ADDENDUM-030-GOVERNED-FOUNDATIONAL-SERVICE-PROVISIONING.md`.

Candidate repository revisions (all five core PRs OPEN, MERGEABLE, CI green):

| System          | Repository                     | PR   | Head commit | Branch                                                        |
| --------------- | ------------------------------ | ---- | ----------- | ------------------------------------------------------------- |
| Compliance Core | `thefsts/FSTS-COMPLIANCE-CORE` | #53  | `a637a63`   | `fix/batch009-addendum026-core-identity-activation-candidate` |
| API Hub         | `thefsts/arma-api-hub`         | #24  | `00c0469`   | `feat/batch009-addendum019-compliance-core-transport`         |
| AI Hub          | `thefsts/fsts-ai-hub`          | #50  | `da07466`   | `integration/batch009-addendum019-ai-hub-reconciliation`      |
| QUALIVANTA      | `thefsts/qualivanta`           | #101 | `55b482e`   | `fix/batch009-addendum016-qualivanta-convex-deploy`           |
| REGIVANTA       | `thefsts/regivanta`            | #63  | `06edf02`   | `fix/batch009-addendum016-convex-module-names`                |

### 2.3 Portfolio Clerk bindings and Vercel additions (Chat 2, Addenda 024/026, verified 2026-12-30)

Chat 2 owns the portfolio systems outside the three core hubs. Its Addendum 024/026 changes were
read from `origin/infra/batch-010-addendum-026-p0-portfolio-repairs` (`d46029a`, 2026-12-30 14:51
UTC) and from the live Convex env of each deployment, and are recorded here so the registry stays
the single source of truth:

| System          | Dev deployment            | Dev Clerk issuer (`CLERK_JWT_ISSUER_DOMAIN`)     | Last deploy          | State of change                                                       |
| --------------- | ------------------------- | ------------------------------------------------ | -------------------- | --------------------------------------------------------------------- |
| ARMA System 360 | `striped-lemur-561`       | `https://prepared-molly-42.clerk.accounts.dev`   | 2026-12-29 23:29 UTC | deployed; PR #39 open, unmerged (`0412d6c`)                           |
| OPERON CRM      | `nautical-buffalo-821`    | `https://possible-tadpole-35.clerk.accounts.dev` | 2026-12-29 23:16 UTC | issuer corrected and redeployed; PR #140 open, unmerged               |
| PATCHES DEFENCE | `combative-peacock-959`   | `https://mature-phoenix-1255.clerk.accounts.dev` | 2026-12-29 23:19 UTC | deployed; 167/167 tests                                               |
| SERVEXA         | `wooden-eel-922`          | `https://brief-gannet-3507.clerk.accounts.dev`   | 2026-12-30 14:42 UTC | deployed; Vercel preview/development Clerk vars added                 |
| TAYA            | `clean-marlin-94`         | preserved (no change)                            | 2026-12-29 22:45 UTC | `taya-system` preview/development Clerk vars added                    |
| ARMA Cannabis   | `gregarious-seahorse-139` | `https://firm-muskox-5407.clerk.accounts.dev`    | 2026-12-29 22:45 UTC | env set but **not redeployed**; Vercel preview/development vars added |
| Law Shield      | `modest-aardvark-280`     | intact (no change)                               | never                | no change                                                             |

Vercel projects touched by Chat 2: `portal-servexa-system` (`prj_CDUyecieFiCJThcvhuu51oHRm3dh`),
`portalservexa-website` (`prj_SG3oHCBsLChsgEdeXZZPHRzN8Lj6`), `taya-system`
(`prj_zQ7iyIhAOw5SyIaQp5xu3Oy101W1`), `arma-cannabis-security-logistics`
(`prj_vMlRBamHJeB1OdXizWGSgH2sC0WP`) — preview/development Clerk variables only; no production
variable was changed and no R2 variable was added. No temporary deploy keys remain.

**Chat 2 owner actions still open (not Chat 1 scope):** ARMA production Clerk instance (8 ARMA
Vercel projects + `wry-starling-882` bind test against Clerk `prepared-molly-42`), ARMA Cannabis
candidate integration (`operon-crm` branch `integrate/cannabis-phase2-final` @ `9700b86`),
Cannabis dashboard-only backup refresh, and `taya-website` (`prj_rGehufk9VI5Jwu4vIlyoCLYldtAh`)
environment confirmation.

### 2.4 Addendum 031 — governed foundational integration (verified 2026-12-30 19:28 UTC)

Read live from the Convex Management API and the deployments' own functions. Development only; no
production activation; no kill switch released; no paid AI execution.

**Deployment revisions (match the reviewed candidates):**

| Deployment                        | Project | Type / ref           | Last deploy (UTC)   | Candidate                                                                   |
| --------------------------------- | ------- | -------------------- | ------------------- | --------------------------------------------------------------------------- |
| `dusty-kookabura-339` (Core)      | 3046274 | dev / `dev/amorebey` | 2026-12-30 18:23:02 | Core repair `a637a63` (clean revert of temp instrumentation, then redeploy) |
| `merry-mockingbird-631` (API Hub) | 3046278 | dev / `dev/amorebey` | 2026-12-29 22:09:00 | no runtime change in Addendum 031; test-only commit `00c0469`               |
| `standing-dotterel-776` (AI Hub)  | 3045957 | dev / `dev/amorebey` | 2026-12-30 18:12:00 | AI Hub connector commit `da07466`                                           |

**Configuration state (live):**

- API Hub `killSwitches`: 2 records, both `engaged: true` (`svc-regivanta-production-assurance`,
  `svc-qualivanta-release-assurance`), reason "Batch 009 Addendum 003 - fail-closed development
  default; no production activation". Not released.
- API Hub service `svc-fsts-ai-hub` ACTIVE, `killSwitchEngaged: false`; credential version v1 ACTIVE
  (key `local-dev-key-fsts-ai-hub-0001`); ACTIVE principal authorization
  `pn748hkkcy2bmj9vfe7kymz0w98n2aen` (tenant `fsts-internal`). QUALIVANTA/REGIVANTA credential
  versions v1 ACTIVE; their principal authorizations ACTIVE with empty tenant scope (owner-gated).
- AI Hub `apiHub:describeRuntime`: `apiHubConfigured: true`, `apiHubOutboundDeliveryEnabled: false`,
  `paidModelExecutionEnabled: false`, `destination: fsts-api-hub`,
  `keyId: local-dev-key-fsts-ai-hub-0001`, `serviceId: svc-fsts-ai-hub`,
  `apiHubRef: credref:fsts-ai-hub`.
- AI Hub `complianceCore:health`: `status: AVAILABLE`, `killSwitchEngaged: false`,
  `contractVersion: 1.0.0`.
- AI Hub `apiHub:deliverServiceRequest` (probe `corr-addendum031-final-probe`): fail-closed
  `OUTBOUND_DISABLED`, no network request.
- Compliance Core: `FSTS_AI_HUB` service identity provisioned through governed owner-JWT mutations
  (principal `s97a4k16tfknmw5gk6zahgw9cs8n3cr5`, service identity
  `vn7dazmce8jr76fq8ex3nvw78d8n2hqf`, membership `r57cvczbc0c4kd5xhn773mz6z58n2k3w` created via
  `provisionServiceMembership`, onboarding `onb:si:FSTS_AI_HUB` ACTIVE, credential ref
  `credref:fsts-ai-hub`); `ARMA_API_HUB` membership reconciled non-destructively
  (`created: false, reconciled: true`).

**Live integration matrix: 34/34** (API Hub → Core 8/8, AI Hub → Core 8/8, AI Hub → API Hub 6/6,
revocation + audit persistence 12/12), all synthetic development data. Full detail:
`docs/operations/BATCH-009-ADDENDUM-031-GOVERNED-FOUNDATIONAL-INTEGRATION-CLOSEOUT.md`.

### 2.5 Addendum 032 — governed principal-authorization update path (verified 2026-12-30 22:10 UTC)

Addendum 032 closes the Addendum 031 §6 item 2 blocker: there was no governed update path for an
existing ACTIVE `principalAuthorizations` binding, so the QUALIVANTA and REGIVANTA product service
principals could not be tenant-scoped without a destructive revoke-and-recreate.

**Candidate (stacked on the Addendum 031 candidate):**

| System  | Repository             | PR  | Head commit | Branch                                                     |
| ------- | ---------------------- | --- | ----------- | ---------------------------------------------------------- |
| API Hub | `thefsts/arma-api-hub` | #25 | `4cd7506`   | `feat/batch009-addendum032-principal-authorization-update` |

Base of PR #25 is `feat/batch009-addendum019-compliance-core-transport` (Addendum 031 candidate,
PR #24); the diff is Addendum 032 only. CI run `52849675997` **success** on `4cd7506` (dispatched
manually because CI triggers only on PRs to `main`).

**Change:** new internal `principalAuthorizations:update` mutation — patches an existing ACTIVE,
non-global binding's `roles` / `systemIds` / `serviceIds` / `tenantIds` / `customerRefs` /
`capabilities` / `environments` in place. Global bindings → `CONFLICT` (bootstrap-only); non-ACTIVE
→ `CONFLICT`; SERVICE + `admin` → `VALIDATION_FAILED`; empty `roles` or no mutable field →
`VALIDATION_FAILED`; unknown principal → `NOT_FOUND`; audited as
`principalAuthorization.update` with `changedFields` + `reason` (`changedFields` added to the
redaction allow-list, field names only). 8 new tests; full API Hub suite 243 pass.

**Deployment:** API Hub dev `merry-mockingbird-631` redeployed from `4cd7506` at 22:10 UTC.
Non-destructive probe `principalAuthorizations:update` with `principalId=__addendum032_probe__`
returned `NOT_FOUND` (function reachable, no state change).

**Binding pre-state (read-only, 22:10 UTC):**

| Principal                            | Type    | Roles   | State  | tenantIds       |
| ------------------------------------ | ------- | ------- | ------ | --------------- |
| `svc-fsts-ai-hub`                    | SERVICE | service | ACTIVE | `fsts-internal` |
| `svc-regivanta-production-assurance` | SERVICE | service | ACTIVE | _(empty)_       |
| `svc-qualivanta-release-assurance`   | SERVICE | service | ACTIVE | _(empty)_       |

Both API Hub kill switches remain **engaged**; AI Hub outbound delivery remains **disabled**; paid
model execution remains **disabled**. Tenant scoping of QUALIVANTA/REGIVANTA is now a single
governed `principalAuthorizations:update` call per product — still owner-gated (owner must choose
the development tenant IDs). Full detail:
`docs/operations/BATCH-009-ADDENDUM-032-GOVERNED-PRINCIPAL-AUTHORIZATION-UPDATE.md`.

### 2.6 Addendum 033A — approved development tenant authorization (verified 2027-01-02 01:30 UTC)

Batch 009 Addendum 033A: the owner approved `fsts-internal` as the internal **development** tenant
for QUALIVANTA and REGIVANTA. The authorization was applied through the governed Addendum 032
`principalAuthorizations:update` path (PR #25) plus a new governed `services:setAuthorizedTenantIds`
mutation, so tenant isolation is enforced by the policy engine rather than left as a no-op.

**Candidate (stacked on the Addendum 031 candidate):**

| System  | Repository             | PR  | Head commit | Branch                                                     |
| ------- | ---------------------- | --- | ----------- | ---------------------------------------------------------- |
| API Hub | `thefsts/arma-api-hub` | #25 | `d22eda9`   | `feat/batch009-addendum032-principal-authorization-update` |

CI run `53228763550` **success** on `d22eda9` (dispatched manually; CI triggers only on PRs to
`main`). API Hub dev `merry-mockingbird-631` redeployed from `d22eda9` at 2027-01-02 01:22 UTC.

**Change:** new internal `services:setAuthorizedTenantIds` mutation — sets a service record's
`authorizedTenantIds` in place (NOT_FOUND if unknown; empty list → `VALIDATION_FAILED`; unchanged →
`VALIDATION_FAILED`), audited as `service.setAuthorizedTenantIds` with `tenantId` (joined) + `reason`.
5 new tests; full API Hub suite 248 pass. The policy engine only enforces tenant isolation when
`authorizedTenantIds` is non-empty, so this closes the gap where QUALIVANTA/REGIVANTA requests were
not tenant-restricted.

**Governed updates executed (actor `fsts-owner-addendum-033a`, reason "Batch 009 Addendum 033A -
owner-approved fsts-internal development tenant scope"):**

| Table                     | Principal / service                  | Before                    | After                                                 |
| ------------------------- | ------------------------------------ | ------------------------- | ----------------------------------------------------- |
| `principalAuthorizations` | `svc-qualivanta-release-assurance`   | tenantIds `[]`, envs `[]` | tenantIds `["fsts-internal"]`, envs `["DEVELOPMENT"]` |
| `principalAuthorizations` | `svc-regivanta-production-assurance` | tenantIds `[]`, envs `[]` | tenantIds `["fsts-internal"]`, envs `["DEVELOPMENT"]` |
| `services`                | `svc-qualivanta-release-assurance`   | authorizedTenantIds `[]`  | authorizedTenantIds `["fsts-internal"]`               |
| `services`                | `svc-regivanta-production-assurance` | authorizedTenantIds `[]`  | authorizedTenantIds `["fsts-internal"]`               |

**Post-state verified live:** both principals `state: ACTIVE`, `global: false`, `roles: ["service"]`,
`serviceIds` preserved, capabilities preserved (QUALIVANTA: `evidence.metadata.write`,
`verification.submit`, `compliance.read`, `telemetry.write`; REGIVANTA: `evidence.metadata.write`,
`compliance.read`, `telemetry.write`); both services `lifecycle: DEVELOPMENT`, `authorizedTenantIds:
["fsts-internal"]`, **kill switches remain engaged** (`engaged: true`). Four audit rows written
(`principalAuthorization.update` × 2, `service.setAuthorizedTenantIds` × 2), outcome SUCCESS, actor
`fsts-owner-addendum-033a`. Independent databases, Clerk instances, credentials and roles were
preserved. Full detail: `docs/operations/BATCH-009-ADDENDUM-033A-CONSOLIDATED-PROGRESS-CHECKPOINT.md`.

### 2.7 Batch 011 — final configuration completion (verified 2027-01-02 02:00 UTC)

Batch 011 reconciled the Compliance Core bootstrap, executed the owner-authorized backup rotation,
and incorporated Chat 2's Addendum 029 delivery (`thefsts/fsts-ai-hub` @ `962e2d7`) and handoff
H-029-01…H-029-07. All values below were read from the live APIs on 2027-01-02.

**Compliance Core bootstrap — discrepancy resolved (C1-P0-01).** The owner bootstrap was executed on
2026-12-30 16:58:52 UTC: `bootstrap:status` reports `initialized=true`, `consumedAt=1798649932559`.
Owner principal `fsts-owner-curtis-weems` holds `FSTS_OWNER_ADMIN` on tenant `fsts-internal`; the
synthetic probe tenant `probe-synthetic-f782270c` is SUSPENDED and preserved. The reported
"not bootstrapped / no memberships" discrepancy was a stale pre-bootstrap Addendum 028 snapshot plus
a wrong table lookup (`serviceMemberships` instead of the actual `memberships` table). No drift
exists. The stale header comment in `convex/auth.config.ts` was corrected (Core commit `a5df9ef`,
PR #53). No re-bootstrap, re-create or DB import was performed.

**Backup rotation executed (C1-P0-02, Addendum 033B).** On `dusty-kookabura-339`:

| Backup id                          | Action                             | Result                                                                                                                                           |
| ---------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `gg225xf05g8ft5yq0tx2bfneq98n0mj9` | retired (authorized)               | HTTP 200                                                                                                                                         |
| `gg2232fjnfv1z0kbsamq9729h58n3j57` | preserved                          | pre-bootstrap archive, sha256 `ff87b8e5…6453`, 40719 B                                                                                           |
| `gg2fgtfm1mhqc5q8c0bprzjhks8n8xn1` | requested fresh (storage included) | complete, 77235 B, sha256 `e0af310c…e901`, post-bootstrap state (3 principals, 2 tenants, 3 roleAssignments, 2 serviceIdentities, 3 memberships) |

Nine free-slot FSTS deployments were backed up (all complete): `proficient-marmot-12`,
`wry-starling-882`, `optimistic-caiman-593`, `vivid-pony-158`, `groovy-mouse-304`,
`handsome-gopher-116`, `perfect-ferret-465`, `uncommon-cobra-336`, `whimsical-ibex-864`. Partner and
client systems were excluded. A consolidated retirement package for nine capped FSTS deployments
(retire older / retain newer) was prepared but **not executed** — awaiting owner approval. Archive
integrity does not by itself establish native recovery, RTO or RPO.

**Live portfolio inventory (2027-01-02):** 22 projects, 36 deployments (including the standalone
Cannabis deployment), 29 backups. Core production `precious-impala-394` (projectId 3046274, prod,
createTime 2027-01-02 01:44:42 UTC) exists and has **never been deployed** — 0 backups.

**Chat 2 Addendum 029 handoff incorporated (C1-P0-09):**

| Item                                | Recorded state                                                                                                                                                                                                                                                 |
| ----------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cannabis standalone integration     | `thefsts/arma-cannabis-security-logistics` @ `4030831`, dev `gregarious-seahorse-139`, Clerk dev `firm-muskox-5407`                                                                                                                                            |
| Cannabis hub statuses               | to API Hub `declared`; to Compliance Core `declared`; to AI Hub `missing-software-functionality`; to QUALIVANTA `missing-software-functionality`; to REGIVANTA `missing-software-functionality`; `cannabis-to-lawshield` `owner-approval-required` (preserved) |
| ARMA authorization repair candidate | `thefsts/thefsts-arma-system-360-platform` @ `7a244c4` (`security/p0-01-arma-authz-repair-dec2026`)                                                                                                                                                            |
| OPERON                              | `thefsts/operon-crm` @ `6e29b3f`; dev Clerk JWT template `convex` (`jtmp_3OJEgcd7Hw0WBe6W7A6fKPVvnjh`, aud `convex`, 60 s, RS256) on `possible-tadpole-35`                                                                                                     |
| Ephemeral verification keys         | 6 dev deploy keys created and deleted (HTTP 200); preexisting keys `operoncrm`, `operon-gha-dev-2026-12-29` untouched — closed                                                                                                                                 |
| Synthetic dev artifacts             | OPERON dev Clerk users `user_3OJEg7V1ojy0sHNVf4h4TqiPEzI` / `user_3OJEsZp1DCzgNyCVhSHR2UYBZmk` (inactive); OPERON dev orgs/clients/audit rows; ARMA dev user `user_3I5lupLHpHpRoRAzHrY0SyuiXhn`; Cannabis dev synthetic rows — informational                   |
| Owner-approved tenant mappings      | QUALIVANTA / REGIVANTA → `fsts-internal` (development)                                                                                                                                                                                                         |
| Readiness matrix                    | 5 of 6 Chat 2 products have no hub adapter; no product has an AI Hub surface (H-029-03 confirmed)                                                                                                                                                              |
| Activation state                    | no kill switch released; no outbound delivery; no paid execution (H-029-07 mutual confirmation)                                                                                                                                                                |

**Provider and activation states (C1-P0-08, verified 2027-01-02):**

| Provider                                           | State                                                                                                                                                                                                                                  |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Cloudflare temp token `FSTS-Ninja-Cloudflare-Temp` | active, expires 2027-02-01T05:59:59Z (account-scoped verify 200)                                                                                                                                                                       |
| R2 buckets                                         | `fsts-qualivanta-production`, `fsts-regivanta-production` listed (200); QUALIVANTA/REGIVANTA retain independent scoped R2 creds; shared-key consumers identified, cutover prepared, **no revocation and no production binding change** |
| Sentry                                             | issue read returns HTTP 403 — token lacks issue/event read scope; requires minimum additional `event:read`; Sentry QA reported **not clean**                                                                                           |
| UptimeRobot                                        | 4 monitors, all up (status=2); preserved, no new monitors                                                                                                                                                                              |
| API Hub kill switches                              | both engaged (`engaged: true`)                                                                                                                                                                                                         |
| AI Hub                                             | `API_HUB_OUTBOUND_DELIVERY_ENABLED=false`; paid execution disabled; `approvedProviders: []`; providers fail-closed                                                                                                                     |

**Corrections applied:** bootstrap conflict resolved; stale "no memberships / not bootstrapped"
statements removed; unsupported integration-readiness claims downgraded to `declared` /
`missing-software-functionality`; production readiness recorded as 0% (no production deployment
activated). Full detail: `docs/operations/BATCH-011-CHAT1-FINAL-REPORT.md`; integration handoff:
`docs/operations/BATCH-011-INTEGRATION-ARCHITECTURE-HANDOFF.md`.

## 3. Deployment inventory summary

- 36 deployments total (live, 2027-01-02): 19 dev, 16 prod, 1 standalone
  (`gregarious-seahorse-139`, ARMA Cannabis System).
- 3 core systems (Compliance Core, API Hub, AI Hub) have **no production deployment activated** —
  only development. Compliance Core production `precious-impala-394` exists (createTime 2027-01-02
  01:44:42 UTC) but has **never been deployed**; API Hub and AI Hub have no production deployment.
  This is the intended state; no production activation has occurred.
- 9 production deployments have never been deployed to: Compliance Core `precious-impala-394`,
  QUALIVANTA `helpful-woodpecker-132`, REGIVANTA `perfect-ferret-465`, ARMA Cannabis
  `proficient-marmot-12`, SERVEXA `whimsical-ibex-864`, APEX TRIBUTUM AI
  `ceaseless-hummingbird-357`, Civic Stone Tax `cautious-peacock-467`, Goodie Box
  `laudable-parakeet-367`, SafePlay Network `lovable-mastiff-231`.
- The most recent production deployment of any project is 2026-09-29 (`wry-starling-882`,
  ARMA System 360). No production deployment has been written since then.

## 4. Vercel environment bindings

Values are stored by Vercel as `encrypted` (opaque) or `sensitive` (empty on read); the API cannot
decrypt them (`decrypt=true` returns the same ciphertext, `decrypt=1` returns 400). Plain-text
bindings are quoted verbatim; encrypted/sensitive bindings are recorded as `<encrypted>` /
`<sensitive>` and are **unverified** unless noted.

### 4.1 Core and portfolio systems with plain-text bindings

| Vercel project                                                                                                                    | Variable                     | Targets                          | Value                                                                                  |
| --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- | -------------------------------- | -------------------------------------------------------------------------------------- |
| arma-attorney-portal, arma-command-center, arma-sentinel, arma-domus, arma-alert, arma360-admin, arma360-partner, arma360-schools | `VITE_CONVEX_URL`            | preview, development             | `https://striped-lemur-561.convex.cloud` (ARMA System 360 dev)                         |
| same 8 ARMA projects                                                                                                              | `VITE_CONVEX_URL`            | production                       | `https://wry-starling-882.convex.cloud` (ARMA System 360 prod)                         |
| same 8 ARMA projects                                                                                                              | `VITE_CLERK_PUBLISHABLE_KEY` | production, preview, development | `pk_test_cHJlcGFyZWQtbW9sbHktNDIuY2xlcmsuYWNjb3VudHMuZGV2JA` (ARMA dev Clerk instance) |
| arma-command-center, arma-sentinel, web-admin, web-attorney, web-school, web-security-company                                     | `CLERK_JWT_ISSUER_DOMAIN`    | production, preview, development | `https://prepared-molly-42.clerk.accounts.dev` (ARMA dev Clerk instance)               |
| civic-stone-tax-website                                                                                                           | `NEXT_PUBLIC_CONVEX_URL`     | production, preview, development | `https://cautious-peacock-467.convex.cloud` (Civic Stone Tax prod)                     |
| fsts-nextjs                                                                                                                       | `NEXT_PUBLIC_CONVEX_URL`     | production, preview, development | `https://vivid-toad-57.convex.cloud` (FSTS Corporate Website Leads prod)               |
| be-secure-services                                                                                                                | `VITE_CONVEX_URL`            | production, preview, development | `https://doting-puffin-606.convex.cloud` (Be Secure Services dev)                      |
| thefsts-mark-weems-rih-api-server                                                                                                 | `VITE_CONVEX_URL`            | production, preview, development | `https://glad-jellyfish-51.convex.cloud` (not in team 447824)                          |
| web                                                                                                                               | `VITE_CONVEX_URL`            | production, preview, development | `https://greedy-jellyfish-196.convex.cloud` (not in team 447824)                       |
| web-admin, web-attorney, web-school, web-security-company                                                                         | `VITE_CONVEX_URL`            | production, preview, development | `https://joyous-jellyfish-974.convex.cloud` (not in team 447824)                       |

### 4.2 Core systems with encrypted/sensitive bindings (target separation present)

| Vercel project                                                                                                                                                                                 | Variable                 | Targets                                                                                          | Assessment                                                                                                                                                                                                                                     |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| qualivanta-system                                                                                                                                                                              | `NEXT_PUBLIC_CONVEX_URL` | production only                                                                                  | preview has no Convex URL → app fails closed (no hardcoded fallback in `app/_lib/data/convex.ts`); `CONVEX_URL` also production only                                                                                                           |
| qualivanta-system-staging                                                                                                                                                                      | `NEXT_PUBLIC_CONVEX_URL` | preview and production (two distinct entries, both `https://optimistic-caiman-593.convex.cloud`) | **resolved (Addendum 027):** decrypted value = dev backend `optimistic-caiman-593`; the shared entry was split into explicit preview and production entries so separation is verifiable; staging/preview cannot reach `helpful-woodpecker-132` |
| regivanta-system                                                                                                                                                                               | `NEXT_PUBLIC_CONVEX_URL` | production and preview (two distinct entries)                                                    | separated; `CONVEX_DEPLOY_KEY` production only                                                                                                                                                                                                 |
| qualivanta-site, regivanta-website                                                                                                                                                             | —                        | —                                                                                                | marketing sites; no Convex binding                                                                                                                                                                                                             |
| operon-crm                                                                                                                                                                                     | `VITE_CONVEX_URL`        | preview/development and production (two distinct entries)                                        | separated                                                                                                                                                                                                                                      |
| taya-system                                                                                                                                                                                    | `VITE_CONVEX_URL`        | production + preview (one value)                                                                 | **shared** between preview and production                                                                                                                                                                                                      |
| patches-system                                                                                                                                                                                 | `NEXT_PUBLIC_CONVEX_URL` | production only; `EXPO_PUBLIC_CONVEX_URL` production + preview                                   | partially shared                                                                                                                                                                                                                               |
| lawshield-system                                                                                                                                                                               | `VITE_CONVEX_URL`        | production only                                                                                  | no preview binding                                                                                                                                                                                                                             |
| portal-servexa-system, safeplay-platform, patches-website, arma-system-360-website, euphoric-platform, euphoric-ls, apex-tributum-crm, apex-site, loanexis-website, corsair-tactical-solutions | Convex URL variable      | production + preview (one value)                                                                 | **shared** between preview and production — separation unverifiable                                                                                                                                                                            |
| qualivanta-system, regivanta-system                                                                                                                                                            | `CLERK_SECRET_KEY`       | preview (qualivanta) / production + preview (regivanta)                                          | present                                                                                                                                                                                                                                        |

**Addendum 027 — REGIVANTA preview Clerk blocker (verified 2026-12-29):** `regivanta-system`
preview (`NEXT_PUBLIC_CONVEX_URL` = `https://vivid-pony-158.convex.cloud`, the dev backend) shares
`NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` = `pk_live_...` (live instance `clerk.app.regivanta.com`) and
`CLERK_SECRET_KEY` with the production target. The dev Convex backend `vivid-pony-158` validates
tokens against the **development** Clerk instance `https://vast-bluejay-5262.clerk.accounts.dev`,
so preview sign-in fails closed. Fixing this needs the REGIVANTA **development** Clerk publishable
key and secret (not held in any authorised store) — owner delivery required. No production data
is exposed (the mismatch fails closed); recorded as blocker B6.

### 4.3 `build.env` evidence from live Vercel deployments

The env-var names actually wired into the most recent READY build of each project:

| Vercel project            | Target     | Deployment                                          | Convex/Clerk vars in `build.env`                                                          |
| ------------------------- | ---------- | --------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| qualivanta-system         | preview    | `dpl_7a2gCRyd5V294UHBWyqFXadAn4nn` (sha `4f717c1d`) | `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY` — **no** `NEXT_PUBLIC_CONVEX_URL` |
| qualivanta-system-staging | preview    | `dpl_FPwWNXGczdc9daiZno3Rt7QrxADy` (sha `4f717c1d`) | `NEXT_PUBLIC_CONVEX_URL`, `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY`, `CLERK_SECRET_KEY`         |
| regivanta-system          | preview    | `dpl_9WnamF8D45WjbytTWy9PeMgFMrec` (sha `d3632ca5`) | `NEXT_PUBLIC_CONVEX_URL` + Clerk vars                                                     |
| civic-stone-tax-website   | production | `dpl_7JZiGzQrLemLaSFaDXBTc6dzojgs` (sha `50053cc2`) | `NEXT_PUBLIC_CONVEX_URL`, `CONVEX_DEPLOYMENT` + Clerk vars                                |
| fsts-nextjs               | production | `dpl_T3RyjKwxPLna5rqvyAmFfJc8GVPN` (sha `8ee45335`) | `NEXT_PUBLIC_CONVEX_URL`                                                                  |
| qualivanta-site           | preview    | `dpl_6k2RENJ6URnpw2H8kf4oHzKFr3es` (CANCELED)       | none                                                                                      |
| regivanta-website         | preview    | `dpl_6DVcVV5Hd3f8BNsRQmdrJaUqzHRv` (CANCELED)       | `NEXT_PUBLIC_CONVEX_URL` + Clerk/alert vars                                               |

### 4.4 Cloudflare R2 credential isolation (Addendum 025, verified 2026-12-29)

Two buckets exist and no others: `fsts-qualivanta-production` and `fsts-regivanta-production`.
Two product-scoped tokens exist (`fsts-qualivanta-production-rw`, `fsts-regivanta-production-rw`),
each with policy `effect: allow` on the single resource
`com.cloudflare.edge.r2.bucket.e795d72e1d78e7db7be43141e19a5c47_default_<own-bucket>` and permission
group `Workers R2 Storage Bucket Item Write`. No duplicate bucket or token was created.

| Vercel project              | Targets    | `CLOUDFLARE_R2_*` variables                                                                                                               |
| --------------------------- | ---------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `qualivanta-system`         | production | `CLOUDFLARE_R2_ENDPOINT`, `CLOUDFLARE_R2_ACCESS_KEY_ID`, `CLOUDFLARE_R2_SECRET_ACCESS_KEY`, `CLOUDFLARE_R2_BUCKET_NAME` (all `sensitive`) |
| `qualivanta-system-staging` | —          | none — staging has no production storage access                                                                                           |
| `regivanta-system`          | production | the same four variables (all `sensitive`)                                                                                                 |

No Convex deployment carries any R2/storage variable; R2 is consumed only by the Vercel server
runtime. The shared credential `FSTS-Ninja-Cloudflare-Temp` is retained (not revoked) until the
owner authorises the cutover.

**Addendum 027 — scoped-credential validation PASS (2026-12-30 14:25 UTC).** The owner delivered
both product-scoped credential sets on 2026-12-30 (clearing blocker B1). All four steps of the
Addendum 025 §5.3 sequence were executed against the live endpoint
`https://e795d72e1d78e7db7be43141e19a5c47.r2.cloudflarestorage.com` and passed for **both**
products:

| Step | Check                                                             | QUALIVANTA (`fsts-qualivanta-production`)         | REGIVANTA (`fsts-regivanta-production`)           |
| ---- | ----------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------------- |
| 1    | List own bucket with scoped key                                   | PASS (`KeyCount 0`)                               | PASS (`KeyCount 0`)                               |
| 2    | Put → get → delete one `fsts-selftest/*.txt` object, confirm gone | PASS (put/get/delete OK, post-delete HEAD `GONE`) | PASS (put/get/delete OK, post-delete HEAD `GONE`) |
| 3    | List the _other_ product's bucket → expect denial                 | PASS (`AccessDenied`)                             | PASS (`AccessDenied`)                             |
| 4    | No dev/preview credential can reach either production bucket      | PASS                                              | PASS                                              |

Step 4 evidence: in Vercel the four `CLOUDFLARE_R2_*` variables are `target=production` only in
`qualivanta-system` and `regivanta-system`; `qualivanta-system-staging` carries **zero**
R2/Cloudflare variables; and none of the seven core Convex deployments
(`dusty-kookabura-339`, `merry-mockingbird-631`, `standing-dotterel-776`, `optimistic-caiman-593`,
`helpful-woodpecker-132`, `vivid-pony-158`, `perfect-ferret-465`) carries any R2/storage variable.
No development or preview runtime therefore holds any R2 credential.

Result: **B1 resolved; the shared-credential cutover (B5) is now eligible for owner
authorisation.** The shared credential has NOT been revoked or rotated — that action remains
owner-gated and is not executed here. Full detail: `BATCH-009-ADDENDUM-025-FINAL-CLOSEOUT.md`
§5.3 and `BATCH-009-ADDENDUM-027-P0-EXECUTION-REPORT.md`.

## 5. Backup register (29 backups on 19 deployments, verified 2026-12-30 15:16 UTC)

Every backup was downloaded via `GET https://{deployment}.convex.cloud/api/v1/backups/{id}/download`
with the team token, then checked with SHA-256 and `zipfile.testzip()`.

| Deployment                | Type | Backup id                          | State    | Storage | Bytes     | Entries | Tables | CRC | SHA-256             | Expires                  |
| ------------------------- | ---- | ---------------------------------- | -------- | ------- | --------- | ------- | ------ | --- | ------------------- | ------------------------ |
| `clean-marlin-94`         | dev  | `gg28tqpdsrg4yf9cn5gp0p88fd8n1kec` | complete | yes     | 53,428    | 107     | 54     | OK  | `7a79857a1cff2d5b…` | 2027-01-05 19:29 UTC     |
| `combative-peacock-959`   | dev  | `gg2873q24jb391pye77ht3z3zh8n1e98` | complete | yes     | 906       | 3       | 2      | OK  | `2cae9b867f91b221…` | 2027-01-05 19:29 UTC     |
| `dusty-kookabura-339`     | dev  | `gg225xf05g8ft5yq0tx2bfneq98n0mj9` | complete | yes     | 40,719    | 173     | 87     | OK  | `ff87b8e54ef867fc…` | 2027-01-05 20:07 UTC     |
| `dusty-kookabura-339`     | dev  | `gg2agvrbsjw4wc82ebbpjnbjjd8n0q3w` | complete | yes     | 39,912    | 171     | 86     | OK  | `4bd63570b6bc6494…` | 2027-01-05 18:08 UTC     |
| `gregarious-seahorse-139` | dev  | `gg23pgwyt5dbka7f0hw4t5pwfd8n1xg3` | complete | yes     | 3,079     | 13      | 7      | OK  | `408f728f388500e7…` | 2027-01-05 22:15 UTC     |
| `groovy-mouse-304`        | prod | `gg2aadyzrcywvby0wnr4sbc4fn8n0vt9` | complete | yes     | 156,393   | 462     | 230    | OK  | `956819e23360cebf…` | 2027-01-05 19:29 UTC     |
| `handsome-gopher-116`     | prod | `gg2020zx5vbz57mjmqt4442n5s8n1fsx` | complete | yes     | 11,492    | 45      | 23     | OK  | `2af17292dd90b2c0…` | 2027-01-05 19:29 UTC     |
| `helpful-woodpecker-132`  | prod | `gg23wdbmwyj9041p4a64pnw44s8n0tyd` | complete | yes     | 906       | 3       | 2      | OK  | `2cae9b867f91b221…` | 2027-01-05 18:08 UTC     |
| `helpful-woodpecker-132`  | prod | `gg2a6agab0ydrj80008w8745jh8mqfnc` | complete | **no**  | 716       | 2       | 1      | OK  | `0dcb6f40c1a17110…` | **2026-12-31 14:52 UTC** |
| `merry-mockingbird-631`   | dev  | `gg20xyy2p9050pkp0s9drrwrb98n13y6` | complete | yes     | 19,441    | 77      | 39     | OK  | `649ecd5b5e97d904…` | 2027-01-05 18:08 UTC     |
| `nautical-buffalo-821`    | dev  | `gg283bp677j7b9sk8z5yhgp3h98n14sa` | complete | yes     | 100,346   | 453     | 227    | OK  | `83bd7460716067f7…` | 2027-01-05 19:29 UTC     |
| `optimistic-caiman-593`   | dev  | `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` | complete | yes     | 27,940    | 123     | 62     | OK  | `b07a9164c131efd3…` | 2027-01-05 18:08 UTC     |
| `perfect-ferret-465`      | prod | `gg222rn34wn1hq6gg9ysgak4918n1may` | complete | yes     | 906       | 3       | 2      | OK  | `2cae9b867f91b221…` | 2027-01-05 18:08 UTC     |
| `proficient-marmot-12`    | prod | `gg2et70tk2edhp8nwx2nwmxj758n03j6` | complete | yes     | 906       | 3       | 2      | OK  | `2cae9b867f91b221…` | 2027-01-05 19:29 UTC     |
| `standing-dotterel-776`   | dev  | `gg2b8d2kxm1vzfqennqgbpytts8n0tt0` | complete | yes     | 4,474     | 19      | 10     | OK  | `202dfaff235085f7…` | 2027-01-05 18:08 UTC     |
| `striped-lemur-561`       | dev  | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | complete | yes     | 106,815   | 461     | 231    | OK  | `f0cd7dd5dbded3aa…` | 2027-01-05 19:50 UTC     |
| `uncommon-cobra-336`      | prod | `gg2229cwsd027e73q8e58s7k0s8n0pwt` | complete | yes     | 1,387,014 | 143     | 72     | OK  | `6ea8a63ce6a71a63…` | 2027-01-05 19:29 UTC     |
| `vivid-pony-158`          | dev  | `gg28mcfsmf79pyarbzs3v8qy958n0c86` | complete | yes     | 53,225    | 205     | 103    | OK  | `d7b1847830be74a5…` | 2027-01-05 18:08 UTC     |
| `whimsical-ibex-864`      | prod | `gg283m1t7ezscwmdtkdq0ag00x8n14yw` | complete | yes     | 906       | 3       | 2      | OK  | `2cae9b867f91b221…` | 2027-01-05 19:29 UTC     |
| `wooden-eel-922`          | dev  | `gg2aqpc4q46008hvq1bresrb4n8n1032` | complete | yes     | 906       | 3       | 2      | OK  | `2cae9b867f91b221…` | 2027-01-05 19:29 UTC     |
| `wry-starling-882`        | prod | `gg2b0zszf3t9eqqbdh8969p48d8n0qze` | complete | yes     | 120,651   | 469     | 235    | OK  | `81074be50389154b…` | 2027-01-05 19:29 UTC     |

**Backup identity reconciliation (Addendum 023, 2026-12-29 22:15 UTC):** 19 deployments carry
21 backups (Compliance Core dev and QUALIVANTA prod carry two each — the manual cap is 2 per
deployment, 7-day retention). Every backup sits on a deployment whose verified `deploymentType`
matches the register: 9 dev backups on dev deployments, 12 prod backups on prod deployments.
No backup is mislabeled and **no backup was deleted or recreated**.

**Addendum 023 addition:** the ARMA Cannabis development deployment `gregarious-seahorse-139`
(`dev/standalone`, previously the only core development deployment with no backup at all) now
carries a complete, storage-included backup `gg23pgwyt5dbka7f0hw4t5pwfd8n1xg3` requested
2026-12-29 22:15 UTC, completed the same minute, 3,079 bytes, 13 entries / 7 tables
(`users`, `auditLogs`, `memberships`, `organizations`, `integrationEvents`, `_storage`, `_tables`),
CRC OK, SHA-256 `408f728f388500e7023c8185033a3a0f0627ae4cc38a349e25a901fbb77ed6fb`, expiring
2027-01-05 22:15 UTC. Requested via `POST /api/v1/backups/request` on the deployment host with
the team token (no cost, no deletion, no restore).

**Empty-backup note:** the 906-byte backups (identical SHA-256 `2cae9b86…`) are empty-schema
archives — they correspond to deployments that have never been deployed to or hold no data
(QUALIVANTA prod, REGIVANTA prod, ARMA Cannabis prod, SERVEXA dev+prod, PATCHES dev, TAYA dev).
They are valid archives, not corrupt ones.

**16 deployments have no backup at all (after Addendum 023):** `cautious-peacock-467`, `ceaseless-hummingbird-357`,
`chatty-octopus-520`, `cheery-jaguar-311`, `doting-puffin-606`, `elated-chameleon-623`,
`gregarious-stoat-477`, `handsome-ox-126`, `laudable-parakeet-367`,
`lovable-mastiff-231`, `modest-aardvark-280`, `perfect-capybara-241`, `precise-roadrunner-520`,
`robust-jaguar-701`, `tidy-dachshund-729`, `vivid-toad-57`.

**Addendum 025 re-verification (2026-12-29 23:00 UTC):** the live inventory was re-read and is
unchanged — 21 backups on 19 deployments, every one `state: complete`, no backup deleted or
recreated. The renewal batch of 2026-12-29 (18:08 / 19:29 / 19:50 / 20:07 / 22:15 UTC) covers
every deployment that held a backup, and all of those archives expire 2027-01-05. The single
archive expiring 2026-12-31 14:52 UTC is the superseded non-storage
`gg2a6agab0ydrj80008w8745jh8mqfnc` on `helpful-woodpecker-132`, which is allowed to lapse (the
same deployment holds the storage-included `gg23wdbmwyj9041p4a64pnw44s8n0tyd` expiring
2027-01-05 18:08 UTC). No deletion was performed and the last valid recovery point is preserved.

**Addendum 027 refresh (2026-12-29 23:20 UTC):** five development deployments had been
re-deployed after their last backup (OPERON dev `nautical-buffalo-821` deploy 23:16, TAYA dev
`clean-marlin-94` deploy 22:45, ARMA Cannabis dev `gregarious-seahorse-139` deploy 22:45, API Hub
dev `merry-mockingbird-631` deploy 22:09, AI Hub dev `standing-dotterel-776` deploy 20:04). A fresh
storage-included backup was requested on each (manual cap 2 per deployment, one slot free) and all
five completed:

| Deployment                | New backup id                      | State    | Storage | Bytes  | Requested            | Expires              |
| ------------------------- | ---------------------------------- | -------- | ------- | ------ | -------------------- | -------------------- |
| `nautical-buffalo-821`    | `gg21n8pyje0dq0bedbcmm9v4j58n0jc9` | complete | yes     | 100346 | 2026-12-29 23:20 UTC | 2027-01-05 23:20 UTC |
| `clean-marlin-94`         | `gg25n4xs7s4awmzwsapdphbb7n8n146n` | complete | yes     | 59574  | 2026-12-29 23:20 UTC | 2027-01-05 23:20 UTC |
| `gregarious-seahorse-139` | `gg22rt5pvrsmvkbr616nr6bapn8n09w4` | complete | yes     | 3079   | 2026-12-29 23:20 UTC | 2027-01-05 23:20 UTC |
| `merry-mockingbird-631`   | `gg2epej0nzfk6s6w5b9x0w6cks8n0dkf` | complete | yes     | 20639  | 2026-12-29 23:20 UTC | 2027-01-05 23:20 UTC |
| `standing-dotterel-776`   | `gg22cvwzr5rhqbgbs8x4d37fy98n06jt` | complete | yes     | 12305  | 2026-12-29 23:20 UTC | 2027-01-05 23:20 UTC |

No prior backup was deleted or replaced; the earlier recovery point on each deployment is preserved.
**Cannabis contradiction resolved by provider evidence:** the existing backup
`gg23pgwyt5dbka7f0hw4t5pwfd8n1xg3` on `gregarious-seahorse-139` is confirmed present and `complete`
(requested 22:15 UTC, 3,079 bytes, storage included, expiring 2027-01-05 22:15 UTC); it is retained
alongside the new 23:20 backup. **16 deployments still carry no backup** (unchanged list above);
all are non-core/partner or never-deployed.

**Addendum 028 refresh (2026-12-30 15:13–15:16 UTC).** Four deployments had been deployed or
reconfigured after their most recent backup, and one archive was about to lapse before the
renewal window. All were refreshed with storage-included backups; every one completed:

| Deployment               | New backup id                      | State    | Storage | Requested            | Expires              | Reason for refresh                             |
| ------------------------ | ---------------------------------- | -------- | ------- | -------------------- | -------------------- | ---------------------------------------------- |
| `dusty-kookabura-339`    | `gg2232fjnfv1z0kbsamq9729h58n3j57` | complete | yes     | 2026-12-30 15:13 UTC | 2027-01-06 15:13 UTC | Core Identity activation deploy 15:00 UTC      |
| `combative-peacock-959`  | `gg23252zbe83qp4p9xjdtn23618n3e9d` | complete | yes     | 2026-12-30 15:13 UTC | 2027-01-06 15:13 UTC | Chat 2 redeploy 2026-12-29 23:19 UTC           |
| `striped-lemur-561`      | `gg2drrg0xfbhtr3djsf6nnqh1d8n2h55` | complete | yes     | 2026-12-30 15:13 UTC | 2027-01-06 15:13 UTC | Chat 2 deploy 2026-12-29 23:29 UTC             |
| `wooden-eel-922`         | `gg2ejbcsz0wwb6qfxa1455dqms8n3y2q` | complete | yes     | 2026-12-30 15:13 UTC | 2027-01-06 15:13 UTC | Chat 2 deploy 2026-12-30 14:42 UTC             |
| `helpful-woodpecker-132` | `gg2ar1f2cb8abzbgqnae7vvgbs8n3cmm` | complete | yes     | 2026-12-30 15:16 UTC | 2027-01-06 15:16 UTC | replaced archive expiring 2026-12-31 14:52 UTC |

Two archives were retired to stay inside the manual cap of 2 backups per deployment, and both were
superseded by a newer complete backup on the same deployment: `gg2agvrbsjw4wc82ebbpjnbjjd8n0q3w`
on `dusty-kookabura-339` (18:08 UTC, superseded by the 20:07 UTC backup) and
`gg2a6agab0ydrj80008w8745jh8mqfnc` on `helpful-woodpecker-132` (the non-storage 716-byte archive
expiring 2026-12-31 14:52 UTC, superseded by `gg23wdbmwyj9041p4a64pnw44s8n0tyd`). Every other
existing recovery point was preserved.

**Post-refresh state (2026-12-30 15:16 UTC):** 35 deployments, 19 carrying backups, 29 backups
total, all `state: complete`, all storage-included. Earliest expiry is now **2027-01-05 18:08
UTC**; latest is 2027-01-06 15:16 UTC. 16 deployments still carry no backup (unchanged list
above); all are non-core/partner or never-deployed.

**Addendum 029 (2026-12-30 16:58 UTC): no backup created.** `dusty-kookabura-339` holds two
`complete` storage-included backups (`gg2232fjnfv1z0kbsamq9729h58n3j57`, 2026-12-30 15:13 UTC,
expires 2027-01-06 15:13 UTC; `gg225xf05g8ft5yq0tx2bfneq98n0mj9`, 2026-12-29 20:07 UTC, expires
2027-01-05 20:07 UTC) — the manual cap of 2 is full, and `POST /api/v1/backups/request` returned
`MaxCloudBackupsReached`. No existing backup was deleted (owner approval required), so the
post-bootstrap state is **not yet captured**. Owner may authorize deleting the superseded
`gg225xf05g8ft5yq0tx2bfneq98n0mj9` to free a slot. Total remains 29 backups on 19 deployments.

**Addendum 033A live re-inventory (2027-01-02 01:30 UTC, read-only):** re-queried all 35
deployments (34 via the project list plus standalone `gregarious-seahorse-139`). Result is
**unchanged: 29 backups on 19 deployments, every one `state: complete`**. Earliest expiry
**2027-01-05 18:08 UTC** (`gg20xyy2p9050pkp0s9drrwrb98n13y6` on `merry-mockingbird-631`,
`gg2b8d2kxm1vzfqennqgbpytts8n0tt0` on `standing-dotterel-776`, `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` on
`optimistic-caiman-593`, `gg28mcfsmf79pyarbzs3v8qy958n0c86` on `vivid-pony-158`,
`gg222rn34wn1hq6gg9ysgak4918n1may` on `perfect-ferret-465`, `gg23wdbmwyj9041p4a64pnw44s8n0tyd` on
`helpful-woodpecker-132`); latest expiry **2027-01-06 15:16 UTC** (`gg2ar1f2cb8abzbgqnae7vvgbs8n3cmm`
on `helpful-woodpecker-132`). **10 deployments are at the manual cap of 2** (`clean-marlin-94`,
`combative-peacock-959`, `dusty-kookabura-339`, `gregarious-seahorse-139`, `helpful-woodpecker-132`,
`merry-mockingbird-631`, `nautical-buffalo-821`, `standing-dotterel-776`, `striped-lemur-561`,
`wooden-eel-922`); the other 9 backed-up deployments hold 1 each. 16 deployments still hold no
backup (unchanged). No backup was created, deleted or retired in this run.

**Compliance Core post-bootstrap state is NOT backed up.** The newest Core backup
`gg2232fjnfv1z0kbsamq9729h58n3j57` was taken 2026-12-30 15:13 UTC, before the Addendum 031
bootstrap/integration repairs (Core dev `dusty-kookabura-339` last deployed 2026-12-30 18:23 UTC).
Core holds 2 backups (manual cap full), so a fresh backup requires retiring the superseded older
archive **`gg225xf05g8ft5yq0tx2bfneq98n0mj9`** (2026-12-29 20:07 UTC, expires 2027-01-05 20:07 UTC) —
**owner approval required; not deleted**.

## 6. Renewal

Manual backup renewal is due **before 2027-01-04** (all backups expire 2027-01-05 or 2027-01-06).

**Addendum 028 correction:** the earlier exception — `gg2a6agab0ydrj80008w8745jh8mqfnc` on
QUALIVANTA prod `helpful-woodpecker-132`, expiring 2026-12-31 14:52 UTC — no longer exists. It was
retired on 2026-12-30 15:16 UTC and replaced by the storage-included
`gg2ar1f2cb8abzbgqnae7vvgbs8n3cmm` expiring 2027-01-06 15:16 UTC. No archive now expires before
2027-01-05.

**Addendum 023 renewal assessment (no action taken, no deletion):** the expiring QUALIVANTA prod
backup is **not** the last valid recovery point — the same deployment already holds a newer
complete storage-included backup `gg23wdbmwyj9041p4a64pnw44s8n0tyd` (requested 2026-12-29 18:08 UTC,
expiring 2027-01-05 18:08 UTC). Letting the older archive lapse therefore creates no recovery gap,
the manual cap of 2 backups per deployment is already reached, and deleting the older archive is
unnecessary and was not performed. Every deployment now holds at least one complete backup that
remains valid through 2027-01-05 18:08 UTC; the next renewal window opens 2027-01-04.

**Operational DR status is unchanged:** archive integrity (SHA-256 + CRC) is proven for the
Cannabis dev archive; a logical restore drill has not been run against a scratch deployment, so
operational disaster recovery is **not** claimed from archive integrity alone.

**Addendum 033A zero-cost renewal procedure (owner approval required; no backup deleted in this
run):** manual backups are free within the cap of 2 per deployment; renewing means replacing an
expiring archive with a fresh one, not buying capacity. For each deployment whose backup expires
2027-01-05, when a slot is free (deployments holding 1 backup) simply
`POST https://{deployment}.convex.cloud/api/v1/backups/request` with `{"includeStorage": true}`
(header `Authorization: Convex <team token>`), then poll `GET .../backups/{id}` to `complete`. For
the 10 deployments already at cap 2, the owner must first authorize retiring the **older, already
superseded** archive on that deployment (never the only/latest recovery point), after which the new
request succeeds. Compliance Core specifically requires retiring
`gg225xf05g8ft5yq0tx2bfneq98n0mj9` before a post-bootstrap backup can be requested. All renewals
must complete **before 2027-01-04** so no archive lapses on 2027-01-05.

## 7. Change control

This registry may only be changed from verified live API reads. Preserve project names, slugs,
project IDs, deployment names and deployment IDs — never rename or recreate a deployment to make
documentation match. Correct the documentation instead.
