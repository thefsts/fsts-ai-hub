/**
 * FSTS AI Hub — REGIVANTA reference-only cost reporting fixture.
 *
 * The AI Hub reports AI cost evidence to REGIVANTA as REFERENCE-ONLY data. The
 * fixture deliberately separates two things that are easy to conflate:
 *
 *   - `estimatedCostMicros` — the Hub's own estimate, computed in integer
 *     micros from token counts at a preserved provider price version. This is
 *     NOT a provider charge.
 *   - `providerConfirmed`   — provider-reported usage or a reconciled provider
 *     billing record. Present ONLY when a provider (or a reconciled billing
 *     record) actually supplied it. `null` means the Hub has an estimate only
 *     and makes no claim about a billed amount.
 *
 * REGIVANTA owns the enterprise financial ledger. This fixture is a reporting
 * reference: it is never a ledger entry, never posts to the ledger, and never
 * asserts a billed amount. `assertReferenceOnlyCostReport` fails closed if any
 * of those boundaries is broken.
 *
 * All values are deterministic synthetic test data. No real credentials,
 * customer records, or regulated information are present.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type { EvidenceReference } from "@fsts/contracts";
import { EvidenceError, assertReferenceOnlyEvidence } from "@fsts/evidence";

const FIXED_TIMESTAMP = "2026-01-01T00:00:00.000Z";

/** Contract version for the reference-only cost reporting fixture. */
export const COST_REPORTING_CONTRACT_VERSION = "v1" as const;

/** The enterprise financial ledger is owned by REGIVANTA, not the AI Hub. */
export const COST_REPORTING_LEDGER_OWNER = "REGIVANTA" as const;

/**
 * Provider-confirmed usage or charges. Present ONLY when a provider or a
 * reconciled provider billing record actually supplied them.
 */
export interface ProviderConfirmedCost {
  /** Where the confirmation came from. */
  source: "provider_reported_usage" | "provider_billing_reconciliation";
  inputTokens: number;
  outputTokens: number;
  cachedInputTokens: number;
  /**
   * Provider-reported or reconciled charge in micros, when supplied. `null`
   * when the provider confirmed usage but not a charge.
   */
  providerReportedCostMicros: number | null;
  /** Timestamp at which the provider confirmation was recorded. */
  confirmedAt: string;
}

/**
 * A reference-only cost report the AI Hub can hand to REGIVANTA. It is a
 * reporting reference, never a ledger entry.
 */
export interface RegivantaCostReportingFixture {
  contractVersion: typeof COST_REPORTING_CONTRACT_VERSION;
  reportKind: "cost_evidence_reference";
  /** REGIVANTA owns the enterprise financial ledger. */
  ledgerOwner: typeof COST_REPORTING_LEDGER_OWNER;
  /** The Hub only reports; it never posts to the ledger. */
  hubRole: "reference_only_reporting";
  /** This is not a ledger entry. */
  isLedgerEntry: false;
  /** This report never asserts a billed amount. */
  assertsBilledAmount: false;
  tenantId: string;
  connectedSystemId: string;
  environment: "development" | "staging" | "production";
  periodStart: string;
  periodEnd: string;
  currency: string;
  /** Hub estimate at the preserved price version (NOT a provider charge). */
  estimatedCostMicros: number;
  priceVersionId: string;
  priceVersionEffectiveAt: string;
  /** Token counts the Hub estimate was computed from. */
  estimatedFrom: {
    inputTokens: number;
    outputTokens: number;
    cachedInputTokens: number;
  };
  /** `null` when no provider confirmation exists (estimate-only reporting). */
  providerConfirmed: ProviderConfirmedCost | null;
  /** Which basis the report can honestly claim. */
  costBasis: "estimated_only" | "estimated_and_provider_confirmed";
  /** Reference-only pointer to the owning system's evidence. */
  evidence: EvidenceReference;
  /** Boundaries that must never be dropped from the report. */
  boundaries: string[];
}

function hashOf(seed: string): string {
  const normalized = seed.replace(/[^a-f0-9]/g, "0");
  return normalized.padEnd(64, "0").slice(0, 64);
}

/** Build a reference-only evidence pointer for a cost report. */
export function buildRegivantaCostEvidenceReference(
  overrides: Partial<EvidenceReference> = {},
): EvidenceReference {
  return {
    evidenceId: "costevidence-regivanta-1",
    kind: "cost_suite",
    ref: "aihub://cost/evidence/tenant-test-a/2026-01",
    integrityHash: hashOf("c057e71dence"),
    dataClassification: "internal",
    payloadMode: "reference_only",
    recordedAt: FIXED_TIMESTAMP,
    ...overrides,
  };
}

/**
 * Build a reference-only REGIVANTA cost reporting fixture.
 *
 * The default is ESTIMATE-ONLY (`providerConfirmed: null`). Pass a
 * `providerConfirmed` value only when a provider or reconciled billing record
 * actually supplied confirmed usage or charges; `costBasis` is then derived
 * from the presence of that confirmation so the two can never disagree.
 */
export function buildRegivantaCostReportingFixture(
  overrides: Partial<RegivantaCostReportingFixture> = {},
): RegivantaCostReportingFixture {
  const base: RegivantaCostReportingFixture = {
    contractVersion: COST_REPORTING_CONTRACT_VERSION,
    reportKind: "cost_evidence_reference",
    ledgerOwner: COST_REPORTING_LEDGER_OWNER,
    hubRole: "reference_only_reporting",
    isLedgerEntry: false,
    assertsBilledAmount: false,
    tenantId: "tenant-test-a",
    connectedSystemId: "sys-test-1",
    environment: "production",
    periodStart: "2026-01-01T00:00:00.000Z",
    periodEnd: "2026-02-01T00:00:00.000Z",
    currency: "USD",
    estimatedCostMicros: 7_500,
    priceVersionId: "pricever-test-1",
    priceVersionEffectiveAt: "2025-12-01T00:00:00.000Z",
    estimatedFrom: {
      inputTokens: 1_000,
      outputTokens: 500,
      cachedInputTokens: 0,
    },
    providerConfirmed: null,
    costBasis: "estimated_only",
    evidence: buildRegivantaCostEvidenceReference(),
    boundaries: [
      "REGIVANTA owns the enterprise financial ledger; the AI Hub does not post to it.",
      "estimatedCostMicros is a Hub estimate at a preserved price version, not a provider charge.",
      "providerConfirmed is present only when a provider or reconciled billing record supplied it.",
      "This report is reference-only and asserts no billed amount.",
    ],
    ...overrides,
  };
  // Derive the basis from the (possibly overridden) confirmation so the two
  // fields can never disagree.
  base.costBasis =
    base.providerConfirmed === null
      ? "estimated_only"
      : "estimated_and_provider_confirmed";
  return base;
}

/**
 * Fail closed when a cost report crosses a boundary it must not cross:
 * non-reference-only evidence, a ledger claim, an asserted billed amount, or a
 * `costBasis` that disagrees with the presence of provider confirmation.
 */
export function assertReferenceOnlyCostReport(
  fixture: RegivantaCostReportingFixture,
): void {
  assertReferenceOnlyEvidence(fixture.evidence);
  if (fixture.ledgerOwner !== COST_REPORTING_LEDGER_OWNER) {
    throw new EvidenceError(
      "ledger_ownership_violation",
      "REGIVANTA owns the enterprise financial ledger; the AI Hub must not claim it",
    );
  }
  if (fixture.hubRole !== "reference_only_reporting") {
    throw new EvidenceError(
      "ledger_ownership_violation",
      "the AI Hub only reports cost evidence; it does not own the ledger",
    );
  }
  if (fixture.isLedgerEntry !== false) {
    throw new EvidenceError(
      "ledger_entry_prohibited",
      "a cost report is a reporting reference, never a ledger entry",
    );
  }
  if (fixture.assertsBilledAmount !== false) {
    throw new EvidenceError(
      "billed_amount_assertion_prohibited",
      "a reference-only cost report must not assert a billed amount",
    );
  }
  const confirmed = fixture.providerConfirmed !== null;
  if (fixture.costBasis === "estimated_and_provider_confirmed" && !confirmed) {
    throw new EvidenceError(
      "provider_confirmation_missing",
      "costBasis claims provider confirmation but none is present",
    );
  }
  if (fixture.costBasis === "estimated_only" && confirmed) {
    throw new EvidenceError(
      "cost_basis_mismatch",
      "provider confirmation is present but costBasis says estimated_only",
    );
  }
}
