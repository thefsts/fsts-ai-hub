# Batch 010 Addendum 014 — Stale Convex Deployment Reference Correction Patches

**Date:** December 29, 2026
**Addendum:** 014
**Subject:** P0 — Law Shield Partner Integration Configuration
**Prepared by:** FSTS Master Configuration PM — Chat 2
**Status:** PROPOSED — NOT APPLIED

---

## 0. Why these patches are proposals, not applied changes

The directive requires that verified stale configuration and documentation references be corrected, and that deleted Convex projects must not be recreated. Twelve stale references to the deleted legacy deployment `abundant-hummingbird-953` were located across two repositories: six in `thefsts/lawshield` and six in the ARMA System 360 repository.

They are prepared here as exact, line-anchored patch proposals rather than applied directly because the GitHub credential available to this workstream has write access only to `thefsts/fsts-ai-hub`. Attempting to push to either `thefsts/lawshield` or the ARMA repository returns HTTP 403/404, which the operating rules classify as not-permitted and prohibit retrying. Applying these patches is therefore a genuine owner-only action (recorded as OWN-014-05 in the evidence JSON).

The authoritative replacement values are the verified live deployments:

| Role | Deployment | Verified state (2026-12-29) |
| --- | --- | --- |
| Law Shield production | `perfect-capybara-241` | `/version` → 200, `20261221T010119Z-bbaa04ba5dc8` |
| Law Shield development | `modest-aardvark-280` | `/version` → 200, `20261221T010119Z-bbaa04ba5dc8` |
| Deleted legacy duplicate | `abundant-hummingbird-953` / `greedy-heron-832` | `/version` → 404 |

Convex project `3095920` (slug `law-shield`) owns `perfect-capybara-241` and `modest-aardvark-280`. The duplicate project `2533419` that owned `abundant-hummingbird-953` and `greedy-heron-832` was deleted and **must not be recreated**. `greedy-heron-832` appears nowhere in either source tree; only `abundant-hummingbird-953` is referenced.

A note on scope. Several of these references are not simple typos — they are substantive documentation statements about where the integration transport lives. The `docs/integrations/arma-receiver-v1.md` lines assert that `/v1/*` routes are "not yet deployed" and that production is "NOT READY". Live probing on 2026-12-29 shows the `/v1/*` routes **are** deployed and armed on `perfect-capybara-241` (they return `400 MISSING_SECURITY_HEADERS` without headers and `401 INVALID_SIGNATURE` with a zeroed signature). The patch therefore updates both the deployment identifier and the deployment-status claim, and flags the status claim for owner confirmation rather than silently rewriting a certification statement.

---

## 1. `thefsts/lawshield` — six references

### 1.1 `.env.example` line 5

Current:

```
# Project: ARMA / arma-legal / abundant-hummingbird-953
```

Proposed:

```
# Project: ARMA / law-shield / perfect-capybara-241 (production), modest-aardvark-280 (development)
```

Rationale: the Convex project is `law-shield` (id 3095920), not `arma-legal`, and its deployments are `perfect-capybara-241` / `modest-aardvark-280`. The `arma-legal` project name and `abundant-hummingbird-953` both belong to the deleted duplicate project 2533419.

### 1.2 `docs/runbooks/backup-restore-dr.md` line 19

Current:

```
| Convex deployment (Law Shield standalone, e.g. `abundant-hummingbird-953`) | Authoritative operational state: firms, matters, evidence metadata, custody events, holds, retention, destruction, exports, disclosures, audit events | Convex platform backup/export (scheduled) + on-demand export | Convex platform owner |
```

Proposed:

```
| Convex deployment (Law Shield standalone, e.g. `perfect-capybara-241` production / `modest-aardvark-280` development) | Authoritative operational state: firms, matters, evidence metadata, custody events, holds, retention, destruction, exports, disclosures, audit events | Convex platform backup/export (scheduled) + on-demand export | Convex platform owner |
```

Rationale: identifier substitution only; the backup/restore description is unchanged.

### 1.3 `docs/integrations/arma-receiver-v1.md` line 5

Current:

```
> **Status:** contract + implementation + deterministic tests. Deployed E2E certification is explicitly **NOT claimed** — `/v1/*` routes are not yet deployed to `abundant-hummingbird-953` (live probe: 404), and ARMA gateway env is owner-configured only.
```

Proposed:

```
> **Status:** contract + implementation + deterministic tests. Deployed E2E certification is explicitly **NOT claimed** — the `/v1/*` routes are deployed and armed on `perfect-capybara-241` (live probe 2026-12-29: `400 MISSING_SECURITY_HEADERS` without headers, `401 INVALID_SIGNATURE` with a zeroed signature), but full signed end-to-end certification with a live ARMA gateway has not been performed, and ARMA gateway env is owner-configured only.
```

Rationale: the deployment identifier is corrected and the deployment-status sentence is corrected to match live observation. The overall "NOT claimed" certification stance is preserved, because a signed end-to-end run has still not been executed. **Owner should confirm the wording** — this changes a certification statement, not just an identifier.

### 1.4 `docs/integrations/arma-receiver-v1.md` line 21

Current:

```
ARMA Convex (wry-starling-882)                       Law Shield Convex (abundant-hummingbird-953)
```

Proposed:

```
ARMA Convex (wry-starling-882)                       Law Shield Convex (perfect-capybara-241)
```

### 1.5 `docs/integrations/arma-receiver-v1.md` line 37

Current:

```
| Base URL | `ARMA_LAW_SHIELD_GATEWAY_URL=https://abundant-hummingbird-953.convex.site` | deploy `convex/http.ts` routes (this lane) |
```

Proposed:

```
| Base URL | `ARMA_LAW_SHIELD_GATEWAY_URL=https://perfect-capybara-241.convex.site` | deploy `convex/http.ts` routes (this lane) |
```

Rationale: `ARMA_LAW_SHIELD_GATEWAY_URL` is the ARMA-side outbound base URL and must point at the live Law Shield production deployment. Note that the ARMA-side value itself was not readable (Convex env on ARMA is not readable with the supplied credentials — BLK-014-01); this patch corrects the documentation only.

### 1.6 `docs/integrations/arma-receiver-v1.md` line 166

Current:

```
Certification of deployed E2E requires, before any claim: (1) deploy this lane's `convex/http.ts` routes to `abundant-hummingbird-953`; (2) set `ARMA_TO_LAW_SHIELD_HMAC_SECRET` (same value both sides) in Law Shield Convex env and ARMA Convex env; (3) set `ARMA_LAW_SHIELD_GATEWAY_URL` in ARMA env; (4) optionally `LAW_SHIELD_TO_ARMA_HMAC_SECRET` (receipt signing headers); (5) firm-side matter+authorization seed data on Law Shield. Until then: **PRODUCTION READY: NO** — by rule, missing deployment/secret/env is never masked behind a passing local test.
```

Proposed:

```
Certification of deployed E2E requires, before any claim: (1) confirm this lane's `convex/http.ts` routes are deployed to `perfect-capybara-241` (live probe 2026-12-29 shows they are deployed and armed); (2) set `ARMA_TO_LAW_SHIELD_HMAC_SECRET` (same value both sides) in Law Shield Convex env and ARMA Convex env; (3) set `ARMA_LAW_SHIELD_GATEWAY_URL` in ARMA env; (4) optionally `LAW_SHIELD_TO_ARMA_HMAC_SECRET` (receipt signing headers); (5) firm-side matter+authorization seed data on Law Shield. Until then: **PRODUCTION READY: NO** — by rule, missing deployment/secret/env is never masked behind a passing local test.
```

Rationale: step (1) is corrected from "deploy" to "confirm deployed" because the routes are live. The `PRODUCTION READY: NO` conclusion is deliberately retained, because the signed end-to-end run and the ARMA-side gateway configuration are still unverified.

---

## 2. ARMA System 360 repository — six references

### 2.1 `docs/infrastructure/DEPLOYMENT_RUNBOOK.md` line 14

Current:

```
| Legal bootstrap Convex deployment | `abundant-hummingbird-953` | `/version` → 200 |
```

Proposed:

```
| Legal bootstrap Convex deployment | `perfect-capybara-241` (production) / `modest-aardvark-280` (development) | `/version` → 200 |
```

### 2.2 `docs/infrastructure/DEPLOYMENT_RUNBOOK.md` line 56

Current:

```
curl -s https://abundant-hummingbird-953.convex.cloud/version | head -c 200; echo
```

Proposed:

```
curl -s https://perfect-capybara-241.convex.cloud/version | head -c 200; echo
```

### 2.3 `docs/integrations/law-shield.md` line 69

Current:

```
**The standalone Legal bootstrap deployment** (`arma-v2-platform/convex-legal/`, deployment `abundant-hummingbird-953`) is a separate, minimal Convex deployment (a `/health` route plus `users`, `attorney_onboarding_records`, and attorney-routing tables). It mirrors platform users for cross-reference. It is NOT the integration transport for the entitlement API above — that lives on the Platform deployment — and must not be conflated with it.
```

Proposed:

```
**The standalone Legal bootstrap deployment** (`arma-v2-platform/convex-legal/`, deployment `perfect-capybara-241`) is a separate, minimal Convex deployment (a `/health` route plus `users`, `attorney_onboarding_records`, and attorney-routing tables). It mirrors platform users for cross-reference. It is NOT the integration transport for the entitlement API above — that lives on the Platform deployment — and must not be conflated with it.
```

Rationale: identifier substitution. **Caveat for the owner:** this paragraph describes the *bootstrap* deployment as a minimal schema with `users` / `attorney_onboarding_records` / attorney-routing tables. The live `perfect-capybara-241` is the full Law Shield backend (54 functions, evidence/custody/disclosures/arma_receiver). The identifier is stale, but the surrounding description may describe a schema that no longer exists on any live deployment. The owner should decide whether this paragraph should be deleted rather than re-pointed. This is flagged, not resolved.

### 2.4 `.agents/memory/arma-deployments.md` line 11

Current:

```
| Legal | https://abundant-hummingbird-953.convex.cloud | CONVEX_DEPLOY_KEY_LEGAL |
```

Proposed:

```
| Legal | https://perfect-capybara-241.convex.cloud | CONVEX_DEPLOY_KEY_LEGAL |
```

Rationale: identifier substitution. The `CONVEX_DEPLOY_KEY_LEGAL` secret name is retained; the supplied `CONVEX_DEPLOY_KEY` is rejected by the Convex CLI and no management key is provisioned, so the value cannot be verified from here.

### 2.5 `convex-legal/convex/schema.ts` line 6

Current:

```
// Deployment: abundant-hummingbird-953.convex.cloud
```

Proposed:

```
// Deployment: perfect-capybara-241.convex.cloud
```

### 2.6 `arma-v2-platform/convex-legal/convex/schema.ts` line 6

Current:

```
// Deployment: abundant-hummingbird-953.convex.cloud
```

Proposed:

```
// Deployment: perfect-capybara-241.convex.cloud
```

---

## 3. What must NOT be done

- Do not recreate Convex project 2533419 or either of its deployments `abundant-hummingbird-953` / `greedy-heron-832`. Both return 404 on `/version` and the project is deleted.
- Do not point any live configuration at the deleted deployments.
- Do not treat these documentation patches as a production activation. The production integration activation gate remains CLOSED pending verification and PM approval.
- Do not apply the two status-wording patches (§1.3, §1.6) without owner review, because they alter certification language.

---

## 4. Applying the patches

Once an owner with write access to `thefsts/lawshield` and the ARMA repository is available, each patch is a single-line `sed` substitution or a manual edit at the quoted line. The substitutions are exact and case-sensitive. After applying, the verification command is:

```
grep -rn "abundant-hummingbird-953\|greedy-heron-832" . | grep -v node_modules | grep -v "^./.git/"
```

which should return zero matches in both repositories. The expected post-patch count is 0 in `thefsts/lawshield` (from 6) and 0 in the ARMA repository (from 6).
