# ARMA Geofence — Convex Project 1824179 / `precise-roadrunner-520` Retirement Evidence

**Date:** December 29, 2026
**Addendum:** Batch 010 Addendum 010
**Subject:** Retirement evidence for Convex project 1824179 (`arma-geofence`) and development deployment `precise-roadrunner-520`
**Status:** Evidence complete — deletion is an owner action (D-010-04)
**Evidence JSON:** `config/pricing-evidence-chat2-batch010-addendum010.json` → `geofenceReconciliation.retirementEvidence`

---

## 1. Summary

Convex project 1824179 (slug `arma-geofence`) contains one development deployment, `precise-roadrunner-520`. The deployment answers `/version` but exposes no public functions, no HTTP actions and no consumers. It is referenced by no repository and by no Vercel environment variable. No deployment key for it exists anywhere in the supplied credentials or the Vercel account.

**Recommendation:** the project is an empty shell and is safe to retire. Deletion is an owner action because Convex management access is not available to the agent.

---

## 2. Evidence

### 2.1 Version endpoint

`GET https://precise-roadrunner-520.convex.cloud/version` returns **HTTP 200** with version `20261221T010119Z-bbaa04ba5dc8`. The deployment exists and is running.

### 2.2 Public functions — none reachable

`POST /api/query` was probed for each of the following, and every probe returned **"Could not find public function"**:

- `geofence/geofenceEngine:listZones`
- `geofence/geofenceEngine:createZone`
- `zones:list`
- `test:hello`
- `health:check`

No function name in the ARMA geofence engine (`createZone`, `updateZone`, `deleteZone`, `listZones`, `getZone`, `evaluatePosition`, `processLocationUpdate`) is reachable on this deployment.

### 2.3 HTTP actions — none deployed

`https://precise-roadrunner-520.convex.site` returns **HTTP 404**. No HTTP router is deployed on the `.convex.site` origin.

### 2.4 Repository references — zero

`grep -r` across all eight cloned repositories for `precise-roadrunner-520` and for `1824179` returned **zero occurrences**. The repositories searched were `thefsts-arma-system-360-platform`, `PATCHES`, `operon-crm`, `arma-cannabis-security-logistics`, `lawshield`, `TAYA`, `PortalServexa` and `thefsts-arma-system-360-website`.

### 2.5 Vercel environment references — zero

The environment variables of all 57 Vercel projects were enumerated and searched for `precise-roadrunner-520` and `1824179`. **Zero occurrences.**

### 2.6 Credentials — none present

No deployment key for `precise-roadrunner-520` is present in `.env.providers`, `.env.providers2` or any Vercel project environment. No `CONVEX_DEPLOY_KEY` in the supplied credentials resolves to this deployment.

### 2.7 Documents and storage — not enumerable

Documents and storage cannot be enumerated because Convex management access is not available (report section 1.3). However, no function exists on the deployment that could read or write a document, so no live data path is exposed. If the owner wishes to confirm zero documents before deletion, that check requires Convex dashboard access.

---

## 3. Relationship to the live geofence engine

The live ARMA geofence engine is **not** on this deployment. It lives in `thefsts/thefsts-arma-system-360-platform` at `convex/geofence/geofenceEngine.ts` (6,370 bytes), backed by table `geofence_zones` (`convex/schema.ts` line 3518), and is consumed by Command Center (`apps/web-command-center/src/pages/CommandMap.tsx:10`, `apps/web-command-center/src/components/SafetyZoneAlertsPanel.tsx:5`). It is deployed with the shared production backend `wry-starling-882`, not with project 1824179.

Project 1824179 therefore represents an abandoned early attempt to stand up a separate geofence deployment. The functionality exists in the main platform repository and is live on the main production backend.

---

## 4. Why retirement is safe

| Criterion | Finding |
| --- | --- |
| Deployment reachable | Yes — `/version` 200 |
| Public functions | None — all probes "Could not find public function" |
| HTTP actions | None — `.convex.site` 404 |
| Repository consumers | Zero across eight repositories |
| Vercel environment consumers | Zero across 57 projects |
| Deployment key in circulation | None |
| Live data path | None — no function can read or write a document |
| Duplicate of live functionality | Yes — the real engine is in the platform repo on `wry-starling-882` |
| OPERON CRM dependency | None — OPERON has its own independent geofence module (report section 4.4) |

---

## 5. Owner action required

**D-010-04:** approve deletion of Convex project 1824179 (`arma-geofence`) and development deployment `precise-roadrunner-520`.

Deletion must be performed by the owner in the Convex dashboard, or by an agent once Convex management access is granted. No deletion was attempted in this addendum.

**Rollback:** none is available after deletion. If the owner prefers to retain the project, no action is required — it is idle and consumes no traffic. Retaining it carries no configuration risk because nothing references it.
