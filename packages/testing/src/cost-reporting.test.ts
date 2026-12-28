/**
 * FSTS AI Hub — REGIVANTA reference-only cost reporting fixture tests.
 *
 * The fixture must keep two things separate: the Hub's estimated cost and any
 * provider-confirmed usage or charges. REGIVANTA owns the enterprise financial
 * ledger, so the fixture must fail closed if a report ever claims to be a
 * ledger entry or asserts a billed amount.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { EvidenceReferenceSchema } from "@fsts/contracts";
import { EvidenceError } from "@fsts/evidence";
import {
  COST_REPORTING_CONTRACT_VERSION,
  COST_REPORTING_LEDGER_OWNER,
  assertReferenceOnlyCostReport,
  buildRegivantaCostEvidenceReference,
  buildRegivantaCostReportingFixture,
  type ProviderConfirmedCost,
  type RegivantaCostReportingFixture,
} from "./index.js";

const providerConfirmation: ProviderConfirmedCost = {
  source: "provider_reported_usage",
  inputTokens: 1_000,
  outputTokens: 500,
  cachedInputTokens: 0,
  providerReportedCostMicros: 7_600,
  confirmedAt: "2026-01-15T00:00:00.000Z",
};

function expectEvidenceError(fn: () => void, code: string): void {
  let thrown: unknown;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  expect(thrown).toBeInstanceOf(EvidenceError);
  expect((thrown as EvidenceError).code).toBe(code);
}

describe("REGIVANTA reference-only cost reporting fixture", () => {
  it("evidence reference conforms to the contract schema", () => {
    expect(
      EvidenceReferenceSchema.safeParse(buildRegivantaCostEvidenceReference())
        .success,
    ).toBe(true);
  });

  it("defaults to estimate-only and never claims provider confirmation", () => {
    const fixture = buildRegivantaCostReportingFixture();
    expect(fixture.contractVersion).toBe(COST_REPORTING_CONTRACT_VERSION);
    expect(fixture.providerConfirmed).toBeNull();
    expect(fixture.costBasis).toBe("estimated_only");
    expect(fixture.estimatedCostMicros).toBeGreaterThan(0);
    expect(fixture.evidence.payloadMode).toBe("reference_only");
  });

  it("keeps REGIVANTA as the ledger owner and the Hub as reference-only", () => {
    const fixture = buildRegivantaCostReportingFixture();
    expect(fixture.ledgerOwner).toBe(COST_REPORTING_LEDGER_OWNER);
    expect(fixture.hubRole).toBe("reference_only_reporting");
    expect(fixture.isLedgerEntry).toBe(false);
    expect(fixture.assertsBilledAmount).toBe(false);
    expect(fixture.boundaries.join(" ")).toContain("REGIVANTA");
  });

  it("passes the reference-only assertion for the default fixture", () => {
    expect(() =>
      assertReferenceOnlyCostReport(buildRegivantaCostReportingFixture()),
    ).not.toThrow();
  });

  it("derives the confirmed basis only when provider confirmation is present", () => {
    const fixture = buildRegivantaCostReportingFixture({
      providerConfirmed: providerConfirmation,
    });
    expect(fixture.costBasis).toBe("estimated_and_provider_confirmed");
    expect(fixture.providerConfirmed).toEqual(providerConfirmation);
    expect(() => assertReferenceOnlyCostReport(fixture)).not.toThrow();
  });

  it("derives the estimated basis when provider confirmation is cleared", () => {
    const fixture = buildRegivantaCostReportingFixture({
      providerConfirmed: providerConfirmation,
      costBasis: "estimated_and_provider_confirmed",
    });
    const cleared = buildRegivantaCostReportingFixture({
      ...fixture,
      providerConfirmed: null,
    });
    expect(cleared.costBasis).toBe("estimated_only");
  });

  it("fixtures are deterministic and tenant-scoped", () => {
    const a = buildRegivantaCostReportingFixture();
    const b = buildRegivantaCostReportingFixture();
    expect(a).toEqual(b);
    expect(a.tenantId).toBe("tenant-test-a");
    expect(a.connectedSystemId).toBe("sys-test-1");
  });

  it("overrides are applied", () => {
    const fixture = buildRegivantaCostReportingFixture({
      tenantId: "tenant-test-b",
      estimatedCostMicros: 9_999,
    });
    expect(fixture.tenantId).toBe("tenant-test-b");
    expect(fixture.estimatedCostMicros).toBe(9_999);
  });

  it("rejects a report that claims to be a ledger entry", () => {
    const fixture = {
      ...buildRegivantaCostReportingFixture(),
      isLedgerEntry: true,
    } as unknown as RegivantaCostReportingFixture;
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "ledger_entry_prohibited",
    );
  });

  it("rejects a report that asserts a billed amount", () => {
    const fixture = {
      ...buildRegivantaCostReportingFixture(),
      assertsBilledAmount: true,
    } as unknown as RegivantaCostReportingFixture;
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "billed_amount_assertion_prohibited",
    );
  });

  it("rejects a report that claims ledger ownership", () => {
    const fixture = {
      ...buildRegivantaCostReportingFixture(),
      ledgerOwner: "AI_HUB",
    } as unknown as RegivantaCostReportingFixture;
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "ledger_ownership_violation",
    );
  });

  it("rejects a report whose hub role is not reference-only reporting", () => {
    const fixture = {
      ...buildRegivantaCostReportingFixture(),
      hubRole: "ledger_writer",
    } as unknown as RegivantaCostReportingFixture;
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "ledger_ownership_violation",
    );
  });

  it("rejects a confirmed basis with no provider confirmation", () => {
    const fixture = {
      ...buildRegivantaCostReportingFixture(),
      costBasis: "estimated_and_provider_confirmed",
    } as RegivantaCostReportingFixture;
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "provider_confirmation_missing",
    );
  });

  it("rejects an estimated-only basis that carries provider confirmation", () => {
    const fixture = {
      ...buildRegivantaCostReportingFixture({
        providerConfirmed: providerConfirmation,
      }),
      costBasis: "estimated_only",
    } as RegivantaCostReportingFixture;
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "cost_basis_mismatch",
    );
  });

  it("rejects non-reference-only evidence", () => {
    const fixture = buildRegivantaCostReportingFixture({
      evidence: buildRegivantaCostEvidenceReference({
        payloadMode: "inline" as never,
      }),
    });
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "evidence_inline_data_prohibited",
    );
  });

  it("rejects evidence that carries a prohibited inline field", () => {
    const fixture = buildRegivantaCostReportingFixture({
      evidence: {
        ...buildRegivantaCostEvidenceReference(),
        inlinePayload: { total: 7_500 },
      } as unknown as RegivantaCostReportingFixture["evidence"],
    });
    expectEvidenceError(
      () => assertReferenceOnlyCostReport(fixture),
      "evidence_inline_data_prohibited",
    );
  });
});
