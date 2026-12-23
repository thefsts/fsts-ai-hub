/**
 * FSTS AI Hub — Governed ingress handler unit tests.
 *
 * The handler takes its persistence operations through `IngressDeps`, so these
 * tests deterministically exercise fail-closed behavior on database errors,
 * the verification order, and the guarantee that structural or cryptographic
 * failures never reach the authorization mutation.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { MAX_BODY_BYTES } from "./config";
import {
  handleAuthorizeRequest,
  type AuthorizeInput,
  type AuthorizeOutcome,
  type DenialAuditInput,
  type IdentityVerificationMaterial,
  type IngressDeps,
} from "./handler";
import { generateServiceKeyPair, signedEnvelope } from "../ingressTestSupport";

const KEY_ID = "svc_fsts_core_0001";
const URL = "https://hub.example/v1/executions/authorize";

interface Calls {
  lookups: string[];
  authorizes: AuthorizeInput[];
  denials: DenialAuditInput[];
}

function makeDeps(
  options: {
    identity?: IdentityVerificationMaterial | null;
    lookupThrows?: boolean;
    authorizeThrows?: boolean;
    recordDenialThrows?: boolean;
  } = {},
): { deps: IngressDeps; calls: Calls } {
  const calls: Calls = { lookups: [], authorizes: [], denials: [] };
  const identity =
    options.identity === undefined
      ? {
          keyId: KEY_ID,
          algorithm: "ecdsa-p256-sha256",
          publicKey: "",
          status: "active",
        }
      : options.identity;

  const deps: IngressDeps = {
    async lookupIdentity(keyId) {
      calls.lookups.push(keyId);
      if (options.lookupThrows) throw new Error("database unavailable");
      return identity;
    },
    async authorize(input) {
      calls.authorizes.push(input);
      if (options.authorizeThrows) throw new Error("database unavailable");
      const outcome: AuthorizeOutcome = {
        outcome: "allow",
        reasonCode: "authorized",
        normalizedCode: "authorized",
        httpStatus: 200,
        receipt: { decision: "allow" },
      };
      return outcome;
    },
    async recordDenial(input) {
      calls.denials.push(input);
      if (options.recordDenialThrows) throw new Error("audit unavailable");
    },
  };
  return { deps, calls };
}

function postRequest(body: string, contentType = "application/json"): Request {
  return new Request(URL, {
    method: "POST",
    headers: { "Content-Type": contentType },
    body,
  });
}

async function validEnvelopeBody(): Promise<string> {
  const keys = await generateServiceKeyPair();
  const envelope = await signedEnvelope({ keyId: KEY_ID }, keys.privateKey);
  return JSON.stringify(envelope);
}

describe("handleAuthorizeRequest: fail-closed behavior", () => {
  it("returns 503 when the identity lookup throws", async () => {
    const { deps, calls } = makeDeps({ lookupThrows: true });
    const res = await handleAuthorizeRequest(
      postRequest(await validEnvelopeBody()),
      deps,
    );
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(503);
    expect(body.reasonCode).toBe("internal_error");
    expect(calls.lookups).toHaveLength(1);
    expect(calls.authorizes).toHaveLength(0);
    expect(calls.denials).toHaveLength(1);
    expect(calls.denials[0]?.reasonCode).toBe("internal_error");
    expect(calls.denials[0]?.metadata).toEqual({ stage: "identity_lookup" });
  });

  it("returns 503 when the authorization mutation throws", async () => {
    const keys = await generateServiceKeyPair();
    const envelope = await signedEnvelope({ keyId: KEY_ID }, keys.privateKey);
    const { deps, calls } = makeDeps({
      identity: {
        keyId: KEY_ID,
        algorithm: "ecdsa-p256-sha256",
        publicKey: keys.publicKey,
        status: "active",
        tenantId: "tenant_1",
        connectedSystemId: "system_1",
        environment: "production",
      },
      authorizeThrows: true,
    });

    const res = await handleAuthorizeRequest(
      postRequest(JSON.stringify(envelope)),
      deps,
    );
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(503);
    expect(body.reasonCode).toBe("internal_error");
    expect(calls.authorizes).toHaveLength(1);
    expect(calls.denials).toHaveLength(1);
    expect(calls.denials[0]?.metadata).toEqual({
      stage: "authorization_mutation",
    });
  });

  it("still returns the denial when the audit write itself fails", async () => {
    const { deps } = makeDeps({ recordDenialThrows: true });
    const res = await handleAuthorizeRequest(
      postRequest("{}", "text/plain"),
      deps,
    );
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(415);
    expect(body.reasonCode).toBe("unsupported_media_type");
  });
});

describe("handleAuthorizeRequest: verification order", () => {
  it("rejects structural failures before looking up the identity or authorizing", async () => {
    const { deps, calls } = makeDeps();
    const res = await handleAuthorizeRequest(
      postRequest("{}", "text/plain"),
      deps,
    );

    expect(res.status).toBe(415);
    expect(calls.lookups).toHaveLength(0);
    expect(calls.authorizes).toHaveLength(0);
    expect(calls.denials[0]?.metadata).toEqual({ stage: "content_type" });
  });

  it("enforces the body-size limit before parsing", async () => {
    const { deps, calls } = makeDeps();
    const oversized = `"${"x".repeat(MAX_BODY_BYTES + 100)}"`;
    const res = await handleAuthorizeRequest(postRequest(oversized), deps);

    expect(res.status).toBe(413);
    expect(calls.lookups).toHaveLength(0);
    expect(calls.authorizes).toHaveLength(0);
    expect(calls.denials[0]?.metadata).toEqual({ stage: "body_size" });
  });

  it("rejects an invalid signature before the authorization mutation", async () => {
    const signingKeys = await generateServiceKeyPair();
    const otherKeys = await generateServiceKeyPair();
    const envelope = await signedEnvelope(
      { keyId: KEY_ID },
      signingKeys.privateKey,
    );
    const { deps, calls } = makeDeps({
      identity: {
        keyId: KEY_ID,
        algorithm: "ecdsa-p256-sha256",
        publicKey: otherKeys.publicKey,
        status: "active",
        tenantId: "tenant_1",
        connectedSystemId: "system_1",
        environment: "production",
      },
    });

    const res = await handleAuthorizeRequest(
      postRequest(JSON.stringify(envelope)),
      deps,
    );
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");
    expect(calls.lookups).toHaveLength(1);
    expect(calls.authorizes).toHaveLength(0);
    expect(calls.denials[0]?.reasonCode).toBe("invalid_signature");
    expect(calls.denials[0]?.metadata).toEqual({
      stage: "signature_verification",
    });
  });

  it("rejects an algorithm mismatch between the envelope and the identity", async () => {
    const keys = await generateServiceKeyPair();
    const envelope = await signedEnvelope({ keyId: KEY_ID }, keys.privateKey);
    const { deps, calls } = makeDeps({
      identity: {
        keyId: KEY_ID,
        algorithm: "rsa-pss-sha256",
        publicKey: keys.publicKey,
        status: "active",
        tenantId: "tenant_1",
        connectedSystemId: "system_1",
        environment: "production",
      },
    });

    const res = await handleAuthorizeRequest(
      postRequest(JSON.stringify(envelope)),
      deps,
    );
    const body = (await res.json()) as Record<string, unknown>;

    expect(res.status).toBe(401);
    expect(body.reasonCode).toBe("authentication_failed");
    expect(calls.authorizes).toHaveLength(0);
    expect(calls.denials[0]?.reasonCode).toBe("algorithm_mismatch");
    expect(calls.denials[0]?.metadata).toEqual({
      stage: "algorithm_binding",
    });
  });
});
