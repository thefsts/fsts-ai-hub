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
}

export interface ApprovalVerificationInput {
  /** The signed decision the Compliance Hub returned (must be `require_approval`). */
  readonly decision: ComplianceDecision;
  /** The human approval request presented as evidence. */
  readonly approval: ApprovalRequest;
  /** The human approver identity. Must not be the requesting AI. */
  readonly approverIdentityId: string;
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
 * binding check passes.
 */
export function verifyApprovalForRequireApproval(
  input: ApprovalVerificationInput,
): ApprovalVerificationResult {
  const { decision, approval, approverIdentityId } = input;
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

  if (
    !isApproverIndependent(approval.requestingAiIdentityId, approverIdentityId)
  ) {
    return {
      verified: false,
      code: "approval_self_approved",
      reason: "approver is the requesting AI (self-approval)",
    };
  }

  if (isApprovalExpired(approval.expiresAt, now)) {
    return {
      verified: false,
      code: "approval_expired",
      reason: "approval expired",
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
    };
  }

  if (approval.agentVersionId !== input.expectedAgentVersionId) {
    return {
      verified: false,
      code: "approval_agent_version_mismatch",
      reason:
        "approval agentVersionId does not match the executing agent version",
    };
  }

  // The approval must be bound to the exact action the decision was issued for.
  if (approval.parametersIntegrityHash !== decision.scope.actionFingerprint) {
    return {
      verified: false,
      code: "approval_scope_mismatch",
      reason:
        "approval parametersIntegrityHash does not match the decision actionFingerprint",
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
    };
  }

  // The approval must have been required by the same policy version.
  if (approval.requiredByPolicyVersionId !== decision.policyVersionId) {
    return {
      verified: false,
      code: "approval_policy_mismatch",
      reason:
        "approval requiredByPolicyVersionId does not match the decision policyVersionId",
    };
  }

  return {
    verified: true,
    code: "verified",
    reason: "approval is verified for re-evaluation (not for direct dispatch)",
  };
}
