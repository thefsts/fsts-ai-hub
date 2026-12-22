# FSTS AI Hub

Central AI governance, orchestration, security, routing, audit, memory,
cost-optimization, and lifecycle platform for approved AI operating throughout
FSTS systems and authorized client environments.

Owner: **Full Stack Tech & Solutions LLC**  
License: **FSTS Source-Available License v1.0** (see `LICENSE`) — not open source.  
Status: **Foundation (Phase 1)** — a headless Convex backend: contracts, security
primitives, services, connectors, and the Convex schema/functions. No frontend is
implemented or deployed. Not a production deployment.

## What this is

The FSTS AI Hub is the control plane that every approved AI action passes
through before it can affect a real system. For every material AI action it
answers: who is acting, on whose behalf, against which system, under which
policy, with which approved model, at what cost, and with what tamper-evident
record. If it cannot answer, the action does not proceed.

## Principles

- **Deny by default, fail closed.** Nothing is permitted unless policy allows it;
  any error or ambiguity denies.
- **Tenant, system, and environment isolation.** Every contract carries the
  identifiers and every decision checks them.
- **Credential references, never values.** The Hub never holds provider
  credentials.
- **No AI self-elevation.** An AI can never approve, elevate, suspend, or
  reinstate itself, nor change its own budget.
- **Cost optimization is subordinate to safety.** Cost is the last consideration
  in routing, never the first.
- **Honest capability classification.** Every capability is labeled as
  implemented-and-tested, implemented-but-not-integrated, interface-only,
  mock-or-simulation, blocked, or not-started.

## FSTS system boundaries

The AI Hub coordinates with other FSTS control systems through versioned,
authenticated contracts. They remain independently deployed and never share
databases:

- **QUALIVANTA** certifies releases before promotion and owns test evidence,
  defects, and release decisions.
- **Compliance Hub/Core** owns regulatory applicability, controls, policy
  decisions, and evidence requirements; the AI Hub enforces them at runtime.
- **API Hub** owns external API delivery, webhooks, retries, quotas, and
  connector cost.
- **REGIVANTA** owns post-release production health and continuous assurance.
- **AI Hub** owns AI identities, approved models/providers, prompts, tools,
  runtime authorization, memory, AI usage, and AI cost optimization.

The Compliance Hub connector is implemented and tested but not live-integrated.
The QUALIVANTA connector and promotion gate are not yet implemented. See
`docs/integrations/COMPLIANCE-HUB.md` and
`docs/integrations/QUALIVANTA.md` for the exact boundaries.

## Repository layout

```
convex/                 Headless Convex backend (schema, functions, HTTP actions)
services/
  orchestration/        Execution gates and plan building
  model-gateway/        Mandatory provider-neutral model routing
  agent-runtime/        Agent action authorization, self-elevation detection
  policy-engine/        Policy evaluation service
  approval-engine/      Human approval state machine and validation
  audit-service/        Tamper-evident audit events and chain verification
  memory-service/       Memory scope authorization
  cost-optimization/    Cost measurement, governance, forecasting, reduction
  integration-gateway/  Governed external operation boundary
connectors/
  api-hub/              Governed client to the API Hub
  compliance-hub/       Policy supply from the Compliance Hub
  systems/              Product-side adapter boundary
packages/
  contracts/            Versioned, runtime-validated domain model (Zod)
  security/             Deny-by-default authorization and isolation
  policy/               Deterministic policy evaluation engine
  auth/                 Principal verification and context derivation
  redaction/            Sensitive-data redaction
  telemetry/            Structured logging with correlation/trace IDs
  config/               Typed configuration loading
  testing/              Deterministic, contract-conformant fixtures
  sdk/                  Client SDK for product systems
docs/                   Architecture, governance, security, integrations, ops, ADRs
```

## Getting started

Requirements: Node.js 24 and pnpm 9.

```bash
pnpm install
pnpm build
pnpm test
pnpm verify   # format:check + lint + typecheck + test + build + scan:secrets
```

## Convex backend

Phase 1 is a headless Convex backend. The schema, functions, and HTTP actions
live in `convex/`. The only public production surface is `GET /v1/health`, which
returns the service, status, architecture, and version and sets
`Cache-Control: no-store` and `X-Content-Type-Options: nosniff`.

```bash
pnpm convex:dev       # link and run against the dev deployment
pnpm convex:push      # push functions once (convex dev --once)
pnpm convex:codegen   # regenerate convex/_generated
pnpm test:convex      # run the Convex schema/function/HTTP tests
```

The backend is bound to a single pre-existing deployment and never creates a
second project, database, or deployment. See
`docs/architecture/CONVEX-BACKEND.md` for the schema, function surface, service
identity model, and cost persistence model.

### Durable cost enforcement

Authenticated usage ingestion and durable cost enforcement are implemented and
tested in `convex/cost/`. All cost functions are internal; there is no public
ingestion endpoint. Estimated cost is computed in integer micros from a
versioned provider price, budget is reserved before execution and finalized
after it, concurrent requests cannot both overspend a hard budget, abandoned
reservations expire, an AI agent cannot modify its own budget, FSTS-owned and
client-owned cost are attributed separately (PlayRaise is `client_owned`), and
missing pricing or budget scope fails closed with an audit event.

This pipeline consumes an `AuthenticatedUsageContext` from the Chat 1 request
authenticator and a reservation/finalization pair from Chat 2 provider
execution. Neither is wired yet, so the pipeline is currently reachable only
through internal mutations. Live billing-provider ingestion is not implemented.
See `docs/architecture/COST-ENFORCEMENT.md` for the exact capability truth table,
the handoff contract, and the dependency on Chats 1 and 2.

## The mandatory priority order

Every routing and optimization decision respects this order. A later
consideration never overrides an earlier one.

1. Security
2. Legal and compliance
3. Data classification and residency
4. Required model capability
5. Output quality
6. Reliability and availability
7. Latency
8. Cost optimization

## Documentation

- Architecture: `docs/architecture/`
- Governance: `docs/governance/`
- Security: `docs/security/`
- Integrations: `docs/integrations/`
- QUALIVANTA boundary: `docs/integrations/QUALIVANTA.md`
- Operations: `docs/operations/`
- Decisions (ADRs): `docs/decisions/`

## Security

Do not open a public issue for a vulnerability. See `SECURITY.md` for reporting
instructions and secret-handling rules.

## Contributing

See `CONTRIBUTING.md`. Contributions are accepted under the FSTS Source-Available
License and require acceptance of the contribution terms.

## License

The FSTS AI Hub is source-available, not open source. See `LICENSE`. Commercial
use, production use by unrelated parties, competing hosted services, white-label
redistribution, sublicensing, and training competing commercial AI are
prohibited. The license is marked for final legal review.
