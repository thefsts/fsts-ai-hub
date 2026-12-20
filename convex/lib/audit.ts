/**
 * FSTS AI Hub — Tamper-evident audit persistence for ingress decisions.
 *
 * Every ingress decision — accepted, denied, or failed — appends an audit
 * event. Each event carries a SHA-256 integrity hash chained to the previous
 * event in the same tenant's chain (`previousHash`). The chain is per tenant;
 * events that cannot be attributed to a tenant (for example an unknown key)
 * start from `GENESIS`.
 *
 * Redaction: metadata is a flat map of short, non-sensitive strings. Secrets,
 * private keys, signatures, nonces, raw tokens, and request bodies are never
 * written to the audit log.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { canonicalJson, sha256Hex } from "./canonical";

export const AUDIT_CHAIN_GENESIS = "GENESIS";

export interface IngressAuditInput {
  tenantId?: Id<"tenants">;
  connectedSystemId?: Id<"connectedSystems">;
  correlationId: string;
  eventType: string;
  actorKey: string;
  outcome: "allowed" | "denied" | "failed";
  reasonCode: string;
  policyVersion?: string;
  environment?: string;
  traceId?: string;
  metadata?: Record<string, string>;
}

/**
 * Compute the integrity hash for an audit event, chained to the prior hash.
 * Exported so tests can recompute and verify the chain.
 */
export async function computeAuditIntegrityHash(input: {
  previousHash: string;
  tenantId: string | null;
  connectedSystemId: string | null;
  correlationId: string;
  eventType: string;
  actorKey: string;
  outcome: string;
  reasonCode: string;
  policyVersion: string | null;
  environment: string | null;
  metadata: Record<string, string>;
  occurredAt: number;
}): Promise<string> {
  return await sha256Hex(
    canonicalJson({
      previousHash: input.previousHash,
      tenantId: input.tenantId,
      connectedSystemId: input.connectedSystemId,
      correlationId: input.correlationId,
      eventType: input.eventType,
      actorType: "service",
      actorKey: input.actorKey,
      outcome: input.outcome,
      reasonCode: input.reasonCode,
      policyVersion: input.policyVersion,
      environment: input.environment,
      metadata: input.metadata,
      occurredAt: input.occurredAt,
    }),
  );
}

/** Append an ingress audit event to the tenant's integrity chain. */
export async function appendIngressAuditEvent(
  ctx: MutationCtx,
  input: IngressAuditInput,
): Promise<void> {
  const occurredAt = Date.now();
  const metadata = input.metadata ?? {};

  let previousHash = AUDIT_CHAIN_GENESIS;
  if (input.tenantId !== undefined) {
    const tenantId = input.tenantId;
    const prior = await ctx.db
      .query("auditEvents")
      .withIndex("by_tenant_id_and_occurred_at", (q) =>
        q.eq("tenantId", tenantId),
      )
      .order("desc")
      .first();
    if (prior?.integrityHash !== undefined) {
      previousHash = prior.integrityHash;
    }
  }

  const integrityHash = await computeAuditIntegrityHash({
    previousHash,
    tenantId: input.tenantId ?? null,
    connectedSystemId: input.connectedSystemId ?? null,
    correlationId: input.correlationId,
    eventType: input.eventType,
    actorKey: input.actorKey,
    outcome: input.outcome,
    reasonCode: input.reasonCode,
    policyVersion: input.policyVersion ?? null,
    environment: input.environment ?? null,
    metadata,
    occurredAt,
  });

  await ctx.db.insert("auditEvents", {
    ...(input.tenantId !== undefined ? { tenantId: input.tenantId } : {}),
    ...(input.connectedSystemId !== undefined
      ? { connectedSystemId: input.connectedSystemId }
      : {}),
    correlationId: input.correlationId,
    eventType: input.eventType,
    actorType: "service" as const,
    actorKey: input.actorKey,
    outcome: input.outcome,
    reasonCode: input.reasonCode,
    ...(input.policyVersion !== undefined
      ? { policyVersion: input.policyVersion }
      : {}),
    ...(Object.keys(metadata).length > 0 ? { metadata } : {}),
    occurredAt,
    ...(input.traceId !== undefined ? { traceId: input.traceId } : {}),
    ...(input.environment !== undefined
      ? { environment: input.environment }
      : {}),
    integrityHash,
    previousHash,
  });
}
