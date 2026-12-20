/**
 * FSTS AI Hub — Model Gateway registry.
 *
 * The registry is the single source of truth for approved providers, approved
 * models, and explicit fallback policies. Everything is deny-by-default:
 *   - an entry that fails validation is rejected and never selectable,
 *   - a model whose provider is not registered is rejected,
 *   - a provider or model that is not explicitly approved is ineligible,
 *   - missing classification, capability, or region information fails closed,
 *   - tenant/system/environment scope restrictions are enforced.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";
import {
  DataClassificationSchema,
  DataRegionSchema,
  IdSchema,
  LifecycleStatusSchema,
  RoutingTierSchema,
} from "@fsts/contracts";
import { validateProviderBaseUrl } from "./endpoint-policy.js";

/** Optional tenant/system/environment restriction on a registry entry. */
export const RegistryScopeSchema = z.object({
  tenantIds: z.array(IdSchema).max(128).optional(),
  connectedSystemIds: z.array(IdSchema).max(128).optional(),
  environmentIds: z.array(IdSchema).max(128).optional(),
});
export type RegistryScope = z.infer<typeof RegistryScopeSchema>;

/** A registered AI provider. Credentials are referenced, never embedded. */
export const ProviderRegistrationSchema = z.object({
  providerId: IdSchema,
  displayName: z.string().min(1).max(128),
  /** Adapter identifier, e.g. "openai_chat_completions". */
  adapter: z.string().min(1).max(64),
  /**
   * Provider API base URL. Required so a missing endpoint fails closed, and
   * validated against the endpoint / SSRF policy (HTTPS only, no private,
   * loopback, link-local, or metadata destinations, no embedded credentials).
   */
  baseUrl: z
    .string()
    .url()
    .superRefine((value, ctx) => {
      const result = validateProviderBaseUrl(value);
      if (!result.ok) {
        ctx.addIssue({ code: "custom", message: result.reason });
      }
    }),
  /** Credential reference (never a secret value), e.g. env:MODEL_GATEWAY_... */
  credentialRef: z.string().min(1).max(256),
  approved: z.boolean(),
  status: LifecycleStatusSchema,
  healthStatus: z.enum(["healthy", "degraded", "unavailable", "unknown"]),
  approvedRegions: z.array(DataRegionSchema).min(1),
  maxDataClassification: DataClassificationSchema,
  scope: RegistryScopeSchema.optional(),
});
export type ProviderRegistration = z.infer<typeof ProviderRegistrationSchema>;

/** A registered model offered by a provider. */
export const ModelRegistrationSchema = z.object({
  modelId: IdSchema,
  providerId: IdSchema,
  displayName: z.string().min(1).max(128).optional(),
  tier: RoutingTierSchema,
  approved: z.boolean(),
  status: LifecycleStatusSchema,
  /** Required capability information; an empty list is rejected. */
  capabilities: z.array(z.string().min(1).max(64)).min(1),
  /** Required classification approvals; an empty list is rejected. */
  approvedClassifications: z.array(DataClassificationSchema).min(1),
  /** Required residency approvals; an empty list is rejected. */
  approvedRegions: z.array(DataRegionSchema).min(1),
  /** Primary processing region used for cross-region fallback checks. */
  dataRegion: DataRegionSchema,
  qualityScore: z.number().min(0).max(1),
  estimatedCost: z.number().nonnegative(),
  estimatedLatencyMs: z.number().nonnegative(),
  healthy: z.boolean(),
  suspended: z.boolean(),
  maxOutputTokens: z.number().int().positive().max(1_000_000).optional(),
  scope: RegistryScopeSchema.optional(),
});
export type ModelRegistration = z.infer<typeof ModelRegistrationSchema>;

/**
 * An explicit fallback policy. Fallback models are allowlisted by this ordered
 * list; a model that is not listed can never be selected as a fallback.
 */
export const FallbackPolicyRegistrationSchema = z.object({
  policyId: IdSchema,
  /** Ordered fallback entries: "modelId" or "providerId:modelId". */
  fallbackOrder: z.array(z.string().min(1).max(256)).max(16),
  allowCrossProvider: z.boolean(),
  allowCrossRegion: z.boolean(),
  maxAttempts: z.number().int().min(1).max(8),
});
export type FallbackPolicyRegistration = z.infer<
  typeof FallbackPolicyRegistrationSchema
>;

export interface RegistryInput {
  providers?: readonly unknown[];
  models?: readonly unknown[];
  fallbackPolicies?: readonly unknown[];
}

export interface RegistryRejection {
  kind: "provider" | "model" | "fallback_policy";
  id: string;
  reason: string;
}

function summarizeIssues(error: z.ZodError): string {
  return error.issues
    .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
    .join("; ");
}

function entryId(entry: unknown, keys: string[]): string {
  if (entry && typeof entry === "object") {
    const record = entry as Record<string, unknown>;
    for (const key of keys) {
      const value = record[key];
      if (typeof value === "string" && value.length > 0) return value;
    }
  }
  return "(unknown)";
}

/** Whether a registry scope permits the given execution context. */
export function scopeAllows(
  scope: RegistryScope | undefined,
  context: {
    tenantId: string;
    connectedSystemId: string;
    environmentId: string;
  },
): boolean {
  if (!scope) return true;
  if (scope.tenantIds && !scope.tenantIds.includes(context.tenantId)) {
    return false;
  }
  if (
    scope.connectedSystemIds &&
    !scope.connectedSystemIds.includes(context.connectedSystemId)
  ) {
    return false;
  }
  if (
    scope.environmentIds &&
    !scope.environmentIds.includes(context.environmentId)
  ) {
    return false;
  }
  return true;
}

/** Whether a provider is approved, active, and healthy. */
export function isProviderOperational(provider: ProviderRegistration): boolean {
  return (
    provider.approved &&
    provider.status === "active" &&
    provider.healthStatus === "healthy"
  );
}

/** Whether a model is approved, active, healthy, and not suspended. */
export function isModelOperational(model: ModelRegistration): boolean {
  return (
    model.approved &&
    model.status === "active" &&
    model.healthy &&
    !model.suspended
  );
}

/**
 * An immutable, validated view of approved providers, models, and fallback
 * policies. Invalid entries are recorded in `rejections` and never selectable.
 */
export class ModelRegistry {
  private readonly providers = new Map<string, ProviderRegistration>();
  private readonly models: ModelRegistration[] = [];
  private readonly fallbackPolicies = new Map<
    string,
    FallbackPolicyRegistration
  >();
  readonly rejections: RegistryRejection[] = [];

  constructor(input: RegistryInput = {}) {
    for (const raw of input.providers ?? []) {
      const parsed = ProviderRegistrationSchema.safeParse(raw);
      const id = entryId(raw, ["providerId"]);
      if (!parsed.success) {
        this.rejections.push({
          kind: "provider",
          id,
          reason: summarizeIssues(parsed.error),
        });
        continue;
      }
      if (this.providers.has(parsed.data.providerId)) {
        this.rejections.push({
          kind: "provider",
          id: parsed.data.providerId,
          reason: "duplicate provider registration",
        });
        continue;
      }
      this.providers.set(parsed.data.providerId, parsed.data);
    }

    for (const raw of input.models ?? []) {
      const parsed = ModelRegistrationSchema.safeParse(raw);
      const id = entryId(raw, ["modelId"]);
      if (!parsed.success) {
        this.rejections.push({
          kind: "model",
          id,
          reason: summarizeIssues(parsed.error),
        });
        continue;
      }
      const model = parsed.data;
      if (!this.providers.has(model.providerId)) {
        this.rejections.push({
          kind: "model",
          id: `${model.providerId}:${model.modelId}`,
          reason: "model references an unregistered provider",
        });
        continue;
      }
      if (
        this.models.some(
          (m) =>
            m.providerId === model.providerId && m.modelId === model.modelId,
        )
      ) {
        this.rejections.push({
          kind: "model",
          id: `${model.providerId}:${model.modelId}`,
          reason: "duplicate model registration",
        });
        continue;
      }
      this.models.push(model);
    }

    for (const raw of input.fallbackPolicies ?? []) {
      const parsed = FallbackPolicyRegistrationSchema.safeParse(raw);
      const id = entryId(raw, ["policyId"]);
      if (!parsed.success) {
        this.rejections.push({
          kind: "fallback_policy",
          id,
          reason: summarizeIssues(parsed.error),
        });
        continue;
      }
      if (this.fallbackPolicies.has(parsed.data.policyId)) {
        this.rejections.push({
          kind: "fallback_policy",
          id: parsed.data.policyId,
          reason: "duplicate fallback policy registration",
        });
        continue;
      }
      this.fallbackPolicies.set(parsed.data.policyId, parsed.data);
    }
  }

  getProvider(providerId: string): ProviderRegistration | undefined {
    return this.providers.get(providerId);
  }

  getModel(providerId: string, modelId: string): ModelRegistration | undefined {
    return this.models.find(
      (m) => m.providerId === providerId && m.modelId === modelId,
    );
  }

  listProviders(): readonly ProviderRegistration[] {
    return [...this.providers.values()];
  }

  listModels(): readonly ModelRegistration[] {
    return this.models;
  }

  findModelsByModelId(modelId: string): ModelRegistration[] {
    return this.models.filter((m) => m.modelId === modelId);
  }

  getFallbackPolicy(policyId: string): FallbackPolicyRegistration | undefined {
    return this.fallbackPolicies.get(policyId);
  }
}
