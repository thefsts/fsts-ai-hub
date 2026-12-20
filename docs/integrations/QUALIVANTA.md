# FSTS AI Hub — QUALIVANTA Integration Boundary

Owner: Full Stack Tech & Solutions LLC  
Status: Contract and integration design only — not connected

## Purpose

QUALIVANTA is the pre-release software assurance system for FSTS products. It
answers whether a specific release is safe and ready to promote. The AI Hub is
the runtime governance and orchestration control plane for approved AI.

The systems must work together, but they remain independently deployed and do
not share databases.

## Division of responsibility

| Concern                                                                                                  | System of record    |
| -------------------------------------------------------------------------------------------------------- | ------------------- |
| Test plans, test runs, defects, evidence, browser matrices, and release certification                    | QUALIVANTA          |
| AI identities, model/provider routing, prompts, tools, runtime authorization, memory, usage, and AI cost | AI Hub              |
| Regulatory applicability, controls, policy decisions, and evidence requirements                          | Compliance Hub/Core |
| External API delivery, webhooks, retries, quotas, and connector cost                                     | API Hub             |
| Post-release production health and continuous assurance                                                  | REGIVANTA           |

## Required flow

1. AI Hub publishes a versioned release manifest containing the commit,
   contract versions, policy versions, schema version, and test targets.
2. QUALIVANTA executes the required contract, security, isolation, cost,
   failure-mode, and deployment tests.
3. QUALIVANTA returns a signed, tenant-scoped certification decision and
   immutable evidence references.
4. AI Hub verifies the signature, tenant/system/environment scope, commit,
   versions, freshness, and evidence integrity.
5. Production promotion fails closed unless the required certification is valid.
6. AI Hub emits deployment, runtime, denial, cost, and audit evidence using
   correlation IDs that QUALIVANTA can associate with the certified release.
7. REGIVANTA receives the approved release identity for post-release monitoring.

## Minimum certification coverage

QUALIVANTA certification for the AI Hub must cover:

- public/internal Convex function visibility;
- service identity status, scope, expiration, rotation, and revocation;
- signed request freshness, nonce replay protection, and idempotency;
- tenant, connected-system, environment, and ownership isolation;
- policy and human-approval fail-closed behavior;
- model/provider/tool allowlists and data-classification restrictions;
- prompt-injection and indirect-injection defenses;
- redaction and secret detection;
- audit integrity and evidence export;
- emergency suspension and global stop;
- AI usage attribution, historical pricing, budget enforcement, and retry waste;
- API Hub and Compliance Hub contract compatibility;
- migrations, rollback, recovery, and live health checks.

## Contract requirements

A future versioned QUALIVANTA connector must exchange only validated,
tenant-scoped envelopes. At minimum, a certification decision must include:

- contract version;
- organization, tenant, connected system, and environment identifiers;
- repository and immutable commit SHA;
- build/deployment identifier;
- tested contract, policy, prompt, model-registry, and schema versions;
- certification outcome: pass, conditional, fail, or revoked;
- test and evidence manifest references with integrity digests;
- issued, expiry, and revocation timestamps;
- correlation ID, signer key ID, and signature.

The AI Hub must never accept an unscoped decision, mutable branch name in place
of a commit SHA, expired certification, unknown signer, missing evidence
integrity, or a certification for a different tenant, system, environment, or
version.

## Current status

- QUALIVANTA connector: **not implemented**.
- Live QUALIVANTA connection: **not connected**.
- Certification enforcement at AI Hub promotion: **not implemented**.
- Shared database: **prohibited**.
- This document defines the boundary for a future reviewed phase; it does not
  claim that certification enforcement already exists.
