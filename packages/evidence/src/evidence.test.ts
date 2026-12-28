/**
 * Tests for the Evidence package.
 *
 * Verifies canonical hashing, order-independent evidence manifests,
 * reference-only enforcement, content integrity checks, and tamper-evident
 * QA/regulatory audit chains with redaction.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
function buildEvidenceReference(overrides: Record<string, unknown> = {}): {
  evidenceId: string;
  kind: "test_run";
  ref: string;
  integrityHash: string;
  dataClassification: "internal";
  payloadMode: "reference_only";
  recordedAt: string;
} {
  return {
    evidenceId: "evidence-test-1",
    kind: "test_run",
    ref: "qualivanta://evidence/test-run-1",
    integrityHash: "1".repeat(64),
    dataClassification: "internal",
    payloadMode: "reference_only",
    recordedAt: "2026-01-01T00:00:00.000Z",
    ...overrides,
  } as never;
}

import {
  EvidenceError,
  assertReferenceOnlyEvidence,
  buildQaRegulatoryAuditEvent,
  canonicalize,
  computeEvidenceManifestHash,
  hashCanonical,
  sha256Hex,
  toSharedAuditEvent,
  verifyEvidenceContent,
  verifyQaRegulatoryAuditChain,
} from "./index.js";
import { AuditEventSchema } from "@fsts/contracts";

const FIXED_TIMESTAMP = "2026-01-01T00:00:00.000Z";

function auditInput(overrides: Record<string, unknown> = {}) {
  return {
    id: "qaaudit-1",
    eventType: "qa_certification_issued" as const,
    tenantId: "tenant-test-a",
    organizationId: "org-test-a",
    environmentId: "env-test-1",
    connectedSystemId: "sys-test-1",
    actor: {
      actorType: "service" as const,
      actorIdentityId: "svc-qualivanta-test",
    },
    correlationId: "corr-test-00000001",
    traceId: "trace-test-00000001",
    dataClassification: "internal" as const,
    payload: { certificationId: "certres-test-1", status: "passed" },
    occurredAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

describe("canonical hashing", () => {
  it("produces a stable canonical serialization regardless of key order", () => {
    expect(canonicalize({ b: 1, a: 2 })).toBe(canonicalize({ a: 2, b: 1 }));
    expect(canonicalize({ b: 1, a: 2 })).toBe('{"a":2,"b":1}');
  });

  it("hashes to a lowercase SHA-256 hex digest", () => {
    expect(hashCanonical({ a: 1 })).toMatch(/^[a-f0-9]{64}$/);
    expect(sha256Hex("hello")).toBe(
      "2cf24dba5fb0a30e26e83b2ac5b9e29e1b161e5c1fa7425e73043362938b9824",
    );
  });

  it("changes the hash when any field changes", () => {
    expect(hashCanonical({ a: 1 })).not.toBe(hashCanonical({ a: 2 }));
  });
});

describe("evidence manifest hashing", () => {
  it("is independent of evidence ordering", () => {
    const first = buildEvidenceReference({ evidenceId: "evidence-a" });
    const second = buildEvidenceReference({ evidenceId: "evidence-b" });
    expect(computeEvidenceManifestHash([first, second])).toBe(
      computeEvidenceManifestHash([second, first]),
    );
  });

  it("changes when any evidence reference changes", () => {
    const first = buildEvidenceReference();
    const changed = buildEvidenceReference({ integrityHash: "9".repeat(64) });
    expect(computeEvidenceManifestHash([first])).not.toBe(
      computeEvidenceManifestHash([changed]),
    );
  });
});

describe("reference-only evidence enforcement", () => {
  it("accepts a valid reference-only evidence reference", () => {
    expect(() =>
      assertReferenceOnlyEvidence(buildEvidenceReference()),
    ).not.toThrow();
  });

  it("rejects non-reference payload modes", () => {
    expect(() =>
      assertReferenceOnlyEvidence({
        ...buildEvidenceReference(),
        payloadMode: "inline" as unknown as "reference_only",
      }),
    ).toThrow(/reference-only/);
  });

  it("rejects prohibited inline fields", () => {
    expect(() =>
      assertReferenceOnlyEvidence({
        ...buildEvidenceReference(),
        rawContent: "test data",
      } as unknown as ReturnType<typeof buildEvidenceReference>),
    ).toThrow(/prohibited inline field/);
  });

  it("rejects detectable sensitive material", () => {
    expect(() =>
      assertReferenceOnlyEvidence(
        buildEvidenceReference({
          ref: "qualivanta://evidence/sk-aaaaaaaaaaaaaaaaaaaaaaaa",
        }),
      ),
    ).toThrow(/detectable sensitive material/);
  });

  it("verifies referenced content against the integrity hash", () => {
    const content = "deterministic evidence content";
    const reference = buildEvidenceReference({
      integrityHash: sha256Hex(content),
    });
    expect(verifyEvidenceContent(reference, content)).toBe(true);
    expect(verifyEvidenceContent(reference, "different content")).toBe(false);
  });
});

describe("QA/regulatory audit events", () => {
  it("builds a redacted, reference-only, tamper-evident audit event", () => {
    const event = buildQaRegulatoryAuditEvent(
      auditInput({
        payload: {
          certificationId: "certres-test-1",
          apiKey: "sk-aaaaaaaaaaaaaaaaaaaaaaaa",
        },
      }),
      "GENESIS",
    );
    expect(event.payloadMode).toBe("reference_only");
    expect(event.integrityHash).toMatch(/^[a-f0-9]{64}$/);
    expect(JSON.stringify(event.payload)).not.toContain(
      "sk-aaaaaaaaaaaaaaaaaaaaaaaa",
    );
    expect(event.previousEventHash).toBe("GENESIS");
  });

  it("rejects a non-reference-only evidence reference in an audit event", () => {
    expect(() =>
      buildQaRegulatoryAuditEvent(
        auditInput({
          evidenceRefs: [
            {
              ...buildEvidenceReference(),
              payloadMode: "inline" as unknown as "reference_only",
            },
          ],
        }),
        "GENESIS",
      ),
    ).toThrow(EvidenceError);
  });

  it("chains audit events and verifies an intact chain", () => {
    const first = buildQaRegulatoryAuditEvent(auditInput(), "GENESIS");
    const second = buildQaRegulatoryAuditEvent(
      auditInput({ id: "qaaudit-2", eventType: "release_gate_evaluated" }),
      first.integrityHash,
    );
    expect(verifyQaRegulatoryAuditChain([first, second])).toBe(-1);
  });

  it("detects tampering with an audit event", () => {
    const first = buildQaRegulatoryAuditEvent(auditInput(), "GENESIS");
    const tampered = { ...first, payload: { status: "forged" } };
    expect(verifyQaRegulatoryAuditChain([tampered])).toBe(0);
  });

  it("detects a broken chain link", () => {
    const first = buildQaRegulatoryAuditEvent(auditInput(), "GENESIS");
    const second = buildQaRegulatoryAuditEvent(
      auditInput({ id: "qaaudit-2" }),
      "0".repeat(64),
    );
    expect(verifyQaRegulatoryAuditChain([first, second])).toBe(1);
  });
});

describe("shared audit contract interop (Chat 4)", () => {
  it("maps a QA/regulatory audit event onto the shared AuditEvent contract", () => {
    const event = buildQaRegulatoryAuditEvent(auditInput(), "GENESIS");
    const shared = toSharedAuditEvent(event);
    expect(AuditEventSchema.safeParse(shared).success).toBe(true);
    expect(shared.type).toBe("security_event");
    expect(shared.id).toBe(event.id);
    expect(shared.actorIdentityId).toBe("svc-qualivanta-test");
    expect(shared.correlationId).toBe(event.correlationId);
    expect(shared.integrityHash).toBe(event.integrityHash);
    expect(shared.retentionClass).toBe("long");
    expect(shared.payload).toMatchObject({
      eventType: "qa_certification_issued",
      payloadMode: "reference_only",
    });
  });

  it("keeps the shared event payload reference-only and free of raw secrets", () => {
    const event = buildQaRegulatoryAuditEvent(
      auditInput({ payload: { note: "contains sk-aaaaaaaaaaaaaaaaaaaaaaaa" } }),
      "GENESIS",
    );
    const shared = toSharedAuditEvent(event);
    expect(JSON.stringify(shared)).not.toContain("sk-aaaaaaaaaaaaaaaaaaaaaaaa");
    expect(shared.payload).toMatchObject({ payloadMode: "reference_only" });
  });
});
