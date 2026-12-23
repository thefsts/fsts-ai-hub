/**
 * FSTS AI Hub — Shared test support for the secure ingress suites.
 *
 * Test-only helpers: tenant seeding, real ECDSA P-256 key generation, envelope
 * construction and signing, and HTTP posting through the Convex HTTP router.
 * This module is excluded from the `convex-test` module glob in every suite
 * that imports it, so it is never treated as a Convex function module.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type { TestConvex as ConvexTestConvex } from "convex-test";
import type { Doc, Id } from "./_generated/dataModel";
import schema from "./schema";
import { internal } from "./_generated/api";
import {
  bytesToBase64Url,
  canonicalJson,
  canonicalizeSignedRequestEnvelope,
  sha256Hex,
  toHex,
} from "./lib/canonical";
import { publicKeyFingerprint } from "./lib/signing";

export type TestConvex = ConvexTestConvex<typeof schema>;

export interface TenantSeed {
  orgId: Id<"organizations">;
  tenantId: Id<"tenants">;
  systemId: Id<"connectedSystems">;
}

export interface SeedOptions {
  orgKey?: string;
  orgName?: string;
  tenantKey?: string;
  tenantName?: string;
  ownershipKind?: "fsts_owned" | "client_owned" | "partner_owned";
  systemKey?: string;
  systemName?: string;
  environment?: "development" | "staging" | "production";
  systemStatus?: "active" | "suspended" | "disabled";
  tenantStatus?: "active" | "suspended" | "disabled";
}

/** Seed an organization, tenant, and connected system. */
export async function seedTenant(
  t: TestConvex,
  options: SeedOptions = {},
): Promise<TenantSeed> {
  const now = Date.now();
  const orgKey = options.orgKey ?? "org_fsts";
  const orgName = options.orgName ?? "Full Stack Tech & Solutions";
  const tenantKey = options.tenantKey ?? "tenant_fsts";
  const tenantName = options.tenantName ?? "FSTS Tenant";
  const ownershipKind = options.ownershipKind ?? "fsts_owned";
  const systemKey = options.systemKey ?? "sys_fsts_core";
  const systemName = options.systemName ?? "FSTS Core";
  const environment = options.environment ?? "production";
  const systemStatus = options.systemStatus ?? "active";
  const tenantStatus = options.tenantStatus ?? "active";

  return await t.run(async (ctx) => {
    const orgId = await ctx.db.insert("organizations", {
      externalKey: orgKey,
      name: orgName,
      status: "active",
      createdAt: now,
      updatedAt: now,
    });
    const tenantId = await ctx.db.insert("tenants", {
      organizationId: orgId,
      externalKey: tenantKey,
      name: tenantName,
      ownershipKind,
      status: tenantStatus,
      createdAt: now,
      updatedAt: now,
    });
    const systemId = await ctx.db.insert("connectedSystems", {
      tenantId,
      externalKey: systemKey,
      displayName: systemName,
      ownershipKind,
      environment,
      status: systemStatus,
      createdAt: now,
      updatedAt: now,
    });
    return { orgId, tenantId, systemId };
  });
}

export interface ServiceKeyPair {
  privateKey: CryptoKey;
  publicKey: string;
  publicKeyFingerprint: string;
  privateKeyPkcs8Base64Url: string;
}

/** Generate a real ECDSA P-256 key pair, exporting the SPKI public key. */
export async function generateServiceKeyPair(): Promise<ServiceKeyPair> {
  const pair = (await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  )) as CryptoKeyPair;
  const spki = await crypto.subtle.exportKey("spki", pair.publicKey);
  const publicKey = bytesToBase64Url(new Uint8Array(spki));
  const pkcs8 = await crypto.subtle.exportKey("pkcs8", pair.privateKey);
  return {
    privateKey: pair.privateKey,
    publicKey,
    publicKeyFingerprint: await publicKeyFingerprint(publicKey),
    privateKeyPkcs8Base64Url: bytesToBase64Url(new Uint8Array(pkcs8)),
  };
}

export interface EnvelopeFields {
  contractVersion: string;
  keyId: string;
  algorithm: string;
  method: string;
  path: string;
  timestamp: number;
  nonce: string;
  bodyDigest: string;
  correlationId: string;
  idempotencyKey: string;
  organization: string;
  tenant: string;
  connectedSystem: string;
  environment: string;
  requestedCapability: string;
  payload: Record<string, unknown>;
}

export interface SignedEnvelopeFields extends EnvelopeFields {
  signature: string;
}

export function uniqueSuffix(): string {
  return crypto.randomUUID().replace(/-/g, "");
}

export function newNonce(): string {
  return `nonce_${uniqueSuffix()}`;
}

export function newCorrelationId(): string {
  return `corr_${uniqueSuffix()}`;
}

export function newIdempotencyKey(): string {
  return `idem_${uniqueSuffix()}`;
}

/** The default authorize payload. Deterministic so digests are stable. */
export function defaultPayload(): Record<string, unknown> {
  return {
    aiIdentityKey: "ai_support",
    agentVersion: "1.0.0",
    workflowKey: "wf_intake",
    dataClassification: "internal",
    maximumCostMicros: 250000,
    currency: "USD",
    requestedAt: 1700000000000,
  };
}

export interface BuildEnvelopeParams {
  keyId: string;
  payload?: Record<string, unknown>;
  overrides?: Partial<EnvelopeFields>;
  timestamp?: number;
}

/**
 * Build an unsigned envelope. `bodyDigest` is computed from `payload` before
 * `overrides` are applied, so a test can deliberately create a digest
 * mismatch by overriding `payload` or `bodyDigest`.
 */
export async function buildEnvelope(
  params: BuildEnvelopeParams,
): Promise<EnvelopeFields> {
  const payload = params.payload ?? defaultPayload();
  const bodyDigest = await sha256Hex(canonicalJson(payload));
  const base: EnvelopeFields = {
    contractVersion: "1.0",
    keyId: params.keyId,
    algorithm: "ecdsa-p256-sha256",
    method: "POST",
    path: "/v1/executions/authorize",
    timestamp: params.timestamp ?? Date.now(),
    nonce: newNonce(),
    bodyDigest,
    correlationId: newCorrelationId(),
    idempotencyKey: newIdempotencyKey(),
    organization: "org_fsts",
    tenant: "tenant_fsts",
    connectedSystem: "sys_fsts_core",
    environment: "production",
    requestedCapability: "execution:authorize",
    payload,
  };
  return { ...base, ...(params.overrides ?? {}) };
}

/** Sign the canonical signed string of an envelope with a real ECDSA key. */
export async function signEnvelope(
  privateKey: CryptoKey,
  envelope: EnvelopeFields,
): Promise<string> {
  const message = canonicalizeSignedRequestEnvelope(envelope);
  const signature = await crypto.subtle.sign(
    { name: "ECDSA", hash: "SHA-256" },
    privateKey,
    new TextEncoder().encode(message) as unknown as BufferSource,
  );
  return toHex(new Uint8Array(signature));
}

/** Build and sign an envelope. */
export async function signedEnvelope(
  params: BuildEnvelopeParams,
  privateKey: CryptoKey,
): Promise<SignedEnvelopeFields> {
  const envelope = await buildEnvelope(params);
  const signature = await signEnvelope(privateKey, envelope);
  return { ...envelope, signature };
}

/** POST a JSON body to the governed authorize endpoint. */
export async function postAuthorize(
  t: TestConvex,
  body: unknown,
  options: { contentType?: string; rawBody?: string } = {},
): Promise<Response> {
  const rawBody = options.rawBody ?? JSON.stringify(body);
  return await t.fetch("/v1/executions/authorize", {
    method: "POST",
    headers: { "Content-Type": options.contentType ?? "application/json" },
    body: rawBody,
  });
}

export interface RegisterIdentityParams {
  seed: TenantSeed;
  keyId: string;
  publicKey: string;
  publicKeyFingerprint: string;
  scopes?: string[];
  environment?: "development" | "staging" | "production";
  expiresAt?: number;
  secretDigest?: string;
}

/** Register a service identity through the internal lifecycle mutation. */
export async function registerIdentity(
  t: TestConvex,
  params: RegisterIdentityParams,
): Promise<Id<"serviceIdentities">> {
  return await t.mutation(internal.serviceIdentities.register, {
    organizationId: params.seed.orgId,
    tenantId: params.seed.tenantId,
    connectedSystemId: params.seed.systemId,
    environment: params.environment ?? "production",
    keyId: params.keyId,
    algorithm: "ecdsa-p256-sha256",
    publicKey: params.publicKey,
    publicKeyFingerprint: params.publicKeyFingerprint,
    scopes: params.scopes ?? ["execution:authorize"],
    registeredBy: "test-harness",
    correlationId: "corr_test_harness",
    ...(params.expiresAt !== undefined ? { expiresAt: params.expiresAt } : {}),
    ...(params.secretDigest !== undefined
      ? { secretDigest: params.secretDigest }
      : {}),
  });
}

/** Read audit events for a correlation id via the correlation index. */
export async function auditEventsFor(
  t: TestConvex,
  correlationId: string,
): Promise<Doc<"auditEvents">[]> {
  return await t.run((ctx) =>
    ctx.db
      .query("auditEvents")
      .withIndex("by_correlation_id", (q) =>
        q.eq("correlationId", correlationId),
      )
      .collect(),
  );
}

/** Read every audit event (test-only inspection). */
export async function allAuditEvents(
  t: TestConvex,
): Promise<Doc<"auditEvents">[]> {
  return await t.run((ctx) => ctx.db.query("auditEvents").collect());
}

/** Read every nonce row (test-only inspection). */
export async function allNonces(t: TestConvex) {
  return await t.run((ctx) => ctx.db.query("serviceRequestNonces").collect());
}

/** Read every idempotency row (test-only inspection). */
export async function allIdempotencyRecords(t: TestConvex) {
  return await t.run((ctx) =>
    ctx.db.query("ingressIdempotencyRecords").collect(),
  );
}

/** Read every rate-limit bucket (test-only inspection). */
export async function allRateLimitBuckets(t: TestConvex) {
  return await t.run((ctx) => ctx.db.query("ingressRateLimits").collect());
}
