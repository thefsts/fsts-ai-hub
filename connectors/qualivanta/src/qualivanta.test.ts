/**
 * FSTS AI Hub — QUALIVANTA connector tests.
 *
 * Verifies the connector fails closed on invalid requests/responses, scope
 * mismatches, evidence-integrity failures, and an unavailable upstream, and
 * that it propagates correlation and idempotency identifiers.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it, vi } from "vitest";
import {
  buildCertificationRequest,
  buildCertificationResult,
} from "@fsts/testing";
import {
  QUALIVANTA_CONNECTOR_BLOCKER,
  QualivantaConnector,
  QualivantaConnectorError,
  type QualivantaTransport,
} from "./index.js";

function makeConnector(transport: QualivantaTransport) {
  return new QualivantaConnector({
    baseUrl: "https://qualivanta.internal",
    transport,
    getServiceToken: async () => "service-token",
    enabled: true,
  });
}

describe("QualivantaConnector enablement gate", () => {
  it("is disabled by default and refuses to construct", () => {
    expect(
      () =>
        new QualivantaConnector({
          baseUrl: "https://qualivanta.internal",
          transport: { get: vi.fn(), post: vi.fn() },
          getServiceToken: async () => "service-token",
        }),
    ).toThrow(/connector_disabled|disabled by default/);
  });

  it("records the exact access blocker while the connector stays disabled", () => {
    expect(QUALIVANTA_CONNECTOR_BLOCKER.status).toBe("disabled");
    expect(QUALIVANTA_CONNECTOR_BLOCKER.code).toBe(
      "qualivanta_endpoint_unavailable",
    );
    expect(QUALIVANTA_CONNECTOR_BLOCKER.reason).toContain("thefsts/qualivanta");
  });
});

describe("QualivantaConnector.submitCertificationRequest", () => {
  it("submits a valid request and returns a validated result", async () => {
    const post = vi.fn(async () => ({
      status: 201,
      body: buildCertificationResult(),
    }));
    const connector = makeConnector({ get: vi.fn(), post });

    const result = await connector.submitCertificationRequest(
      buildCertificationRequest(),
    );
    expect(result.id).toBe("certres-test-1");
    expect(result.status).toBe("passed");
    expect(post).toHaveBeenCalledOnce();
  });

  it("propagates correlation and idempotency identifiers", async () => {
    const post = vi.fn(async () => ({
      status: 201,
      body: buildCertificationResult(),
    }));
    const connector = makeConnector({ get: vi.fn(), post });
    await connector.submitCertificationRequest(buildCertificationRequest());

    const [, , headers] = post.mock.calls[0]!;
    expect(headers["x-correlation-id"]).toBe("corr-test-00000001");
    expect(headers["x-idempotency-key"]).toBe("idem-test-00000001");
    expect(headers.authorization).toBe("Bearer service-token");
  });

  it("fails closed when the upstream transport is unavailable", async () => {
    const post = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitCertificationRequest(buildCertificationRequest()),
    ).rejects.toMatchObject({ code: "upstream_unavailable" });
  });

  it("fails closed on a non-2xx upstream response", async () => {
    const post = vi.fn(async () => ({ status: 503, body: {} }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitCertificationRequest(buildCertificationRequest()),
    ).rejects.toMatchObject({ code: "upstream_error" });
  });

  it("fails closed on an invalid certification result", async () => {
    const post = vi.fn(async () => ({ status: 200, body: { id: "x" } }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitCertificationRequest(buildCertificationRequest()),
    ).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("fails closed when the result references a different request", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: buildCertificationResult({ requestId: "certreq-other" }),
    }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitCertificationRequest(buildCertificationRequest()),
    ).rejects.toMatchObject({ code: "response_scope_mismatch" });
  });

  it("fails closed when the result scope does not match the request", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: buildCertificationResult({ tenantId: "tenant-test-b" }),
    }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitCertificationRequest(buildCertificationRequest()),
    ).rejects.toMatchObject({ code: "response_scope_mismatch" });
  });

  it("fails closed when the result artifact does not match the request", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: buildCertificationResult({
        artifact: {
          ...buildCertificationResult().artifact,
          artifactVersion: "2.0.0",
        },
      }),
    }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitCertificationRequest(buildCertificationRequest()),
    ).rejects.toMatchObject({ code: "response_scope_mismatch" });
  });

  it("fails closed when the returned evidence manifest is inconsistent", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: buildCertificationResult({ evidenceManifestHash: "f".repeat(64) }),
    }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitCertificationRequest(buildCertificationRequest()),
    ).rejects.toBeInstanceOf(QualivantaConnectorError);
  });
});

describe("QualivantaConnector.getCertificationResult", () => {
  it("retrieves a validated certification result", async () => {
    const get = vi.fn(async () => ({
      status: 200,
      body: buildCertificationResult(),
    }));
    const connector = makeConnector({ get, post: vi.fn() });
    const result = await connector.getCertificationResult(
      "certres-test-1",
      "corr-test-00000001",
    );
    expect(result.id).toBe("certres-test-1");
  });

  it("fails closed when the certification is not found", async () => {
    const get = vi.fn(async () => ({ status: 404, body: {} }));
    const connector = makeConnector({ get, post: vi.fn() });
    await expect(
      connector.getCertificationResult("certres-missing", "corr-test-00000001"),
    ).rejects.toMatchObject({ code: "certification_not_found" });
  });

  it("fails closed when the upstream is unavailable", async () => {
    const get = vi.fn(async () => {
      throw new Error("timeout");
    });
    const connector = makeConnector({ get, post: vi.fn() });
    await expect(
      connector.getCertificationResult("certres-test-1", "corr-test-00000001"),
    ).rejects.toMatchObject({ code: "upstream_unavailable" });
  });
});
