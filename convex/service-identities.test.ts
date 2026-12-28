/**
 * FSTS AI Hub — Service identity lifecycle tests.
 *
 * Exercises the internal-only lifecycle mutations and queries: register,
 * activate, rotate, revoke, suspend, expire, record last-used, and the
 * index-backed reads. Also asserts that key IDs are unique, that cross-tenant
 * and cross-system registration fails closed, that revocation is terminal,
 * and that no plaintext secret or private key is ever persisted.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { readFileSync } from "node:fs";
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

const modules = import.meta.glob([
  "./**/*.ts",
  "!./**/*.test.ts",
  "!./**/*TestSupport.ts",
]);

async function setup(t: TestConvex) {
  const seed = await seedTenant(t);
  const keys = await generateServiceKeyPair();
  const identityId = await registerIdentity(t, {
    seed,
    keyId: "svc_fsts_core_0001",
    publicKey: keys.publicKey,
    publicKeyFingerprint: keys.publicKeyFingerprint,
  });
  return { seed, keys, identityId };
}

describe("service identity registration", () => {
  it("registers an active identity at version 1 with audit metadata", async () => {
    const t = convexTest(schema, modules);
    const { seed, keys, identityId } = await setup(t);

    const identity = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    expect(identity).not.toBeNull();
    expect(identity?.status).toBe("active");
    expect(identity?.version).toBe(1);
    expect(identity?.keyId).toBe("svc_fsts_core_0001");
    expect(identity?.algorithm).toBe("ecdsa-p256-sha256");
    expect(identity?.publicKey).toBe(keys.publicKey);
    expect(identity?.publicKeyFingerprint).toBe(keys.publicKeyFingerprint);
    expect(identity?.scopes).toEqual(["execution:authorize"]);
    expect(identity?.organizationId).toBe(seed.orgId);
    expect(identity?.tenantId).toBe(seed.tenantId);
    expect(identity?.connectedSystemId).toBe(seed.systemId);
    expect(identity?.environment).toBe("production");
    expect(identity?.auditMetadata?.registeredBy).toBe("test-harness");
    expect(identity?.lastUsedAt).toBeUndefined();
    expect(identity?.secretDigest).toBeUndefined();
  });

  it("rejects a duplicate key ID", async () => {
    const t = convexTest(schema, modules);
    const { seed, keys } = await setup(t);
    await expect(
      registerIdentity(t, {
        seed,
        keyId: "svc_fsts_core_0001",
        publicKey: keys.publicKey,
        publicKeyFingerprint: keys.publicKeyFingerprint,
      }),
    ).rejects.toThrow(/keyId already exists/);
  });

  it("rejects a tenant that does not belong to the organization", async () => {
    const t = convexTest(schema, modules);
    const seedA = await seedTenant(t);
    const seedB = await seedTenant(t, {
      orgKey: "org_partner",
      orgName: "Partner Org",
      tenantKey: "tenant_partner",
      tenantName: "Partner Tenant",
      ownershipKind: "partner_owned",
      systemKey: "sys_partner",
      systemName: "Partner System",
    });
    const keys = await generateServiceKeyPair();

    await expect(
      registerIdentity(t, {
        seed: {
          orgId: seedA.orgId,
          tenantId: seedB.tenantId,
          systemId: seedB.systemId,
        },
        keyId: "svc_cross_tenant_0001",
        publicKey: keys.publicKey,
        publicKeyFingerprint: keys.publicKeyFingerprint,
      }),
    ).rejects.toThrow(/tenant does not belong to organization/);
  });

  it("rejects a connected system that does not belong to the tenant", async () => {
    const t = convexTest(schema, modules);
    const seedA = await seedTenant(t);
    const seedB = await seedTenant(t, {
      orgKey: "org_partner",
      orgName: "Partner Org",
      tenantKey: "tenant_partner",
      tenantName: "Partner Tenant",
      ownershipKind: "partner_owned",
      systemKey: "sys_partner",
      systemName: "Partner System",
    });
    const keys = await generateServiceKeyPair();

    await expect(
      registerIdentity(t, {
        seed: {
          orgId: seedA.orgId,
          tenantId: seedA.tenantId,
          systemId: seedB.systemId,
        },
        keyId: "svc_cross_system_0001",
        publicKey: keys.publicKey,
        publicKeyFingerprint: keys.publicKeyFingerprint,
      }),
    ).rejects.toThrow(/connected system does not belong to tenant/);
  });
});

describe("service identity lifecycle", () => {
  it("suspends and reactivates an identity, bumping the version", async () => {
    const t = convexTest(schema, modules);
    const { identityId } = await setup(t);

    await t.mutation(internal.serviceIdentities.suspend, {
      id: identityId,
      reason: "operator review",
      correlationId: "corr_suspend",
    });
    const suspended = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    expect(suspended?.status).toBe("suspended");
    expect(suspended?.suspendedReason).toBe("operator review");
    expect(suspended?.version).toBe(2);

    await t.mutation(internal.serviceIdentities.activate, {
      id: identityId,
      correlationId: "corr_activate",
    });
    const active = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    expect(active?.status).toBe("active");
    expect(active?.suspendedAt).toBeUndefined();
    expect(active?.suspendedReason).toBeUndefined();
    expect(active?.version).toBe(3);
  });

  it("revokes an identity and treats revocation as terminal", async () => {
    const t = convexTest(schema, modules);
    const { identityId } = await setup(t);

    await t.mutation(internal.serviceIdentities.revoke, {
      id: identityId,
      reason: "compromised key",
      correlationId: "corr_revoke",
    });
    const revoked = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    expect(revoked?.status).toBe("revoked");
    expect(revoked?.revokedReason).toBe("compromised key");
    expect(revoked?.revokedAt).toBeTypeOf("number");
    expect(revoked?.version).toBe(2);

    // Revoking again is a no-op.
    await expect(
      t.mutation(internal.serviceIdentities.revoke, {
        id: identityId,
        reason: "again",
      }),
    ).resolves.toBeNull();

    await expect(
      t.mutation(internal.serviceIdentities.activate, { id: identityId }),
    ).rejects.toThrow(/revoked service identity cannot be reactivated/);
    await expect(
      t.mutation(internal.serviceIdentities.suspend, {
        id: identityId,
        reason: "again",
      }),
    ).rejects.toThrow(/revoked service identity cannot be suspended/);
    await expect(
      t.mutation(internal.serviceIdentities.rotate, {
        id: identityId,
        successorKeyId: "svc_fsts_core_0002",
        newPublicKey: "key",
        newPublicKeyFingerprint: "f".repeat(64),
        graceEndsAt: Date.now() + 60_000,
        correlationId: "corr_rotate",
      }),
    ).rejects.toThrow(/revoked service identity cannot be rotated/);
  });

  it("expires an identity immediately", async () => {
    const t = convexTest(schema, modules);
    const { identityId } = await setup(t);

    await t.mutation(internal.serviceIdentities.expire, {
      id: identityId,
      correlationId: "corr_expire",
    });
    const expired = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    expect(expired?.expiresAt).toBeTypeOf("number");
    expect(expired?.version).toBe(2);
  });

  it("records the last-used time", async () => {
    const t = convexTest(schema, modules);
    const { identityId } = await setup(t);

    await t.mutation(internal.serviceIdentities.recordLastUsed, {
      id: identityId,
      at: 1_700_000_000_123,
    });
    const identity = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    expect(identity?.lastUsedAt).toBe(1_700_000_000_123);
  });

  it("rotates to a successor identity and marks the rotation grace window", async () => {
    const t = convexTest(schema, modules);
    const { seed, identityId } = await setup(t);
    const successorKeys = await generateServiceKeyPair();
    const graceEndsAt = Date.now() + 60_000;

    const successorId = await t.mutation(internal.serviceIdentities.rotate, {
      id: identityId,
      successorKeyId: "svc_fsts_core_0002",
      newPublicKey: successorKeys.publicKey,
      newPublicKeyFingerprint: successorKeys.publicKeyFingerprint,
      graceEndsAt,
      correlationId: "corr_rotate",
    });

    const old = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    const successor = await t.query(internal.serviceIdentities.getById, {
      id: successorId,
    });

    expect(old?.rotation?.successorKeyId).toBe("svc_fsts_core_0002");
    expect(old?.rotation?.graceEndsAt).toBe(graceEndsAt);
    expect(old?.version).toBe(2);
    expect(successor?.status).toBe("active");
    expect(successor?.keyId).toBe("svc_fsts_core_0002");
    expect(successor?.publicKey).toBe(successorKeys.publicKey);
    expect(successor?.tenantId).toBe(seed.tenantId);
    expect(successor?.connectedSystemId).toBe(seed.systemId);
    expect(successor?.scopes).toEqual(["execution:authorize"]);
  });

  it("rejects a rotation whose successor key ID already exists", async () => {
    const t = convexTest(schema, modules);
    const { identityId } = await setup(t);
    const keys = await generateServiceKeyPair();

    await expect(
      t.mutation(internal.serviceIdentities.rotate, {
        id: identityId,
        successorKeyId: "svc_fsts_core_0001",
        newPublicKey: keys.publicKey,
        newPublicKeyFingerprint: keys.publicKeyFingerprint,
        graceEndsAt: Date.now() + 60_000,
        correlationId: "corr_rotate",
      }),
    ).rejects.toThrow(/successor keyId already exists/);
  });
});

describe("service identity reads are tenant-scoped and bounded", () => {
  it("lists only identities belonging to the tenant", async () => {
    const t = convexTest(schema, modules);
    const seedA = await seedTenant(t);
    const seedB = await seedTenant(t, {
      orgKey: "org_partner",
      orgName: "Partner Org",
      tenantKey: "tenant_partner",
      tenantName: "Partner Tenant",
      ownershipKind: "partner_owned",
      systemKey: "sys_partner",
      systemName: "Partner System",
    });
    const keysA = await generateServiceKeyPair();
    const keysB = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed: seedA,
      keyId: "svc_fsts_core_0001",
      publicKey: keysA.publicKey,
      publicKeyFingerprint: keysA.publicKeyFingerprint,
    });
    await registerIdentity(t, {
      seed: seedB,
      keyId: "svc_partner_0001",
      publicKey: keysB.publicKey,
      publicKeyFingerprint: keysB.publicKeyFingerprint,
    });

    const forA = await t.query(internal.serviceIdentities.listByTenant, {
      tenantId: seedA.tenantId,
    });
    const forB = await t.query(internal.serviceIdentities.listByTenant, {
      tenantId: seedB.tenantId,
    });
    expect(forA.map((x) => x.keyId)).toEqual(["svc_fsts_core_0001"]);
    expect(forB.map((x) => x.keyId)).toEqual(["svc_partner_0001"]);
  });

  it("filters by lifecycle status and respects the limit", async () => {
    const t = convexTest(schema, modules);
    const { seed, identityId } = await setup(t);
    const keys = await generateServiceKeyPair();
    await registerIdentity(t, {
      seed,
      keyId: "svc_fsts_core_0002",
      publicKey: keys.publicKey,
      publicKeyFingerprint: keys.publicKeyFingerprint,
    });
    await t.mutation(internal.serviceIdentities.suspend, {
      id: identityId,
      reason: "review",
    });

    const active = await t.query(
      internal.serviceIdentities.listByTenantAndStatus,
      { tenantId: seed.tenantId, status: "active" },
    );
    const suspended = await t.query(
      internal.serviceIdentities.listByTenantAndStatus,
      { tenantId: seed.tenantId, status: "suspended" },
    );
    const limited = await t.query(internal.serviceIdentities.listByTenant, {
      tenantId: seed.tenantId,
      limit: 1,
    });
    expect(active.map((x) => x.keyId)).toEqual(["svc_fsts_core_0002"]);
    expect(suspended.map((x) => x.keyId)).toEqual(["svc_fsts_core_0001"]);
    expect(limited).toHaveLength(1);
  });

  it("returns null verification material for an unknown key ID", async () => {
    const t = convexTest(schema, modules);
    await setup(t);
    const material = await t.query(internal.ingress.lookupIdentity, {
      keyId: "svc_does_not_exist",
    });
    expect(material).toBeNull();
  });
});

describe("no plaintext secret or private key persistence", () => {
  it("stores only public verification material", async () => {
    const t = convexTest(schema, modules);
    const { keys, identityId } = await setup(t);

    const identity = await t.query(internal.serviceIdentities.getById, {
      id: identityId,
    });
    const serialized = JSON.stringify(identity);
    expect(serialized).not.toContain(keys.privateKeyPkcs8Base64Url);
    expect(serialized).not.toMatch(/privateKey|BEGIN PRIVATE KEY/i);
    expect(identity?.publicKey).toBe(keys.publicKey);

    const material = await t.query(internal.ingress.lookupIdentity, {
      keyId: "svc_fsts_core_0001",
    });
    expect(material).not.toBeNull();
    expect(Object.keys(material ?? {})).not.toContain("secretDigest");
    expect(JSON.stringify(material)).not.toContain(
      keys.privateKeyPkcs8Base64Url,
    );
  });

  it("rejects a registration that attempts to supply private key material", async () => {
    const t = convexTest(schema, modules);
    const seed = await seedTenant(t);
    const keys = await generateServiceKeyPair();

    await expect(
      t.mutation(internal.serviceIdentities.register, {
        organizationId: seed.orgId,
        tenantId: seed.tenantId,
        connectedSystemId: seed.systemId,
        environment: "production",
        keyId: "svc_fsts_core_0009",
        algorithm: "ecdsa-p256-sha256",
        publicKey: keys.publicKey,
        publicKeyFingerprint: keys.publicKeyFingerprint,
        scopes: ["execution:authorize"],
        registeredBy: "test-harness",
        correlationId: "corr_test_harness",
        // @ts-expect-error private key material is not an accepted argument
        privateKey: keys.privateKeyPkcs8Base64Url,
      }),
    ).rejects.toThrow();
  });

  it("never persists a private key in any table after a full ingress flow", async () => {
    const t = convexTest(schema, modules);
    const { keys } = await setup(t);
    const envelope = await signedEnvelope(
      { keyId: "svc_fsts_core_0001" },
      keys.privateKey,
    );
    const res = await postAuthorize(t, envelope);
    expect(res.status).toBe(200);

    const rows = await t.run(async (ctx) => ({
      identities: await ctx.db.query("serviceIdentities").collect(),
      nonces: await ctx.db.query("serviceRequestNonces").collect(),
      idempotency: await ctx.db.query("ingressIdempotencyRecords").collect(),
      rateLimits: await ctx.db.query("ingressRateLimits").collect(),
      audit: await ctx.db.query("auditEvents").collect(),
    }));
    const serialized = JSON.stringify(rows);
    expect(serialized).not.toContain(keys.privateKeyPkcs8Base64Url);
    // The nonce is stored only in the replay store; it is never written to
    // the audit log or the idempotency record, and the signature is never
    // persisted anywhere.
    expect(serialized).not.toContain(envelope.signature);
    expect(JSON.stringify(rows.audit)).not.toContain(envelope.nonce);
    expect(JSON.stringify(rows.idempotency)).not.toContain(envelope.nonce);
  });
});

describe("internal-only administrative surface", () => {
  it("exports no public Convex functions from the lifecycle or ingress modules", () => {
    const files = [
      "serviceIdentities.ts",
      "ingress.ts",
      "emergencyControls.ts",
      "rateLimits.ts",
    ];
    for (const file of files) {
      const source = readFileSync(
        new URL(`./${file}`, import.meta.url),
        "utf8",
      );
      // Public builders would be `mutation(`, `query(`, `action(`, or
      // `internalMutation`/`internalQuery` are the only allowed builders.
      expect(source).not.toMatch(/(?<![A-Za-z_.])mutation\(/);
      expect(source).not.toMatch(/(?<![A-Za-z_.])query\(/);
      expect(source).not.toMatch(/(?<![A-Za-z_.])action\(/);
      expect(source).toMatch(/internalMutation|internalQuery/);
    }
  });
});
