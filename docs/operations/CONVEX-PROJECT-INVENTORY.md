# FSTS Convex Project Inventory and Naming Standard

**Batch 008 — refreshed after owner-managed deletions and the Law Shield ownership correction**

Authoritative inventory of every Convex project in FSTS team `ARMA` (team id 447824), verified through the Convex Platform API (`GET /v1/teams/447824/projects`), `convex function-spec`, and an HTTP liveness probe against `https://<deployment>.convex.cloud/version` for every deployment.

- Projects: **25** (down from 26 — the owner deleted one project directly in the Convex dashboard)
- Deployments: **37**
- Display names corrected across Batch 007 and Batch 008: **21**
- Deleted by owner: **1** (`1824186` / `FSTS_Corporate_Website` / `shiny-pony-764`)

## Naming rules applied

- Display name carries the official FSTS product name.
- Project slug is immutable and is preserved: it is the identifier repositories and deploy keys bind to.
- Project ID, deployment names, deployment URLs, credentials and application bindings are never changed by a rename.
- Deployment identifiers are never renamed for display purposes.
- Partner systems are labelled as partner systems and are not presented as FSTS-owned commercial products.

A rename changes the display name only. Project id, project slug, deployment names, deployment URLs, environment variables, credentials and every application binding are untouched. The slug is what repositories and deploy keys bind to, so it is deliberately left as-is even where it contains a historical typo.

## Batch 008 changes

### Owner-managed deletion (verified, not performed by the AI)

| Project id | Display name             | Slug                     | Deployment       | Status                                        |
| ---------- | ------------------------ | ------------------------ | ---------------- | --------------------------------------------- |
| 1824186    | `FSTS Corporate Website` | `FSTS_Corporate_Website` | `shiny-pony-764` | Deleted by owner through the Convex dashboard |

Verified two ways: the project is absent from `GET /v1/teams/447824/projects` (25 projects returned), and `https://shiny-pony-764.convex.cloud/version` now returns HTTP 404. The authoritative corporate website lead data is project `1818837` (`fsts-with-crm`, prod `vivid-toad-57`), which holds 134 lead records and was backed up and verified in Batch 007 and again in Batch 008. No data was lost by the deletion.

### Law Shield ownership correction

`Law Shield` is a **partner system**, not an FSTS-owned commercial product. Two display names were corrected in Batch 008 so the inventory no longer presents it as an FSTS product line:

| Project id | Before            | After                                                 |
| ---------- | ----------------- | ----------------------------------------------------- |
| 3095920    | `FSTS Law Shield` | `Law Shield (Partner System)`                         |
| 2533419    | `ARMA Law Shield` | `ARMA Law Shield (Partner System - legacy duplicate)` |

Both renames were verified to leave the slug, project id, dev deployment and prod deployment byte-identical. `3095920` remains the authoritative Law Shield backend (54 prod functions, prod `perfect-capybara-241`, dev `modest-aardvark-280`).

### Re-verified during Batch 008

`wry-starling-882` (ARMA System 360, the shared Sentinel and Command Center backend) was re-validated: 1112 functions, 1104 identifiers. All 23 Sentinel frontend references and all 12 Command Center frontend references resolve to real identifiers in its function spec. `merry-mockingbird-631` (FSTS API Hub) was confirmed at 121 functions, all internal. `dusty-kookabura-339` (FSTS Compliance Core), `standing-dotterel-776` (FSTS AI Hub), `optimistic-caiman-593` / `helpful-woodpecker-132` (QUALIVANTA) and `vivid-pony-158` / `perfect-ferret-465` (REGIVANTA) were confirmed at 0 functions.

## Before-and-after naming inventory

| Project id | Previous display name    | Current display name                                    | Slug (unchanged)          | Dev deployment           | Prod deployment             | Functions (dev / prod) | Disposition          |
| ---------- | ------------------------ | ------------------------------------------------------- | ------------------------- | ------------------------ | --------------------------- | ---------------------- | -------------------- |
| 1799071    | `arma-platform`          | **ARMA System 360**                                     | `arma-platform`           | `—`                      | `wry-starling-882`          | — / 1112               | keep                 |
| 1809949    | `—`                      | **APEX TRIBUTUM AI**                                    | `apex-tributum-ai`        | `cheery-jaguar-311`      | `ceaseless-hummingbird-357` | 0 / 0                  | keep                 |
| 1818837    | `FSTS-WITH-CRM`          | **FSTS Corporate Website Leads**                        | `fsts-with-crm`           | `tidy-dachshund-729`     | `vivid-toad-57`             | 0 / 4                  | keep                 |
| 1818848    | `operon crm `            | **FSTS OPERON CRM**                                     | `operon-crm`              | `nautical-buffalo-821`   | `groovy-mouse-304`          | 1136 / 2163            | keep                 |
| 1818887    | `—`                      | **Euphoric LS**                                         | `euphoric-ls`             | `elated-chameleon-623`   | `—`                         | 0 / —                  | keep                 |
| 1824171    | `arma-core-secure`       | **ARMA Core Secure**                                    | `arma-core-secure`        | `robust-jaguar-701`      | `—`                         | 0 / —                  | keep                 |
| 1824179    | `arma-geofence`          | **ARMA Geofence**                                       | `arma-geofence`           | `precise-roadrunner-520` | `—`                         | 0 / —                  | keep                 |
| 1825700    | `loanexis-website`       | **LoanExis Website**                                    | `loanexis-website`        | `gregarious-stoat-477`   | `chatty-octopus-520`        | 0 / 33                 | keep                 |
| 1897771    | `Safeplay-network`       | **SafePlay Network**                                    | `safeplay-network`        | `handsome-ox-126`        | `lovable-mastiff-231`       | 18 / 0                 | keep                 |
| 1924841    | `Civiv Stone Tax Site`   | **Civic Stone Tax**                                     | `civiv-stone-tax-site`    | `—`                      | `cautious-peacock-467`      | — / 0                  | keep                 |
| 2069538    | `Goodie box`             | **Goodie Box**                                          | `goodie-box`              | `—`                      | `laudable-parakeet-367`     | — / 0                  | keep                 |
| 2484756    | `be secure services`     | **Be Secure Services**                                  | `be-secure-services`      | `doting-puffin-606`      | `—`                         | 13 / —                 | keep                 |
| 2527710    | `taya-dashboard `        | **FSTS TAYA**                                           | `Taya`                    | `clean-marlin-94`        | `uncommon-cobra-336`        | 408 / 664              | keep                 |
| 2533419    | `ARMA Law Shield`        | **ARMA Law Shield (Partner System - legacy duplicate)** | `ARMA_Law_Shield`         | `greedy-heron-832`       | `abundant-hummingbird-953`  | 0 / 1                  | retirement-candidate |
| 2866614    | `SERVEXA`                | **FSTS SERVEXA**                                        | `SERVEXA`                 | `wooden-eel-922`         | `whimsical-ibex-864`        | 0 / 0                  | keep                 |
| 2873550    | `FSTS-REGIVANTA`         | **FSTS REGIVANTA**                                      | `fsts-REGIVANTA`          | `vivid-pony-158`         | `perfect-ferret-465`        | 0 / 0                  | keep                 |
| 2888066    | `Patches`                | **FSTS PATCHES**                                        | `patches`                 | `combative-peacock-959`  | `handsome-gopher-116`       | 0 / 78                 | keep                 |
| 2890657    | `qualivanta`             | **FSTS QUALIVANTA**                                     | `qualivanta`              | `optimistic-caiman-593`  | `helpful-woodpecker-132`    | 107 / 0                | keep                 |
| 3045957    | `fsts-ai-hub`            | **FSTS AI Hub**                                         | `fsts-ai-hub`             | `standing-dotterel-776`  | `—`                         | 2 / —                  | keep                 |
| 3046274    | `fsts-compliance-core`   | **FSTS Compliance Core**                                | `fsts-compliance-core`    | `dusty-kookabura-339`    | `—`                         | 0 / —                  | keep                 |
| 3046278    | `—`                      | **FSTS API Hub**                                        | `FSTS_API_Hub`            | `merry-mockingbird-631`  | `—`                         | 121 / —                | keep                 |
| 3046371    | `fsts-complaince-hub`    | **FSTS Compliance Hub**                                 | `fsts-complaince-hub`     | `tough-seahorse-444`     | `—`                         | 0 / —                  | retirement-candidate |
| 3095920    | `FSTS Law Shield`        | **Law Shield (Partner System)**                         | `law-shield`              | `modest-aardvark-280`    | `perfect-capybara-241`      | 0 / 54                 | keep                 |
| 3096074    | `ARMA — Cannabis System` | **ARMA Cannabis System**                                | `ARMA_Cannabis_System`    | `—`                      | `proficient-marmot-12`      | — / 0                  | keep                 |
| 3734235    | `—`                      | **arma 360 command-center**                             | `arma-360-command-center` | `—`                      | `fearless-porcupine-132`    | — / 0                  | retirement-candidate |

## Dispositions

### Keep — 22 projects

All retained with their current ids, slugs, deployments and bindings.

### Retirement candidates — 3 projects (owner approval required, nothing deleted)

**2533419 — ARMA Law Shield (Partner System - legacy duplicate)** (`ARMA_Law_Shield`, prod `abundant-hummingbird-953`, 1 function)

ORPHAN DUPLICATE of the authoritative Law Shield backend (3095920). 0 dev functions, 1 prod function (a single HttpAction), zero env vars. Prod holds 4 tables (`attorney_onboarding_records`, `attorney_routing_requests`, `audit_logs`, `users`), all with 0 documents. No Vercel project or repository references it. Do not delete without owner approval.

**3046371 — FSTS Compliance Hub** (`fsts-complaince-hub`, prod `tough-seahorse-444`, 0 functions)

ORPHAN DUPLICATE. Misspelled slug `fsts-complaince-hub`. 0 functions, 0 tables, no env vars, referenced by no repository or Vercel project. NOT the Compliance Core database. Do not delete without owner approval.

**3734235 — arma 360 command-center** (`arma-360-command-center`, prod `fearless-porcupine-132`, 0 functions)

EMPTY DUPLICATE created 2026-12-28. 0 functions, 0 tables, 0 env vars, no repository or Vercel binding. Conflicts with the confirmed shared ARMA System 360 backend (1799071). Do not delete without owner approval.

## Notes on the three retirement candidates

`arma 360 command-center` (3734235) was created on 2026-12-28, after the shared ARMA System 360 backend was already confirmed. It carries zero functions and zero environment variables, and no repository or Vercel project references it. It duplicates the confirmed shared backend rather than extending it, so it is flagged for an owner decision. It has not been deleted and it has not been modified.

`ARMA Law Shield` (2533419) is an orphan and a partner-system legacy duplicate. The authoritative Law Shield backend is `3095920` (prod `perfect-capybara-241`, 54 functions). The Vercel project `lawshield-system` carries exactly the five environment variables present on `perfect-capybara-241` and none of them appear on `2533419`.

`fsts-complaince-hub` (3046371) carries a misspelled slug and is referenced by nothing. The Compliance Core repository states in `docs/PHASE6-API-HUB-CONTRACT.md` that `fsts-compliance-core` / `dusty-kookabura-339` is "the one Compliance Core database", and that is the project recorded as authoritative.

## Convex naming and the shared manifest

The manifest key `arma-api-hub` is retained as a stable identifier because the connection records reference it, and `displayName: "FSTS API Hub"` is recorded alongside it. The Convex project itself is named `FSTS API Hub` with slug `FSTS_API_Hub`.

## Related Batch 008 configuration gaps

- `ARMA_TRUSTED_ISSUER` is unset on `merry-mockingbird-631` (FSTS API Hub). The authorization layer fails closed, so no caller can authenticate. ADR-0005 forbids inventing an issuer; this is an owner decision.
- `VITE_CONVEX_URL` on the `arma-sentinel` and `arma-command-center` Vercel projects still points at the dead `joyous-jellyfish-974`. The controlled correction to `wry-starling-882` is prepared and awaits owner approval.
