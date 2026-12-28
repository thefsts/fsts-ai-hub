/**
 * FSTS AI Hub — Compliance Hub decision contracts.
 *
 * The Compliance Hub is the compliance authority: it owns policy, applicability,
 * controls, and the decision. The AI Hub is the enforcement point: it must hold
 * an explicit `allow` decision, bound to the exact action, before any governed
 * execution reaches a provider or an external system.
 *
 * These contracts are the AI Hub's consumer-side view of that boundary. Every
 * field is runtime-validated and every object is strict: unknown fields are
 * rejected so that contract drift can never be silently ignored.
 *
 * FAIL-CLOSED RULE: a decision is only usable when it validates, carries a
 * signature, matches the requested scope and action fingerprint, is fresh, and
 * is compatible with the requested policy version. Anything else is a denial.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";
import {
  CorrelationIdSchema,
  DataClassificationSchema,
  IdempotencyKeySchema,
  IdSchema,
  SemVerSchema,
  TimestampSchema,
} from "./primitives.js";

/** Contract version for the Compliance Hub decision exchange. */
export const COMPLIANCE_HUB_CONTRACT_VERSION = "v1" as const;

/** Dotted, lower-case action identifier, e.g. `crm.contact.update`. */
export const ComplianceActionIdSchema = z
  .string()
  .regex(
    /^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/,
    "actionId must be a dotted lower-case identifier",
  );

/** Lower-case hex SHA-256 digest. */
export const Sha256HexSchema = z
  .string()
  .regex(/^[a-f0-9]{64}$/, "must be a lowercase hex sha256 digest");

/**
 * The action a decision is bound to. The fingerprint is a SHA-256 digest over
 * the canonicalized action material (operation, credential reference, validated
 * parameters, and scope). A decision issued for one fingerprint can never
 * authorize a materially different action.
 */
export const ComplianceActionSchema = z
  .object({
    actionId: ComplianceActionIdSchema,
    actionFingerprint: Sha256HexSchema,
    operationId: IdSchema,
  })
  .strict();
export type ComplianceAction = z.infer<typeof ComplianceActionSchema>;

/**
 * A request for a compliance decision. The AI Hub submits this before any
 * governed execution. It carries the full scope the decision must be bound to.
 */
export const ComplianceDecisionRequestSchema = z
  .object({
    contractVersion: z.literal(COMPLIANCE_HUB_CONTRACT_VERSION),
    decisionRequestId: IdSchema,
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    aiIdentityId: IdSchema,
    agentVersionId: IdSchema,
    action: ComplianceActionSchema,
    dataClassification: DataClassificationSchema,
    /** The policy version the AI Hub believes applies to this action. */
    policyVersionId: IdSchema,
    correlationId: CorrelationIdSchema,
    idempotencyKey: IdempotencyKeySchema,
    requestedAt: TimestampSchema,
  })
  .strict();
export type ComplianceDecisionRequest = z.infer<
  typeof ComplianceDecisionRequestSchema
>;

/** Decision outcomes the Compliance Hub may return. */
export const ComplianceDecisionOutcomeSchema = z.enum([
  "allow",
  "deny",
  "require_approval",
  "allow_with_redaction",
]);
export type ComplianceDecisionOutcome = z.infer<
  typeof ComplianceDecisionOutcomeSchema
>;

/** Signature metadata. `keyId` is a reference; the value is opaque. */
export const ComplianceDecisionSignatureSchema = z
  .object({
    algorithm: z.enum(["HMAC-SHA256", "ED25519", "ECDSA-P256-SHA256"]),
    keyId: z.string().min(3).max(128),
    value: z
      .string()
      .regex(
        /^[A-Za-z0-9_+/=-]{16,512}$/,
        "signature value must be opaque encoded",
      ),
    keyVersion: z.number().int().nonnegative().optional(),
  })
  .strict();
export type ComplianceDecisionSignature = z.infer<
  typeof ComplianceDecisionSignatureSchema
>;

/**
 * The scope a decision is bound to. A decision that does not echo the exact
 * requested tenant, organization, environment, connected system, action, and
 * classification is rejected — it may not be reused across any of them.
 */
export const ComplianceDecisionScopeSchema = z
  .object({
    tenantId: IdSchema,
    organizationId: IdSchema,
    environmentId: IdSchema,
    connectedSystemId: IdSchema,
    actionId: ComplianceActionIdSchema,
    actionFingerprint: Sha256HexSchema,
    dataClassification: DataClassificationSchema,
  })
  .strict();
export type ComplianceDecisionScope = z.infer<
  typeof ComplianceDecisionScopeSchema
>;

/**
 * A compliance decision. The signature is REQUIRED: an unsigned decision is not
 * a decision, it is untrusted input, and is rejected at validation time.
 */
export const ComplianceDecisionSchema = z
  .object({
    contractVersion: z.literal(COMPLIANCE_HUB_CONTRACT_VERSION),
    decisionId: IdSchema,
    decisionRequestId: IdSchema,
    decision: ComplianceDecisionOutcomeSchema,
    /** Upper-case machine-readable reason code. */
    reasonCode: z
      .string()
      .regex(/^[A-Z][A-Z0-9_]{2,63}$/, "reasonCode must be an uppercase code"),
    policyId: IdSchema,
    policyVersionId: IdSchema,
    /** Semantic policy version, used for explicit compatibility checks. */
    policyVersion: SemVerSchema,
    scope: ComplianceDecisionScopeSchema,
    correlationId: CorrelationIdSchema,
    decidedAt: TimestampSchema,
    expiresAt: TimestampSchema,
    /** Obligations the AI Hub must satisfy (e.g. `redact_pii`). */
    obligations: z.array(z.string().min(1).max(256)).max(64).default([]),
    /** Evidence the AI Hub must produce for audit. */
    evidenceRequirements: z.array(IdSchema).max(256).default([]),
    signature: ComplianceDecisionSignatureSchema,
  })
  .strict();
export type ComplianceDecision = z.infer<typeof ComplianceDecisionSchema>;

/**
 * A decision receipt. It preserves the decision for audit without storing the
 * action payload: only identifiers, scope bindings, hashes, and timestamps.
 */
export const ComplianceDecisionReceiptSchema = z
  .object({
    contractVersion: z.literal(COMPLIANCE_HUB_CONTRACT_VERSION),
    receiptId: IdSchema,
    decisionId: IdSchema,
    decisionRequestId: IdSchema,
    decision: ComplianceDecisionOutcomeSchema,
    reasonCode: z
      .string()
      .regex(/^[A-Z][A-Z0-9_]{2,63}$/, "reasonCode must be an uppercase code"),
    policyId: IdSchema,
    policyVersionId: IdSchema,
    policyVersion: SemVerSchema,
    scope: ComplianceDecisionScopeSchema,
    correlationId: CorrelationIdSchema,
    decidedAt: TimestampSchema,
    expiresAt: TimestampSchema,
    /** SHA-256 over the canonical decision (excluding its signature). */
    decisionHash: Sha256HexSchema,
    /** When the AI Hub accepted and recorded the decision. */
    receivedAt: TimestampSchema,
    /** The AI Hub component that recorded the receipt. */
    issuer: IdSchema,
  })
  .strict();
export type ComplianceDecisionReceipt = z.infer<
  typeof ComplianceDecisionReceiptSchema
>;

/**
 * Explicit policy-version compatibility rules.
 *
 * The default is exact-match. Drift is only tolerated when a caller states so
 * explicitly, and a major-version change is never compatible.
 */
export const PolicyVersionCompatibilitySchema = z
  .object({
    /** The policy version the AI Hub requires for this action. */
    requiredPolicyVersion: SemVerSchema,
    /** Additional policy versions explicitly accepted by configuration. */
    acceptedPolicyVersions: z.array(SemVerSchema).max(64).default([]),
    /** Accept a newer patch release of the same major.minor. */
    allowNewerPatch: z.boolean().default(false),
    /** Accept a newer minor release of the same major. */
    allowNewerMinor: z.boolean().default(false),
  })
  .strict();
export type PolicyVersionCompatibility = z.infer<
  typeof PolicyVersionCompatibilitySchema
>;

/** Result of a policy-version compatibility check. */
export interface PolicyVersionCompatibilityResult {
  readonly compatible: boolean;
  readonly reason: string;
}

function parseSemVer(
  value: string,
): { major: number; minor: number; patch: number } | null {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(value);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

/**
 * Check a decision's policy version against the configured expectation.
 * Fails closed: an unparseable version, a major drift, an older version, or any
 * drift that was not explicitly allowed is incompatible.
 */
export function checkPolicyVersionCompatibility(
  actualPolicyVersion: string,
  expectation: PolicyVersionCompatibility,
): PolicyVersionCompatibilityResult {
  const actual = parseSemVer(actualPolicyVersion);
  const required = parseSemVer(expectation.requiredPolicyVersion);
  if (!actual || !required) {
    return { compatible: false, reason: "unparseable policy version" };
  }
  if (actualPolicyVersion === expectation.requiredPolicyVersion) {
    return { compatible: true, reason: "exact policy version match" };
  }
  if (expectation.acceptedPolicyVersions.includes(actualPolicyVersion)) {
    return { compatible: true, reason: "policy version explicitly accepted" };
  }
  if (actual.major !== required.major) {
    return {
      compatible: false,
      reason: `policy major version drift (${actualPolicyVersion} vs ${expectation.requiredPolicyVersion})`,
    };
  }
  if (actual.minor !== required.minor) {
    if (actual.minor > required.minor && expectation.allowNewerMinor) {
      return { compatible: true, reason: "newer minor policy version allowed" };
    }
    return {
      compatible: false,
      reason: `policy minor version mismatch (${actualPolicyVersion} vs ${expectation.requiredPolicyVersion})`,
    };
  }
  if (actual.patch !== required.patch) {
    if (actual.patch > required.patch && expectation.allowNewerPatch) {
      return { compatible: true, reason: "newer patch policy version allowed" };
    }
    return {
      compatible: false,
      reason: `policy patch version mismatch (${actualPolicyVersion} vs ${expectation.requiredPolicyVersion})`,
    };
  }
  return { compatible: false, reason: "policy version incompatible" };
}
