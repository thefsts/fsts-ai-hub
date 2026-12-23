/**
 * FSTS AI Hub — Model Gateway usage normalization.
 *
 * Produces a provider-neutral usage record that Chat 3 (cost/usage ingestion)
 * can persist. Both reported and estimated token counts are recorded so a
 * provider that omits usage never results in silent under-accounting.
 *
 * Raw provider usage objects are sanitized to numeric/boolean fields only, so
 * prompts, responses, credentials, and customer data can never leak through
 * `providerReportedUsage`.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  AiUsageRecordSchema,
  type AiUsageRecord,
  type ExecutionContext,
  type RoutingReason,
  type RoutingTier,
  type SystemOwnership,
} from "@fsts/contracts";
import type { ProviderMessage, ProviderTokenUsage } from "./contracts.js";

export type TokenSource = "reported" | "estimated" | "mixed" | "unavailable";

/** Provider-neutral usage output for a single gateway execution. */
export interface NormalizedUsage {
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  totalTokens: number;
  estimatedInputTokens: number;
  estimatedOutputTokens: number;
  reportedInputTokens?: number;
  reportedOutputTokens?: number;
  reportedCachedInputTokens?: number;
  tokenSource: TokenSource;
  providerReportedUsage?: Record<string, unknown>;
  latencyMs: number;
  retries: number;
  providerId?: string;
  modelId?: string;
  routingTier?: RoutingTier;
  routingReason?: RoutingReason;
  tenantId: string;
  connectedSystemId: string;
  environmentId: string;
  correlationId: string;
  occurredAt: string;
}

export interface NormalizeUsageInput {
  messages: ProviderMessage[];
  content: string;
  providerUsage?: ProviderTokenUsage | undefined;
  latencyMs: number;
  retries: number;
  context: ExecutionContext;
  occurredAt: string;
  providerId?: string;
  modelId?: string;
  routingTier?: RoutingTier;
  routingReason?: RoutingReason;
}

/** Simple deterministic token estimate (roughly four characters per token). */
export function estimateTokensFromText(text: string): number {
  if (!text) return 0;
  return Math.ceil(text.length / 4);
}

/** Estimate input tokens across a message list. */
export function estimateInputTokens(messages: ProviderMessage[]): number {
  return messages.reduce(
    (sum, message) => sum + estimateTokensFromText(message.content) + 4,
    0,
  );
}

function toNonNegativeInt(value: unknown): number | undefined {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return undefined;
  }
  return Math.floor(value);
}

function sanitizeUsageValue(value: unknown, depth = 0): unknown {
  if (depth > 4) return undefined;
  if (typeof value === "number") {
    return Number.isFinite(value) && value >= 0 ? value : undefined;
  }
  if (typeof value === "boolean") return value;
  if (Array.isArray(value)) {
    return value
      .map((item) => sanitizeUsageValue(item, depth + 1))
      .filter((item) => item !== undefined);
  }
  if (value && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, nested] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (!/^[A-Za-z0-9_.-]{1,64}$/.test(key)) continue;
      const sanitized = sanitizeUsageValue(nested, depth + 1);
      if (sanitized !== undefined) out[key] = sanitized;
    }
    // Drop objects that became empty after removing unsafe values.
    if (Object.keys(out).length === 0) return undefined;
    return out;
  }
  // Strings and all other types are dropped to prevent data leakage.
  return undefined;
}

/** Reduce a raw provider usage object to safe numeric/boolean fields only. */
export function sanitizeProviderUsage(
  raw: Record<string, unknown> | undefined,
): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  const sanitized = sanitizeUsageValue(raw, 0);
  if (!sanitized || typeof sanitized !== "object" || Array.isArray(sanitized)) {
    return undefined;
  }
  const entries = Object.entries(sanitized as Record<string, unknown>);
  if (entries.length === 0) return undefined;
  return Object.fromEntries(entries);
}

/** Normalize provider-reported and estimated usage into one record. */
export function normalizeUsage(input: NormalizeUsageInput): NormalizedUsage {
  const estimatedInputTokens = estimateInputTokens(input.messages);
  const estimatedOutputTokens = estimateTokensFromText(input.content);

  const reportedInputTokens = toNonNegativeInt(
    input.providerUsage?.inputTokens,
  );
  const reportedOutputTokens = toNonNegativeInt(
    input.providerUsage?.outputTokens,
  );
  const reportedCachedInputTokens = toNonNegativeInt(
    input.providerUsage?.cachedInputTokens,
  );

  const hasReportedInput = reportedInputTokens !== undefined;
  const hasReportedOutput = reportedOutputTokens !== undefined;

  const inputTokens = reportedInputTokens ?? estimatedInputTokens;
  const outputTokens = reportedOutputTokens ?? estimatedOutputTokens;
  const cachedInputTokens = reportedCachedInputTokens ?? 0;

  let tokenSource: TokenSource;
  if (hasReportedInput && hasReportedOutput) {
    tokenSource = "reported";
  } else if (hasReportedInput || hasReportedOutput) {
    tokenSource = "mixed";
  } else {
    tokenSource = "estimated";
  }

  const providerReportedUsage = sanitizeProviderUsage(input.providerUsage?.raw);

  return {
    inputTokens,
    outputTokens,
    cachedInputTokens,
    totalTokens: inputTokens + outputTokens,
    estimatedInputTokens,
    estimatedOutputTokens,
    ...(reportedInputTokens !== undefined ? { reportedInputTokens } : {}),
    ...(reportedOutputTokens !== undefined ? { reportedOutputTokens } : {}),
    ...(reportedCachedInputTokens !== undefined
      ? { reportedCachedInputTokens }
      : {}),
    tokenSource,
    ...(providerReportedUsage !== undefined ? { providerReportedUsage } : {}),
    latencyMs: Math.max(0, Math.round(input.latencyMs)),
    retries: Math.max(0, Math.round(input.retries)),
    ...(input.providerId !== undefined ? { providerId: input.providerId } : {}),
    ...(input.modelId !== undefined ? { modelId: input.modelId } : {}),
    ...(input.routingTier !== undefined
      ? { routingTier: input.routingTier }
      : {}),
    ...(input.routingReason !== undefined
      ? { routingReason: input.routingReason }
      : {}),
    tenantId: input.context.tenantId,
    connectedSystemId: input.context.connectedSystemId,
    environmentId: input.context.environmentId,
    correlationId: input.context.correlationId,
    occurredAt: input.occurredAt,
  };
}

/** Attribution fields required to build a persistable AiUsageRecord. */
export interface UsageAttribution {
  agentId: string;
  systemOwnership: SystemOwnership;
  customerId?: string;
  workflowId?: string;
  workflowVersionId?: string;
  promptId?: string;
  promptVersionId?: string;
}

export interface BuildUsageRecordInput {
  id: string;
  context: ExecutionContext;
  attribution: UsageAttribution;
  usage: NormalizedUsage;
  cacheHit?: boolean;
  embeddingTokens?: number;
  toolCalls?: number;
  retrievalOperations?: number;
  agentIterations?: number;
}

/**
 * Build a contract-valid `AiUsageRecord` for Chat 3 to persist. Fails closed
 * when the normalized usage lacks provider/model attribution.
 */
export function buildAiUsageRecord(
  input: BuildUsageRecordInput,
): AiUsageRecord {
  const { context, attribution, usage } = input;
  if (
    !usage.providerId ||
    !usage.modelId ||
    !usage.routingTier ||
    !usage.routingReason
  ) {
    throw new Error(
      "cannot build usage record without provider/model attribution",
    );
  }

  const record = {
    contractVersion: "v1" as const,
    id: input.id,
    organizationId: context.organizationId,
    tenantId: context.tenantId,
    ...(attribution.customerId ? { customerId: attribution.customerId } : {}),
    connectedSystemId: context.connectedSystemId,
    systemOwnership: attribution.systemOwnership,
    environmentId: context.environmentId,
    aiIdentityId: context.aiIdentityId,
    agentId: attribution.agentId,
    agentVersionId: context.agentVersionId,
    ...(attribution.workflowId ? { workflowId: attribution.workflowId } : {}),
    ...(attribution.workflowVersionId
      ? { workflowVersionId: attribution.workflowVersionId }
      : {}),
    ...(attribution.promptId ? { promptId: attribution.promptId } : {}),
    ...(attribution.promptVersionId
      ? { promptVersionId: attribution.promptVersionId }
      : {}),
    providerId: usage.providerId,
    modelId: usage.modelId,
    routingTier: usage.routingTier,
    routingReason: usage.routingReason,
    inputTokens: usage.inputTokens,
    outputTokens: usage.outputTokens,
    cachedInputTokens: usage.cachedInputTokens,
    cacheHit: input.cacheHit ?? false,
    embeddingTokens: input.embeddingTokens ?? 0,
    modalityUsage: { image: 0, audio: 0, video: 0, other: 0 },
    toolCalls: input.toolCalls ?? 0,
    retrievalOperations: input.retrievalOperations ?? 0,
    agentIterations: input.agentIterations ?? 0,
    retries: usage.retries,
    latencyMs: usage.latencyMs,
    ...(usage.providerReportedUsage
      ? { providerReportedUsage: usage.providerReportedUsage }
      : {}),
    correlationId: context.correlationId,
    occurredAt: usage.occurredAt,
  };

  return AiUsageRecordSchema.parse(record);
}
