/**
 * FSTS AI Hub — Configuration tests.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  ConfigError,
  approvedProviders,
  loadConfig,
  policyVersionCompatibility,
} from "./index.js";

describe("loadConfig", () => {
  it("loads a minimal valid configuration with defaults", () => {
    const cfg = loadConfig({ SERVICE_NAME: "policy-engine" });
    expect(cfg.SERVICE_NAME).toBe("policy-engine");
    expect(cfg.NODE_ENV).toBe("development");
    expect(cfg.LOG_LEVEL).toBe("info");
  });

  it("fails closed when SERVICE_NAME is missing", () => {
    expect(() => loadConfig({})).toThrow(ConfigError);
  });

  it("fails closed on an invalid URL", () => {
    expect(() =>
      loadConfig({ SERVICE_NAME: "x", API_HUB_BASE_URL: "not-a-url" }),
    ).toThrow(ConfigError);
  });

  it("fails closed on an invalid NODE_ENV", () => {
    expect(() => loadConfig({ SERVICE_NAME: "x", NODE_ENV: "prod" })).toThrow(
      ConfigError,
    );
  });
});

describe("approvedProviders", () => {
  it("parses and normalizes a comma-separated list", () => {
    const cfg = loadConfig({
      SERVICE_NAME: "model-gateway",
      MODEL_GATEWAY_APPROVED_PROVIDERS: "openai, anthropic , google",
    });
    expect(approvedProviders(cfg)).toEqual(["openai", "anthropic", "google"]);
  });

  it("returns an empty list when unset", () => {
    const cfg = loadConfig({ SERVICE_NAME: "model-gateway" });
    expect(approvedProviders(cfg)).toEqual([]);
  });

  it("keeps paid model execution disabled by default (fail closed)", () => {
    const cfg = loadConfig({ SERVICE_NAME: "model-gateway" });
    expect(cfg.MODEL_GATEWAY_PAID_EXECUTION_ENABLED).toBe(false);
  });

  it("requires an explicit opt-in to enable paid model execution", () => {
    const cfg = loadConfig({
      SERVICE_NAME: "model-gateway",
      MODEL_GATEWAY_PAID_EXECUTION_ENABLED: "true",
    });
    expect(cfg.MODEL_GATEWAY_PAID_EXECUTION_ENABLED).toBe(true);
  });

  it("fails closed on a non-boolean paid-execution flag", () => {
    expect(() =>
      loadConfig({
        SERVICE_NAME: "model-gateway",
        MODEL_GATEWAY_PAID_EXECUTION_ENABLED: "yes",
      }),
    ).toThrow(ConfigError);
  });
});

describe("integration settings", () => {
  it("defaults to outbound delivery disabled and bounded retry/breaker limits", () => {
    const cfg = loadConfig({ SERVICE_NAME: "integration-gateway" });
    expect(cfg.API_HUB_OUTBOUND_DELIVERY_ENABLED).toBe(false);
    expect(cfg.API_HUB_TIMEOUT_MS).toBe(10_000);
    expect(cfg.API_HUB_MAX_ATTEMPTS).toBe(2);
    expect(cfg.API_HUB_CIRCUIT_FAILURE_THRESHOLD).toBe(5);
    expect(cfg.API_HUB_CIRCUIT_COOLDOWN_MS).toBe(30_000);
    expect(cfg.COMPLIANCE_HUB_DECISION_TIMEOUT_MS).toBe(10_000);
    expect(cfg.COMPLIANCE_HUB_MAX_ATTEMPTS).toBe(2);
    expect(cfg.COMPLIANCE_HUB_MAX_DECISION_AGE_MS).toBe(300_000);
    expect(cfg.COMPLIANCE_HUB_ALLOW_NEWER_PATCH).toBe(false);
    expect(cfg.COMPLIANCE_HUB_ALLOW_NEWER_MINOR).toBe(false);
  });

  it("requires explicit opt-in for outbound delivery", () => {
    const cfg = loadConfig({
      SERVICE_NAME: "integration-gateway",
      API_HUB_OUTBOUND_DELIVERY_ENABLED: "true",
    });
    expect(cfg.API_HUB_OUTBOUND_DELIVERY_ENABLED).toBe(true);
  });

  it("fails closed on a non-boolean flag value", () => {
    expect(() =>
      loadConfig({
        SERVICE_NAME: "integration-gateway",
        API_HUB_OUTBOUND_DELIVERY_ENABLED: "yes",
      }),
    ).toThrow(ConfigError);
  });

  it("fails closed when retry attempts exceed the hard ceiling", () => {
    expect(() =>
      loadConfig({
        SERVICE_NAME: "integration-gateway",
        API_HUB_MAX_ATTEMPTS: "6",
      }),
    ).toThrow(ConfigError);
    expect(() =>
      loadConfig({
        SERVICE_NAME: "integration-gateway",
        COMPLIANCE_HUB_MAX_ATTEMPTS: "9",
      }),
    ).toThrow(ConfigError);
  });

  it("fails closed on an invalid policy version", () => {
    expect(() =>
      loadConfig({
        SERVICE_NAME: "integration-gateway",
        COMPLIANCE_HUB_REQUIRED_POLICY_VERSION: "v1.2",
      }),
    ).toThrow(ConfigError);
  });

  it("builds an explicit policy-version compatibility expectation", () => {
    const cfg = loadConfig({
      SERVICE_NAME: "integration-gateway",
      COMPLIANCE_HUB_REQUIRED_POLICY_VERSION: "1.2.0",
      COMPLIANCE_HUB_ACCEPTED_POLICY_VERSIONS: "1.2.1, 1.3.0",
      COMPLIANCE_HUB_ALLOW_NEWER_PATCH: "true",
    });
    expect(policyVersionCompatibility(cfg)).toEqual({
      requiredPolicyVersion: "1.2.0",
      acceptedPolicyVersions: ["1.2.1", "1.3.0"],
      allowNewerPatch: true,
      allowNewerMinor: false,
    });
  });

  it("returns undefined compatibility when no required version is configured", () => {
    const cfg = loadConfig({ SERVICE_NAME: "integration-gateway" });
    expect(policyVersionCompatibility(cfg)).toBeUndefined();
  });
});
