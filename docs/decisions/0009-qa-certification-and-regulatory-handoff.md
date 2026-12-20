# ADR 0009 — QA Certification and Regulatory Handoff Boundaries

- Status: Accepted
- Date: 2026-01-15
- Owner: Full Stack Tech & Solutions LLC

## Context

The AI Hub must work safely with two external FSTS systems: **QUALIVANTA** (the
pre-release software assurance system that certifies releases) and
**REGIVANTA** (which owns post-release production health and receives the
regulatory handoff for a governed AI release). Both are independently deployed
and must never share a database with the AI Hub.

During Phase 2 (Chat 5) neither the QUALIVANTA nor the REGIVANTA repository was
accessible (HTTP 404, no credentials). The AI Hub therefore cannot verify the
real wire contracts. It must still establish the AI Hub side of the boundary
without inventing external behavior or claiming an integration that does not
exist.

## Decision

Implement the **AI Hub side** of the QUALIVANTA and REGIVANTA boundaries as
versioned contracts, services, an evidence package, injected-transport
connectors, fixtures, and documentation, and classify every capability honestly.

- **Contracts are the single source of truth.** QA certification, regulatory
  handoff, and QA/regulatory audit contracts live in `@fsts/contracts` as strict
  Zod schemas with inferred TypeScript types. Unknown fields are rejected.
- **Evidence is reference-only.** Evidence items carry references and SHA-256
  integrity hashes, never duplicated regulated or customer data. Evidence
  manifests are hashed order-independently by evidence ID.
- **Fail closed.** A governed configuration that requires QA certification fails
  closed when the certification is missing, pending, failed, expired, revoked,
  superseded, not yet valid, scope-mismatched, or evidence-integrity-mismatched.
  A regulatory execution condition fails closed when acknowledgement or approval
  is required and absent.
- **No AI self-elevation.** An AI actor cannot certify itself, alter
  certification evidence, assert an external regulatory status, or approve its
  own regulatory submission. External regulatory statuses require an external
  actor role.
- **QA pass is not regulatory approval.** Approval state is derived from
  regulatory approvals only; a passed QA certification never yields regulatory
  approval.
- **Tamper-evident history.** Certification status history, regulatory handoff
  status history, and QA/regulatory audit events are hash-chained
  (`previousHash` / `GENESIS`).
- **Connectors use an injected transport.** No live endpoint or credential is
  configured. Connectors validate every response against the contract and fail
  closed on unavailable, non-2xx, malformed, or scope-mismatched responses.

## Consequences

- The AI Hub can enforce its own release gate and regulatory execution condition
  deterministically and test them without a live external system.
- Endpoint paths, signer keys, receipt schemas, and status vocabularies are
  AI Hub-side placeholders and **must be reconciled** with the real QUALIVANTA
  and REGIVANTA implementations once access is granted.
- Provisioning credentials, signer keys, and any decision to enforce the gate in
  a live promotion pipeline require owner and legal approval.
- No production deployment, live integration, or external frontend is claimed.

## Alternatives Considered

- **Wait for external access before implementing anything.** Rejected: the AI
  Hub side of the boundary is independent and can be built, tested, and
  documented now; only the wire reconciliation is blocked.
- **Assume a QUALIVANTA/REGIVANTA wire contract and hard-code it.** Rejected:
  would invent external behavior the AI Hub cannot verify. Contracts are
  AI Hub-side and explicitly marked as unverified against the real systems.
- **Derive regulatory approval from a QA pass.** Rejected: a QA certification
  pass is not regulatory approval and must never be treated as such.

## Addendum — release-eligibility hardening and receipt provenance

- **Verified decision, not a status field.** Release eligibility now requires a
  QUALIVANTA decision from a signer in the gate's `trustedSignerKeyIds` and a
  signature that verifies over the canonical signing payload
  (`certificationSigningPayload`, signature removed). A missing verifier fails
  closed. The decision is bound to the exact commit SHA, artifact versions,
  tenant, organization, system, and environment.
- **Receipt provenance.** A REGIVANTA receipt must carry well-formed provenance
  from a trusted signer; provenance is verified before an external status is
  recorded, and a bare `received` receipt is not a decision. An acknowledgement
  never satisfies an approval-required gate.
- **Shared canonicalization and audit contracts.** Canonical JSON is reused from
  `@fsts/contracts` (coordinated with Chat 4) and QA/regulatory audit events map
  onto the shared `AuditEvent` contract, so both branches converge on one
  serialization and audit contract.
- **Connectors stay disabled.** Both connectors refuse to construct unless
  explicitly enabled; the real producer contracts remain unverified because the
  external repositories are not accessible with scoped read-only access.
