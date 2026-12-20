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

import type {
  AiUsageRecord,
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
  classifyProviderError,
  createNormalizedError,
  extractErrorCode,
  extractErrorName,
  extractRetryAfterMs,
  extractStatusCode,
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
  /** Retries per model for retryable failures (0..2). */
  maxRetries?: number;
  /** Maximum total provider attempts, including retries and fallbacks. */
  maxAttempts?: number;
  /** Whether retrying is safe for this request. Defaults to true. */
  safeToRetry?: boolean;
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

export interface AttemptRecord {
  attempt: number;
  providerId: string;
  modelId: string;
  outcome: "succeeded" | "failed" | "cancelled" | "timeout";
  errorCode?: GatewayFailureCode;
  retryable?: boolean;
  latencyMs: number;
}

export interface FallbackRejection {
  entry: string;
  reason: string;
}

export interface ModelExecutionResult {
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
}

export interface ModelGatewayOptions {
  registry: ModelRegistry;
  adapters: ProviderAdapter[];
  secretResolver: SecretResolver;
  defaultTimeoutMs?: number;
  maxTimeoutMs?: number;
  maxTotalAttempts?: number;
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
  if (!request.requiredCapability) return "missing required capability";
  if (!VALID_REGIONS.includes(request.requiredRegion)) {
    return "invalid required region";
  }
  if (!Array.isArray(request.messages) || request.messages.length === 0) {
    return "missing request messages";
  }
  for (const message of request.messages) {
    if (
      message.role !== "system" &&
      message.role !== "user" &&
      message.role !== "assistant"
    ) {
      return "invalid message role";
    }
    if (typeof message.content !== "string") return "invalid message content";
  }
  if (
    request.qualityFloor !== undefined &&
    (request.qualityFloor < 0 || request.qualityFloor > 1)
  ) {
    return "quality floor must be between 0 and 1";
  }
  if (request.timeoutMs !== undefined && request.timeoutMs <= 0) {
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
  private readonly now: () => Date;

  constructor(options: ModelGatewayOptions) {
    this.registry = options.registry;
    this.adapters = [...options.adapters];
    this.secretResolver = options.secretResolver;
    this.defaultTimeoutMs = options.defaultTimeoutMs ?? DEFAULT_TIMEOUT_MS;
    this.maxTimeoutMs = options.maxTimeoutMs ?? MAX_TIMEOUT_MS;
    this.maxTotalAttempts = options.maxTotalAttempts ?? MAX_TOTAL_ATTEMPTS;
    this.now = options.now ?? (() => new Date());
  }

  async execute(request: ModelExecutionRequest): Promise<ModelExecutionResult> {
    const startedAt = this.now().getTime();

    const validationError = validateRequest(request);
    if (validationError) {
      return this.blockedResult(
        request,
        startedAt,
        "invalid_request",
        validationError,
      );
    }

    const isolationError = checkRequestedScope(request);
    if (isolationError) {
      return this.blockedResult(
        request,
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

    const maxRetries = Math.min(
      Math.max(0, Math.floor(request.maxRetries ?? 0)),
      MAX_RETRIES_PER_MODEL,
    );
    const safeToRetry = request.safeToRetry ?? true;
    let maxAttempts = 1 + maxRetries;
    if (policy) maxAttempts = policy.maxAttempts;
    if (request.maxAttempts !== undefined) {
      maxAttempts = Math.min(maxAttempts, request.maxAttempts);
    }
    maxAttempts = Math.min(Math.max(1, maxAttempts), this.maxTotalAttempts);
    const timeoutMs = Math.min(
      Math.max(1, request.timeoutMs ?? this.defaultTimeoutMs),
      this.maxTimeoutMs,
    );

    const attempts: AttemptRecord[] = [];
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

      while (!moveToNextCandidate) {
        if (request.signal?.aborted) {
          const latencyMs = this.now().getTime() - startedAt;
          attempts.push({
            attempt: attempts.length + 1,
            providerId: provider.providerId,
            modelId: model.modelId,
            outcome: "cancelled",
            errorCode: "cancelled",
            retryable: false,
            latencyMs,
          });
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

        totalAttempts++;
        modelAttempts++;
        const attemptStart = this.now().getTime();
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
              ...(request.maxOutputTokens !== undefined
                ? { maxOutputTokens: request.maxOutputTokens }
                : {}),
              ...(request.temperature !== undefined
                ? { temperature: request.temperature }
                : {}),
              correlationId: request.context.correlationId,
              signal: attemptSignal.signal,
            },
            { credential, baseUrl: provider.baseUrl },
          );
          attemptSignal.cleanup();

          const latencyMs = Math.max(0, this.now().getTime() - attemptStart);
          attempts.push({
            attempt: attempts.length + 1,
            providerId: provider.providerId,
            modelId: model.modelId,
            outcome: "succeeded",
            latencyMs,
          });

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

          return {
            ok: true,
            status: "succeeded",
            executed: true,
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
          };
        } catch (error) {
          attemptSignal.cleanup();
          const latencyMs = Math.max(0, this.now().getTime() - attemptStart);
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

          attempts.push({
            attempt: attempts.length + 1,
            providerId: provider.providerId,
            modelId: model.modelId,
            outcome: cancelled ? "cancelled" : timedOut ? "timeout" : "failed",
            errorCode: classification.code,
            retryable: classification.retryable,
            latencyMs,
          });

          if (cancelled) {
            return this.failureResult({
              request,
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
            });
          }

          const canRetry =
            classification.retryable &&
            safeToRetry &&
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

  private blockedResult(
    request: ModelExecutionRequest,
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
