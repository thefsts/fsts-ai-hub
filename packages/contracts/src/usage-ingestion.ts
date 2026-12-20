/**
 * FSTS AI Hub — Authenticated usage-ingestion handoff contract.
 *
 * This contract is the boundary between Chat 1 (cryptographic request
 * authentication) and Chat 3 (authenticated usage ingestion and durable cost
 * enforcement). It deliberately contains NO cryptographic verification:
 *
 *   - Chat 1 owns signature verification, body-digest verification, timestamp
 *     freshness, nonce replay prevention, and credential revocation checks.
 *   - Chat 1 produces an `AuthenticatedUsageContext` only after those checks
 *     succeed.
 *   - Chat 3 accepts that context at an INTERNAL Convex mutation and re-binds
 *     it to the persisted service identity, connected system, tenant,
 *     organization, and environment. Chat 3 never trusts a caller-supplied
 *     tenant or system identifier on its own, and never re-implements or
 *     duplicates Chat 1's cryptography.
 *
 * There is no public HTTP ingestion endpoint. The ingestion mutation is
 * internal by default, so the handoff context can only be supplied by trusted
 * server-side code that has already run Chat 1's authenticator.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";
import {
  ContractVersionSchema,
  CorrelationIdSchema,
  IdSchema,
  IdempotencyKeySchema,
  TimestampSchema,
} from "./primitives.js";

export const USAGE_INGESTION_CONTRACT_VERSION = "v1" as const;

/**
 * The environments a service identity may present. Mirrors the Convex
 * `connectedSystems.environment` validator (development | staging | production).
 */
export const UsageEnvironmentSchema = z.enum([
  "development",
  "staging",
  "production",
]);
export type UsageEnvironment = z.infer<typeof UsageEnvironmentSchema>;

/** Scope required to reserve budget and ingest usage. */
export const USAGE_INGEST_SCOPE = "ai:usage:write" as const;
/** Scope required to record a billing reconciliation. */
export const COST_RECONCILE_SCOPE = "ai:cost:reconcile" as const;

/**
 * Proof produced by Chat 1's request authenticator. `signatureVerified` is a
 * literal `true` so an unverified context cannot be represented. The digest is
 * the hex-encoded body digest that was verified; Chat 3 only records it for
 * audit correlation and never recomputes or trusts it as authorization.
 */
export const ServiceRequestVerificationSchema = z.object({
  verifiedBy: z.literal("service_request_authenticator"),
  signatureVerified: z.literal(true),
  keyId: z.string().min(8).max(128),
  /** Hex-encoded SHA-256 body digest verified by Chat 1. */
  requestDigest: z.string().regex(/^[a-f0-9]{64}$/i),
  /** Nonce whose uniqueness Chat 1 already enforced. */
  nonce: z.string().min(16).max(128),
  /** ISO-8601 time at which Chat 1 completed verification. */
  verifiedAt: TimestampSchema,
});
export type ServiceRequestVerification = z.infer<
  typeof ServiceRequestVerificationSchema
>;

/**
 * The authentication handoff context consumed by the internal usage-ingestion
 * mutation. Chat 1 produces it; Chat 3 re-validates the identity binding
 * against Convex state (active identity, matching connected system, tenant,
 * organization, environment, and scopes) and fails closed on any mismatch.
 */
export const AuthenticatedUsageContextSchema = z.object({
  contractVersion: ContractVersionSchema,
  verification: ServiceRequestVerificationSchema,
  organizationId: IdSchema,
  tenantId: IdSchema,
  connectedSystemId: IdSchema,
  environment: UsageEnvironmentSchema,
  /** Scopes granted to the verified credential. Must include `ai:usage:write`. */
  scopes: z.array(z.string().min(1).max(128)).min(1).max(64),
  correlationId: CorrelationIdSchema,
  idempotencyKey: IdempotencyKeySchema,
});
export type AuthenticatedUsageContext = z.infer<
  typeof AuthenticatedUsageContextSchema
>;

/** Execution outcomes accepted by usage ingestion. */
export const UsageOutcomeSchema = z.enum([
  "succeeded",
  "failed",
  "blocked",
  "cancelled",
]);
export type UsageOutcome = z.infer<typeof UsageOutcomeSchema>;

/**
 * Normalized usage payload. It carries token counts, provider/model keys, and
 * optional provider-reported usage. It deliberately has NO field for prompts,
 * responses, credentials, or arbitrary content: those must never cross this
 * boundary, and provider-reported usage values are redacted before storage.
 */
export const UsageIngestionPayloadSchema = z.object({
  contractVersion: ContractVersionSchema,
  reservationId: IdSchema,
  aiIdentityKey: IdSchema,
  agentVersion: z.string().min(1).max(64),
  workflowKey: IdSchema.optional(),
  providerKey: z.string().min(1).max(128),
  modelKey: z.string().min(1).max(128),
  inputTokens: z.number().int().nonnegative(),
  outputTokens: z.number().int().nonnegative(),
  cachedInputTokens: z.number().int().nonnegative().default(0),
  retryCount: z.number().int().nonnegative().default(0),
  toolCallCount: z.number().int().nonnegative().default(0),
  latencyMs: z.number().int().nonnegative().optional(),
  outcome: UsageOutcomeSchema,
  providerReportedUsage: z.record(z.string(), z.unknown()).optional(),
  reportedCostMicros: z.number().int().nonnegative().optional(),
  occurredAt: TimestampSchema,
});
export type UsageIngestionPayload = z.infer<typeof UsageIngestionPayloadSchema>;

/** Budget decision outcomes returned by the cost pipeline. */
export const BudgetDecisionSchema = z.enum([
  "allowed",
  "allowed_with_warning",
  "denied",
]);
export type BudgetDecision = z.infer<typeof BudgetDecisionSchema>;
