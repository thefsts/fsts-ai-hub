/**
 * FSTS AI Hub — Model Gateway execution engine.
 *
 * Provider-neutral execution path. The gateway:
 *   - selects only approved, compliant, capable, healthy models via the
 *     mandatory routing priority order (security > compliance > classification
 *     > capability > quality > reliability > latency > cost),
 *   - invokes exactly one registered provider adapter,
 *   - applies explicit, allowlisted fallback with loop and attempt caps,
 *   - enforces timeouts, caller cancellation, and safe retries,
 *   - normalizes responses, usage, and errors without leaking sensitive data,
 *   - fails closed on missing policy, approval, classification, capability, or
 *     credential configuration.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { randomUUID } from "node:crypto";
import type {
  AiUsageRecord,
  AttemptDispatchAuthorization,
  AttemptIdentity,
  AttemptKind,
  DataRegion,
  ExecutionContext,
  RoutingReason,
  RoutingTier,
} from "@fsts/contracts";
import {
  routeRequest,
  type RoutingCandidate,
  type RoutingRequest,
  type RoutingResult,
} from "@fsts/cost-optimization";
import {
  enforceDataClassification,
  enforceEnvironmentIsolation,
  enforceSystemIsolation,
  enforceTenantIsolation,
} from "@fsts/security";
import type { ProviderAdapter, ProviderMessage } from "./contracts.js";
import { resolveCredential, type SecretResolver } from "./credentials.js";
import {
  buildAttemptIdentity,
  validateAttemptAuthorization,
  type AttemptDispatchGate,
  type AttemptGateFailureReason,
  type AttemptGateReservation,
} from "./dispatch-gate.js";
import {
  classifyProviderError,
  createNormalizedError,
  extractErrorCode,
  extractErrorName,
  extractProviderRequestId,
  extractRetryAfterMs,
  extractStatusCode,
  sanitizeProviderRequestId,
  type GatewayFailureCode,
  type NormalizedProviderError,
  type ProviderErrorCode,
} from "./errors.js";
import {
  isModelOperational,
  isProviderOperational,
  scopeAllows,
  type FallbackPolicyRegistration,
  type ModelRegistration,
  type ModelRegistry,
  type ProviderRegistration,
} from "./registry.js";
import {
  buildAiUsageRecord,
  estimateInputTokens,
  normalizeUsage,
  type NormalizedUsage,
  type UsageAttribution,
} from "./usage.js";

export interface ModelExecutionRequest {
  /** Verified execution context (tenant, system, environment, identity). */
  context: ExecutionContext;
  requiredCapability: string;
  requiredRegion: DataRegion;
  messages: ProviderMessage[];
  qualityFloor?: number;
  maxLatencyMs?: number;
  deterministicPossible?: boolean;
  cacheAvailable?: boolean;
  budgetRequiresCheaper?: boolean;
  /** Explicit fallback policy id. No fallback occurs without a policy. */
  fallbackPolicyId?: string;
  /** Per-attempt timeout in milliseconds. */
  timeoutMs?: number;
  /**
   * Untrusted upper-bound hint for retries per model. It can only reduce the
   * server-side trusted retry budget and can never enable retries on its own.
   */
  maxRetries?: number;
  /**
   * Untrusted upper-bound hint for total attempts. It can only reduce the
   * trusted attempt budget derived from the gateway and fallback policy.
   */
  maxAttempts?: number;
  maxOutputTokens?: number;
  temperature?: number;
  /** Caller cancellation signal. */
  signal?: AbortSignal;
  /**
   * Optional caller-supplied scope claims. If present they must match the
   * verified execution context or the request is blocked for isolation.
   */
  requestedScope?: {
    tenantId?: string;
    connectedSystemId?: string;
    environmentId?: string;
  };
  /** Attribution used to produce a persistable AiUsageRecord. */
  usageAttribution?: UsageAttribution;
  usageRecordId?: string;
}

export type ExecutionStatus =
  "succeeded" | "failed" | "blocked" | "cancelled" | "timeout";

/**
 * Result of a single provider attempt, used by cost reconciliation (Chat 3).
 * `timed_out_unknown` and `network_unknown` are ambiguous outcomes: the
 * provider may have processed the request even though no response arrived.
 */
export type AttemptResult =
  | "succeeded"
  | "confirmed_failed"
  | "cancelled"
  | "timed_out_unknown"
  | "network_unknown";

/**
 * A stable, non-secret record of one provider attempt. It carries no prompt or
 * response content, so Chat 3 can deduplicate and reconcile ambiguous attempts
 * without persisting sensitive data.
 */
export interface AttemptRecord {
  executionId: string;
  attemptId: string;
  correlationId: string;
  attempt: number;
  providerId: string;
  modelId: string;
  startedAt: string;
  completedAt: string;
  result: AttemptResult;
  errorCode?: GatewayFailureCode;
  retryable?: boolean;
  latencyMs: number;
  providerRequestId?: string;
}

export interface FallbackRejection {
  entry: string;
  reason: string;
}

export interface ModelExecutionResult {
  /** Stable, non-secret identifier for this execution. */
  executionId: string;
  ok: boolean;
  status: ExecutionStatus;
  executed: boolean;
  reason: string;
  providerId?: string;
  modelId?: string;
  routingTier?: RoutingTier;
  routingReason?: RoutingReason;
  content?: string;
  finishReason?: string;
  usage: NormalizedUsage;
  usageRecord?: AiUsageRecord;
  error?: NormalizedProviderError;
  routing: RoutingResult;
  attempts: AttemptRecord[];
  fallbackUsed: boolean;
  fallbackRejections: FallbackRejection[];
  /**
   * Present only when an attempt was refused by the per-attempt dispatch gate.
   * No provider call was made for the refused attempt.
   */
  dispatchDenial?: AttemptDispatchDenial;
  /**
   * Settlement outcome for the attempt that produced this result. `held`
   * means the attempt was dispatched but its outcome was ambiguous, so the
   * reservation was deliberately left open (budget hold retained).
   */
  settlement?: AttemptSettlementRecord;
}

/** Safe, non-secret description of how an attempt's usage was settled. */
export interface AttemptSettlementRecord {
  status: "settled" | "duplicate" | "held" | "failed";
  reason?: string;
  usageRecordId?: string;
}

/** Safe, non-secret description of a refused dispatch attempt. */
export interface AttemptDispatchDenial {
  reason: AttemptGateFailureReason;
  detail: string;
}

/**
 * Trusted, server-side retry authorization. Retries are disabled by default;
 * an untrusted execution payload can never enable them.
 */
export interface TrustedRetryPolicy {
  /** Explicit server-side authorization to retry retryable failures. */
  allowRetries?: boolean;
  /** Maximum retries per model when retries are allowed (0..2). Default 0. */
  maxRetriesPerModel?: number;
  /** Maximum total attempts when retries are allowed (1..5). Default 1. */
  maxTotalAttempts?: number;
}

export interface ModelGatewayOptions {
  registry: ModelRegistry;
  adapters: ProviderAdapter[];
  secretResolver: SecretResolver;
  /**
   * REQUIRED per-attempt dispatch gate (trusted authorization + budget
   * reservation + durable dispatch write). The gateway will not invoke any
   * provider without it: there is no second execution path.
   */
  dispatchGate: AttemptDispatchGate;
  defaultTimeoutMs?: number;
  maxTimeoutMs?: number;
  maxTotalAttempts?: number;
  /** Trusted server-side retry authorization. Defaults to no retries. */
  retryPolicy?: TrustedRetryPolicy;
  now?: () => Date;
}

const VALID_REGIONS: readonly DataRegion[] = [
  "us",
  "eu",
  "uk",
  "ca",
  "au",
  "global",
];

const DEFAULT_TIMEOUT_MS = 30_000;
const MAX_TIMEOUT_MS = 120_000;
const MAX_TOTAL_ATTEMPTS = 5;
const MAX_RETRIES_PER_MODEL = 2;

/** Documented server-side request bounds (enforced before any provider call). */
export const MAX_MESSAGE_COUNT = 64;
export const MAX_MESSAGE_CHARS = 32_000;
export const MAX_TOTAL_REQUEST_CHARS = 128_000;
export const MAX_TOTAL_REQUEST_BYTES = 256_000;
export const MAX_REQUEST_MAX_OUTPUT_TOKENS = 16_000;
export const DEFAULT_MAX_OUTPUT_TOKENS = 1_024;
export const MIN_TEMPERATURE = 0;
export const MAX_TEMPERATURE = 2;
export const MAX_CORRELATION_ID_LENGTH = 128;

/** Numeric routing tier used by the durable cost pipeline (1..5). */
const ROUTING_TIER_NUMBERS: Record<RoutingTier, number> = {
  tier_1_deterministic: 1,
  tier_2_small: 2,
  tier_3_standard: 3,
  tier_4_advanced: 4,
  tier_5_specialized: 5,
};

const textEncoder = new TextEncoder();

function createExecutionId(): string {
  return `exec_${randomUUID()}`;
}

function createAttemptId(): string {
  return `att_${randomUUID()}`;
}

function classifyAttemptResult(params: {
  cancelled: boolean;
  timedOut: boolean;
  code: ProviderErrorCode;
  httpStatus?: number;
}): AttemptResult {
  if (params.cancelled) return "cancelled";
  if (params.timedOut) return "timed_out_unknown";
  if (params.code === "timeout" && params.httpStatus === undefined) {
    return "timed_out_unknown";
  }
  if (params.code === "network_error") return "network_unknown";
  return "confirmed_failed";
}

function emptyRouting(): RoutingResult {
  return {
    selectedTier: "tier_3_standard",
    reason: "no_compliant_provider",
    blocked: true,
    candidates: [],
  };
}

function isCandidateEligible(candidate: RoutingCandidate): boolean {
  return (
    candidate.approved &&
    candidate.compliantForClassification &&
    candidate.residencySatisfied &&
    candidate.capabilityMatch &&
    candidate.meetsQualityFloor &&
    candidate.healthy &&
    candidate.meetsLatency &&
    !candidate.suspended
  );
}

function validateRequest(request: ModelExecutionRequest): string | undefined {
  const context = request.context;
  if (!context) return "missing execution context";
  const requiredContext: Array<[string, unknown]> = [
    ["tenantId", context.tenantId],
    ["organizationId", context.organizationId],
    ["environmentId", context.environmentId],
    ["connectedSystemId", context.connectedSystemId],
    ["aiIdentityId", context.aiIdentityId],
    ["agentVersionId", context.agentVersionId],
    ["correlationId", context.correlationId],
    ["dataClassification", context.dataClassification],
  ];
  for (const [name, value] of requiredContext) {
    if (typeof value !== "string" || value.length === 0) {
      return `missing execution context field '${name}'`;
    }
  }
  if (context.correlationId.length > MAX_CORRELATION_ID_LENGTH) {
    return "correlation id exceeds maximum length";
  }
  if (!request.requiredCapability) return "missing required capability";
  if (!VALID_REGIONS.includes(request.requiredRegion)) {
    return "invalid required region";
  }
  if (!Array.isArray(request.messages) || request.messages.length === 0) {
    return "missing request messages";
  }
  if (request.messages.length > MAX_MESSAGE_COUNT) {
    return "too many request messages";
  }
  let totalChars = 0;
  let totalBytes = 0;
  for (const message of request.messages) {
    if (
      message.role !== "system" &&
      message.role !== "user" &&
      message.role !== "assistant"
    ) {
      return "invalid message role";
    }
    if (typeof message.content !== "string") return "invalid message content";
    if (message.content.length > MAX_MESSAGE_CHARS) {
      return "message exceeds maximum size";
    }
    totalChars += message.content.length;
    totalBytes += textEncoder.encode(message.content).byteLength;
  }
  if (totalChars > MAX_TOTAL_REQUEST_CHARS) {
    return "request exceeds maximum total characters";
  }
  if (totalBytes > MAX_TOTAL_REQUEST_BYTES) {
    return "request exceeds maximum total bytes";
  }
  if (
    request.maxOutputTokens !== undefined &&
    (!Number.isInteger(request.maxOutputTokens) ||
      request.maxOutputTokens <= 0 ||
      request.maxOutputTokens > MAX_REQUEST_MAX_OUTPUT_TOKENS)
  ) {
    return "max output tokens is out of range";
  }
  if (
    request.temperature !== undefined &&
    (!Number.isFinite(request.temperature) ||
      request.temperature < MIN_TEMPERATURE ||
      request.temperature > MAX_TEMPERATURE)
  ) {
    return "temperature is out of range";
  }
  if (
    request.maxRetries !== undefined &&
    (!Number.isInteger(request.maxRetries) || request.maxRetries < 0)
  ) {
    return "max retries must be a non-negative integer";
  }
  if (
    request.maxAttempts !== undefined &&
    (!Number.isInteger(request.maxAttempts) || request.maxAttempts < 1)
  ) {
    return "max attempts must be a positive integer";
  }
  if (
    request.qualityFloor !== undefined &&
    (!Number.isFinite(request.qualityFloor) ||
      request.qualityFloor < 0 ||
      request.qualityFloor > 1)
  ) {
    return "quality floor must be between 0 and 1";
  }
  if (
    request.timeoutMs !== undefined &&
    (!Number.isFinite(request.timeoutMs) || request.timeoutMs <= 0)
  ) {
    return "timeout must be positive";
  }
  return undefined;
}

function checkRequestedScope(
  request: ModelExecutionRequest,
): string | undefined {
  const scope = request.requestedScope;
  if (!scope) return undefined;
  if (scope.tenantId !== undefined) {
    const decision = enforceTenantIsolation(
      { tenantId: scope.tenantId },
      { tenantId: request.context.tenantId },
    );
    if (!decision.allowed) return decision.reason;
  }
  if (scope.connectedSystemId !== undefined) {
    const decision = enforceSystemIsolation(
      { connectedSystemId: scope.connectedSystemId },
      { connectedSystemId: request.context.connectedSystemId },
    );
    if (!decision.allowed) return decision.reason;
  }
  if (scope.environmentId !== undefined) {
    const decision = enforceEnvironmentIsolation(
      { environmentId: scope.environmentId },
      { environmentId: request.context.environmentId },
    );
    if (!decision.allowed) return decision.reason;
  }
  return undefined;
}

export class ModelGateway {
  private readonly registry: ModelRegistry;
  private readonly adapters: ProviderAdapter[];
  private readonly secretResolver: SecretResolver;
  private readonly defaultTimeoutMs: number;
  private readonly maxTimeoutMs: number;
  private readonly maxTotalAttempts: number;
  private readonly retryPolicy: TrustedRetryPolicy;
  private readonly dispatchGate: AttemptDispatchGate;
  private readonly now: () => Date;

  constructor(options: ModelGatewayOptions) {
    this.registry = options.registry;
    this.adapters = [...options.adapters];
    this.secretResolver = options.secretResolver;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxTimeoutMs = options.maxTimeoutMs ?? MAX_TIMEOUT_MS;
    this.maxTotalAttempts = options.maxTotalAttempts ?? MAX_TOTAL_ATTEMPTS;
    this.retryPolicy = options.retryPolicy ?? {};
    this.dispatchGate = options.dispatchGate;
    this.now = options.now ?? (() => new Date());
  }

  async execute(request: ModelExecutionRequest): Promise<ModelExecutionResult> {
    const executionId = createExecutionId();
    const startedAt = this.now().getTime();

    const validationError = validateRequest(request);
    if (validationError) {
      return this.blockedResult(
        request,
        executionId,
        startedAt,
        "invalid_request",
        validationError,
      );
    }

    const isolationError = checkRequestedScope(request);
    if (isolationError) {
      return this.blockedResult(
        request,
        executionId,
        startedAt,
        "isolation_violation",
        isolationError,
      );
    }

    let policy: FallbackPolicyRegistration | undefined;
    if (request.fallbackPolicyId) {
      policy = this.registry.getFallbackPolicy(request.fallbackPolicyId);
      if (!policy) {
        return this.blockedResult(
          request,
          executionId,
          startedAt,
          "missing_configuration",
          "requested fallback policy is not registered",
        );
      }
    }

    const routingRequest: RoutingRequest = {
      requiredCapability: request.requiredCapability,
      dataClassification: request.context.dataClassification,
      requiredRegion: request.requiredRegion,
      ...(request.maxLatencyMs !== undefined
        ? { maxLatencyMs: request.maxLatencyMs }
        : {}),
      deterministicPossible: request.deterministicPossible ?? false,
      cacheAvailable: request.cacheAvailable ?? false,
      budgetRequiresCheaper: request.budgetRequiresCheaper ?? false,
    };

    const routing = routeRequest(routingRequest, this.buildCandidates(request));

    if (routing.blocked) {
      return this.blockedResult(
        request,
        executionId,
        startedAt,
        "no_approved_model",
        "no approved, compliant, capable model is available",
        routing,
      );
    }

    if (!routing.selectedProviderId || !routing.selectedModelId) {
      // Deterministic or cache path — no model call is required.
      const occurredAt = this.now().toISOString();
      const usage = normalizeUsage({
        messages: [],
        content: "",
        latencyMs: this.now().getTime() - startedAt,
        retries: 0,
        context: request.context,
        occurredAt,
        routingTier: routing.selectedTier,
        routingReason: routing.reason,
      });
      return {
        executionId,
        ok: true,
        status: "succeeded",
        executed: false,
        reason: routing.reason,
        routingTier: routing.selectedTier,
        routingReason: routing.reason,
        usage,
        routing,
        attempts: [],
        fallbackUsed: false,
        fallbackRejections: [],
      };
    }

    const primaryModel = this.registry.getModel(
      routing.selectedProviderId,
      routing.selectedModelId,
    );
    const primaryProvider = this.registry.getProvider(
      routing.selectedProviderId,
    );
    if (!primaryModel || !primaryProvider) {
      return this.blockedResult(
        request,
        executionId,
        startedAt,
        "missing_configuration",
        "selected model is not registered",
        routing,
      );
    }

    const fallbackPlan = this.buildFallbackPlan(
      primaryModel,
      primaryProvider,
      policy,
      request,
    );

    const candidates: Array<{
      model: ModelRegistration;
      provider: ProviderRegistration;
    }> = [{ model: primaryModel, provider: primaryProvider }];
    for (const fallback of fallbackPlan.models) candidates.push(fallback);

    // Retries are disabled unless trusted server-side configuration explicitly
    // authorizes them. Untrusted request hints can only reduce the budget.
    const retriesAuthorized = this.retryPolicy.allowRetries === true;
    const trustedMaxRetries = retriesAuthorized
      ? Math.min(
          Math.max(0, Math.floor(this.retryPolicy.maxRetriesPerModel ?? 0)),
          MAX_RETRIES_PER_MODEL,
        )
      : 0;
    const maxRetries =
      request.maxRetries === undefined
        ? trustedMaxRetries
        : Math.max(0, Math.min(request.maxRetries, trustedMaxRetries));
    let maxAttempts = 1 + maxRetries;
    if (policy) maxAttempts = policy.maxAttempts;
    if (this.retryPolicy.maxTotalAttempts !== undefined) {
      maxAttempts = Math.min(
        maxAttempts,
        Math.max(1, Math.floor(this.retryPolicy.maxTotalAttempts)),
      );
    }
    if (request.maxAttempts !== undefined) {
      maxAttempts = Math.min(maxAttempts, request.maxAttempts);
    }
    maxAttempts = Math.min(Math.max(1, maxAttempts), this.maxTotalAttempts);
    const timeoutMs = Math.min(
      Math.max(1, request.timeoutMs ?? this.defaultTimeoutMs),
      this.maxTimeoutMs,
    );

    const attempts: AttemptRecord[] = [];
    /** Settlement outcome of the most recent dispatched attempt. */
    let lastSettlement: AttemptSettlementRecord | undefined;
    const attemptedKeys = new Set<string>();
    let totalAttempts = 0;
    let retries = 0;
    let fallbackUsed = false;
    let lastError: NormalizedProviderError | undefined;
    let lastProviderId: string | undefined;
    let lastModelId: string | undefined;
    let lastTier: RoutingTier | undefined;
    let lastReason: RoutingReason | undefined;

    for (let index = 0; index < candidates.length; index++) {
      const { model, provider } = candidates[index]!;
      const key = `${provider.providerId}:${model.modelId}`;
      if (attemptedKeys.has(key)) continue;
      attemptedKeys.add(key);
      if (index > 0) fallbackUsed = true;

      let credential: string;
      try {
        credential = await resolveCredential(
          provider.credentialRef,
          this.secretResolver,
        );
      } catch {
        // Missing credential is terminal configuration failure (fail closed).
        lastError = createNormalizedError("missing_configuration", {
          providerId: provider.providerId,
          modelId: model.modelId,
        });
        lastProviderId = provider.providerId;
        lastModelId = model.modelId;
        lastTier = model.tier;
        lastReason = fallbackUsed ? "fallback_provider" : routing.reason;
        break;
      }

      const adapter = this.adapters.find((candidate) =>
        candidate.supports(provider),
      );
      if (!adapter) {
        lastError = createNormalizedError("configuration_error", {
          providerId: provider.providerId,
          modelId: model.modelId,
        });
        lastProviderId = provider.providerId;
        lastModelId = model.modelId;
        lastTier = model.tier;
        lastReason = fallbackUsed ? "fallback_provider" : routing.reason;
        break;
      }

      let modelAttempts = 0;
      let moveToNextCandidate = false;
      // Apply the server-side default and never exceed the registered model
      // ceiling, regardless of what the request asked for.
      const modelCeiling =
        model.maxOutputTokens ?? MAX_REQUEST_MAX_OUTPUT_TOKENS;
      const requestedOutputTokens =
        request.maxOutputTokens ?? DEFAULT_MAX_OUTPUT_TOKENS;
      const effectiveMaxOutputTokens = Math.max(
        1,
        Math.min(requestedOutputTokens, modelCeiling),
      );

      while (!moveToNextCandidate) {
        if (request.signal?.aborted) {
          lastError = createNormalizedError("cancelled", {
            providerId: provider.providerId,
            modelId: model.modelId,
          });
          lastProviderId = provider.providerId;
          lastModelId = model.modelId;
          lastTier = model.tier;
          lastReason = fallbackUsed ? "fallback_provider" : routing.reason;
          return this.failureResult({
            request,
            executionId,
            startedAt,
            status: "cancelled",
            routing,
            attempts,
            fallbackUsed,
            fallbackRejections: fallbackPlan.rejections,
            retries,
            error: lastError,
            providerId: lastProviderId,
            modelId: lastModelId,
            routingTier: lastTier,
            routingReason: lastReason,
          });
        }

        if (totalAttempts >= maxAttempts) {
          lastError =
            lastError ??
            createNormalizedError("max_attempts_exceeded", {
              providerId: provider.providerId,
              modelId: model.modelId,
            });
          moveToNextCandidate = true;
          break;
        }

        // Per-attempt identity: 0 is the initial call; every later attempt is
        // a retry on the same model or a fallback to another model.
        const attemptIndex = totalAttempts;
        const attemptKind: AttemptKind =
          attemptIndex === 0
            ? "initial"
            : modelAttempts === 0
              ? "fallback"
              : "retry";
        totalAttempts++;
        modelAttempts++;
        const attemptStart = this.now().getTime();

        // Per-attempt dispatch gate. Trusted authorization, a reservation for
        // THIS attempt, and a successful durable dispatch write must all be in
        // place BEFORE the provider is invoked. Any failure stops the
        // execution with zero additional provider calls: a denied attempt is
        // never retried and never falls back.
        const gateOutcome = await this.authorizeAttempt({
          executionId,
          attemptIndex,
          attemptKind,
          provider,
          model,
          request,
          outputTokens: effectiveMaxOutputTokens,
        });
        if (gateOutcome.denied) {
          lastError = createNormalizedError(gateOutcome.errorCode, {
            providerId: provider.providerId,
            modelId: model.modelId,
          });
          return this.failureResult({
            request,
            executionId,
            startedAt,
            status: "blocked",
            routing,
            attempts,
            fallbackUsed,
            fallbackRejections: fallbackPlan.rejections,
            retries,
            error: lastError,
            providerId: provider.providerId,
            modelId: model.modelId,
            routingTier: model.tier,
            routingReason: fallbackUsed ? "fallback_provider" : routing.reason,
            dispatchDenial: gateOutcome.denial,
          });
        }
        const attemptIdentity = gateOutcome.identity;
        const attemptAuthorization = gateOutcome.authorization;

        const attemptSignal = this.createAttemptSignal(
          request.signal,
          timeoutMs,
        );

        try {
          const response = await adapter.complete(
            {
              providerId: provider.providerId,
              modelId: model.modelId,
              messages: request.messages,
              maxOutputTokens: effectiveMaxOutputTokens,
              ...(request.temperature !== undefined
                ? { temperature: request.temperature }
                : {}),
              correlationId: request.context.correlationId,
              signal: attemptSignal.signal,
            },
            { credential, baseUrl: provider.baseUrl },
          );
          attemptSignal.cleanup();

          const completedAtMs = this.now().getTime();
          const providerRequestId = sanitizeProviderRequestId(
            response.providerRequestId,
          );
          attempts.push(
            this.buildAttemptRecord({
              executionId,
              correlationId: request.context.correlationId,
              attempt: attempts.length + 1,
              providerId: provider.providerId,
              modelId: model.modelId,
              startedAtMs: attemptStart,
              completedAtMs,
              result: "succeeded",
              ...(providerRequestId !== undefined ? { providerRequestId } : {}),
            }),
          );

          const routingReason: RoutingReason = fallbackUsed
            ? "fallback_provider"
            : routing.reason;
          const occurredAt = this.now().toISOString();
          const usage = normalizeUsage({
            messages: request.messages,
            content: response.content,
            providerUsage: response.usage,
            latencyMs: this.now().getTime() - startedAt,
            retries,
            context: request.context,
            occurredAt,
            providerId: provider.providerId,
            modelId: model.modelId,
            routingTier: model.tier,
            routingReason,
          });
          const usageRecord = this.maybeBuildUsageRecord(request, usage);

          // Settle exactly once against the reservation that authorized this
          // attempt. A definitive success is always settled.
          const settlement = await this.settleAttempt({
            identity: attemptIdentity,
            authorization: attemptAuthorization,
            providerId: provider.providerId,
            modelId: model.modelId,
            request,
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
            retryCount: retries,
            toolCallCount: 0,
            latencyMs: this.now().getTime() - attemptStart,
            outcome: "succeeded",
            occurredAtMs: this.now().getTime(),
          });

          return {
            ok: true,
            status: "succeeded",
            executed: true,
            executionId,
            reason: routingReason,
            providerId: provider.providerId,
            modelId: model.modelId,
            routingTier: model.tier,
            routingReason,
            content: response.content,
            ...(response.finishReason !== undefined
              ? { finishReason: response.finishReason }
              : {}),
            usage,
            ...(usageRecord ? { usageRecord } : {}),
            routing,
            attempts,
            fallbackUsed,
            fallbackRejections: fallbackPlan.rejections,
            settlement,
          };
        } catch (error) {
          attemptSignal.cleanup();
          const completedAtMs = this.now().getTime();
          const cancelled = request.signal?.aborted === true;
          const timedOut = !cancelled && attemptSignal.timedOut();
          const classification = timedOut
            ? { code: "timeout" as ProviderErrorCode, retryable: true }
            : cancelled
              ? { code: "cancelled" as ProviderErrorCode, retryable: false }
              : classifyProviderError({
                  statusCode: extractStatusCode(error),
                  errorName: extractErrorName(error),
                  errorCode: extractErrorCode(error),
                  retryAfterMs: extractRetryAfterMs(error),
                });

          const normalized = createNormalizedError(classification.code, {
            providerId: provider.providerId,
            modelId: model.modelId,
            retryable: classification.retryable,
            ...(classification.httpStatus !== undefined
              ? { httpStatus: classification.httpStatus }
              : {}),
            ...(classification.retryAfterMs !== undefined
              ? { retryAfterMs: classification.retryAfterMs }
              : {}),
          });
          lastError = normalized;
          lastProviderId = provider.providerId;
          lastModelId = model.modelId;
          lastTier = model.tier;
          lastReason = fallbackUsed ? "fallback_provider" : routing.reason;

          const providerRequestId = sanitizeProviderRequestId(
            extractProviderRequestId(error),
          );
          attempts.push(
            this.buildAttemptRecord({
              executionId,
              correlationId: request.context.correlationId,
              attempt: attempts.length + 1,
              providerId: provider.providerId,
              modelId: model.modelId,
              startedAtMs: attemptStart,
              completedAtMs,
              result: classifyAttemptResult({
                cancelled,
                timedOut,
                code: classification.code,
                ...(classification.httpStatus !== undefined
                  ? { httpStatus: classification.httpStatus }
                  : {}),
              }),
              errorCode: classification.code,
              retryable: classification.retryable,
              ...(providerRequestId !== undefined ? { providerRequestId } : {}),
            }),
          );

          // Settlement. Only a definitively-known failure is settled. A
          // timeout, a cancellation, or a provider failure with no definitive
          // answer (no HTTP status, or a 5xx) is AMBIGUOUS: the provider may
          // have processed the request, so the reservation is left
          // dispatched-but-unsettled and the budget hold survives.
          const ambiguousFailure =
            cancelled ||
            timedOut ||
            classification.httpStatus === undefined ||
            classification.httpStatus >= 500;
          lastSettlement = ambiguousFailure
            ? {
                status: "held",
                reason: timedOut
                  ? "timeout_ambiguous"
                  : cancelled
                    ? "cancelled_ambiguous"
                    : "provider_outcome_ambiguous",
              }
            : await this.settleAttempt({
                identity: attemptIdentity,
                authorization: attemptAuthorization,
                providerId: provider.providerId,
                modelId: model.modelId,
                request,
                inputTokens: estimateInputTokens(request.messages),
                outputTokens: 0,
                retryCount: retries,
                toolCallCount: 0,
                latencyMs: completedAtMs - attemptStart,
                outcome: "failed",
                occurredAtMs: completedAtMs,
              });

          if (cancelled) {
            return this.failureResult({
              request,
              executionId,
              startedAt,
              status: "cancelled",
              routing,
              attempts,
              fallbackUsed,
              fallbackRejections: fallbackPlan.rejections,
              retries,
              error: normalized,
              providerId: lastProviderId,
              modelId: lastModelId,
              routingTier: lastTier,
              routingReason: lastReason,
              settlement: lastSettlement,
            });
          }

          const canRetry =
            classification.retryable &&
            modelAttempts <= maxRetries &&
            totalAttempts < maxAttempts;
          if (canRetry) {
            retries++;
            continue;
          }

          // Request-level and configuration failures are terminal and never
          // fall back. Provider-level failures may fall back when a policy
          // explicitly allowlists another model.
          if (
            classification.code === "invalid_request" ||
            classification.code === "content_filtered" ||
            classification.code === "configuration_error"
          ) {
            return this.failureResult({
              request,
              executionId,
              startedAt,
              status: "failed",
              routing,
              attempts,
              fallbackUsed,
              fallbackRejections: fallbackPlan.rejections,
              retries,
              error: normalized,
              providerId: provider.providerId,
              modelId: model.modelId,
              routingTier: model.tier,
              routingReason: lastReason,
              settlement: lastSettlement,
            });
          }
          moveToNextCandidate = true;
          break;
        }
      }
    }

    const finalError =
      lastError ??
      createNormalizedError("max_attempts_exceeded", {
        ...(lastProviderId !== undefined ? { providerId: lastProviderId } : {}),
        ...(lastModelId !== undefined ? { modelId: lastModelId } : {}),
      });
    const status: ExecutionStatus =
      finalError.code === "timeout"
        ? "timeout"
        : finalError.code === "cancelled"
          ? "cancelled"
          : "failed";

    return this.failureResult({
      request,
      executionId,
      startedAt,
      status,
      routing,
      attempts,
      fallbackUsed,
      fallbackRejections: fallbackPlan.rejections,
      retries,
      error: finalError,
      ...(lastProviderId !== undefined ? { providerId: lastProviderId } : {}),
      ...(lastModelId !== undefined ? { modelId: lastModelId } : {}),
      ...(lastTier !== undefined ? { routingTier: lastTier } : {}),
      routingReason: lastReason ?? routing.reason,
      ...(lastSettlement !== undefined ? { settlement: lastSettlement } : {}),
    });
  }

  private buildCandidates(request: ModelExecutionRequest): RoutingCandidate[] {
    const candidates: RoutingCandidate[] = [];
    for (const model of this.registry.listModels()) {
      const provider = this.registry.getProvider(model.providerId);
      if (!provider) continue;
      candidates.push(this.evaluateCandidate(model, provider, request));
    }
    return candidates;
  }

  private evaluateCandidate(
    model: ModelRegistration,
    provider: ProviderRegistration,
    request: ModelExecutionRequest,
  ): RoutingCandidate {
    const context = request.context;
    const scopeOk =
      scopeAllows(provider.scope, context) && scopeAllows(model.scope, context);
    const providerApproved = isProviderOperational(provider);
    const modelApproved = isModelOperational(model);
    const suspended =
      model.suspended ||
      model.status === "suspended" ||
      provider.status === "suspended";
    const classificationOk =
      model.approvedClassifications.includes(context.dataClassification) &&
      enforceDataClassification(
        context.dataClassification,
        provider.maxDataClassification,
      ).allowed;
    const residencyOk =
      model.approvedRegions.includes(request.requiredRegion) &&
      provider.approvedRegions.includes(request.requiredRegion);
    const capabilityOk = model.capabilities.includes(
      request.requiredCapability,
    );
    const qualityOk =
      request.qualityFloor === undefined ||
      model.qualityScore >= request.qualityFloor;
    const healthy = model.healthy && provider.healthStatus === "healthy";
    const latencyOk =
      request.maxLatencyMs === undefined ||
      model.estimatedLatencyMs <= request.maxLatencyMs;

    return {
      providerId: provider.providerId,
      modelId: model.modelId,
      tier: model.tier,
      approved: scopeOk && providerApproved && modelApproved,
      compliantForClassification: classificationOk,
      residencySatisfied: residencyOk,
      capabilityMatch: capabilityOk,
      meetsQualityFloor: qualityOk,
      healthy,
      meetsLatency: latencyOk,
      estimatedCost: model.estimatedCost,
      suspended,
    };
  }

  private resolveFallbackEntry(
    entry: string,
  ): { model: ModelRegistration; provider: ProviderRegistration } | undefined {
    const separator = entry.indexOf(":");
    if (separator > 0) {
      const providerId = entry.slice(0, separator);
      const modelId = entry.slice(separator + 1);
      const model = this.registry.getModel(providerId, modelId);
      const provider = this.registry.getProvider(providerId);
      if (!model || !provider) return undefined;
      return { model, provider };
    }
    const matches = this.registry.findModelsByModelId(entry);
    if (matches.length !== 1) return undefined;
    const model = matches[0]!;
    const provider = this.registry.getProvider(model.providerId);
    if (!provider) return undefined;
    return { model, provider };
  }

  private buildFallbackPlan(
    primaryModel: ModelRegistration,
    primaryProvider: ProviderRegistration,
    policy: FallbackPolicyRegistration | undefined,
    request: ModelExecutionRequest,
  ): {
    models: Array<{
      model: ModelRegistration;
      provider: ProviderRegistration;
    }>;
    rejections: FallbackRejection[];
  } {
    if (!policy) return { models: [], rejections: [] };
    const models: Array<{
      model: ModelRegistration;
      provider: ProviderRegistration;
    }> = [];
    const rejections: FallbackRejection[] = [];

    for (const entry of policy.fallbackOrder) {
      const resolved = this.resolveFallbackEntry(entry);
      if (!resolved) {
        rejections.push({
          entry,
          reason: "fallback entry is not an approved, registered model",
        });
        continue;
      }
      const { model, provider } = resolved;
      if (
        model.providerId === primaryModel.providerId &&
        model.modelId === primaryModel.modelId
      ) {
        rejections.push({
          entry,
          reason: "fallback entry loops back to the primary model",
        });
        continue;
      }
      if (
        !policy.allowCrossProvider &&
        provider.providerId !== primaryProvider.providerId
      ) {
        rejections.push({
          entry,
          reason: "cross-provider fallback is not allowed",
        });
        continue;
      }
      if (
        !policy.allowCrossRegion &&
        model.dataRegion !== primaryModel.dataRegion
      ) {
        rejections.push({
          entry,
          reason: "cross-region fallback is not allowed",
        });
        continue;
      }
      const candidate = this.evaluateCandidate(model, provider, request);
      if (!isCandidateEligible(candidate)) {
        rejections.push({
          entry,
          reason: "fallback model is not eligible",
        });
        continue;
      }
      models.push({ model, provider });
    }

    return { models, rejections };
  }

  private createAttemptSignal(
    external: AbortSignal | undefined,
    timeoutMs: number,
  ): {
    signal: AbortSignal;
    cleanup: () => void;
    timedOut: () => boolean;
  } {
    const controller = new AbortController();
    let didTimeout = false;
    const onExternalAbort = (): void => {
      controller.abort();
    };
    if (external) {
      if (external.aborted) controller.abort();
      else external.addEventListener("abort", onExternalAbort, { once: true });
    }
    const timer = setTimeout(() => {
      didTimeout = true;
      controller.abort();
    }, timeoutMs);
    const maybeUnref = timer as unknown as { unref?: () => void };
    if (typeof maybeUnref.unref === "function") maybeUnref.unref();

    return {
      signal: controller.signal,
      cleanup: () => {
        clearTimeout(timer);
        if (external) external.removeEventListener("abort", onExternalAbort);
      },
      timedOut: () => didTimeout,
    };
  }

  /**
   * Enforce the per-attempt dispatch gate for exactly one attempt.
   *
   * Returns `{ denied: false, identity, authorization }` only when the attempt
   * is authorized, reserved, and durably marked as dispatched. Otherwise
   * returns the denial that must stop the execution before any provider call.
   */
  private async authorizeAttempt(params: {
    executionId: string;
    attemptIndex: number;
    attemptKind: AttemptKind;
    provider: ProviderRegistration;
    model: ModelRegistration;
    request: ModelExecutionRequest;
    outputTokens: number;
  }): Promise<
    | {
        denied: true;
        errorCode: "dispatch_not_authorized" | "dispatch_not_recorded";
        denial: AttemptDispatchDenial;
      }
    | {
        denied: false;
        identity: AttemptIdentity;
        authorization: AttemptDispatchAuthorization;
      }
  > {
    const identity = buildAttemptIdentity({
      executionId: params.executionId,
      attemptIndex: params.attemptIndex,
      attemptKind: params.attemptKind,
    });
    const deny = (
      errorCode: "dispatch_not_authorized" | "dispatch_not_recorded",
      reason: AttemptGateFailureReason,
      detail: string,
    ) => ({ denied: true as const, errorCode, denial: { reason, detail } });

    const gate = this.dispatchGate as AttemptDispatchGate | undefined;
    if (!gate) {
      return deny(
        "dispatch_not_authorized",
        "gate_missing",
        "no dispatch gate is configured; provider dispatch is disabled",
      );
    }

    let reservation: AttemptGateReservation;
    try {
      reservation = await gate.reserveAttempt({
        identity,
        providerId: params.provider.providerId,
        modelId: params.model.modelId,
        aiIdentityKey: params.request.context.aiIdentityId,
        agentVersion: params.request.context.agentVersionId,
        routingTier: ROUTING_TIER_NUMBERS[params.model.tier],
        inputTokens: estimateInputTokens(params.request.messages),
        outputTokens: params.outputTokens,
        correlationId: params.request.context.correlationId,
      });
    } catch {
      return deny(
        "dispatch_not_authorized",
        "gate_error",
        "dispatch gate failed while reserving the attempt",
      );
    }
    if (!reservation || reservation.authorized !== true) {
      return deny(
        "dispatch_not_authorized",
        "reservation_denied",
        "budget reservation was not granted for this attempt",
      );
    }

    // Never trust a bare boolean: re-validate the authorization against the
    // handoff contract and bind it to THIS attempt.
    const validation = validateAttemptAuthorization({
      identity,
      authorization: reservation.authorization,
    });
    if (!validation.ok) {
      return deny(
        "dispatch_not_authorized",
        validation.reason,
        validation.detail,
      );
    }

    let dispatch: { ok: boolean; reason?: string };
    try {
      dispatch = await gate.markDispatched({
        identity,
        authorization: validation.authorization,
      });
    } catch {
      return deny(
        "dispatch_not_recorded",
        "gate_error",
        "dispatch gate failed while recording the durable dispatch",
      );
    }
    if (!dispatch || dispatch.ok !== true) {
      return deny(
        "dispatch_not_recorded",
        "dispatch_not_recorded",
        "durable dispatch record was not written for this attempt",
      );
    }

    return {
      denied: false,
      identity,
      authorization: validation.authorization,
    };
  }

  /**
   * Settle the usage of one dispatched attempt against its reservation.
   *
   * Called at most once per attempt and only for outcomes that are
   * definitively known. A settlement failure never re-invokes the provider and
   * never re-reserves: the reservation simply stays dispatched-but-unsettled,
   * which keeps the budget hold in place until the expiry sweep marks it.
   */
  private async settleAttempt(params: {
    identity: AttemptIdentity;
    authorization: AttemptDispatchAuthorization;
    providerId: string;
    modelId: string;
    request: ModelExecutionRequest;
    inputTokens: number;
    outputTokens: number;
    retryCount: number;
    toolCallCount: number;
    latencyMs: number;
    outcome: "succeeded" | "failed";
    occurredAtMs: number;
  }): Promise<AttemptSettlementRecord> {
    const gate = this.dispatchGate as AttemptDispatchGate | undefined;
    if (!gate || typeof gate.settleAttempt !== "function") {
      return { status: "failed", reason: "gate_missing" };
    }
    try {
      const result = await gate.settleAttempt({
        identity: params.identity,
        authorization: params.authorization,
        providerId: params.providerId,
        modelId: params.modelId,
        aiIdentityKey: params.request.context.aiIdentityId,
        agentVersion: params.request.context.agentVersionId,
        inputTokens: params.inputTokens,
        outputTokens: params.outputTokens,
        retryCount: params.retryCount,
        toolCallCount: params.toolCallCount,
        latencyMs: params.latencyMs,
        outcome: params.outcome,
        occurredAt: params.occurredAtMs,
      });
      if (result.settled) {
        return {
          status: result.status === "duplicate" ? "duplicate" : "settled",
          ...(result.usageRecordId !== undefined
            ? { usageRecordId: result.usageRecordId }
            : {}),
        };
      }
      return { status: "failed", reason: result.reason };
    } catch {
      return { status: "failed", reason: "settlement_error" };
    }
  }

  private maybeBuildUsageRecord(
    request: ModelExecutionRequest,
    usage: NormalizedUsage,
  ): AiUsageRecord | undefined {
    if (!request.usageAttribution || !request.usageRecordId) return undefined;
    try {
      return buildAiUsageRecord({
        id: request.usageRecordId,
        context: request.context,
        attribution: request.usageAttribution,
        usage,
      });
    } catch {
      return undefined;
    }
  }

  private buildAttemptRecord(params: {
    executionId: string;
    correlationId: string;
    attempt: number;
    providerId: string;
    modelId: string;
    startedAtMs: number;
    completedAtMs: number;
    result: AttemptResult;
    errorCode?: GatewayFailureCode;
    retryable?: boolean;
    providerRequestId?: string;
  }): AttemptRecord {
    return {
      executionId: params.executionId,
      attemptId: createAttemptId(),
      correlationId: params.correlationId,
      attempt: params.attempt,
      providerId: params.providerId,
      modelId: params.modelId,
      startedAt: new Date(params.startedAtMs).toISOString(),
      completedAt: new Date(params.completedAtMs).toISOString(),
      result: params.result,
      ...(params.errorCode !== undefined
        ? { errorCode: params.errorCode }
        : {}),
      ...(params.retryable !== undefined
        ? { retryable: params.retryable }
        : {}),
      latencyMs: Math.max(0, params.completedAtMs - params.startedAtMs),
      ...(params.providerRequestId !== undefined
        ? { providerRequestId: params.providerRequestId }
        : {}),
    };
  }

  private blockedResult(
    request: ModelExecutionRequest,
    executionId: string,
    startedAt: number,
    code: GatewayFailureCode,
    reason: string,
    routing: RoutingResult = emptyRouting(),
  ): ModelExecutionResult {
    const occurredAt = this.now().toISOString();
    const usage = normalizeUsage({
      messages: [],
      content: "",
      latencyMs: this.now().getTime() - startedAt,
      retries: 0,
      context: request.context,
      occurredAt,
      routingTier: routing.selectedTier,
      routingReason: routing.reason,
    });
    return {
      ok: false,
      status: "blocked",
      executed: false,
      executionId,
      reason,
      usage,
      error: createNormalizedError(code),
      routing,
      attempts: [],
      fallbackUsed: false,
      fallbackRejections: [],
    };
  }

  private failureResult(params: {
    request: ModelExecutionRequest;
    executionId: string;
    startedAt: number;
    status: ExecutionStatus;
    routing: RoutingResult;
    attempts: AttemptRecord[];
    fallbackUsed: boolean;
    fallbackRejections: FallbackRejection[];
    retries: number;
    error: NormalizedProviderError;
    providerId?: string;
    modelId?: string;
    routingTier?: RoutingTier;
    routingReason: RoutingReason;
    dispatchDenial?: AttemptDispatchDenial;
    settlement?: AttemptSettlementRecord;
  }): ModelExecutionResult {
    const occurredAt = this.now().toISOString();
    const usage = normalizeUsage({
      messages: params.request.messages,
      content: "",
      latencyMs: this.now().getTime() - params.startedAt,
      retries: params.retries,
      context: params.request.context,
      occurredAt,
      ...(params.providerId !== undefined
        ? { providerId: params.providerId }
        : {}),
      ...(params.modelId !== undefined ? { modelId: params.modelId } : {}),
      ...(params.routingTier !== undefined
        ? { routingTier: params.routingTier }
        : {}),
      routingReason: params.routingReason,
    });
    const usageRecord = this.maybeBuildUsageRecord(params.request, usage);
    return {
      ok: false,
      status: params.status,
      executed: params.attempts.length > 0,
      executionId: params.executionId,
      reason: params.error.message,
      ...(params.providerId !== undefined
        ? { providerId: params.providerId }
        : {}),
      ...(params.modelId !== undefined ? { modelId: params.modelId } : {}),
      ...(params.routingTier !== undefined
        ? { routingTier: params.routingTier }
        : {}),
      routingReason: params.routingReason,
      usage,
      ...(usageRecord ? { usageRecord } : {}),
      error: params.error,
      routing: params.routing,
      attempts: params.attempts,
      fallbackUsed: params.fallbackUsed,
      fallbackRejections: params.fallbackRejections,
      ...(params.dispatchDenial !== undefined
        ? { dispatchDenial: params.dispatchDenial }
        : {}),
      ...(params.settlement !== undefined
        ? { settlement: params.settlement }
        : {}),
    };
  }
}

/** Convenience wrapper for a single execution. */
export function executeModelRequest(
  gateway: ModelGateway,
  request: ModelExecutionRequest,
): Promise<ModelExecutionResult> {
  return gateway.execute(request);
}
