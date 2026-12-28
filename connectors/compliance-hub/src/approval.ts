/**
 * FSTS AI Hub — Compliance Hub `require_approval` verification.
 *
 * A `require_approval` compliance decision is a DENIAL for execution purposes.
 * It never authorizes a provider call. It only tells the AI Hub that a human
 * approval bound to the exact action may permit a RE-EVALUATION of the
 * decision.
 *
 * This module verifies that a human approval satisfies every binding
 * requirement before the AI Hub is allowed to re-ask the Compliance Hub for a
 * verdict. A verified approval is still NOT permission: only a subsequent
 * signed `allow` verdict bound to the same action fingerprint authorizes
 * dispatch.
 *
 * The approver identity is NEVER taken from the caller. It must be resolved by
 * an injected `ApproverIdentityVerifier` (a trusted source such as the
 * Compliance Core approval record or the identity provider) that authenticates
 * the approver and returns the identity the trusted system recorded. A missing,
 * failing, or unverifiable source fails closed.
 *
 * Every check fails closed.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  isApprovalExpired,
  isApproverIndependent,
  type ApprovalRequest,
  type ComplianceDecision,
} from "@fsts/contracts";

/** Machine-readable approval verification codes. Every non-`verified` fails closed. */
export type ApprovalVerificationCode =
  | "verified"
  | "decision_not_require_approval"
  | "approval_not_approved"
  | "approver_identity_untrusted"
  | "approval_self_approved"
  | "approval_expired"
  | "approval_scope_mismatch"
  | "approval_policy_mismatch"
  | "approval_identity_mismatch"
  | "approval_agent_version_mismatch";

export interface ApprovalVerificationResult {
  readonly verified: boolean;
  readonly code: ApprovalVerificationCode;
  readonly reason: string;
  /**
   * The approver identity resolved from the trusted source. Present only when
   * a trusted source actually resolved one; never echoed from the caller.
   */
  readonly approverIdentityId?: string;
  /** Identifier of the trusted source that authenticated the approver. */
  readonly approverSource?: string;
}

/**
 * Result of resolving the human approver identity from a trusted source.
 * A `verified: false` result (or a thrown error) fails closed.
 */
export type TrustedApproverIdentityResult =
  | {
      readonly verified: true;
      /** Identity the trusted system recorded as the approver. */
      readonly approverIdentityId: string;
      /** Identifier of the trusted system/record that authenticated it. */
      readonly source: string;
    }
  | {
      readonly verified: false;
      readonly reason: string;
    };

/**
 * A trusted source of approver identity.
 *
 * Implementations MUST authenticate the approver (for example by reading the
 * signed approval record from the Compliance Core or by verifying the human's
 * identity assertion with the identity provider) and return the identity that
 * the trusted system recorded. They MUST NOT return an identity supplied by the
 * governed request or its caller.
 */
export interface ApproverIdentityVerifier {
  verify(input: {
    readonly approval: ApprovalRequest;
    readonly decision: ComplianceDecision;
  }): Promise<TrustedApproverIdentityResult> | TrustedApproverIdentityResult;
}

export interface ApprovalVerificationInput {
  /** The signed decision the Compliance Hub returned (must be `require_approval`). */
  readonly decision: ComplianceDecision;
  /** The human approval request presented as evidence. */
  readonly approval: ApprovalRequest;
  /**
   * Trusted source that resolves and authenticates the human approver
   * identity. Required: there is deliberately no caller-supplied
   * `approverIdentityId` field.
   */
  readonly approverIdentityVerifier: ApproverIdentityVerifier;
  /**
   * The AI identity the governed operation is executing as. The approval must
   * have been requested by THIS identity — an approval requested by another AI
   * identity never permits re-evaluation.
   */
  readonly expectedAiIdentityId: string;
  /**
   * The agent version the governed operation is executing as. The approval must
   * have been requested for THIS agent version — an approval for another agent
   * version never permits re-evaluation.
   */
  readonly expectedAgentVersionId: string;
  /** Injectable clock. */
  readonly now?: Date;
}

/**
 * Verify that a human approval may permit re-evaluation of a
 * `require_approval` decision. Returns `verified: true` only when every
 * binding check passes AND the approver identity was resolved from the trusted
 * source.
 */
export async function verifyApprovalForRequireApproval(
  input: ApprovalVerificationInput,
): Promise<ApprovalVerificationResult> {
  const { decision, approval } = input;
  const now = input.now ?? new Date();

  if (decision.decision !== "require_approval") {
    return {
      verified: false,
      code: "decision_not_require_approval",
      reason: `decision outcome is ${decision.decision}, not require_approval`,
    };
  }

  if (approval.state !== "approved") {
    return {
      verified: false,
      code: "approval_not_approved",
      reason: `approval is not in approved state (${approval.state})`,
    };
  }

  // The approver identity must come from the trusted source. Never from the
  // caller. A missing source, a thrown error, a `verified: false` result, or a
  // malformed/empty identity all fail closed.
  let resolved: TrustedApproverIdentityResult;
  try {
    resolved = await input.approverIdentityVerifier.verify({
      approval,
      decision,
    });
  } catch {
    return {
      verified: false,
      code: "approver_identity_untrusted",
      reason:
        "trusted approver-identity source threw while resolving the approver (fail closed)",
    };
  }

  if (
    resolved === null ||
    typeof resolved !== "object" ||
    resolved.verified !== true
  ) {
    return {
      verified: false,
      code: "approver_identity_untrusted",
      reason:
        resolved !== null &&
        typeof resolved === "object" &&
        typeof resolved.reason === "string"
          ? `approver identity could not be verified from a trusted source: ${resolved.reason}`
          : "approver identity could not be verified from a trusted source",
    };
  }

  const approverIdentityId = resolved.approverIdentityId;
  const approverSource = resolved.source;
  if (
    typeof approverIdentityId !== "string" ||
    approverIdentityId.length === 0 ||
    typeof approverSource !== "string" ||
    approverSource.length === 0
  ) {
    return {
      verified: false,
      code: "approver_identity_untrusted",
      reason:
        "trusted approver-identity source returned an empty or malformed identity (fail closed)",
    };
  }

  if (
    !isApproverIndependent(approval.requestingAiIdentityId, approverIdentityId)
  ) {
    return {
      verified: false,
      code: "approval_self_approved",
      reason: "approver is the requesting AI (self-approval)",
      approverIdentityId,
      approverSource,
    };
  }

  if (isApprovalExpired(approval.expiresAt, now)) {
    return {
      verified: false,
      code: "approval_expired",
      reason: "approval expired",
      approverIdentityId,
      approverSource,
    };
  }

  // The approval must have been requested by the AI identity and agent version
  // that is actually executing. Neither value is part of the action
  // fingerprint, so this binding is checked explicitly.
  if (approval.requestingAiIdentityId !== input.expectedAiIdentityId) {
    return {
      verified: false,
      code: "approval_identity_mismatch",
      reason:
        "approval requestingAiIdentityId does not match the executing AI identity",
      approverIdentityId,
      approverSource,
    };
  }

  if (approval.agentVersionId !== input.expectedAgentVersionId) {
    return {
      verified: false,
      code: "approval_agent_version_mismatch",
      reason:
        "approval agentVersionId does not match the executing agent version",
      approverIdentityId,
      approverSource,
    };
  }

  // The approval must be bound to the exact action the decision was issued for.
  if (approval.parametersIntegrityHash !== decision.scope.actionFingerprint) {
    return {
      verified: false,
      code: "approval_scope_mismatch",
      reason:
        "approval parametersIntegrityHash does not match the decision actionFingerprint",
      approverIdentityId,
      approverSource,
    };
  }

  // Tenant / organization / environment / connected system must match.
  if (
    approval.tenantId !== decision.scope.tenantId ||
    approval.organizationId !== decision.scope.organizationId ||
    approval.environmentId !== decision.scope.environmentId ||
    approval.connectedSystemId !== decision.scope.connectedSystemId
  ) {
    return {
      verified: false,
      code: "approval_scope_mismatch",
      reason: "approval scope does not match the decision scope",
      approverIdentityId,
      approverSource,
    };
  }

  // The approval must have been required by the same policy version.
  if (approval.requiredByPolicyVersionId !== decision.policyVersionId) {
    return {
      verified: false,
      code: "approval_policy_mismatch",
      reason:
        "approval requiredByPolicyVersionId does not match the decision policyVersionId",
      approverIdentityId,
      approverSource,
    };
  }

  return {
    verified: true,
    code: "verified",
    reason: "approval is verified for re-evaluation (not for direct dispatch)",
    approverIdentityId,
    approverSource,
  };
}
