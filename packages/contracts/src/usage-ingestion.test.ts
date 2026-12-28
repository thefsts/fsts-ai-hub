/**
 * FSTS AI Hub — Authenticated usage-ingestion handoff contract tests.
 *
 * These tests pin the Chat 1 -> Chat 3 handoff shape: an unverified context
 * cannot be represented, prompts/responses/credentials have no field to travel
 * in, and the payload is strict about token counts and outcomes.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import {
  ATTEMPT_HANDOFF_CONTRACT_VERSION,
  AttemptDispatchAuthorizationSchema,
  AttemptIdentitySchema,
  AttemptKindSchema,
  AuthenticatedUsageContextSchema,
  BudgetDecisionSchema,
  COST_RECONCILE_SCOPE,
  USAGE_INGEST_SCOPE,
  USAGE_INGESTION_CONTRACT_VERSION,
  UsageIngestionPayloadSchema,
  UsageOutcomeSchema,
  isDispatchAuthorized,
} from "./usage-ingestion.js";

const VERIFIED_AT = "2023-11-14T22:13:20.000Z";

function validContext() {
  return {
    contractVersion: "v1",
    verification: {
      verifiedBy: "service_request_authenticator",
      signatureVerified: true,
      keyId: "svc_fsts_prod",
      requestDigest: "a".repeat(64),
      nonce: "nonce_01JYFSTSAIHUB",
      verifiedAt: VERIFIED_AT,
    },
    organizationId: "org_fsts",
    tenantId: "tenant_fsts",
    connectedSystemId: "sys_fsts_core",
    environment: "production",
    scopes: [USAGE_INGEST_SCOPE, COST_RECONCILE_SCOPE],
    correlationId: "corr_01JYFSTSAIHUB",
    idempotencyKey: "idem_01JYFSTSAIHUB",
  };
}

function validPayload() {
  return {
    contractVersion: "v1",
    reservationId: "res_01JYFSTSAIHUB",
    aiIdentityKey: "agent_support",
    agentVersion: "1.0.0",
    providerKey: "openai",
    modelKey: "gpt-4o",
    inputTokens: 1000,
    outputTokens: 500,
    cachedInputTokens: 0,
    retryCount: 0,
    toolCallCount: 0,
    outcome: "succeeded",
    occurredAt: VERIFIED_AT,
  };
}

describe("usage-ingestion handoff contract", () => {
  it("exposes a versioned contract and required scopes", () => {
    expect(USAGE_INGESTION_CONTRACT_VERSION).toBe("v1");
    expect(USAGE_INGEST_SCOPE).toBe("ai:usage:write");
    expect(COST_RECONCILE_SCOPE).toBe("ai:cost:reconcile");
  });

  it("accepts a well-formed authenticated usage context", () => {
    const parsed = AuthenticatedUsageContextSchema.parse(validContext());
    expect(parsed.verification.signatureVerified).toBe(true);
    expect(parsed.scopes).toContain("ai:usage:write");
  });

  it("cannot represent an unverified context", () => {
    const unverified = validContext();
    expect(
      AuthenticatedUsageContextSchema.safeParse({
        ...unverified,
        verification: { ...unverified.verification, signatureVerified: false },
      }).success,
    ).toBe(false);
    expect(
      AuthenticatedUsageContextSchema.safeParse({
        ...unverified,
        verification: {
          ...unverified.verification,
          signatureVerified: undefined,
        },
      }).success,
    ).toBe(false);
    expect(
      AuthenticatedUsageContextSchema.safeParse({
        ...unverified,
        verification: {
          ...unverified.verification,
          verifiedBy: "caller_asserted",
        },
      }).success,
    ).toBe(false);
  });

  it("rejects a malformed request digest and short nonce", () => {
    const context = validContext();
    expect(
      AuthenticatedUsageContextSchema.safeParse({
        ...context,
        verification: { ...context.verification, requestDigest: "not-hex" },
      }).success,
    ).toBe(false);
    expect(
      AuthenticatedUsageContextSchema.safeParse({
        ...context,
        verification: { ...context.verification, nonce: "short" },
      }).success,
    ).toBe(false);
  });

  it("rejects unknown environments and empty scopes", () => {
    const context = validContext();
    expect(
      AuthenticatedUsageContextSchema.safeParse({
        ...context,
        environment: "qa",
      }).success,
    ).toBe(false);
    expect(
      AuthenticatedUsageContextSchema.safeParse({ ...context, scopes: [] })
        .success,
    ).toBe(false);
  });

  it("accepts a normalized usage payload and applies defaults", () => {
    const payload = validPayload();
    delete (payload as Partial<typeof payload>).cachedInputTokens;
    const parsed = UsageIngestionPayloadSchema.parse(payload);
    expect(parsed.cachedInputTokens).toBe(0);
    expect(parsed.retryCount).toBe(0);
    expect(parsed.toolCallCount).toBe(0);
  });

  it("rejects negative or non-integer token counts", () => {
    expect(
      UsageIngestionPayloadSchema.safeParse({
        ...validPayload(),
        inputTokens: -1,
      }).success,
    ).toBe(false);
    expect(
      UsageIngestionPayloadSchema.safeParse({
        ...validPayload(),
        outputTokens: 1.5,
      }).success,
    ).toBe(false);
  });

  it("rejects an unknown outcome and has no field for prompt or response content", () => {
    expect(
      UsageIngestionPayloadSchema.safeParse({
        ...validPayload(),
        outcome: "maybe",
      }).success,
    ).toBe(false);
    const parsed = UsageIngestionPayloadSchema.parse(validPayload());
    expect(Object.keys(parsed)).not.toContain("prompt");
    expect(Object.keys(parsed)).not.toContain("response");
    expect(Object.keys(parsed)).not.toContain("credentials");
  });

  it("pins the usage outcome and budget decision vocabularies", () => {
    expect(UsageOutcomeSchema.options).toEqual([
      "succeeded",
      "failed",
      "blocked",
      "cancelled",
    ]);
    expect(BudgetDecisionSchema.options).toEqual([
      "allowed",
      "allowed_with_warning",
      "denied",
    ]);
  });
});

describe("per-attempt dispatch handoff contract", () => {
  it("pins a versioned attempt handoff and its kind vocabulary", () => {
    expect(ATTEMPT_HANDOFF_CONTRACT_VERSION).toBe("v1");
    expect(AttemptKindSchema.options).toEqual(["initial", "retry", "fallback"]);
  });

  it("accepts an initial attempt at index 0 and retries/fallbacks at index >= 1", () => {
    const base = {
      contractVersion: "v1",
      executionKey: "exec_1",
      attemptKey: "attempt_1",
    };
    expect(
      AttemptIdentitySchema.parse({
        ...base,
        attemptKind: "initial",
        attemptIndex: 0,
      }).attemptKind,
    ).toBe("initial");
    expect(
      AttemptIdentitySchema.parse({
        ...base,
        attemptKind: "retry",
        attemptIndex: 1,
      }).attemptIndex,
    ).toBe(1);
    expect(
      AttemptIdentitySchema.parse({
        ...base,
        attemptKind: "fallback",
        attemptIndex: 2,
      }).attemptKind,
    ).toBe("fallback");
  });

  it("rejects an initial attempt at a non-zero index and a retry/fallback at zero", () => {
    const base = {
      contractVersion: "v1",
      executionKey: "exec_1",
      attemptKey: "attempt_1",
    };
    expect(
      AttemptIdentitySchema.safeParse({
        ...base,
        attemptKind: "initial",
        attemptIndex: 1,
      }).success,
    ).toBe(false);
    expect(
      AttemptIdentitySchema.safeParse({
        ...base,
        attemptKind: "retry",
        attemptIndex: 0,
      }).success,
    ).toBe(false);
    expect(
      AttemptIdentitySchema.safeParse({
        ...base,
        attemptKind: "fallback",
        attemptIndex: 0,
      }).success,
    ).toBe(false);
  });

  it("requires non-empty execution and attempt keys", () => {
    expect(
      AttemptIdentitySchema.safeParse({
        contractVersion: "v1",
        executionKey: "",
        attemptKey: "attempt_1",
        attemptKind: "initial",
        attemptIndex: 0,
      }).success,
    ).toBe(false);
    expect(
      AttemptIdentitySchema.safeParse({
        contractVersion: "v1",
        executionKey: "exec_1",
        attemptKey: "",
        attemptKind: "initial",
        attemptIndex: 0,
      }).success,
    ).toBe(false);
  });

  it("authorizes dispatch only for allowed and allowed_with_warning", () => {
    expect(isDispatchAuthorized("allowed")).toBe(true);
    expect(isDispatchAuthorized("allowed_with_warning")).toBe(true);
    expect(isDispatchAuthorized("denied")).toBe(false);
  });

  it("cannot represent an authorization for a denied decision as dispatchable", () => {
    const authorization = AttemptDispatchAuthorizationSchema.parse({
      contractVersion: "v1",
      executionKey: "exec_1",
      attemptKey: "attempt_1",
      attemptKind: "initial",
      attemptIndex: 0,
      reservationId: "res_1",
      decision: "denied",
      estimatedCostMicros: 1234,
      priceVersionId: "price_1",
      expiresAt: 1_700_000_000_000,
    });
    expect(isDispatchAuthorized(authorization.decision)).toBe(false);
  });
});
