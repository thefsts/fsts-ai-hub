/**
 * FSTS AI Hub — Tamper-evident audit persistence for ingress and cost decisions.
 *
 * Every material decision — accepted, denied, or failed — appends an audit
 * event. Each event carries a SHA-256 integrity hash chained to the previous
 * event in the same tenant's chain (`previousHash`). The chain is per tenant;
 * events that cannot be attributed to a tenant (for example an unknown key)
 * start from `GENESIS`.
 *
 * This module is the single audit-chain writer for the Convex backend. Both
 * the secure-ingress lane and the cost-enforcement lane append through
 * `appendChainedAuditEvent`, so a tenant has one unbroken chain regardless of
 * which subsystem produced the event.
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

export type AuditActorType = "service" | "human" | "system";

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

export interface ChainedAuditInput {
  tenantId?: Id<"tenants">;
  connectedSystemId?: Id<"connectedSystems">;
  correlationId: string;
  eventType: string;
  actorType: AuditActorType;
  actorKey: string;
  outcome: "allowed" | "denied" | "failed";
  reasonCode: string;
  policyVersion?: string;
  environment?: string;
  traceId?: string;
  metadata?: Record<string, string>;
  occurredAt?: number;
}

/**
 * Compute the integrity hash for an audit event, chained to the prior hash.
 * Exported so tests can recompute and verify the chain.
 *
 * `actorType` defaults to `"service"` so existing ingress callers (and their
 * fixed recomputation vectors) remain byte-for-byte stable.
 */
export async function computeAuditIntegrityHash(input: {
  previousHash: string;
  tenantId: string | null;
  connectedSystemId: string | null;
  correlationId: string;
  eventType: string;
  actorType?: string;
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
      actorType: input.actorType ?? "service",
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

/**
 * Resolve the previous hash for a tenant's chain. Returns `GENESIS` when the
 * event is unattributed or is the first event in the tenant's chain.
 */
async function latestChainHash(
  ctx: MutationCtx,
  tenantId: Id<"tenants"> | undefined,
): Promise<string> {
  if (tenantId === undefined) return AUDIT_CHAIN_GENESIS;
  const prior = await ctx.db
    .query("auditEvents")
    .withIndex("by_tenant_id_and_occurred_at", (q) =>
      q.eq("tenantId", tenantId),
    )
    .order("desc")
    .first();
  return prior?.integrityHash ?? AUDIT_CHAIN_GENESIS;
}

/**
 * Append an audit event to the tenant's integrity chain. This is the single
 * chain-aware writer used by every Convex subsystem.
 */
export async function appendChainedAuditEvent(
  ctx: MutationCtx,
  input: ChainedAuditInput,
): Promise<Id<"auditEvents">> {
  const occurredAt = input.occurredAt ?? Date.now();
  const metadata = input.metadata ?? {};
  const previousHash = await latestChainHash(ctx, input.tenantId);

  const integrityHash = await computeAuditIntegrityHash({
    previousHash,
    tenantId: input.tenantId ?? null,
    connectedSystemId: input.connectedSystemId ?? null,
    correlationId: input.correlationId,
    eventType: input.eventType,
    actorType: input.actorType,
    actorKey: input.actorKey,
    outcome: input.outcome,
    reasonCode: input.reasonCode,
    policyVersion: input.policyVersion ?? null,
    environment: input.environment ?? null,
    metadata,
    occurredAt,
  });

  return await ctx.db.insert("auditEvents", {
    ...(input.tenantId !== undefined ? { tenantId: input.tenantId } : {}),
    ...(input.connectedSystemId !== undefined
      ? { connectedSystemId: input.connectedSystemId }
      : {}),
    correlationId: input.correlationId,
    eventType: input.eventType,
    actorType: input.actorType,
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

/** Append an ingress audit event to the tenant's integrity chain. */
export async function appendIngressAuditEvent(
  ctx: MutationCtx,
  input: IngressAuditInput,
): Promise<void> {
  await appendChainedAuditEvent(ctx, {
    ...input,
    actorType: "service",
  });
}
