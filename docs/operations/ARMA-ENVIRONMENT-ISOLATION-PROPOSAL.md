# ARMA System 360 — Environment Isolation Proposal

**Date:** December 29, 2026
**Addendum:** Batch 010 Addendum 010
**Status:** PROPOSED — awaiting owner approval (D-010-01, D-010-02)
**Evidence JSON:** `config/pricing-evidence-chat2-batch010-addendum010.json` → `armaEnvironmentIsolation`

---

## 1. The defect that was corrected

Addendum 009 created `VITE_CONVEX_URL` entries on `arma-sentinel` and `arma-command-center` with target `[preview, development]` pointing at `https://wry-starling-882.convex.cloud`, the shared production backend. That connected preview and development builds to the production database.

**Corrected in this addendum:** both entries were deleted (CFG-010-01, CFG-010-02). A sweep of all 57 Vercel projects then found the same defect on three further ARMA projects — `arma-alert`, `arma-domus` and `arma-attorney-portal` — where the production backend URL was also exposed to preview and development. Those three entries were narrowed to target `[production]` only (CFG-010-03 to CFG-010-05).

**After-state:** every ARMA Vercel project has exactly one `VITE_CONVEX_URL` entry, targeting `[production]` only. No ARMA preview or development environment is bound to a Convex deployment.

---

## 2. There is no approved development backend

The ARMA repository documents only two live deployments:

| Deployment | Key | State |
| --- | --- | --- |
| Platform — `wry-starling-882` | `CONVEX_DEPLOY_KEY_PLATFORM` | live, shared production |
| Legal — `abundant-hummingbird-953` | `CONVEX_DEPLOY_KEY_LEGAL` | HTTP 404 |

No development deployment is documented in `docs/infrastructure/DEPLOYMENT_RUNBOOK.md` or `.agents/memory/arma-deployments.md`. The legacy endpoints `joyous-jellyfish-974` and `acoustic-snake-288` both return HTTP 404. Preview and development environments are therefore left unbound rather than pointed at production.

---

## 3. Isolated development deployment proposal

**Constraint (owner directive):** the development deployment must be created **inside the existing ARMA System 360 Convex project** — project 1799071, slug `arma-platform`. **No duplicate Convex project is to be created.**

### 3.1 Steps

1. The owner, or an agent with Convex management access, opens the existing project `arma-platform` (1799071) and creates a **development deployment** inside that project. This is a dev deployment within the same project, not a new project.
2. Record the new deployment name and its `CONVEX_DEPLOY_KEY` for the development deployment.
3. Set Vercel preview and development `VITE_CONVEX_URL` on `arma-sentinel`, `arma-command-center`, `arma-alert`, `arma-domus` and `arma-attorney-portal` to the new development deployment URL. Leave the production entry untouched.
4. Replace the per-environment `CONVEX_DEPLOY_KEY` entries on preview and development with the development deployment key. Leave the production key unchanged.
5. Run the repository deploy pipeline against the development deployment only, and confirm zero writes to `wry-starling-882`.
6. Add a data-isolation guard: preview and development builds must fail closed if `VITE_CONVEX_URL` resolves to `wry-starling-882`.

### 3.2 Rollback

Delete the preview and development `VITE_CONVEX_URL` entries and the preview and development `CONVEX_DEPLOY_KEY` entries. Production entries are never modified by this proposal.

### 3.3 Blocked by

Convex management access is not available with the supplied credentials. The Convex CLI rejects the supplied deploy key and the Vercel-stored keys are envelope format the CLI does not accept. See report section 1.3 and D-010-02.

---

## 4. Production correction PROP-010-01

**Status:** PROPOSED — awaiting explicit owner approval (D-010-01). Not applied.

### 4.1 The change

| Project | Env id | Variable | Current value | Proposed value |
| --- | --- | --- | --- | --- |
| `arma-sentinel` | `A8zAmlrWmFH7knri` | `VITE_CONVEX_URL` | `https://joyous-jellyfish-974.convex.cloud` | `https://wry-starling-882.convex.cloud` |
| `arma-command-center` | `ZzCh1Cb6agIZovxd` | `VITE_CONVEX_URL` | `https://joyous-jellyfish-974.convex.cloud` | `https://wry-starling-882.convex.cloud` |

### 4.2 Why

`joyous-jellyfish-974` returns HTTP 404 on `/version`. It is a dead endpoint, and the directive forbids restoring a dead endpoint as the final configuration.

The ARMA repository names `wry-starling-882` as the shared production backend in `scripts/deploy_pipeline.sh` (`CONVEX_DEPLOYMENT="wry-starling-882"`, `CONVEX_URL="https://wry-starling-882.convex.cloud"`) and in `docs/infrastructure/DEPLOYMENT_RUNBOOK.md`.

### 4.3 Live evidence

- `https://sentinel.arma360systems.com/assets/index-Ww1UPW-S.js` contains 1 occurrence of `joyous-jellyfish-974` and 0 occurrences of `wry-starling-882`.
- `https://command.arma360systems.com/assets/index-CqMLKdz9.js` contains 1 occurrence of `joyous-jellyfish-974` and 0 occurrences of `wry-starling-882`.
- Endpoint checks: `wry-starling-882` → 200; `joyous-jellyfish-974` → 404; `acoustic-snake-288` → 404.

### 4.4 Authenticated smoke tests

1. **Unauthenticated:** `GET https://wry-starling-882.convex.cloud/version` returns 200 and a version string (observed `20261221T010119Z-bbaa04ba5dc8`).
2. **Unauthenticated:** after redeploy, fetch the production bundles of `sentinel.arma360systems.com` and `command.arma360systems.com` and assert that each contains `wry-starling-882` and does not contain `joyous-jellyfish-974`.
3. **Authenticated** (requires a Clerk test user for instance `prepared-molly-42`): sign in to `sentinel.arma360systems.com`, confirm the Convex websocket connects to `wry-starling-882`, load a read-only query such as the incident list, and confirm no "Could not find public function" or 404 errors.
4. **Authenticated:** repeat for `command.arma360systems.com` and load the command map, which calls `api.geofence.geofenceEngine.listZones`.
5. **Authenticated write-isolation check:** confirm the signed-in test user cannot see or mutate production tenant data beyond its own organisation scope.
6. **Regression:** confirm `arma-alert`, `arma-domus` and `arma-attorney-portal` are unaffected and continue to report `wry-starling-882`.

### 4.5 Rollback

PATCH the two environment variables back to `https://joyous-jellyfish-974.convex.cloud` and redeploy the previous production deployment from the Vercel dashboard. No data migration is involved because the current endpoint is dead and serves no traffic.

### 4.6 Risk

Low. The current value points at a 404 endpoint, so the applications cannot be functioning against it today.

### 4.7 Blocked by

Owner approval and a production redeploy, neither of which is authorised in this addendum.

---

## 5. Residual isolation risks to verify once Convex management access is granted

1. **OPERON CRM** — `VITE_CONVEX_URL` targets production, preview and development on `operon-crm`. The value is an encrypted envelope and cannot be read with `decrypt=false`, so the preview and development targets could not be confirmed as pointing at a non-production deployment.
2. **PATCHES DEFENCE** — `EXPO_PUBLIC_CONVEX_URL` targets production and preview; the value is a sensitive entry and cannot be read, so the preview target could not be confirmed.
3. **TAYA, Law Shield, SERVEXA** — `VITE_CONVEX_URL` / `NEXT_PUBLIC_CONVEX_URL` targets were not enumerated for isolation because the values are encrypted.

These are recorded as configuration blocker 6 in report section 9.1 and should be re-checked when Convex management access is available.
