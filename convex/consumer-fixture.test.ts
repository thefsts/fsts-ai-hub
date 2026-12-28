/**
 * FSTS AI Hub — Simulated consumer fixture for QUALIVANTA and REGIVANTA.
 *
 * Drives the approved AI Hub interface (`POST /v1/executions/authorize`) as a
 * real consumer would: real ECDSA P-256 signatures, real request envelopes,
 * real Convex persistence, and the real HTTP router. No live provider calls,
 * no billing, and no production data are involved.
 *
 * Each simulated consumer owns an independent tenant, connected system, and
 * service-identity key pair, so the fixture exercises tenant isolation,
 * environment binding, scope binding, replay protection, and emergency
 * controls from the consumer's point of view.
 *
 * Approval and budget limits are NOT enforced at the ingress authorization
 * boundary in this candidate (the ingress emits `allow`/`deny` receipts and
 * does not consult budgets or an approval queue). Those cases are asserted at
 * the contract level and explicitly marked as gaps owned by the approvals
 * (Chat 4) and cost (Chat 3) lanes, so this fixture never overclaims coverage.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { convexTest } from "convex-test";
import { internal } from "./_generated/api";
import schema from "./schema";
import {
  ExecutionAuthorizationDecisionSchema,
  ExecutionAuthorizationRequestSchema,
} from "@fsts/contracts";
import {
  auditEventsFor,
  defaultPayload,
  generateServiceKeyPair,
  postAuthorize,
  registerIdentity,
  seedTenant,
  signedEnvelope,
  type BuildEnvelopeParams,
  type EnvelopeFields,
  type TenantSeed,
  type TestConvex,
} from "./ingressTestSupport";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

interface ConsumerProfile {
  readonly key: "qualivanta" | "regivanta";
  readonly keyId: string;
  readonly orgKey: string;
  readonly orgName: string;
  readonly tenantKey: string;
  readonly tenantName: string;
  readonly systemKey: string;
  readonly systemName: string;
  readonly aiIdentityKey: string;
  readonly workflowKey: string;
  readonly requestedCapability: string;
}

/**
 * QUALIVANTA — certification-request consumer. Owns its own tenant and
 * connected system under the FSTS organization.
 */
const QUALIVANTA: ConsumerProfile = {
  key: "qualivanta",
  keyId: "svc_qualivanta_0001",
  orgKey: "org_fsts",
  orgName: "Full Stack Tech & Solutions",
  tenantKey: "tenant_qualivanta",
  tenantName: "QUALIVANTA",
  systemKey: "sys_qualivanta",
  systemName: "QUALIVANTA",
  aiIdentityKey: "ai_qualivanta_intake",
  workflowKey: "wf_qualivanta_certification",
  requestedCapability: "execution:authorize",
};

/**
 * REGIVANTA — regulatory-handoff consumer. Owns a separate tenant and
 * connected system so cross-tenant claims can be tested in both directions.
 */
const REGIVANTA: ConsumerProfile = {
  key: "regivanta",
  keyId: "svc_regivanta_0001",
  orgKey: "org_regivanta",
  orgName: "REGIVANTA",
  tenantKey: "tenant_regivanta",
  tenantName: "REGIVANTA",
  systemKey: "sys_regivanta",
  systemName: "REGIVANTA",
  aiIdentityKey: "ai_regivanta_handoff",
  workflowKey: "wf_regivanta_handoff",
  requestedCapability: "execution:authorize",
};

const CONSUMERS = [QUALIVANTA, REGIVANTA] as const;

interface ConsumerSetup {
  readonly seed: TenantSeed;
  readonly keys: Awaited<ReturnType<typeof generateServiceKeyPair>>;
  readonly identityId: Awaited<ReturnType<typeof registerIdentity>>;
}

async function setupConsumer(
  t: TestConvex,
  consumer: ConsumerProfile,
): Promise<ConsumerSetup> {
  const seed = await seedTenant(t, {
    orgKey: consumer.orgKey,
    orgName: consumer.orgName,
    tenantKey: consumer.tenantKey,
    tenantName: consumer.tenantName,
    systemKey: consumer.systemKey,
    systemName: consumer.systemName,
  });
  const keys = await generateServiceKeyPair();
  const identityId = await registerIdentity(t, {
    seed,
    keyId: consumer.keyId,
    publicKey: keys.publicKey,
    publicKeyFingerprint: keys.publicKeyFingerprint,
  });
  return { seed, keys, identityId };
}

function consumerPayload(consumer: ConsumerProfile): Record<string, unknown> {
  return {
    ...defaultPayload(),
    aiIdentityKey: consumer.aiIdentityKey,
    workflowKey: consumer.workflowKey,
  };
}

function consumerEnvelopeParams(
  consumer: ConsumerProfile,
  overrides: Partial<EnvelopeFields> = {},
): BuildEnvelopeParams {
  return {
    keyId: consumer.keyId,
    payload: consumerPayload(consumer),
    overrides: {
      organization: consumer.orgKey,
      tenant: consumer.tenantKey,
      connectedSystem: consumer.systemKey,
      requestedCapability: consumer.requestedCapability,
      ...overrides,
    },
  };
}

async function sendConsumer(
  t: TestConvex,
  consumer: ConsumerProfile,
  privateKey: CryptoKey,
  overrides: Partial<EnvelopeFields> = {},
  payload: Record<string, unknown> = consumerPayload(consumer),
) {
  const envelope = await signedEnvelope(
    { ...consumerEnvelopeParams(consumer, overrides), payload },
    privateKey,
  );
  const res = await postAuthorize(t, envelope);
  const body = (await res.json()) as Record<string, unknown>;
  return { envelope, res, body };
}

async function eventsForResponse(t: TestConvex, body: Record<string, unknown>) {
  return await auditEventsFor(t, body.correlationId as string);
}

describe("simulated consumer fixture: QUALIVANTA and REGIVANTA", () => {
  it("authorizes each consumer with its own tenant, system, and capability context", async () => {
    for (const consumer of CONSUMERS) {
      const t = convexTest(schema, modules);
      const { seed, keys } = await setupConsumer(t, consumer);

      const { envelope, res, body } = await sendConsumer(
        t,
        consumer,
        keys.privateKey,
      );

      expect(res.status).toBe(200);
      expect(body.contractVersion).toBe("1.0");
      expect(body.decision).toBe("allow");
      expect(body.reasonCode).toBe("authorized");
      expect(body.policyVersion).toBe("ingress-v1");
      expect(body.correlationId).toBe(envelope.correlationId);
      expect(body.idempotencyKey).toBe(envelope.idempotencyKey);
      expect(body.organizationKey).toBe(consumer.orgKey);
      expect(body.tenantKey).toBe(consumer.tenantKey);
      expect(body.connectedSystemKey).toBe(consumer.systemKey);
      expect(body.environment).toBe("production");
      expect(body.requestedCapability).toBe(consumer.requestedCapability);
      expect(body.authorizedScopes).toEqual([consumer.requestedCapability]);

      const events = await eventsForResponse(t, body);
      expect(events).toHaveLength(1);
      expect(events[0]?.eventType).toBe("execution.authorize.allowed");
      expect(events[0]?.tenantId).toBe(seed.tenantId);
      expect(events[0]?.connectedSystemId).toBe(seed.systemId);
      expect(events[0]?.actorKey).toBe(consumer.keyId);
      expect(events[0]?.reasonCode).toBe("authorized");
    }
  });

  it("denies a request signed with the wrong key without consuming nonce or idempotency state", async () => {
    for (const consumer of CONSUMERS) {
      const t = convexTest(schema, modules);
      await setupConsumer(t, consumer);
      const wrongKey = await generateServiceKeyPair();

      const { res, body } = await sendConsumer(
        t,
        consumer,
        wrongKey.privateKey,
      );

      expect(res.status).toBe(401);
      expect(body.reasonCode).toBe("authentication_failed");
      const events = await eventsForResponse(t, body);
      expect(events[0]?.reasonCode).toBe("invalid_signature");

      const nonces = await t.run((ctx) =>
        ctx.db.query("serviceRequestNonces").collect(),
      );
      const idempotency = await t.run((ctx) =>
        ctx.db.query("ingressIdempotencyRecords").collect(),
      );
      expect(nonces).toHaveLength(0);
      expect(idempotency).toHaveLength(0);
    }
  });

  it("denies a tampered payload whose digest no longer matches the signed body", async () => {
    for (const consumer of CONSUMERS) {
      const t = convexTest(schema, modules);
      const { keys } = await setupConsumer(t, consumer);

      const { res, body } = await sendConsumer(t, consumer, keys.privateKey, {
        payload: { ...consumerPayload(consumer), maximumCostMicros: 999_999 },
      });

      expect(res.status).toBe(401);
      expect(body.reasonCode).toBe("authentication_failed");
      const events = await eventsForResponse(t, body);
      expect(events[0]?.reasonCode).toBe("body_digest_mismatch");
    }
  });

  it("denies a replayed nonce from the same consumer", async () => {
    for (const consumer of CONSUMERS) {
      const t = convexTest(schema, modules);
      const { keys } = await setupConsumer(t, consumer);

      const first = await sendConsumer(t, consumer, keys.privateKey);
      expect(first.res.status).toBe(200);

      const second = await sendConsumer(t, consumer, keys.privateKey, {
        nonce: first.envelope.nonce,
      });
      expect(second.res.status).toBe(401);
      expect(second.body.reasonCode).toBe("replay_detected");
      const events = await eventsForResponse(t, second.body);
      expect(events[0]?.reasonCode).toBe("replay_detected");
    }
  });

  it("denies a consumer whose identity lacks the requested capability scope", async () => {
    const t = convexTest(schema, modules);
    const consumer = QUALIVANTA;
    const seed = await seedTenant(t, {
      orgKey: consumer.orgKey,
      orgName: consumer.orgName,
      tenantKey: consumer.tenantKey,
      tenantName: consumer.tenantName,
      systemKey: consumer.systemKey,
      systemName: consumer.systemName,
    });
    const keys = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed,
      keyId: consumer.keyId,
      publicKey: keys.publicKey,
      publicKeyFingerprint: keys.publicKeyFingerprint,
      scopes: ["execution:read"],
    });

    const { res, body } = await sendConsumer(t, consumer, keys.privateKey);
    expect(res.status).toBe(403);
    expect(body.reasonCode).toBe("authorization_denied");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("missing_scope");
  });

  it("isolates tenants: neither consumer can act for the other's tenant", async () => {
    const t = convexTest(schema, modules);
    const qualivanta = await setupConsumer(t, QUALIVANTA);
    const regivanta = await setupConsumer(t, REGIVANTA);

    const qualivantaClaimingRegivanta = await sendConsumer(
      t,
      QUALIVANTA,
      qualivanta.keys.privateKey,
      {
        organization: REGIVANTA.orgKey,
        tenant: REGIVANTA.tenantKey,
        connectedSystem: REGIVANTA.systemKey,
      },
    );
    expect(qualivantaClaimingRegivanta.res.status).toBe(403);
    expect(qualivantaClaimingRegivanta.body.reasonCode).toBe(
      "authorization_denied",
    );
    expect(
      (await eventsForResponse(t, qualivantaClaimingRegivanta.body))[0]
        ?.reasonCode,
    ).toBe("tenant_not_allowed");

    const regivantaClaimingQualivanta = await sendConsumer(
      t,
      REGIVANTA,
      regivanta.keys.privateKey,
      {
        organization: QUALIVANTA.orgKey,
        tenant: QUALIVANTA.tenantKey,
        connectedSystem: QUALIVANTA.systemKey,
      },
    );
    expect(regivantaClaimingQualivanta.res.status).toBe(403);
    expect(regivantaClaimingQualivanta.body.reasonCode).toBe(
      "authorization_denied",
    );
    expect(
      (await eventsForResponse(t, regivantaClaimingQualivanta.body))[0]
        ?.reasonCode,
    ).toBe("tenant_not_allowed");
  });

  it("denies a consumer claiming a different environment than its identity", async () => {
    for (const consumer of CONSUMERS) {
      const t = convexTest(schema, modules);
      const { keys } = await setupConsumer(t, consumer);

      const { res, body } = await sendConsumer(t, consumer, keys.privateKey, {
        environment: "staging",
      });
      expect(res.status).toBe(403);
      const events = await eventsForResponse(t, body);
      expect(events[0]?.reasonCode).toBe("environment_not_allowed");
    }
  });

  it("denies both consumers during a global emergency stop and recovers after lift", async () => {
    const t = convexTest(schema, modules);
    const qualivanta = await setupConsumer(t, QUALIVANTA);
    const regivanta = await setupConsumer(t, REGIVANTA);

    await t.mutation(internal.emergencyControls.engage, {
      scope: "global",
      targetKey: "global",
      reason: "simulated incident",
      issuedBy: "fixture",
      correlationId: "corr_fixture_global_stop",
    });

    for (const [consumer, setup] of [
      [QUALIVANTA, qualivanta],
      [REGIVANTA, regivanta],
    ] as const) {
      const stopped = await sendConsumer(t, consumer, setup.keys.privateKey);
      expect(stopped.res.status).toBe(403);
      expect(stopped.body.reasonCode).toBe("emergency_stop");
      const events = await eventsForResponse(t, stopped.body);
      expect(events[0]?.reasonCode).toBe("global_stop");
    }

    await t.mutation(internal.emergencyControls.lift, {
      scope: "global",
      targetKey: "global",
      liftedBy: "fixture",
      correlationId: "corr_fixture_global_lift",
    });

    const resumed = await sendConsumer(
      t,
      QUALIVANTA,
      qualivanta.keys.privateKey,
    );
    expect(resumed.res.status).toBe(200);
  });

  it("scopes a tenant emergency stop to one consumer without affecting the other", async () => {
    const t = convexTest(schema, modules);
    const qualivanta = await setupConsumer(t, QUALIVANTA);
    const regivanta = await setupConsumer(t, REGIVANTA);

    await t.mutation(internal.emergencyControls.engage, {
      scope: "tenant",
      targetKey: qualivanta.seed.tenantId,
      reason: "qualivanta incident",
      issuedBy: "fixture",
      correlationId: "corr_fixture_tenant_stop",
    });

    const stopped = await sendConsumer(
      t,
      QUALIVANTA,
      qualivanta.keys.privateKey,
    );
    expect(stopped.res.status).toBe(403);
    expect(stopped.body.reasonCode).toBe("emergency_stop");
    const stoppedEvents = await eventsForResponse(t, stopped.body);
    expect(stoppedEvents[0]?.reasonCode).toBe("tenant_suspended");

    const unaffected = await sendConsumer(
      t,
      REGIVANTA,
      regivanta.keys.privateKey,
    );
    expect(unaffected.res.status).toBe(200);
    expect(unaffected.body.decision).toBe("allow");
  });

  it("documents that approval and budget limits are contract-level, not enforced at ingress", async () => {
    // The approved contract supports an approval decision and a cost ceiling.
    const request = ExecutionAuthorizationRequestSchema.parse({
      contractVersion: "1.0",
      organizationKey: QUALIVANTA.orgKey,
      tenantKey: QUALIVANTA.tenantKey,
      connectedSystemKey: QUALIVANTA.systemKey,
      ownershipKind: "fsts_owned",
      environment: "production",
      aiIdentityKey: QUALIVANTA.aiIdentityKey,
      agentVersion: "1.0.0",
      workflowKey: QUALIVANTA.workflowKey,
      requestedCapability: QUALIVANTA.requestedCapability,
      dataClassification: "internal",
      maximumCostMicros: 250_000,
      currency: "usd",
      correlationId: "corr_fixture_contract",
      idempotencyKey: "idem_fixture_contract",
      requestedAt: 1_700_000_000_000,
    });
    expect(request.currency).toBe("USD");

    const approvalDecision = ExecutionAuthorizationDecisionSchema.parse({
      contractVersion: "1.0",
      decision: "require_approval",
      reasonCode: "approval_required",
      policyVersion: "ingress-v1",
      approvedProviderKeys: [],
      approvedModelKeys: [],
      effectiveMaximumCostMicros: 250_000,
      correlationId: "corr_fixture_contract",
      expiresAt: 1_700_000_060_000,
    });
    expect(approvalDecision.decision).toBe("require_approval");

    // The live ingress emits an allow receipt that does NOT carry the approval
    // or budget-ceiling fields, and does not reject an over-limit maximum cost.
    // This is the documented gap owned by the approvals (Chat 4) and cost
    // (Chat 3) lanes; the fixture asserts current behavior so it cannot
    // silently overclaim enforcement.
    const t = convexTest(schema, modules);
    const { keys } = await setupConsumer(t, QUALIVANTA);
    const { res, body } = await sendConsumer(
      t,
      QUALIVANTA,
      keys.privateKey,
      {},
      { ...consumerPayload(QUALIVANTA), maximumCostMicros: 999_999_999 },
    );
    expect(res.status).toBe(200);
    expect(body.decision).toBe("allow");
    expect(body).not.toHaveProperty("effectiveMaximumCostMicros");
    expect(body).not.toHaveProperty("approvedProviderKeys");
    expect(body).not.toHaveProperty("approvedModelKeys");
  });
});
