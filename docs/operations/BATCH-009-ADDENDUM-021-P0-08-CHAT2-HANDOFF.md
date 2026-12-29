# Batch 009 — Addendum 021 — P0-08: Coordination with Chat 2 (Handoff)

**Date:** 2026-12-29
**Owner identity:** `thefsts <amorebey@gmail.com>`
**Status:** Handoff prepared. **Chat 2 API token is invalid (401)** — Chat 1 cannot push directly;
the owner must relay this document or reissue a valid Chat 2 token.

---

## 1. Ownership boundary

- **Chat 2 owns** ARMA security repairs and portfolio configuration. Chat 1 does **not** duplicate
  those repairs.
- Chat 1 does **not** overwrite the existing Cannabis repository because `main` is incomplete.
  The existing development candidate must be **reconciled** with Chat 2, not replaced.
- Chat 1's lane is the centralized configuration (identity, integration, backups, CI, credentials).

## 2. Authoritative deployment inventory (Convex, team 447824)

> **SUPERSEDED — Batch 009 Addendum 022A.** This table is retained for historical traceability
> only. It recorded `ARMA_Cannabis_System` as having no development deployment (`—`); the owner
> verified against the live Convex dashboard that the project already contains the
> `dev/standalone` deployment `gregarious-seahorse-139`. Use
> [`FSTS-CONVEX-ENVIRONMENT-REGISTRY.md`](./FSTS-CONVEX-ENVIRONMENT-REGISTRY.md) as the
> authoritative inventory, and
> [`BATCH-009-ADDENDUM-022A-ENVIRONMENT-INVENTORY-CORRECTION.md`](./BATCH-009-ADDENDUM-022A-ENVIRONMENT-INVENTORY-CORRECTION.md)
> as the reconciliation record. The ownership boundary in §1 and the Chat 2 action list are
> unaffected.

Source: `GET https://api.convex.dev/v1/teams/447824/projects` (2026-12-29).

| Project slug         | Dev deployment         | Prod deployment           |
| -------------------- | ---------------------- | ------------------------- |
| fsts-compliance-core | dusty-kookabura-339    | —                         |
| FSTS_API_Hub         | merry-mockingbird-631  | —                         |
| fsts-ai-hub          | standing-dotterel-776  | —                         |
| qualivanta           | optimistic-caiman-593  | helpful-woodpecker-132    |
| fsts-REGIVANTA       | vivid-pony-158         | perfect-ferret-465        |
| arma-platform        | striped-lemur-561      | wry-starling-882          |
| ARMA_Cannabis_System | —                      | proficient-marmot-12      |
| law-shield           | modest-aardvark-280    | perfect-capybara-241      |
| patches              | combative-peacock-959  | handsome-gopher-116       |
| SERVEXA              | wooden-eel-922         | whimsical-ibex-864        |
| Taya                 | clean-marlin-94        | uncommon-cobra-336        |
| operon-crm           | nautical-buffalo-821   | groovy-mouse-304          |
| be-secure-services   | doting-puffin-606      | —                         |
| goodie-box           | —                      | laudable-parakeet-367     |
| civiv-stone-tax-site | —                      | cautious-peacock-467      |
| safeplay-network     | handsome-ox-126        | lovable-mastiff-231       |
| loanexis-website     | gregarious-stoat-477   | chatty-octopus-520        |
| arma-geofence        | precise-roadrunner-520 | —                         |
| arma-core-secure     | robust-jaguar-701      | —                         |
| euphoric-ls          | elated-chameleon-623   | —                         |
| fsts-with-crm        | tidy-dachshund-729     | vivid-toad-57             |
| apex-tributum-ai     | cheery-jaguar-311      | ceaseless-hummingbird-357 |

**Correction vs earlier inventory (itself corrected by Addendum 022A):** ARMA development backup
deployment is `striped-lemur-561` (arma-platform dev). The statement below that
`ARMA_Cannabis_System` has **no dev deployment** is **incorrect** and was corrected by the owner
on 2026-12-29: the project already contains the `dev/standalone` deployment
`gregarious-seahorse-139` (see `FSTS-CONVEX-ENVIRONMENT-REGISTRY.md` §2.1). No duplicate Cannabis
project or development deployment may be created.

## 3. Corrected backup evidence

All archives CRC-verified (`zipfile.testzip()`), `state: complete`, `includeStorage: true`:

| System            | Deployment             | Backup id                          | Bytes   | Entries | SHA-256     |
| ----------------- | ---------------------- | ---------------------------------- | ------- | ------- | ----------- |
| API Hub dev       | merry-mockingbird-631  | `gg20xyy2p9050pkp0s9drrwrb98n13y6` | 19,441  | 77      | `649ecd5b…` |
| QUALIVANTA dev    | optimistic-caiman-593  | `gg2b0qzfm2yg06tnygdd83ebkn8n0jxt` | 27,940  | 123     | `b07a9164…` |
| QUALIVANTA prod   | helpful-woodpecker-132 | `gg23wdbmwyj9041p4a64pnw44s8n0tyd` | 906     | 3       | `2cae9b86…` |
| REGIVANTA dev     | vivid-pony-158         | `gg28mcfsmf79pyarbzs3v8qy958n0c86` | 53,225  | 205     | `d7b18478…` |
| REGIVANTA prod    | perfect-ferret-465     | `gg222rn34wn1hq6gg9ysgak4918n1may` | 906     | 3       | `2cae9b86…` |
| ARMA platform dev | striped-lemur-561      | `gg2fa4vsmdgf9xey50fz76tj6s8n1mf8` | 106,815 | 461     | `f0cd7dd5…` |

- Compliance Core dev `gg225xf05g8ft5yq0tx2bfneq98n0mj9` and AI Hub dev
  `gg2b8d2kxm1vzfqennqgbpytts8n0tt0` verified in Addendum 020 P6.
- All expire 2027-01-05; **manual renewal due before 2027-01-04**.
- Retention is **not** a guaranteed RPO; scheduled backups are disabled.

## 4. Shared security and service-identity standards

- **Commit identity:** every deployable commit must be authored/committed with
  `thefsts <amorebey@gmail.com>`; local chat identities (`chat1@fsts.local`, `root@…`,
  `AI4 WorkOps`) are blocked by Vercel (see P0-04).
- **No deployment-admin bypass:** service-to-service auth uses per-hub least-privilege service
  identities resolved from a secret resolver, never inline credentials or admin tokens.
- **Fail-closed:** hub `convex/auth.config.ts` stays `providers: []` until owner approval of an
  identity provider (ADR-0005). No placeholder issuer.
- **Credential handling:** no secrets in Git, reports, or logs; product-scoped R2 tokens per
  product; no dev/preview → production bucket binding.
- **Backups:** manual, 7-day retention, 2 per deployment; renew before 2027-01-04.

## 5. Core integration contracts (for Chat 2 awareness)

- API Hub → Compliance Core governed pipeline (`runGovernedPipeline`): envelope signing, nonce
  replay protection, idempotency, tenant/product/environment isolation, scope enforcement,
  revocation, audit attribution, bounded error taxonomy. Tests:
  `arma-api-hub/tests/integration/compliance-core-e2e.test.ts` and
  `compliance-core-transport.test.mjs` (33/33).
- AI Hub → API Hub (`ApiHubConnector`: credential reference only) and Approved AI Hub →
  Compliance Core (`ComplianceHubConnector`, `verifyApprovalForRequireApproval`,
  `authorizeComplianceDecision`).
- QUALIVANTA/REGIVANTA governed hub connections run with synthetic/mocked provider probes; no
  paid execution.

## 6. Remaining authentication dependencies

- **P0-01 (Clerk "FSTS Core Identity")** is prepared as an owner runbook; not executed. Hubs stay
  fail-closed until owner approval and verified issuer/audience configuration.
- `ARMA_TRUSTED_ISSUER` remains unset on API Hub dev.
- Chat 2 token invalid — owner must relay this handoff or reissue.

## 7. Items Chat 2 should reconcile

- ARMA security repairs (Chat 2-owned).
- Cannabis repository: reconcile the existing development candidate; do **not** overwrite based
  on `main` being incomplete.
- Portfolio configuration for the deployments listed in §2.
