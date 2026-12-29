# OPERON CRM and FSTS-WITH-CRM Database Reconciliation

**Batch 007 — read-only data inventory. No migration, no deletion, no overwrite.**

## 1. Confirmed identities

| Item                           | Value                                                                                           | Evidence                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------------- |
| Convex project `FSTS-WITH-CRM` | project id `1818837`, slug `fsts-with-crm`                                                      | Convex Platform API                                         |
| Production deployment          | `vivid-toad-57`                                                                                 | Convex Platform API, HTTP 200 on `/version`                 |
| Development deployment         | `tidy-dachshund-729`                                                                            | Convex Platform API, HTTP 200, 0 functions                  |
| Vercel project bound to it     | `fsts-nextjs` (`prj_UMdlAuGnCJknUu0gouzLXsqfgoIB`)                                              | `NEXT_PUBLIC_CONVEX_URL=https://vivid-toad-57.convex.cloud` |
| Domains on `fsts-nextjs`       | `fstacktsolutions.com`, `www.fstacktsolutions.com`, `fsts-nextjs.vercel.app`                    | Vercel API                                                  |
| OPERON CRM production          | `groovy-mouse-304` (project `FSTS OPERON CRM`, id `1818848`)                                    | Convex Platform API                                         |
| OPERON CRM development         | `nautical-buffalo-821`                                                                          | Convex Platform API                                         |
| Legacy Vercel project `web`    | `prj_cjF8HeBxsS57Vo4r41dyI7njhbJo`, `VITE_CONVEX_URL=https://greedy-jellyfish-196.convex.cloud` | Vercel API                                                  |

`vivid-toad-57` is therefore the corporate website lead-capture database, not a legacy standalone CRM. The project display name has been corrected from `FSTS-WITH-CRM` to `FSTS Corporate Website Leads`; the slug `fsts-with-crm` is preserved.

## 2. Tables and documents

`vivid-toad-57` holds exactly one table, `leads` (table id 10001), with **134 documents**. There is no file storage (zero stored files). Four deployed functions serve it: `leads.js:create`, `leads.js:list`, `leads.js:get`, `leads.js:updateStatus`.

The development deployment `tidy-dachshund-729` holds zero functions and was not found to hold data, so production and development are isolated.

Document fields: `_id`, `_creationTime`, `name`, `email`, `phone`, `company`, `industry`, `message`, `source`, `campaignSource`, `formType`, `productInterest`, `status`, `tags`, `submittedAt`, `createdAt`, `metadata`, `organization`.

## 3. Record classification

| Class                 | Count | Basis                                                                                                                          |
| --------------------- | ----- | ------------------------------------------------------------------------------------------------------------------------------ |
| Test or demonstration | 9     | `source` in `sentinel-demo` (5), `/test` (1), `/contact` with test markers (2), `/` (1); 3 records use `example.com` addresses |
| Genuine business lead | 125   | Real corporate or personal domains, substantive `message` (123 of 134 have one), `company` present on 109                      |

Status distribution is `new` 133 and `archived` 1. Submission window runs 2026-05-15 to 2026-12-25, with at least 8 submissions in every month of that window.

There are 103 distinct email addresses across the 134 documents, so 31 are repeat submissions from the same address.

`source` distribution: `/contact/` 100, `cities` 16, `sentinel-demo` 5, `/arma/` 5, `/partnerships/` 2, `/contact` 2, `/arma/sentinel/` 1, `/arma/alert/` 1, `/test` 1, `/` 1.

## 4. Overlap with OPERON CRM

OPERON production (`groovy-mouse-304`) holds `leads` 1, `prospects` 2, `leadSources` 1. Comparing the 103 distinct website addresses against the OPERON lead records yields **zero overlap**. None of the 134 corporate website leads exist in OPERON.

## 5. Dependencies

The live route `POST https://www.fstacktsolutions.com/api/crm/lead` exists and validates input (an empty payload returns HTTP 400 `{"error":"Name and email are required"}`). It writes into `vivid-toad-57` through `NEXT_PUBLIC_CONVEX_URL`, which is the only Convex binding on `fsts-nextjs`. `RESEND_API_KEY` and `LEAD_NOTIFICATION_EMAIL` are also set on that project, which is consistent with the lead-notification path.

Neither `CRM_ENDPOINT` nor `CRM_API_KEY` is set on `fsts-nextjs`, so the CRM handoff branch of the route is inactive and leads accumulate only in `vivid-toad-57`.

## 6. Backup

A full snapshot was exported before any further work:

```
npx convex export --deployment vivid-toad-57 --path vivid-toad-57-2026-12-28.zip
```

The archive contains `_tables/documents.jsonl` (1 table), `leads/documents.jsonl` (134 documents) and `leads/generated_schema.jsonl`. This uses the existing Convex plan and adds no cost. The archive holds personal data and must not be committed to any repository.

## 7. Can `FSTS-WITH-CRM` be retired?

No. It is the live production store for the corporate website lead-capture service and holds 125 genuine business leads that exist nowhere else. It must be preserved.

## 8. Can the legacy `web` project be retired?

`web` binds to `greedy-jellyfish-196`, which returns HTTP 404 and does not appear in the Convex project list for team 447824. Its last deployment was 2026-03-17 and it holds only the auto-generated `web-kappa-woad-88.vercel.app` domain. It is a retirement candidate, but deletion requires owner approval and a domain/traffic check first. Nothing has been deleted.

## 9. CRM_ENDPOINT and CRM_API_KEY reconciliation

Both variables are unset and cannot be set to a working value today, because neither candidate destination accepts a lead over HTTP:

- **OPERON CRM** exposes 35 HttpActions, all provider webhooks plus `/portal/*` authentication and `/api/demo/*`. There is no lead-intake HTTP route. OPERON does have `leads.js:create` and `importExport.js:importLeads` as Convex functions, but those are not reachable over HTTP from a Vercel route without a new HTTP action.
- **FSTS API Hub** (`merry-mockingbird-631`) exposes 121 functions covering services, service identities, credentials, contracts, webhooks, kill switches, idempotency, nonces and audit. It is a control plane. It has no lead-ingest or business-data endpoint.

Setting `CRM_ENDPOINT` to either deployment today would point the route at an endpoint that does not exist. This is a missing-software dependency, reported to the development PM rather than configured around. The correct target architecture is corporate website to API Hub (governed, signed, idempotent) to OPERON, and both hops need software that does not exist yet.

The credential side is also unresolved: `CRM_API_KEY` would have to be a scoped service identity issued by the API Hub `serviceIdentities` module. No such identity has been created, and creating one without a consumer endpoint would be configuration without a purpose.

## 10. Actions taken

- Exported a snapshot of `vivid-toad-57` (134 documents).
- Corrected the Convex project display name to `FSTS Corporate Website Leads`.
- Recorded the corrected ownership in `config/integrations.json` under `systems.operon-crm.leadTables` and `convexProjects`.
- Verified production and development isolation for OPERON CRM.
- Did not migrate, overwrite or delete any data.
- Did not set `CRM_ENDPOINT` or `CRM_API_KEY`.
