/**
 * FSTS AI Hub — Compliance decision gate.
 *
 * The gate is the single point where a Compliance Hub decision becomes usable
 * authority. It is deliberately paranoid and fail-closed: a decision is only
 * accepted when it validates against the strict contract, carries a signature
 * that the injected verifier confirms, is bound to the exact requested scope
 * and action fingerprint, is fresh, and is compatible with the required policy
 * version. Everything else is a denial.
 *
 * The gate issues a frozen, opaque `ComplianceAuthorization`. It is registered
 * in a module-private `WeakSet`, so an AI or any other caller cannot forge or
 * rewrite one: only the gate can mint authority, and the gateway re-checks the
 * binding against the exact action before delivery.
 *
 * Signing and verification primitives are owned by Chat 1; the verifier is
 * injected here rather than implemented. The default behavior when no verifier
 * is supplied is to reject every decision.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  ComplianceDecisionReceiptSchema,
  ComplianceDecisionRequestSchema,
  ComplianceDecisionSchema,
  canonicalJson,
  checkPolicyVersionCompatibility,
  type ComplianceDecision,
  type ComplianceDecisionReceipt,
  type ComplianceDecisionRequest,
  type ComplianceDecisionScope,
  type PolicyVersionCompatibility,
} from "@fsts/contracts";
import { sha256Hex } from "@fsts/security";
import { CircuitOpenError, OperationTimeoutError } from "@fsts/resilience";

/** Minimal client surface the gate depends on. */
export interface ComplianceDecisionClient {
  requestDecision(
    request: ComplianceDecisionRequest,
  ): Promise<ComplianceDecision>;
}

/** Injected signature verifier (signing primitives owned by Chat 1). */
export type ComplianceSignatureVerifier = (
  decision: ComplianceDecision,
) => Promise<boolean> | boolean;

/** Machine-readable denial codes. Every one fails closed. */
export type ComplianceGateDenialCode =
  | "invalid_request"
  | "denied"
  | "require_approval"
  | "timeout"
  | "unavailable"
  | "malformed_response"
  | "invalid_signature"
  | "scope_mismatch"
  | "stale_decision"
  | "policy_version_mismatch"
  | "missing_policy"
  | "ambiguous_decision";

export interface ComplianceGateDenial {
  readonly authorized: false;
  readonly code: ComplianceGateDenialCode;
  readonly reason: string;
  /** Present when a valid, signed decision was received and rejected on outcome. */
  readonly receipt?: ComplianceDecisionReceipt;
  readonly decisionId?: string;
  /**
   * The validated, signed decision that was rejected on outcome. Present for
   * `require_approval` so a verified approval can be bound to the exact
   * decision (and its `actionFingerprint`) before any re-evaluation.
   */
  readonly decision?: ComplianceDecision;
}

/**
 * Non-forgeable authority to execute one specific governed action. Only the
 * gate can create one (see `isIssuedComplianceAuthorization`).
 */
export interface ComplianceAuthorization {
  readonly authorizationId: string;
  readonly decisionId: string;
  readonly decisionRequestId: string;
  readonly outcome: "allow" | "allow_with_redaction";
  readonly scope: ComplianceDecisionScope;
  readonly policyId: string;
  readonly policyVersionId: string;
  readonly policyVersion: string;
  readonly correlationId: string;
  readonly obligations: readonly string[];
  readonly issuedAt: string;
  readonly expiresAt: string;
  readonly receipt: ComplianceDecisionReceipt;
}

export interface ComplianceGateApproval {
  readonly authorized: true;
  readonly authorization: ComplianceAuthorization;
  readonly receipt: ComplianceDecisionReceipt;
  readonly decision: ComplianceDecision;
}

export type ComplianceGateOutcome =
  ComplianceGateApproval | ComplianceGateDenial;

export interface ComplianceGateOptions {
  /** Decision client (typically `ComplianceHubConnector`). */
  client: ComplianceDecisionClient;
  /** Signature verifier. Required; omit to fail closed on every decision. */
  verifySignature?: ComplianceSignatureVerifier;
  /** Explicit policy-version compatibility expectation. */
  policyCompatibility: PolicyVersionCompatibility;
  /** Injectable clock for deterministic tests. */
  now?: () => Date;
  /** Maximum age of a decision measured from `decidedAt`. */
  maxDecisionAgeMs?: number;
  /** Allowed clock skew when comparing timestamps. */
  clockSkewMs?: number;
  /** Issuer recorded on receipts. */
  receiptIssuer?: string;
  /** Observer invoked for every receipt the gate records. */
  onReceipt?: (receipt: ComplianceDecisionReceipt) => void;
}

const ISSUED_AUTHORIZATIONS = new WeakSet<object>();

/** True only for an authorization minted by this gate in this process. */
export function isIssuedComplianceAuthorization(
  value: unknown,
): value is ComplianceAuthorization {
  return (
    typeof value === "object" &&
    value !== null &&
    ISSUED_AUTHORIZATIONS.has(value)
  );
}

/** Material that a decision is bound to via its action fingerprint. */
export interface ActionFingerprintMaterial {
  tenantId: string;
  organizationId: string;
  environmentId: string;
  connectedSystemId: string;
  operationId: string;
  credentialRef: string;
  actionId: string;
  dataClassification: string;
  parameters: Record<string, unknown>;
}

/**
 * Compute the action fingerprint over canonicalized action material. Changing
 * any bound field (operation, credential reference, parameters, scope) yields a
 * different fingerprint, so an approval cannot be reused for a different action.
 */
export function computeActionFingerprint(
  material: ActionFingerprintMaterial,
): string {
  return sha256Hex(
    canonicalJson({
      tenantId: material.tenantId,
      organizationId: material.organizationId,
      environmentId: material.environmentId,
      connectedSystemId: material.connectedSystemId,
      operationId: material.operationId,
      credentialRef: material.credentialRef,
      actionId: material.actionId,
      dataClassification: material.dataClassification,
      parameters: material.parameters,
    }),
  );
}

/** SHA-256 over the canonical decision, excluding its signature. */
export function computeDecisionHash(decision: ComplianceDecision): string {
  const { signature: _signature, ...unsigned } = decision;
  return sha256Hex(canonicalJson(unsigned));
}

function buildReceipt(
  decision: ComplianceDecision,
  options: ComplianceGateOptions,
  now: Date,
): ComplianceDecisionReceipt {
  const receipt = {
    contractVersion: "v1" as const,
    receiptId: `rcpt_${decision.decisionId}`.slice(0, 128),
    decisionId: decision.decisionId,
    decisionRequestId: decision.decisionRequestId,
    decision: decision.decision,
    reasonCode: decision.reasonCode,
    policyId: decision.policyId,
    policyVersionId: decision.policyVersionId,
    policyVersion: decision.policyVersion,
    scope: decision.scope,
    correlationId: decision.correlationId,
    decidedAt: decision.decidedAt,
    expiresAt: decision.expiresAt,
    decisionHash: computeDecisionHash(decision),
    receivedAt: now.toISOString(),
    issuer: options.receiptIssuer ?? "fsts-ai-hub",
  };
  return ComplianceDecisionReceiptSchema.parse(receipt);
}

function scopeMatches(
  request: ComplianceDecisionRequest,
  decision: ComplianceDecision,
): boolean {
  const s = decision.scope;
  return (
    s.tenantId === request.tenantId &&
    s.organizationId === request.organizationId &&
    s.environmentId === request.environmentId &&
    s.connectedSystemId === request.connectedSystemId &&
    s.actionId === request.action.actionId &&
    s.actionFingerprint === request.action.actionFingerprint &&
    s.dataClassification === request.dataClassification &&
    decision.decisionRequestId === request.decisionRequestId &&
    decision.correlationId === request.correlationId
  );
}

function classifyClientError(error: unknown): ComplianceGateDenial {
  if (error instanceof OperationTimeoutError) {
    return {
      authorized: false,
      code: "timeout",
      reason: "Compliance Hub decision timed out (fail closed)",
    };
  }
  if (error instanceof CircuitOpenError) {
    return {
      authorized: false,
      code: "unavailable",
      reason: "Compliance Hub circuit is open (fail closed)",
    };
  }
  const code =
    typeof error === "object" && error !== null && "code" in error
      ? String((error as { code: unknown }).code)
      : "";
  if (code === "invalid_response") {
    return {
      authorized: false,
      code: "malformed_response",
      reason:
        "Compliance Hub decision failed contract validation (fail closed)",
    };
  }
  if (code === "timeout") {
    return {
      authorized: false,
      code: "timeout",
      reason: "Compliance Hub decision timed out (fail closed)",
    };
  }
  if (code === "circuit_open") {
    return {
      authorized: false,
      code: "unavailable",
      reason: "Compliance Hub circuit is open (fail closed)",
    };
  }
  return {
    authorized: false,
    code: "unavailable",
    reason: "Compliance Hub is unavailable (fail closed)",
  };
}

/**
 * Request, validate, and gate a compliance decision.
 *
 * Returns an approval carrying a non-forgeable authorization only when every
 * check passes and the outcome is an allow. Every other path returns a denial.
 */
export async function authorizeComplianceDecision(
  request: ComplianceDecisionRequest,
  options: ComplianceGateOptions,
): Promise<ComplianceGateOutcome> {
  const now = options.now ?? (() => new Date());
  const maxAgeMs = options.maxDecisionAgeMs ?? 5 * 60_000;
  const skewMs = options.clockSkewMs ?? 30_000;

  const parsedRequest = ComplianceDecisionRequestSchema.safeParse(request);
  if (!parsedRequest.success) {
    return {
      authorized: false,
      code: "invalid_request",
      reason: "compliance decision request failed contract validation",
    };
  }
  const req = parsedRequest.data;

  // 1. Ask the Compliance Hub for a decision. Any failure fails closed.
  let rawDecision: ComplianceDecision;
  try {
    rawDecision = await options.client.requestDecision(req);
  } catch (error) {
    return classifyClientError(error);
  }

  // 2. Re-validate the decision defensively (unsigned/malformed is rejected).
  const parsedDecision = ComplianceDecisionSchema.safeParse(rawDecision);
  if (!parsedDecision.success) {
    return {
      authorized: false,
      code: "malformed_response",
      reason:
        "Compliance Hub decision failed contract validation (fail closed)",
    };
  }
  const decision = parsedDecision.data;

  // 3. Verify the signature. No verifier means fail closed.
  if (!options.verifySignature) {
    return {
      authorized: false,
      code: "invalid_signature",
      reason: "no signature verifier configured (fail closed)",
      decisionId: decision.decisionId,
    };
  }
  let signatureValid = false;
  try {
    signatureValid = (await options.verifySignature(decision)) === true;
  } catch {
    signatureValid = false;
  }
  if (!signatureValid) {
    return {
      authorized: false,
      code: "invalid_signature",
      reason:
        "Compliance Hub decision signature could not be verified (fail closed)",
      decisionId: decision.decisionId,
    };
  }

  // 4. Bind the decision to the exact requested scope and action.
  if (!scopeMatches(req, decision)) {
    return {
      authorized: false,
      code: "scope_mismatch",
      reason:
        "Compliance Hub decision scope does not match the requested tenant/system/environment/action (fail closed)",
      decisionId: decision.decisionId,
    };
  }

  // 5. Freshness: not expired, not future-dated, not older than the max age.
  const nowMs = now().getTime();
  const decidedMs = Date.parse(decision.decidedAt);
  const expiresMs = Date.parse(decision.expiresAt);
  if (Number.isNaN(decidedMs) || Number.isNaN(expiresMs)) {
    return {
      authorized: false,
      code: "stale_decision",
      reason:
        "Compliance Hub decision timestamps are unparseable (fail closed)",
      decisionId: decision.decisionId,
    };
  }
  if (nowMs >= expiresMs) {
    return {
      authorized: false,
      code: "stale_decision",
      reason: "Compliance Hub decision has expired (fail closed)",
      decisionId: decision.decisionId,
    };
  }
  if (decidedMs > nowMs + skewMs) {
    return {
      authorized: false,
      code: "stale_decision",
      reason: "Compliance Hub decision is future-dated (fail closed)",
      decisionId: decision.decisionId,
    };
  }
  if (nowMs - decidedMs > maxAgeMs + skewMs) {
    return {
      authorized: false,
      code: "stale_decision",
      reason:
        "Compliance Hub decision is older than the allowed age (fail closed)",
      decisionId: decision.decisionId,
    };
  }

  // 6. Explicit policy-version compatibility.
  const compatibility = checkPolicyVersionCompatibility(
    decision.policyVersion,
    options.policyCompatibility,
  );
  if (!compatibility.compatible) {
    return {
      authorized: false,
      code: "policy_version_mismatch",
      reason: `Compliance Hub policy version is not compatible: ${compatibility.reason} (fail closed)`,
      decisionId: decision.decisionId,
    };
  }

  // 7. Outcome. Only an allow authorizes execution.
  if (decision.decision === "deny") {
    const receipt = buildReceipt(decision, options, now());
    options.onReceipt?.(receipt);
    const missingPolicy = /MISSING|NO_POLICY|NO_APPLICABLE/.test(
      decision.reasonCode,
    );
    return {
      authorized: false,
      code: missingPolicy ? "missing_policy" : "denied",
      reason: missingPolicy
        ? "Compliance Hub denied: no applicable policy (fail closed)"
        : "Compliance Hub denied the action (fail closed)",
      receipt,
      decisionId: decision.decisionId,
    };
  }
  if (decision.decision === "require_approval") {
    const receipt = buildReceipt(decision, options, now());
    options.onReceipt?.(receipt);
    return {
      authorized: false,
      code: "require_approval",
      reason:
        "Compliance Hub requires approval before execution (fail closed until approved)",
      receipt,
      decisionId: decision.decisionId,
      decision,
    };
  }
  if (
    decision.decision !== "allow" &&
    decision.decision !== "allow_with_redaction"
  ) {
    return {
      authorized: false,
      code: "ambiguous_decision",
      reason: "Compliance Hub returned an ambiguous decision (fail closed)",
      decisionId: decision.decisionId,
    };
  }

  // 8. Mint a frozen, non-forgeable authorization bound to this decision.
  const receipt = buildReceipt(decision, options, now());
  options.onReceipt?.(receipt);
  const authorization: ComplianceAuthorization = Object.freeze({
    authorizationId: `authz_${decision.decisionId}`.slice(0, 128),
    decisionId: decision.decisionId,
    decisionRequestId: decision.decisionRequestId,
    outcome: decision.decision,
    scope: Object.freeze({ ...decision.scope }),
    policyId: decision.policyId,
    policyVersionId: decision.policyVersionId,
    policyVersion: decision.policyVersion,
    correlationId: decision.correlationId,
    obligations: Object.freeze([...decision.obligations]),
    issuedAt: now().toISOString(),
    expiresAt: decision.expiresAt,
    receipt,
  });
  ISSUED_AUTHORIZATIONS.add(authorization);

  return {
    authorized: true,
    authorization,
    receipt,
    decision,
  };
}

/**
 * Defense-in-depth: confirm an authorization is gate-issued and still bound to
 * the exact request being executed. The gateway calls this immediately before
 * delivery so a stale or mismatched authorization can never be replayed.
 */
export function authorizationMatchesRequest(
  authorization: ComplianceAuthorization,
  request: ComplianceDecisionRequest,
): boolean {
  if (!isIssuedComplianceAuthorization(authorization)) return false;
  const s = authorization.scope;
  return (
    s.tenantId === request.tenantId &&
    s.organizationId === request.organizationId &&
    s.environmentId === request.environmentId &&
    s.connectedSystemId === request.connectedSystemId &&
    s.actionId === request.action.actionId &&
    s.actionFingerprint === request.action.actionFingerprint &&
    s.dataClassification === request.dataClassification &&
    authorization.decisionRequestId === request.decisionRequestId &&
    authorization.correlationId === request.correlationId
  );
}
