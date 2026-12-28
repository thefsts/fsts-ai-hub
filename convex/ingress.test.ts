/**
 * FSTS AI Hub — End-to-end governed ingress tests.
 *
 * Exercises `POST /v1/executions/authorize` through the real Convex HTTP
 * router, real ECDSA P-256 signatures, and the real persistence layer. Covers
 * signature and body integrity, freshness, nonce replay, idempotency, identity
 * lifecycle, tenant/system/environment/scope binding, rotation, rate limiting,
 * emergency controls, audit integrity and redaction, request framing, and
 * bounded cleanup.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { convexTest } from "convex-test";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { internal } from "./_generated/api";
import { AUDIT_CHAIN_GENESIS, computeAuditIntegrityHash } from "./lib/audit";
import { canonicalDigest } from "./lib/canonical";
import {
  CLEANUP_BATCH_LIMIT,
  MAX_BODY_BYTES,
  MAX_CLOCK_SKEW_MS,
  NONCE_TTL_MS,
  RECEIPT_TTL_MS,
} from "./lib/config";
import {
  allAuditEvents,
  allIdempotencyRecords,
  allNonces,
  allRateLimitBuckets,
  auditEventsFor,
  defaultPayload,
  generateServiceKeyPair,
  newIdempotencyKey,
  newNonce,
  postAuthorize,
  registerIdentity,
  seedTenant,
  signedEnvelope,
  type BuildEnvelopeParams,
  type TenantSeed,
  type TestConvex,
} from "./ingressTestSupport";

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

const KEY_ID = "svc_fsts_core_0001";
const SUCCESSOR_KEY_ID = "svc_fsts_core_0002";

async function setupIngress(t: TestConvex, keyId = KEY_ID) {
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

async function sendSigned(
  t: TestConvex,
  privateKey: CryptoKey,
  params: BuildEnvelopeParams,
) {
  const envelope = await signedEnvelope(params, privateKey);
  const res = await postAuthorize(t, envelope);
  const body = await readJson(res);
  return { envelope, res, body };
}

async function addTenant(
  t: TestConvex,
  orgId: Id<"organizations">,
  tenantKey: string,
): Promise<Id<"tenants">> {
  return await t.run(async (ctx) =>
    ctx.db.insert("tenants", {
      organizationId: orgId,
      externalKey: tenantKey,
      name: tenantKey,
      ownershipKind: "fsts_owned",
      status: "active",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  );
}

async function addSystem(
  t: TestConvex,
  tenantId: Id<"tenants">,
  systemKey: string,
): Promise<Id<"connectedSystems">> {
  return await t.run(async (ctx) =>
    ctx.db.insert("connectedSystems", {
      tenantId,
      externalKey: systemKey,
      displayName: systemKey,
      ownershipKind: "fsts_owned",
      environment: "production",
      status: "active",
      createdAt: Date.now(),
      updatedAt: Date.now(),
    }),
  );
}

async function eventsForResponse(t: TestConvex, body: Record<string, unknown>) {
  return await auditEventsFor(t, body.correlationId as string);
}

describe("authorize endpoint: accepted requests", () => {
  it("returns a redacted versioned receipt and persists nonce, idempotency, last-used, and audit", async () => {
    const t = convexTest(schema, modules);
    const { seed, keys, identityId } = await setupIngress(t);
    const { envelope, res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });

    expect(res.status).toBe(200);
    expect(body.contractVersion).toBe("1.0");
    expect(body.decision).toBe("allow");
    expect(body.reasonCode).toBe("authorized");
    expect(body.policyVersion).toBe("ingress-v1");
    expect(body.correlationId).toBe(envelope.correlationId);
    expect(body.idempotencyKey).toBe(envelope.idempotencyKey);
    expect(body.organizationKey).toBe("org_fsts");
    expect(body.tenantKey).toBe("tenant_fsts");
    expect(body.connectedSystemKey).toBe("sys_fsts_core");
    expect(body.environment).toBe("production");
    expect(body.requestedCapability).toBe("execution:authorize");
    expect(body.authorizedScopes).toEqual(["execution:authorize"]);
    expect(typeof body.issuedAt).toBe("number");
    expect(body.expiresAt).toBe((body.issuedAt as number) + RECEIPT_TTL_MS);
    expect(body).not.toHaveProperty("replayed");

    // Security headers.
    expect(res.headers.get("Cache-Control")).toBe("no-store");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("Content-Type")).toBe("application/json");

    // The receipt never leaks signing material, the nonce, or the payload.
    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain(envelope.signature);
    expect(serialized).not.toContain(envelope.nonce);
    expect(serialized).not.toContain(keys.publicKey);
    expect(serialized).not.toContain("ai_support");

    // Nonce row is scoped to identity + tenant + system.
    const nonces = await allNonces(t);
    expect(nonces).toHaveLength(1);
    const nonce = nonces[0]!;
    expect(nonce.nonce).toBe(envelope.nonce);
    expect(nonce.scopeKey).toBe(
      `nonce:${identityId}|${seed.tenantId}|${seed.systemId}`,
    );
    expect(nonce.expiresAt).toBe(nonce.claimedAt + NONCE_TTL_MS);
    expect(nonce.correlationId).toBe(envelope.correlationId);

    // Idempotency record stores only a digest and the redacted receipt.
    const records = await allIdempotencyRecords(t);
    expect(records).toHaveLength(1);
    const record = records[0]!;
    expect(record.idempotencyKey).toBe(envelope.idempotencyKey);
    expect(record.requestDigest).toMatch(/^[a-f0-9]{64}$/);
    expect(record.status).toBe("completed");
    expect(record.receipt.decision).toBe("allow");

    // Last-used timestamp is updated.
    const identity = await t.run((ctx) => ctx.db.get(identityId));
    expect(typeof identity?.lastUsedAt).toBe("number");

    // Audit event is attributed and integrity-hashed.
    const events = await eventsForResponse(t, body);
    expect(events).toHaveLength(1);
    const event = events[0]!;
    expect(event.eventType).toBe("execution.authorize.allowed");
    expect(event.tenantId).toBe(seed.tenantId);
    expect(event.connectedSystemId).toBe(seed.systemId);
    expect(event.environment).toBe("production");
    expect(event.actorType).toBe("service");
    expect(event.actorKey).toBe(KEY_ID);
    expect(event.outcome).toBe("allowed");
    expect(event.reasonCode).toBe("authorized");
    expect(event.policyVersion).toBe("ingress-v1");
    expect(event.metadata).toEqual({ capability: "execution:authorize" });
    expect(event.previousHash).toBe(AUDIT_CHAIN_GENESIS);
    const recomputed = await computeAuditIntegrityHash({
      previousHash: event.previousHash!,
      tenantId: event.tenantId ?? null,
      connectedSystemId: event.connectedSystemId ?? null,
      correlationId: event.correlationId,
      eventType: event.eventType,
      actorKey: event.actorKey,
      outcome: event.outcome,
      reasonCode: event.reasonCode,
      policyVersion: event.policyVersion ?? null,
      environment: event.environment ?? null,
      metadata: event.metadata ?? {},
      occurredAt: event.occurredAt,
    });
    expect(event.integrityHash).toBe(recomputed);
  });

  it("accepts timestamps within the configured clock skew in both directions", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const past = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      timestamp: Date.now() - 60_000,
    });
    expect(past.res.status).toBe(200);

    const future = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      timestamp: Date.now() + 60_000,
    });
    expect(future.res.status).toBe(200);
  });
});

describe("authorize endpoint: signature and body integrity", () => {
  it("rejects an invalid signature and consumes no nonce, idempotency, or rate-limit state", async () => {
    const t = convexTest(schema, modules);
    await setupIngress(t);
    const wrongKey = await generateServiceKeyPair();

    const { res, body } = await sendSigned(t, wrongKey.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");

    const events = await eventsForResponse(t, body);
    expect(events).toHaveLength(1);
    expect(events[0]?.reasonCode).toBe("invalid_signature");
    expect(events[0]?.metadata).toEqual({ stage: "signature_verification" });

    expect(await allNonces(t)).toHaveLength(0);
    expect(await allIdempotencyRecords(t)).toHaveLength(0);
    expect(await allRateLimitBuckets(t)).toHaveLength(0);
  });

  it("rejects a body digest mismatch", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: {
        payload: { ...defaultPayload(), maximumCostMicros: 999_999 },
      },
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("body_digest_mismatch");
    expect(events[0]?.metadata).toEqual({ stage: "body_digest" });
  });

  it("rejects a tampered body with a recomputed digest that was not re-signed", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const envelope = await signedEnvelope({ keyId: KEY_ID }, keys.privateKey);
    const tamperedPayload = { ...defaultPayload(), maximumCostMicros: 1 };
    const tamperedDigest = await canonicalDigest(tamperedPayload);
    const tampered = {
      ...envelope,
      payload: tamperedPayload,
      bodyDigest: tamperedDigest,
    };

    const res = await postAuthorize(t, tampered);
    const body = await readJson(res);
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("invalid_signature");
    expect(events[0]?.metadata).toEqual({ stage: "signature_verification" });
  });

  it("rejects a tampered method", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { method: "GET" },
    });
    expect(res.status).toBe(400);
    expect(body.reasonCode).toBe("invalid_request");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("method_mismatch");
    expect(events[0]?.metadata).toEqual({ stage: "method_binding" });
  });

  it("rejects a tampered path", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { path: "/v1/executions/other" },
    });
    expect(res.status).toBe(400);
    expect(body.reasonCode).toBe("invalid_request");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("path_mismatch");
    expect(events[0]?.metadata).toEqual({ stage: "path_binding" });
  });

  it("rejects an unsupported signing algorithm", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { algorithm: "rsa-pss-sha256" },
    });
    expect(res.status).toBe(400);
    expect(body.reasonCode).toBe("unsupported_algorithm");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("unsupported_algorithm");
    expect(events[0]?.metadata).toEqual({ stage: "envelope" });
  });
});

describe("authorize endpoint: freshness", () => {
  it("rejects a stale timestamp", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      timestamp: Date.now() - MAX_CLOCK_SKEW_MS - 60_000,
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("request_expired");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("stale_timestamp");
    expect(events[0]?.metadata).toEqual({ stage: "freshness" });
    expect(events[0]?.tenantId).toBeDefined();
  });

  it("rejects an unreasonably far-future timestamp", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      timestamp: Date.now() + MAX_CLOCK_SKEW_MS + 60_000,
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("request_not_yet_valid");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("future_timestamp");
    expect(events[0]?.metadata).toEqual({ stage: "freshness" });
  });
});

describe("authorize endpoint: nonce replay protection", () => {
  it("rejects a replayed nonce", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const first = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(first.res.status).toBe(200);

    const second = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      payload: { ...defaultPayload(), maximumCostMicros: 1 },
      overrides: { nonce: first.envelope.nonce },
    });
    expect(second.res.status).toBe(401);
    expect(second.body.reasonCode).toBe("replay_detected");

    const events = await eventsForResponse(t, second.body);
    expect(events[0]?.reasonCode).toBe("replay_detected");
  });

  it("allows only one of two concurrent requests sharing a nonce", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const nonce = newNonce();
    const first = await signedEnvelope(
      { keyId: KEY_ID, overrides: { nonce } },
      keys.privateKey,
    );
    const second = await signedEnvelope(
      {
        keyId: KEY_ID,
        payload: { ...defaultPayload(), maximumCostMicros: 1 },
        overrides: { nonce },
      },
      keys.privateKey,
    );

    const responses = await Promise.all([
      postAuthorize(t, first),
      postAuthorize(t, second),
    ]);
    const statuses = responses.map((res) => res.status).sort((a, b) => a - b);
    expect(statuses).toEqual([200, 401]);

    const denied = responses.find((res) => res.status === 401)!;
    const deniedBody = await readJson(denied);
    expect(deniedBody.reasonCode).toBe("replay_detected");

    expect(await allNonces(t)).toHaveLength(1);
    expect(await allIdempotencyRecords(t)).toHaveLength(1);
  });

  it("scopes nonces to the service identity, tenant, and connected system", async () => {
    const t = convexTest(schema, modules);
    const seedA = await seedTenant(t);
    const seedB = await seedTenant(t, {
      orgKey: "org_b",
      orgName: "Org B",
      tenantKey: "tenant_b",
      tenantName: "Tenant B",
      systemKey: "sys_b",
      systemName: "System B",
    });
    const keysA = await generateServiceKeyPair();
    const keysB = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed: seedA,
      keyId: KEY_ID,
      publicKey: keysA.publicKey,
      publicKeyFingerprint: keysA.publicKeyFingerprint,
    });
    await registerIdentity(t, {
      seed: seedB,
      keyId: "svc_b_0001",
      publicKey: keysB.publicKey,
      publicKeyFingerprint: keysB.publicKeyFingerprint,
    });

    const nonce = newNonce();
    const a = await sendSigned(t, keysA.privateKey, {
      keyId: KEY_ID,
      overrides: { nonce },
    });
    expect(a.res.status).toBe(200);

    const b = await sendSigned(t, keysB.privateKey, {
      keyId: "svc_b_0001",
      overrides: {
        nonce,
        organization: "org_b",
        tenant: "tenant_b",
        connectedSystem: "sys_b",
      },
    });
    expect(b.res.status).toBe(200);

    const nonces = await allNonces(t);
    expect(nonces).toHaveLength(2);
    expect(new Set(nonces.map((row) => row.scopeKey)).size).toBe(2);
  });

  it("retains nonces long enough that cleanup cannot reopen a valid replay window", async () => {
    expect(NONCE_TTL_MS).toBeGreaterThanOrEqual(2 * MAX_CLOCK_SKEW_MS);

    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    const { res } = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(res.status).toBe(200);

    const nonces = await allNonces(t);
    expect(nonces).toHaveLength(1);
    expect(nonces[0]!.expiresAt).toBe(nonces[0]!.claimedAt + NONCE_TTL_MS);
  });
});

describe("authorize endpoint: idempotency", () => {
  it("returns the prior receipt for the same key and canonical request", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    const idempotencyKey = newIdempotencyKey();

    const first = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { idempotencyKey },
    });
    expect(first.res.status).toBe(200);
    expect(first.body).not.toHaveProperty("replayed");

    const second = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { idempotencyKey },
    });
    expect(second.res.status).toBe(200);
    expect(second.body.replayed).toBe(true);
    expect(second.body.issuedAt).toBe(first.body.issuedAt);
    expect(second.body.expiresAt).toBe(first.body.expiresAt);
    expect(second.body.correlationId).toBe(first.body.correlationId);

    expect(await allIdempotencyRecords(t)).toHaveLength(1);

    const events = await auditEventsFor(t, second.envelope.correlationId);
    expect(events).toHaveLength(1);
    expect(events[0]?.eventType).toBe("execution.authorize.allowed");
    expect(events[0]?.reasonCode).toBe("idempotency_replay");
    expect(events[0]?.metadata).toEqual({ replayed: "true" });
  });

  it("rejects the same key with a different canonical request", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    const idempotencyKey = newIdempotencyKey();

    const first = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { idempotencyKey },
    });
    expect(first.res.status).toBe(200);

    const second = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      payload: { ...defaultPayload(), maximumCostMicros: 1 },
      overrides: { idempotencyKey },
    });
    expect(second.res.status).toBe(409);
    expect(second.body.reasonCode).toBe("idempotency_conflict");

    const events = await eventsForResponse(t, second.body);
    expect(events[0]?.reasonCode).toBe("idempotency_conflict");
  });
});

describe("authorize endpoint: identity lifecycle", () => {
  it("rejects an expired identity", async () => {
    const t = convexTest(schema, modules);
    const seed = await seedTenant(t);
    const keys = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed,
      keyId: KEY_ID,
      publicKey: keys.publicKey,
      publicKeyFingerprint: keys.publicKeyFingerprint,
      expiresAt: Date.now() - 1_000,
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("identity_expired");
  });

  it("rejects a revoked identity", async () => {
    const t = convexTest(schema, modules);
    const { keys, identityId } = await setupIngress(t);
    await t.mutation(internal.serviceIdentities.revoke, {
      id: identityId,
      reason: "test revocation",
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("identity_revoked");
  });

  it("rejects a suspended identity and accepts it again after activation", async () => {
    const t = convexTest(schema, modules);
    const { keys, identityId } = await setupIngress(t);
    await t.mutation(internal.serviceIdentities.suspend, {
      id: identityId,
      reason: "test suspension",
    });

    const suspended = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(suspended.res.status).toBe(403);
    expect(suspended.body.reasonCode).toBe("authorization_denied");
    const events = await eventsForResponse(t, suspended.body);
    expect(events[0]?.reasonCode).toBe("identity_suspended");

    await t.mutation(internal.serviceIdentities.activate, {
      id: identityId,
    });
    const active = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(active.res.status).toBe(200);
  });

  it("rejects a disabled identity", async () => {
    const t = convexTest(schema, modules);
    const { keys, identityId } = await setupIngress(t);
    await t.run(async (ctx) => {
      await ctx.db.patch(identityId, { status: "disabled" });
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("identity_disabled");
  });

  it("rejects an unknown key ID and leaves the audit event unattributed", async () => {
    const t = convexTest(schema, modules);
    await setupIngress(t);
    const keys = await generateServiceKeyPair();

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: "svc_unknown_0001",
    });
    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");
    const events = await eventsForResponse(t, body);
    expect(events).toHaveLength(1);
    expect(events[0]?.reasonCode).toBe("unknown_service_identity");
    expect(events[0]?.tenantId).toBeUndefined();
    expect(events[0]?.metadata).toEqual({ stage: "identity_lookup" });
  });
});

describe("authorize endpoint: tenant, system, environment, and scope binding", () => {
  it("rejects a different tenant in the same organization", async () => {
    const t = convexTest(schema, modules);
    const { seed, keys } = await setupIngress(t);
    await addTenant(t, seed.orgId, "tenant_other");

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { tenant: "tenant_other" },
    });
    expect(res.status).toBe(403);
    expect(body.reasonCode).toBe("authorization_denied");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("tenant_not_allowed");
  });

  it("rejects an unknown tenant in the same organization", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { tenant: "tenant_missing" },
    });
    expect(res.status).toBe(403);
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("unknown_tenant");
  });

  it("rejects a different connected system in the same tenant", async () => {
    const t = convexTest(schema, modules);
    const { seed, keys } = await setupIngress(t);
    await addSystem(t, seed.tenantId, "sys_other");

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { connectedSystem: "sys_other" },
    });
    expect(res.status).toBe(403);
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("connected_system_not_allowed");
  });

  it("rejects an unknown connected system in the same tenant", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { connectedSystem: "sys_missing" },
    });
    expect(res.status).toBe(403);
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("unknown_connected_system");
  });

  it("rejects a cross-organization tenant claim", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    await seedTenant(t, {
      orgKey: "org_b",
      orgName: "Org B",
      tenantKey: "tenant_b",
      tenantName: "Tenant B",
      systemKey: "sys_b",
      systemName: "System B",
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: {
        organization: "org_b",
        tenant: "tenant_b",
        connectedSystem: "sys_b",
      },
    });
    expect(res.status).toBe(403);
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("tenant_not_allowed");
  });

  it("rejects a different environment", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
      overrides: { environment: "staging" },
    });
    expect(res.status).toBe(403);
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("environment_not_allowed");
  });

  it("rejects a request for a capability outside the identity scopes", async () => {
    const t = convexTest(schema, modules);
    const seed = await seedTenant(t);
    const keys = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed,
      keyId: KEY_ID,
      publicKey: keys.publicKey,
      publicKeyFingerprint: keys.publicKeyFingerprint,
      scopes: ["execution:read"],
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(403);
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("missing_scope");
  });

  it("denies cross-tenant key use in both directions", async () => {
    const t = convexTest(schema, modules);
    const seedA = await seedTenant(t);
    const seedB = await seedTenant(t, {
      orgKey: "org_b",
      orgName: "Org B",
      tenantKey: "tenant_b",
      tenantName: "Tenant B",
      systemKey: "sys_b",
      systemName: "System B",
    });
    const keysA = await generateServiceKeyPair();
    const keysB = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed: seedA,
      keyId: KEY_ID,
      publicKey: keysA.publicKey,
      publicKeyFingerprint: keysA.publicKeyFingerprint,
    });
    await registerIdentity(t, {
      seed: seedB,
      keyId: "svc_b_0001",
      publicKey: keysB.publicKey,
      publicKeyFingerprint: keysB.publicKeyFingerprint,
    });

    const aUsingB = await sendSigned(t, keysA.privateKey, {
      keyId: KEY_ID,
      overrides: {
        organization: "org_b",
        tenant: "tenant_b",
        connectedSystem: "sys_b",
      },
    });
    expect(aUsingB.res.status).toBe(403);
    expect((await eventsForResponse(t, aUsingB.body))[0]?.reasonCode).toBe(
      "tenant_not_allowed",
    );

    const bUsingA = await sendSigned(t, keysB.privateKey, {
      keyId: "svc_b_0001",
      overrides: {
        organization: "org_fsts",
        tenant: "tenant_fsts",
        connectedSystem: "sys_fsts_core",
      },
    });
    expect(bUsingA.res.status).toBe(403);
    expect((await eventsForResponse(t, bUsingA.body))[0]?.reasonCode).toBe(
      "tenant_not_allowed",
    );
  });

  it("denies a suspended tenant", async () => {
    const t = convexTest(schema, modules);
    const seed = await seedTenant(t, { tenantStatus: "suspended" });
    const keys = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed,
      keyId: KEY_ID,
      publicKey: keys.publicKey,
      publicKeyFingerprint: keys.publicKeyFingerprint,
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(403);
    expect(body.reasonCode).toBe("emergency_stop");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("tenant_suspended");
  });

  it("denies a suspended connected system", async () => {
    const t = convexTest(schema, modules);
    const seed = await seedTenant(t, { systemStatus: "suspended" });
    const keys = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed,
      keyId: KEY_ID,
      publicKey: keys.publicKey,
      publicKeyFingerprint: keys.publicKeyFingerprint,
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(403);
    expect(body.reasonCode).toBe("emergency_stop");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("system_suspended");
  });
});

describe("authorize endpoint: key rotation", () => {
  it("accepts both the old and successor keys during the grace window", async () => {
    const t = convexTest(schema, modules);
    const { keys, identityId } = await setupIngress(t);
    const successor = await generateServiceKeyPair();

    await t.mutation(internal.serviceIdentities.rotate, {
      id: identityId,
      successorKeyId: SUCCESSOR_KEY_ID,
      newPublicKey: successor.publicKey,
      newPublicKeyFingerprint: successor.publicKeyFingerprint,
      graceEndsAt: Date.now() + 60_000,
      correlationId: "corr_rotate_overlap",
    });

    const oldKey = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(oldKey.res.status).toBe(200);

    const newKey = await sendSigned(t, successor.privateKey, {
      keyId: SUCCESSOR_KEY_ID,
    });
    expect(newKey.res.status).toBe(200);
  });

  it("rejects the old key after the rotation grace window while the successor still works", async () => {
    const t = convexTest(schema, modules);
    const { keys, identityId } = await setupIngress(t);
    const successor = await generateServiceKeyPair();

    await t.mutation(internal.serviceIdentities.rotate, {
      id: identityId,
      successorKeyId: SUCCESSOR_KEY_ID,
      newPublicKey: successor.publicKey,
      newPublicKeyFingerprint: successor.publicKeyFingerprint,
      graceEndsAt: Date.now() - 1_000,
      correlationId: "corr_rotate_expired",
    });

    const oldKey = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(oldKey.res.status).toBe(401);
    expect(oldKey.body.reasonCode).toBe("authentication_failed");
    const events = await eventsForResponse(t, oldKey.body);
    expect(events[0]?.reasonCode).toBe("key_rotation_expired");

    const newKey = await sendSigned(t, successor.privateKey, {
      keyId: SUCCESSOR_KEY_ID,
    });
    expect(newKey.res.status).toBe(200);
  });
});

describe("authorize endpoint: rate limiting", () => {
  it("enforces a per-identity limit without partially consuming other scopes", async () => {
    const t = convexTest(schema, modules);
    const { keys, identityId } = await setupIngress(t);
    await t.mutation(internal.rateLimits.setPolicy, {
      scope: "service_identity",
      targetKey: identityId,
      limit: 2,
      windowMs: 60_000,
    });

    const first = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(first.res.status).toBe(200);
    const second = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(second.res.status).toBe(200);

    const third = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(third.res.status).toBe(429);
    expect(third.body.reasonCode).toBe("rate_limited");
    const retryAfter = third.body.retryAfterSeconds as number;
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(third.res.headers.get("Retry-After")).toBe(String(retryAfter));

    const events = await eventsForResponse(t, third.body);
    expect(events[0]?.reasonCode).toBe("rate_limited");
    expect(events[0]?.metadata).toEqual({ scope: "service_identity" });

    // The denied request claimed no nonce and created no idempotency record.
    expect(await allNonces(t)).toHaveLength(2);
    expect(await allIdempotencyRecords(t)).toHaveLength(2);

    // No other scope's counter was incremented by the denied request.
    const buckets = await allRateLimitBuckets(t);
    for (const bucket of buckets) {
      expect(bucket.count).toBe(2);
    }
  });

  it("enforces limits at the tenant, connected-system, capability, and global scopes", async () => {
    const cases: Array<{
      scope: "tenant" | "connected_system" | "capability" | "global";
      target: (seed: TenantSeed) => string;
    }> = [
      { scope: "tenant", target: (seed) => seed.tenantId },
      { scope: "connected_system", target: (seed) => seed.systemId },
      { scope: "capability", target: () => "execution:authorize" },
      { scope: "global", target: () => "global" },
    ];

    for (const testCase of cases) {
      const t = convexTest(schema, modules);
      const { seed, keys } = await setupIngress(t);
      await t.mutation(internal.rateLimits.setPolicy, {
        scope: testCase.scope,
        targetKey: testCase.target(seed),
        limit: 1,
        windowMs: 60_000,
      });

      const first = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
      expect(first.res.status).toBe(200);

      const second = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
      expect(second.res.status).toBe(429);
      expect(second.body.reasonCode).toBe("rate_limited");
      const events = await eventsForResponse(t, second.body);
      expect(events[0]?.metadata).toEqual({ scope: testCase.scope });
    }
  });

  it("validates and manages persisted rate-limit policies", async () => {
    const t = convexTest(schema, modules);

    await expect(
      t.mutation(internal.rateLimits.setPolicy, {
        scope: "global",
        targetKey: "global",
        limit: -1,
        windowMs: 60_000,
      }),
    ).rejects.toThrow(/limit must be a non-negative integer/);

    await expect(
      t.mutation(internal.rateLimits.setPolicy, {
        scope: "global",
        targetKey: "global",
        limit: 10,
        windowMs: 0,
      }),
    ).rejects.toThrow(/windowMs must be a positive integer/);

    await t.mutation(internal.rateLimits.setPolicy, {
      scope: "global",
      targetKey: "global",
      limit: 10,
      windowMs: 60_000,
    });
    const policy = await t.query(internal.rateLimits.getPolicy, {
      scope: "global",
      targetKey: "global",
    });
    expect(policy?.limit).toBe(10);
    expect(policy?.status).toBe("active");

    await t.mutation(internal.rateLimits.clearPolicy, {
      scope: "global",
      targetKey: "global",
    });
    const cleared = await t.query(internal.rateLimits.getPolicy, {
      scope: "global",
      targetKey: "global",
    });
    expect(cleared).toBeNull();
  });
});

describe("authorize endpoint: emergency controls", () => {
  it("denies every request during a global stop and recovers after the lift", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    await t.mutation(internal.emergencyControls.engage, {
      scope: "global",
      targetKey: "global",
      reason: "incident",
      issuedBy: "ops",
      correlationId: "corr_global_stop",
    });

    const stopped = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(stopped.res.status).toBe(403);
    expect(stopped.body.reasonCode).toBe("emergency_stop");
    const events = await eventsForResponse(t, stopped.body);
    expect(events[0]?.reasonCode).toBe("global_stop");

    await t.mutation(internal.emergencyControls.lift, {
      scope: "global",
      targetKey: "global",
      liftedBy: "ops",
      correlationId: "corr_global_lift",
    });

    const resumed = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(resumed.res.status).toBe(200);
  });

  it("lets a global stop override a rate-limit allowance of zero", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    await t.mutation(internal.rateLimits.setPolicy, {
      scope: "global",
      targetKey: "global",
      limit: 0,
      windowMs: 60_000,
    });
    await t.mutation(internal.emergencyControls.engage, {
      scope: "global",
      targetKey: "global",
      reason: "incident",
      issuedBy: "ops",
      correlationId: "corr_global_stop",
    });

    const { res, body } = await sendSigned(t, keys.privateKey, {
      keyId: KEY_ID,
    });
    expect(res.status).toBe(403);
    expect(body.reasonCode).toBe("emergency_stop");
    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("global_stop");
  });

  it("supports tenant, connected-system, and service-identity controls", async () => {
    const cases: Array<{
      scope: "tenant" | "connected_system" | "service_identity";
      target: (ids: {
        tenantId: string;
        systemId: string;
        identityId: string;
      }) => string;
      reasonCode: string;
    }> = [
      {
        scope: "tenant",
        target: (ids) => ids.tenantId,
        reasonCode: "tenant_suspended",
      },
      {
        scope: "connected_system",
        target: (ids) => ids.systemId,
        reasonCode: "system_suspended",
      },
      {
        scope: "service_identity",
        target: (ids) => ids.identityId,
        reasonCode: "identity_emergency_suspended",
      },
    ];

    for (const testCase of cases) {
      const t = convexTest(schema, modules);
      const { seed, keys, identityId } = await setupIngress(t);
      await t.mutation(internal.emergencyControls.engage, {
        scope: testCase.scope,
        targetKey: testCase.target({
          tenantId: seed.tenantId,
          systemId: seed.systemId,
          identityId,
        }),
        reason: "incident",
        issuedBy: "ops",
        correlationId: "corr_scope_stop",
      });

      const { res, body } = await sendSigned(t, keys.privateKey, {
        keyId: KEY_ID,
      });
      expect(res.status).toBe(403);
      expect(body.reasonCode).toBe("emergency_stop");
      const events = await eventsForResponse(t, body);
      expect(events[0]?.reasonCode).toBe(testCase.reasonCode);
    }
  });

  it("ignores an expired emergency control", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    await t.mutation(internal.emergencyControls.engage, {
      scope: "global",
      targetKey: "global",
      reason: "expired incident",
      issuedBy: "ops",
      correlationId: "corr_expired_stop",
      expiresAt: Date.now() - 1_000,
    });

    const active = await t.query(internal.emergencyControls.getActive, {
      scope: "global",
      targetKey: "global",
    });
    expect(active).toBeNull();
    const activeList = await t.query(internal.emergencyControls.listActive, {});
    expect(activeList).toHaveLength(0);

    const { res } = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(res.status).toBe(200);
  });
});

describe("authorize endpoint: audit integrity and redaction", () => {
  it("chains each tenant's audit events through previousHash", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);

    const first = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(first.res.status).toBe(200);
    await new Promise((resolve) => setTimeout(resolve, 10));
    const second = await sendSigned(t, keys.privateKey, { keyId: KEY_ID });
    expect(second.res.status).toBe(200);

    const firstEvent = (await eventsForResponse(t, first.body))[0]!;
    const secondEvent = (await eventsForResponse(t, second.body))[0]!;

    expect(firstEvent.previousHash).toBe(AUDIT_CHAIN_GENESIS);
    expect(secondEvent.previousHash).toBe(firstEvent.integrityHash);

    for (const event of [firstEvent, secondEvent]) {
      const recomputed = await computeAuditIntegrityHash({
        previousHash: event.previousHash!,
        tenantId: event.tenantId ?? null,
        connectedSystemId: event.connectedSystemId ?? null,
        correlationId: event.correlationId,
        eventType: event.eventType,
        actorKey: event.actorKey,
        outcome: event.outcome,
        reasonCode: event.reasonCode,
        policyVersion: event.policyVersion ?? null,
        environment: event.environment ?? null,
        metadata: event.metadata ?? {},
        occurredAt: event.occurredAt,
      });
      expect(event.integrityHash).toBe(recomputed);
    }
  });

  it("redacts secrets, payloads, signatures, and nonces from audit events", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    const wrongKey = await generateServiceKeyPair();

    const promptMarker = "TOP-SECRET-PROMPT-MARKER";
    const apiKeyMarker = "sk-live-SECRET-MARKER";
    const { envelope, res, body } = await sendSigned(t, wrongKey.privateKey, {
      keyId: KEY_ID,
      payload: {
        ...defaultPayload(),
        prompt: promptMarker,
        apiKey: apiKeyMarker,
      },
    });
    expect(res.status).toBe(401);

    const events = await allAuditEvents(t);
    expect(events.length).toBeGreaterThan(0);
    const serialized = JSON.stringify(events);
    expect(serialized).not.toContain(promptMarker);
    expect(serialized).not.toContain(apiKeyMarker);
    expect(serialized).not.toContain(envelope.signature);
    expect(serialized).not.toContain(envelope.nonce);
    expect(serialized).not.toContain(keys.publicKey);
    expect(serialized).not.toContain(wrongKey.publicKey);

    const allowedMetadataKeys = new Set([
      "stage",
      "capability",
      "scope",
      "replayed",
    ]);
    for (const event of events) {
      for (const key of Object.keys(event.metadata ?? {})) {
        expect(allowedMetadataKeys.has(key)).toBe(true);
      }
    }

    const eventsForResponse = await auditEventsFor(
      t,
      body.correlationId as string,
    );
    expect(eventsForResponse[0]?.metadata).toEqual({
      stage: "signature_verification",
    });
  });

  it("preserves tenant isolation in the audit log", async () => {
    const t = convexTest(schema, modules);
    const seedA = await seedTenant(t);
    const seedB = await seedTenant(t, {
      orgKey: "org_b",
      orgName: "Org B",
      tenantKey: "tenant_b",
      tenantName: "Tenant B",
      systemKey: "sys_b",
      systemName: "System B",
    });
    const keysA = await generateServiceKeyPair();
    const keysB = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed: seedA,
      keyId: KEY_ID,
      publicKey: keysA.publicKey,
      publicKeyFingerprint: keysA.publicKeyFingerprint,
    });
    await registerIdentity(t, {
      seed: seedB,
      keyId: "svc_b_0001",
      publicKey: keysB.publicKey,
      publicKeyFingerprint: keysB.publicKeyFingerprint,
    });

    const a = await sendSigned(t, keysA.privateKey, { keyId: KEY_ID });
    expect(a.res.status).toBe(200);
    const b = await sendSigned(t, keysB.privateKey, {
      keyId: "svc_b_0001",
      overrides: {
        organization: "org_b",
        tenant: "tenant_b",
        connectedSystem: "sys_b",
      },
    });
    expect(b.res.status).toBe(200);

    const events = await allAuditEvents(t);
    expect(events).toHaveLength(2);
    const tenantIds = new Set(events.map((event) => event.tenantId));
    expect(tenantIds.size).toBe(2);
    for (const event of events) {
      expect(event.previousHash).toBe(AUDIT_CHAIN_GENESIS);
    }
  });
});

describe("authorize endpoint: request framing", () => {
  it("enforces the explicit body-size limit", async () => {
    const t = convexTest(schema, modules);
    await setupIngress(t);
    const rawBody = `"${"x".repeat(MAX_BODY_BYTES + 100)}"`;

    const res = await postAuthorize(t, {}, { rawBody });
    const body = await readJson(res);
    expect(res.status).toBe(413);
    expect(body.reasonCode).toBe("payload_too_large");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("payload_too_large");
    expect(events[0]?.metadata).toEqual({ stage: "body_size" });
  });

  it("rejects a non-JSON content type", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    const envelope = await signedEnvelope({ keyId: KEY_ID }, keys.privateKey);

    const res = await postAuthorize(t, envelope, { contentType: "text/plain" });
    const body = await readJson(res);
    expect(res.status).toBe(415);
    expect(body.reasonCode).toBe("unsupported_media_type");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("unsupported_media_type");
    expect(events[0]?.metadata).toEqual({ stage: "content_type" });
  });

  it("accepts application/json with a charset parameter", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    const envelope = await signedEnvelope({ keyId: KEY_ID }, keys.privateKey);

    const res = await postAuthorize(t, envelope, {
      contentType: "application/json; charset=utf-8",
    });
    expect(res.status).toBe(200);
  });

  it("rejects malformed JSON", async () => {
    const t = convexTest(schema, modules);
    await setupIngress(t);

    const res = await postAuthorize(t, {}, { rawBody: "{not json" });
    const body = await readJson(res);
    expect(res.status).toBe(400);
    expect(body.reasonCode).toBe("invalid_request");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("invalid_contract");
    expect(events[0]?.metadata).toEqual({ stage: "json_parse" });
  });

  it("rejects an envelope with missing fields", async () => {
    const t = convexTest(schema, modules);
    await setupIngress(t);

    const res = await postAuthorize(t, { contractVersion: "1.0" });
    const body = await readJson(res);
    expect(res.status).toBe(400);
    expect(body.reasonCode).toBe("invalid_request");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("invalid_contract");
    expect(events[0]?.metadata).toEqual({ stage: "envelope" });
  });

  it("rejects a non-object payload", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setupIngress(t);
    const envelope = await signedEnvelope({ keyId: KEY_ID }, keys.privateKey);
    const tampered = { ...envelope, payload: "not-an-object" };

    const res = await postAuthorize(t, tampered);
    const body = await readJson(res);
    expect(res.status).toBe(400);
    expect(body.reasonCode).toBe("invalid_request");

    const events = await eventsForResponse(t, body);
    expect(events[0]?.reasonCode).toBe("invalid_contract");
    expect(events[0]?.metadata).toEqual({ stage: "envelope" });
  });
});

describe("bounded cleanup", () => {
  it("removes expired nonces in bounded batches without touching live nonces", async () => {
    const t = convexTest(schema, modules);
    const now = Date.now();
    await t.run(async (ctx) => {
      for (let i = 0; i < CLEANUP_BATCH_LIMIT + 20; i += 1) {
        await ctx.db.insert("serviceRequestNonces", {
          scopeKey: "nonce:scope",
          nonce: `nonce_expired_${i}`,
          claimedAt: now - 20_000,
          expiresAt: now - 10_000,
          correlationId: `corr_expired_${i}`,
        });
      }
      await ctx.db.insert("serviceRequestNonces", {
        scopeKey: "nonce:scope",
        nonce: "nonce_live",
        claimedAt: now,
        expiresAt: now + 60_000,
        correlationId: "corr_live",
      });
    });

    const firstBatch = await t.mutation(
      internal.ingress.cleanupExpiredNonces,
      {},
    );
    expect(firstBatch).toBe(CLEANUP_BATCH_LIMIT);
    expect(await allNonces(t)).toHaveLength(21);

    const secondBatch = await t.mutation(
      internal.ingress.cleanupExpiredNonces,
      {},
    );
    expect(secondBatch).toBe(20);
    const remaining = await allNonces(t);
    expect(remaining).toHaveLength(1);
    expect(remaining[0]?.nonce).toBe("nonce_live");
  });

  it("removes expired idempotency records and rate-limit buckets", async () => {
    const t = convexTest(schema, modules);
    const now = Date.now();
    await t.run(async (ctx) => {
      await ctx.db.insert("ingressIdempotencyRecords", {
        scopeKey: "idem:scope",
        idempotencyKey: "idem_expired",
        requestDigest: "a".repeat(64),
        status: "completed",
        correlationId: "corr_expired",
        receipt: {
          contractVersion: "1.0",
          decision: "allow",
          reasonCode: "authorized",
          policyVersion: "ingress-v1",
          correlationId: "corr_expired",
          idempotencyKey: "idem_expired",
          organizationKey: "org_fsts",
          tenantKey: "tenant_fsts",
          connectedSystemKey: "sys_fsts_core",
          environment: "production",
          requestedCapability: "execution:authorize",
          authorizedScopes: ["execution:authorize"],
          issuedAt: now - 2_000,
          expiresAt: now - 1_000,
        },
        createdAt: now - 2_000,
        updatedAt: now - 2_000,
        expiresAt: now - 10,
      });
      await ctx.db.insert("ingressRateLimits", {
        bucketKey: "global:global:0",
        scope: "global",
        targetKey: "global",
        windowStart: 0,
        windowMs: 60_000,
        count: 1,
        limit: 10,
        updatedAt: now - 10_000,
        expiresAt: now - 10,
      });
    });

    const removedIdem = await t.mutation(
      internal.ingress.cleanupExpiredIdempotency,
      {},
    );
    expect(removedIdem).toBe(1);
    expect(await allIdempotencyRecords(t)).toHaveLength(0);

    const removedBuckets = await t.mutation(
      internal.ingress.cleanupExpiredRateLimits,
      {},
    );
    expect(removedBuckets).toBe(1);
    expect(await allRateLimitBuckets(t)).toHaveLength(0);
  });
});
