/**
 * FSTS AI Hub — runtime configuration wiring tests.
 *
 * Proves the shared `@fsts/config` package is bound into the Convex runtime
 * and that the fail-closed controls behave as designed.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { ConfigError } from "@fsts/config";
import {
  HUB_SERVICE_NAME,
  approvedModelProviders,
  describeRuntimeConfig,
  isPaidModelExecutionEnabled,
  loadRuntimeConfig,
} from "./runtimeConfig";
import { productionProviderRuntime } from "./providerRuntime";

describe("loadRuntimeConfig", () => {
  it("defaults SERVICE_NAME to the hub name", () => {
    const cfg = loadRuntimeConfig({});
    expect(cfg.SERVICE_NAME).toBe(HUB_SERVICE_NAME);
    expect(cfg.NODE_ENV).toBe("development");
  });

  it("fails closed on an invalid value", () => {
    expect(() => loadRuntimeConfig({ NODE_ENV: "prod" })).toThrow(ConfigError);
  });
});

describe("describeRuntimeConfig", () => {
  it("reports an empty provider allow-list and paid execution disabled by default", () => {
    const summary = describeRuntimeConfig({});
    expect(summary.approvedProviders).toEqual([]);
    expect(summary.paidModelExecutionEnabled).toBe(false);
    expect(summary.policyVersionCompatibility).toBeUndefined();
  });

  it("parses approved providers and explicit paid-execution opt-in", () => {
    const summary = describeRuntimeConfig({
      MODEL_GATEWAY_APPROVED_PROVIDERS: "openai, anthropic",
      MODEL_GATEWAY_PAID_EXECUTION_ENABLED: "true",
    });
    expect(summary.approvedProviders).toEqual(["openai", "anthropic"]);
    expect(summary.paidModelExecutionEnabled).toBe(true);
  });
});

describe("paid-execution kill switch", () => {
  it("is disabled by default", () => {
    expect(isPaidModelExecutionEnabled({})).toBe(false);
  });

  it("is only enabled by an explicit true value", () => {
    expect(
      isPaidModelExecutionEnabled({
        MODEL_GATEWAY_PAID_EXECUTION_ENABLED: "true",
      }),
    ).toBe(true);
  });
});

describe("approvedModelProviders", () => {
  it("returns an empty list by default", () => {
    expect(approvedModelProviders({})).toEqual([]);
  });
});

describe("productionProviderRuntime", () => {
  it("stays empty and fail-closed under the default configuration", () => {
    const runtime = productionProviderRuntime({});
    expect(runtime.providers).toEqual([]);
    expect(runtime.models).toEqual([]);
    expect(runtime.adapters).toEqual([]);
    expect(runtime.approvedProviders).toEqual([]);
    expect(runtime.paidModelExecutionEnabled).toBe(false);
  });

  it("reflects validated configuration without registering any adapter", () => {
    const runtime = productionProviderRuntime({
      MODEL_GATEWAY_APPROVED_PROVIDERS: "openai",
      MODEL_GATEWAY_PAID_EXECUTION_ENABLED: "true",
    });
    expect(runtime.approvedProviders).toEqual(["openai"]);
    expect(runtime.paidModelExecutionEnabled).toBe(true);
    // No adapter is registered even when configuration allows a provider.
    expect(runtime.adapters).toEqual([]);
  });
});
