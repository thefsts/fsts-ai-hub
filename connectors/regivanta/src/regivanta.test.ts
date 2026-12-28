/**
 * FSTS AI Hub — REGIVANTA connector tests.
 *
 * Verifies the connector refuses to submit a non-minimum-data envelope, fails
 * closed on invalid receipts, scope/correlation mismatches, and an unavailable
 * upstream, and never treats a submission as an acknowledgement.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it, vi } from "vitest";
import {
  buildRegulatoryEvidenceReference,
  buildRegulatoryHandoffEnvelope,
} from "@fsts/testing";
import {
  REGIVANTA_CONNECTOR_BLOCKER,
  RegivantaConnector,
  RegivantaConnectorError,
  type RegivantaTransport,
} from "./index.js";

function makeConnector(transport: RegivantaTransport) {
  return new RegivantaConnector({
    baseUrl: "https://regivanta.internal",
    transport,
    getServiceToken: async () => "service-token",
    enabled: true,
  });
}

describe("RegivantaConnector enablement gate", () => {
  it("is disabled by default and refuses to construct", () => {
    expect(
      () =>
        new RegivantaConnector({
          baseUrl: "https://regivanta.internal",
          transport: { get: vi.fn(), post: vi.fn() },
          getServiceToken: async () => "service-token",
        }),
    ).toThrow(/connector_disabled|disabled by default/);
  });

  it("records the exact access blocker while the connector stays disabled", () => {
    expect(REGIVANTA_CONNECTOR_BLOCKER.status).toBe("disabled");
    expect(REGIVANTA_CONNECTOR_BLOCKER.code).toBe(
      "regivanta_endpoint_unavailable",
    );
    expect(REGIVANTA_CONNECTOR_BLOCKER.reason).toContain("thefsts/regivanta");
  });
});

function receipt(overrides: Record<string, unknown> = {}) {
  return {
    contractVersion: "v1" as const,
    handoffId: "handoff-test-1",
    status: "received" as const,
    correlationId: "corr-test-00000001",
    receivedAt: "2026-01-02T00:00:00.000Z",
    provenance: {
      system: "regivanta" as const,
      signerKeyId: "signerkey-regivanta-test-1",
      signature: "test-signature-not-a-real-signature",
      actor: {
        actorType: "service" as const,
        actorIdentityId: "svc-regivanta-test",
      },
    },
    ...overrides,
  };
}

describe("RegivantaConnector.submitHandoff", () => {
  it("submits a valid envelope and returns a validated receipt", async () => {
    const post = vi.fn(async () => ({ status: 202, body: receipt() }));
    const connector = makeConnector({ get: vi.fn(), post });

    const result = await connector.submitHandoff(
      buildRegulatoryHandoffEnvelope(),
    );
    expect(result.handoffId).toBe("handoff-test-1");
    expect(result.status).toBe("received");
  });

  it("propagates correlation and idempotency identifiers", async () => {
    const post = vi.fn(async () => ({ status: 202, body: receipt() }));
    const connector = makeConnector({ get: vi.fn(), post });
    await connector.submitHandoff(buildRegulatoryHandoffEnvelope());

    const [, , headers] = post.mock.calls[0]!;
    expect(headers["x-correlation-id"]).toBe("corr-test-00000001");
    expect(headers["x-idempotency-key"]).toBe("idem-handoff-00000001");
    expect(headers.authorization).toBe("Bearer service-token");
  });

  it("refuses to submit an envelope that violates minimum-data rules", async () => {
    const post = vi.fn(async () => ({ status: 202, body: receipt() }));
    const connector = makeConnector({ get: vi.fn(), post });
    const invalid = buildRegulatoryHandoffEnvelope({
      evidence: [buildRegulatoryEvidenceReference()],
    });
    await expect(connector.submitHandoff(invalid)).rejects.toThrow(
      /minimum required regulatory evidence kind is missing/,
    );
    expect(post).not.toHaveBeenCalled();
  });

  it("fails closed when the upstream transport is unavailable", async () => {
    const post = vi.fn(async () => {
      throw new Error("ECONNREFUSED");
    });
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitHandoff(buildRegulatoryHandoffEnvelope()),
    ).rejects.toMatchObject({ code: "upstream_unavailable" });
  });

  it("fails closed on a non-2xx upstream response", async () => {
    const post = vi.fn(async () => ({ status: 500, body: {} }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitHandoff(buildRegulatoryHandoffEnvelope()),
    ).rejects.toMatchObject({ code: "upstream_error" });
  });

  it("fails closed on an invalid receipt", async () => {
    const post = vi.fn(async () => ({ status: 200, body: { ok: true } }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitHandoff(buildRegulatoryHandoffEnvelope()),
    ).rejects.toMatchObject({ code: "invalid_response" });
  });

  it("fails closed when the receipt references a different handoff", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: receipt({ handoffId: "handoff-other" }),
    }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitHandoff(buildRegulatoryHandoffEnvelope()),
    ).rejects.toMatchObject({ code: "response_scope_mismatch" });
  });

  it("fails closed when the receipt correlation ID does not match", async () => {
    const post = vi.fn(async () => ({
      status: 200,
      body: receipt({ correlationId: "corr-other-00000001" }),
    }));
    const connector = makeConnector({ get: vi.fn(), post });
    await expect(
      connector.submitHandoff(buildRegulatoryHandoffEnvelope()),
    ).rejects.toMatchObject({ code: "correlation_mismatch" });
  });
});

describe("RegivantaConnector.getHandoffReceipt", () => {
  it("retrieves a validated receipt", async () => {
    const get = vi.fn(async () => ({ status: 200, body: receipt() }));
    const connector = makeConnector({ get, post: vi.fn() });
    const result = await connector.getHandoffReceipt(
      "handoff-test-1",
      "corr-test-00000001",
    );
    expect(result.status).toBe("received");
  });

  it("fails closed when the handoff is not found", async () => {
    const get = vi.fn(async () => ({ status: 404, body: {} }));
    const connector = makeConnector({ get, post: vi.fn() });
    await expect(
      connector.getHandoffReceipt("handoff-missing", "corr-test-00000001"),
    ).rejects.toMatchObject({ code: "handoff_not_found" });
  });

  it("fails closed when the upstream is unavailable", async () => {
    const get = vi.fn(async () => {
      throw new Error("timeout");
    });
    const connector = makeConnector({ get, post: vi.fn() });
    await expect(
      connector.getHandoffReceipt("handoff-test-1", "corr-test-00000001"),
    ).rejects.toBeInstanceOf(RegivantaConnectorError);
  });
});
