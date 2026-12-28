# FSTS AI Hub — Capability Classification

Owner: Full Stack Tech & Solutions LLC
Status: Phase 2 Chat 1

## 1. Purpose

This document classifies each capability honestly so that no reader mistakes a
tested library for a deployed control, or an interface for an integration. Every
capability uses exactly one of these labels:

| Label                              | Meaning                                                                                  |
| ---------------------------------- | ---------------------------------------------------------------------------------------- |
| **implemented and tested**         | Code exists in the repository and is covered by deterministic tests.                     |
| **implemented but not integrated** | Code exists and is tested in isolation, but is not wired into a running end-to-end path. |
| **interface only**                 | A contract or type exists; no runtime implementation.                                    |
| **live and verified**              | Deployed and independently verified in the target environment.                           |
| **not started**                    | No code or contract yet.                                                                 |

"Implemented and tested" does **not** mean deployed or production-ready. A
capability is only "live and verified" when it is deployed and independently
checked in that environment.

## 2. Phase 2 Chat 1 — Secure ingress

| Capability                                                                  | Classification         | Notes                                                     |
| --------------------------------------------------------------------------- | ---------------------- | --------------------------------------------------------- |
| Service identity persistence (schema, indexes)                              | implemented and tested | `serviceIdentities` table; all lookups index-backed       |
| Service identity lifecycle (register/activate/rotate/revoke/suspend/expire) | implemented and tested | internal mutations only                                   |
| Signed request contract v1 + canonicalization                               | implemented and tested | `packages/contracts/src/signed-request.ts`; fixed vectors |
| ECDSA P-256 / SHA-256 signature verification                                | implemented and tested | Web Crypto in Convex runtime                              |
| Timestamp freshness (server clock, skew window)                             | implemented and tested | stale and far-future rejected                             |
| Durable nonce replay protection (atomic claim)                              | implemented and tested | `serviceRequestNonces`; concurrent replay tested          |
| Durable idempotency (same/different digest)                                 | implemented and tested | `ingressIdempotencyRecords`; redacted receipt             |
| Rate limiting (global/identity/tenant/system/capability)                    | implemented and tested | `ingressRateLimits` + `rateLimitPolicies`                 |
| Emergency controls (global/tenant/system/identity)                          | implemented and tested | `emergencyControls`; internal engage/lift                 |
| Governed ingress endpoint `POST /v1/executions/authorize`                   | implemented and tested | real HTTP router + real ECDSA; not deployed               |
| Audit persistence with per-tenant integrity chain                           | implemented and tested | `auditEvents`; redacted metadata                          |
| Fail-closed verification and persistence errors                             | implemented and tested | `convex/lib/handler.test.ts`                              |
| Live Convex deployment of the ingress                                       | not started            | requires separate PM authorization; no deployment changed |
| Live end-to-end verification against a deployment                           | not started            | requires deployment first                                 |
| Public admin/onboarding API for service identities                          | not started            | internal mutations only                                   |
| Human-facing emergency-stop control surface                                 | not started            | internal mutations only                                   |

## 3. Earlier foundation (Phase 1)

| Capability                                                                                                                                 | Classification                 | Notes                                 |
| ------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------ | ------------------------------------- |
| Versioned runtime-validated contracts (`packages/contracts`)                                                                               | implemented and tested         | Zod contracts, strict                 |
| Security primitives (deny-by-default, isolation)                                                                                           | implemented and tested         | `packages/security`                   |
| Policy evaluation engine                                                                                                                   | implemented and tested         | `packages/policy`                     |
| Redaction                                                                                                                                  | implemented and tested         | `packages/redaction`                  |
| Telemetry (correlation/trace IDs)                                                                                                          | implemented and tested         | `packages/telemetry`                  |
| Cost optimization (measurement, governance, forecasting)                                                                                   | implemented and tested         | `packages/cost-optimization`          |
| Services (orchestration, model gateway, agent runtime, policy engine, approval engine, audit service, memory service, integration gateway) | implemented and tested         | library level                         |
| Convex schema, health function, `GET /v1/health`                                                                                           | implemented and tested         | Phase 1                               |
| Compliance Hub connector                                                                                                                   | implemented but not integrated | not live-integrated                   |
| QUALIVANTA connector and promotion gate                                                                                                    | not started                    | see `docs/integrations/QUALIVANTA.md` |
| REGIVANTA handoff                                                                                                                          | not started                    | later phase                           |
| Model-provider calls, cost ingestion, durable budget enforcement                                                                           | not started (Chats 2–5)        | out of scope for Chat 1               |
| Frontend / UI                                                                                                                              | not started                    | headless backend only                 |

## 4. Honesty rule

If a capability is not deployed and independently verified, it is never described
as "live", "production-ready", or "deployed". Phase 2 Chat 1 work is
**implemented and tested in the repository**; the live Convex deployment was not
changed.
