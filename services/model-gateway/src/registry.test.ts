import { describe, expect, it } from "vitest";
import {
  ModelRegistry,
  isModelOperational,
  isProviderOperational,
  scopeAllows,
} from "./registry.js";

function provider(overrides: Record<string, unknown> = {}) {
  return {
    providerId: "provider-a",
    displayName: "Provider A",
    adapter: "openai_chat_completions",
    baseUrl: "https://provider-a.example/v1",
    credentialRef: "env:MODEL_GATEWAY_PROVIDER_A_API_KEY",
    approved: true,
    status: "active",
    healthStatus: "healthy",
    approvedRegions: ["us"],
    maxDataClassification: "confidential",
    ...overrides,
  };
}

function model(overrides: Record<string, unknown> = {}) {
  return {
    modelId: "model-a",
    providerId: "provider-a",
    tier: "tier_3_standard",
    approved: true,
    status: "active",
    capabilities: ["chat"],
    approvedClassifications: ["public", "internal", "confidential"],
    approvedRegions: ["us"],
    dataRegion: "us",
    qualityScore: 0.9,
    estimatedCost: 1,
    estimatedLatencyMs: 500,
    healthy: true,
    suspended: false,
    ...overrides,
  };
}

describe("ModelRegistry", () => {
  it("accepts valid providers, models, and fallback policies", () => {
    const registry = new ModelRegistry({
      providers: [provider()],
      models: [model()],
      fallbackPolicies: [
        {
          policyId: "fallback-1",
          fallbackOrder: ["provider-a:model-a"],
          allowCrossProvider: false,
          allowCrossRegion: false,
          maxAttempts: 2,
        },
      ],
    });
    expect(registry.rejections).toHaveLength(0);
    expect(registry.getProvider("provider-a")).toBeDefined();
    expect(registry.getModel("provider-a", "model-a")).toBeDefined();
    expect(registry.getFallbackPolicy("fallback-1")).toBeDefined();
  });

  it("rejects invalid entries and records a rejection reason", () => {
    const registry = new ModelRegistry({
      providers: [provider({ baseUrl: "not-a-url" })],
      models: [model({ capabilities: [] })],
      fallbackPolicies: [
        {
          policyId: "bad-policy",
          fallbackOrder: [],
          allowCrossProvider: false,
          allowCrossRegion: false,
          maxAttempts: 99,
        },
      ],
    });
    expect(registry.listProviders()).toHaveLength(0);
    expect(registry.listModels()).toHaveLength(0);
    expect(registry.rejections).toHaveLength(3);
    expect(registry.rejections.map((r) => r.kind).sort()).toEqual([
      "fallback_policy",
      "model",
      "provider",
    ]);
  });

  it("rejects models that reference an unregistered provider", () => {
    const registry = new ModelRegistry({
      providers: [provider()],
      models: [model({ providerId: "provider-missing" })],
    });
    expect(registry.listModels()).toHaveLength(0);
    expect(registry.rejections).toHaveLength(1);
    expect(registry.rejections[0]?.reason).toContain("unregistered provider");
  });

  it("rejects duplicate registrations", () => {
    const registry = new ModelRegistry({
      providers: [provider(), provider()],
      models: [model(), model()],
    });
    expect(registry.listProviders()).toHaveLength(1);
    expect(registry.listModels()).toHaveLength(1);
    expect(registry.rejections).toHaveLength(2);
    expect(registry.rejections.map((r) => r.reason)).toEqual([
      "duplicate provider registration",
      "duplicate model registration",
    ]);
  });

  it("treats unapproved, suspended, unhealthy, or retired entries as ineligible", () => {
    expect(isProviderOperational(provider({ approved: false }))).toBe(false);
    expect(isProviderOperational(provider({ status: "suspended" }))).toBe(
      false,
    );
    expect(
      isProviderOperational(provider({ healthStatus: "unavailable" })),
    ).toBe(false);
    expect(isProviderOperational(provider())).toBe(true);

    expect(isModelOperational(model({ approved: false }))).toBe(false);
    expect(isModelOperational(model({ suspended: true }))).toBe(false);
    expect(isModelOperational(model({ healthy: false }))).toBe(false);
    expect(isModelOperational(model({ status: "retired" }))).toBe(false);
    expect(isModelOperational(model())).toBe(true);
  });

  it("enforces tenant, system, and environment scope restrictions", () => {
    const scoped = {
      tenantIds: ["tenant-1"],
      connectedSystemIds: ["system-1"],
      environmentIds: ["env-1"],
    };
    expect(
      scopeAllows(scoped, {
        tenantId: "tenant-1",
        connectedSystemId: "system-1",
        environmentId: "env-1",
      }),
    ).toBe(true);
    expect(
      scopeAllows(scoped, {
        tenantId: "tenant-2",
        connectedSystemId: "system-1",
        environmentId: "env-1",
      }),
    ).toBe(false);
    expect(
      scopeAllows(scoped, {
        tenantId: "tenant-1",
        connectedSystemId: "system-2",
        environmentId: "env-1",
      }),
    ).toBe(false);
    expect(
      scopeAllows(scoped, {
        tenantId: "tenant-1",
        connectedSystemId: "system-1",
        environmentId: "env-2",
      }),
    ).toBe(false);
    expect(scopeAllows(undefined, { tenantId: "any" })).toBe(true);
  });

  it("rejects provider base URLs that violate the endpoint policy", () => {
    const blockedBaseUrls = [
      "http://provider-a.example/v1",
      "https://localhost/v1",
      "https://127.0.0.1/v1",
      "https://10.0.0.5/v1",
      "https://169.254.169.254/latest/meta-data",
      "https://[::1]/v1",
      "https://[fd00:ec2::254]/v1",
      "https://metadata.google.internal/computeMetadata/v1",
      "https://user:pass@provider-a.example/v1",
    ];
    for (const baseUrl of blockedBaseUrls) {
      const registry = new ModelRegistry({
        providers: [provider({ baseUrl })],
        models: [model()],
      });
      expect(registry.rejections.length).toBeGreaterThan(0);
      expect(registry.listProviders()).toHaveLength(0);
      expect(registry.getProvider("provider-a")).toBeUndefined();
    }
  });

  it("accepts a public HTTPS provider base URL", () => {
    const registry = new ModelRegistry({
      providers: [provider({ baseUrl: "https://api.openai.com/v1" })],
      models: [model()],
    });
    expect(registry.rejections).toHaveLength(0);
    expect(registry.getProvider("provider-a")?.baseUrl).toBe(
      "https://api.openai.com/v1",
    );
  });
});
