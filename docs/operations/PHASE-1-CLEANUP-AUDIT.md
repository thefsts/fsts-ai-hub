# Phase 1 Repository Cleanup Audit

Date: 2026-12-18  
Baseline: `main@53aa22322e5bc00a94a925c7874c61fbf55ae68c`  
Owner: Full Stack Tech & Solutions LLC

## Verified healthy

- PR #1 is merged and PR #2 is closed without merge.
- No open pull requests or issues existed at audit start.
- The latest `main` CI run completed successfully.
- The live Phase 1 architecture remains headless Convex.
- `health.status` remains internal; `GET /v1/health` remains the documented
  public surface.
- Convex schema relationships and declared read indexes remain consistent with
  the Phase 1 design.
- No frontend, Clerk, or Vercel application is present in the active workspace.
- Compliance, API Hub, and product-system boundaries remain separate.

## Corrections in this branch

- Removed obsolete Command Center and Developer Portal paths from
  `CODEOWNERS`.
- Added owner review coverage for `convex/`, integration documentation,
  decisions, and the cost-optimization service.
- Corrected the Compliance Hub connector so missing service authentication and
  non-2xx upstream responses fail closed before policy data is accepted.
- Added deterministic tests for those failure cases.
- Updated vulnerable Convex, Vite, source-map, Zod, and WebSocket dependency
  paths to patched versions and regenerated the frozen lockfile.
- Updated Zod record validators to declare string key types explicitly under the
  patched Zod API.
- Documented the QUALIVANTA pre-release certification boundary.
- Added the authoritative FSTS system ownership map to the README.

## Integration truth

| Integration               | Current state                               |
| ------------------------- | ------------------------------------------- |
| API Hub connector         | Implemented and tested; not live-integrated |
| Compliance Hub connector  | Implemented and tested; not live-integrated |
| QUALIVANTA connector      | Not implemented                             |
| QUALIVANTA promotion gate | Not implemented                             |
| Product adapters          | Interface only                              |
| REGIVANTA handoff         | Not implemented                             |
| Shared databases          | Prohibited                                  |

## Repository administration findings

- `main` was reported by the GitHub branch endpoint as unprotected.
- `foundation/ai-hub-core` is fully contained in `main` and is eligible for
  deletion after this cleanup PR is accepted.
- `foundation/convex-backend` is the closed PR #2 branch. It has unique
  historical commits even though its required work was ported into PR #1.
  Preserve it until the owner explicitly approves deletion or an archive tag is
  created.
- The FSTS Source-Available License still requires final legal review before
  external production distribution.

## Required owner/admin follow-up

1. Protect `main`: require pull requests, required CI checks, conversation
   resolution, no force-pushes, and no branch deletion.
2. Keep the cleanup PR open until CI is green and owner review is complete.
3. After merge, delete only `foundation/ai-hub-core` unless the owner separately
   approves archiving/deleting `foundation/convex-backend`.
4. Do not claim QUALIVANTA or live Compliance Hub integration until those
   connectors, authentication paths, persistence, and end-to-end tests exist.
