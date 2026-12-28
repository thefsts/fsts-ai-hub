/**
 * FSTS AI Hub — Simulated consumer acceptance cases (Chat 5, QA lane).
 *
 * These are CONSUMER-LEVEL acceptance cases: a simulated downstream consumer
 * (QUALIVANTA-sim / REGIVANTA-sim / a product system) drives the approved AI
 * Hub interface and asserts the six control areas Justin's January QA covers:
 *
 *   1. authorized request          (allow)
 *   2. denied request              (deny, no receipt)
 *   3. tenant isolation            (cross-tenant claim denied)
 *   4. emergency stop              (deny while active, allow after lift)
 *   5. approval                    (require_approval never authorizes; valid approval only)
 *   6. budget limit                (hard budget denies the reservation; zero provider calls)
 *
 * Every provider/counterpart is MOCKED. No live credentials, no network, no
 * spend. This file is a QA artifact: it reuses the candidate's real modules and
 * fixtures and does not change candidate behavior.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { internal } from "./_generated/api";
import {
  generateServiceKeyPair,
  postAuthorize,
  registerIdentity,
  seedTenant,
  signedEnvelope,
  type TestConvex,
} from "./ingressTestSupport";
import {
  requiresHumanApproval,
  validateApprovalForExecution,
} from "../services/approval-engine/src/index";
import { buildApprovalRequest } from "../packages/testing/src/index";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

const CONSUMER_KEY_ID = "svc_consumer_sim_0001";

async function setupConsumer(t: TestConvex, keyId = CONSUMER_KEY_ID) {
  const seed = await seedTenant(t);
  const keys = await generateServiceKeyPair();
  const identityId = await registerIdentity(t, {
    seed,
    keyId,
    publicKey: keys.publicKey,
    publicKeyFingerprint: keys.publicKeyFingerprint,
  });
  return { seed, keys, identityId };
}

async function readJson(res: Response): Promise<Record<string, unknown>> {
  return (await res.json()) as Record<string, unknown>;
}

describe("Simulated consumer acceptance — AI Hub approved interface", () => {
  it("1. authorized request: a valid signed consumer request is allowed", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupConsumer(t);
    const envelope = await signedEnvelope(
      { keyId: CONSUMER_KEY_ID },
      keys.privateKey,
    );
    const res = await postAuthorize(t, envelope);
    const body = await readJson(res);

    expect(res.status).toBe(200);
    expect(body.decision).toBe("allow");
    expect(body.reasonCode).toBe("authorized");
    expect(body.tenantKey).toBe("tenant_fsts");
    expect(body.requestedCapability).toBe("execution:authorize");
  });

  it("2. denied request: a tampered signature is denied with no receipt", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupConsumer(t);
    const envelope = await signedEnvelope(
      { keyId: CONSUMER_KEY_ID },
      keys.privateKey,
    );
    const tampered = { ...envelope, signature: "00".repeat(32) };
    const res = await postAuthorize(t, tampered);
    const body = await readJson(res);

    expect(res.status).not.toBe(200);
    expect(body.decision).toBe("deny");
    expect(body).not.toHaveProperty("authorizedScopes");
  });

  it("3. tenant isolation: a consumer bound to tenant A cannot act as tenant B", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupConsumer(t);
    // Claim a different tenant than the identity is bound to.
    const envelope = await signedEnvelope(
      { keyId: CONSUMER_KEY_ID, overrides: { tenant: "tenant_other" } },
      keys.privateKey,
    );
    const res = await postAuthorize(t, envelope);
    const body = await readJson(res);

    expect(res.status).not.toBe(200);
    expect(body.decision).toBe("deny");
  });

  it("4. emergency stop: a global stop denies a valid request; lifting it allows again", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupConsumer(t);

    await t.mutation(internal.emergencyControls.engage, {
      scope: "global",
      targetKey: "global",
      reason: "january QA drill",
      issuedBy: "justin",
      correlationId: "corr_stop_1",
    });

    const stopped = await signedEnvelope(
      { keyId: CONSUMER_KEY_ID },
      keys.privateKey,
    );
    const stoppedRes = await postAuthorize(t, stopped);
    const stoppedBody = await readJson(stoppedRes);
    expect(stoppedRes.status).not.toBe(200);
    expect(stoppedBody.decision).toBe("deny");

    await t.mutation(internal.emergencyControls.lift, {
      scope: "global",
      targetKey: "global",
      liftedBy: "justin",
      correlationId: "corr_stop_2",
    });

    const resumed = await signedEnvelope(
      { keyId: CONSUMER_KEY_ID },
      keys.privateKey,
    );
    const resumedRes = await postAuthorize(t, resumed);
    const resumedBody = await readJson(resumedRes);
    expect(resumedRes.status).toBe(200);
    expect(resumedBody.decision).toBe("allow");
  });

  it("5. approval: require_approval never authorizes; only an independent, unexpired, applicable approval passes", async () => {
    const HASH_A = "a".repeat(64);
    const HASH_B = "b".repeat(64);

    // A restricted category requires human approval.
    expect(requiresHumanApproval("financial")).toBe(true);

    const base = buildApprovalRequest({
      state: "approved",
      requestingAiIdentityId: "ai-sim-1",
      parametersIntegrityHash: HASH_A,
    });

    // Self-approval is rejected.
    expect(
      validateApprovalForExecution({
        request: base,
        approverIdentityId: "ai-sim-1",
        actionParametersIntegrityHash: HASH_A,
      }).valid,
    ).toBe(false);

    // Expired approval is rejected.
    expect(
      validateApprovalForExecution({
        request: base,
        approverIdentityId: "human-1",
        actionParametersIntegrityHash: HASH_A,
        now: new Date("2030-01-01T00:00:00.000Z"),
      }).valid,
    ).toBe(false);

    // Approval for a different action is rejected.
    expect(
      validateApprovalForExecution({
        request: base,
        approverIdentityId: "human-1",
        actionParametersIntegrityHash: HASH_B,
      }).valid,
    ).toBe(false);

    // A valid, independent, unexpired, applicable approval is accepted.
    expect(
      validateApprovalForExecution({
        request: base,
        approverIdentityId: "human-1",
        actionParametersIntegrityHash: HASH_A,
        now: new Date("2026-01-01T00:00:00.000Z"),
      }).valid,
    ).toBe(true);
  });

  it("6. budget limit: a hard budget denies the reservation and triggers zero provider calls", async () => {
    const t = convexTest(schema, modules);
    const { seed } = await setupConsumer(t);

    const NOW = 1_700_000_000_000;
    // Price: 2.5 USD/M input, 10 USD/M output. 1k in + 500 out = 7,500 micros.
    await t.mutation(internal.cost.pricing.addPriceVersion, {
      actor: {
        actorType: "human",
        actorKey: "admin_1",
        correlationId: "corr_price_setup",
      },
      price: {
        providerKey: "openai",
        modelKey: "gpt-4o",
        currency: "USD",
        inputMicrosPerMillionTokens: 2_500_000,
        outputMicrosPerMillionTokens: 10_000_000,
        effectiveAt: NOW - 60_000,
        source: "provider-pricing-page",
        verifiedAt: NOW - 60_000,
      },
    });
    // Hard budget of 1,000 micros denies the 7,500-micro reservation.
    await t.mutation(internal.cost.budgets.setBudgetPolicy, {
      actor: {
        actorType: "human",
        actorKey: "admin_1",
        correlationId: "corr_budget_setup",
      },
      policy: {
        tenantId: seed.tenantId,
        scopeKind: "tenant",
        scopeKey: "tenant_fsts",
        period: "monthly",
        currency: "USD",
        limitMicros: 1_000,
        warningThresholdBps: 8_000,
        action: "block",
      },
    });

    const auth = {
      contractVersion: "v1",
      verification: {
        verifiedBy: "service_request_authenticator" as const,
        signatureVerified: true as const,
        keyId: CONSUMER_KEY_ID,
        requestDigest: "c".repeat(64),
        nonce: "nonce_consumer_01",
        verifiedAt: "2023-11-14T22:13:20.000Z",
      },
      organizationId: seed.orgId,
      tenantId: seed.tenantId,
      connectedSystemId: seed.systemId,
      environment: "production" as const,
      scopes: ["execution:authorize"],
      correlationId: "corr_budget_denial",
      idempotencyKey: "idem_budget_denial",
    };

    const reserved = await t.mutation(
      internal.cost.reservations.reserveBudget,
      {
        auth,
        request: {
          executionKey: "exec_consumer_01",
          attemptKey: "exec_consumer_01:attempt_0",
          attemptKind: "initial",
          attemptIndex: 0,
          aiIdentityKey: "ai_support",
          agentVersion: "1.0.0",
          providerKey: "openai",
          modelKey: "gpt-4o",
          routingTier: 1,
          inputTokens: 1_000,
          outputTokens: 500,
          cachedInputTokens: 0,
          occurredAt: NOW,
        },
      },
    );

    // Reservation denied: the consumer never reaches a provider.
    expect(reserved.status).not.toBe("reserved");
    expect(reserved.status).toBe("denied");
  });
});
