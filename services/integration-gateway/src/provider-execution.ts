/**
 * FSTS AI Hub — Single governed provider execution path.
 *
 * Coordinates the Chat 2 provider/model boundary (agent allowlist + model
 * gateway routing + the single provider adapter boundary) with the Chat 4
 * compliance decision gate. There is exactly ONE path that may reach a model
 * provider:
 *
 *   request
 *     → credential-reference preflight
 *     → agent version allowlist (Chat 2)
 *     → model gateway routing (Chat 2, approved models only)
 *     → compliance decision gate (Chat 4, allow only)
 *     → authorization binding check (gate-issued, non-forgeable)
 *     → single provider execution boundary (Chat 2 `ModelGateway.execute`)
 *
 * Every stage fails closed. A compliance denial, timeout, or invalid decision
 * returns before the provider boundary is ever called: zero provider calls and
 * zero API Hub deliveries. The provider boundary receives the gate-issued
 * `ComplianceAuthorization` and a model-gateway decision id so provenance is
 * never lost, and `detectModelGatewayBypass` rejects any call without one.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  COST_HANDOFF_CONTRACT_VERSION,
  isDispatchMarked,
  isReservationGranted,
  type AgentVersion,
  type AttemptKind,
  type AuditEvent,
  type ComplianceDecisionReceipt,
  type ComplianceDecisionRequest,
  type GovernedCostHandoff,
  type PolicyVersionCompatibility,
} from "@fsts/contracts";
import {
  authorizeAgentAction,
  type AgentActionRequest,
} from "@fsts/agent-runtime";
import {
  decideModelRoute,
  detectModelGatewayBypass,
  type ApprovedModel,
  type ModelGatewayRequest,
} from "@fsts/model-gateway";
import {
  authorizationMatchesRequest,
  authorizeComplianceDecision,
  computeActionFingerprint,
  isIssuedComplianceAuthorization,
  verifyApprovalForRequireApproval,
  type ApproverIdentityVerifier,
  type ComplianceAuthorization,
  type ComplianceDecisionClient,
  type ComplianceGateDenialCode,
  type ComplianceSignatureVerifier,
} from "@fsts/connector-compliance-hub";
import type { ApprovalRequest } from "@fsts/contracts";
import {
  assertCredentialReferenceOnly,
  makeAuditEvent,
  type AuditSink,
  type GovernedExecutionRequest,
} from "./index.js";

/**
 * The ONLY boundary allowed to invoke a model provider. On main this is
 * implemented by the Chat 2 `ModelGateway.execute()` (provider-neutral
 * execution path); no service may call a provider adapter directly.
 */
export interface ProviderExecutionBoundary {
  execute(input: {
    readonly providerId: string;
    readonly modelId: string;
    readonly gatewayDecisionId: string;
    readonly correlationId: string;
    /** Non-forgeable compliance authorization; must be gate-issued. */
    readonly authorization: ComplianceAuthorization;
    /** Opaque provider input. Never logged unredacted. */
    readonly input: Record<string, unknown>;
  }): Promise<ProviderExecutionOutcome>;
}

export interface ProviderExecutionOutcome {
  readonly ok: boolean;
  readonly reason: string;
  readonly output?: Record<string, unknown>;
}

export interface GovernedProviderCallRequest {
  /** Compliance/governance fields (same shape as a governed operation). */
  operation: GovernedExecutionRequest;
  /** Agent version allowlist check inputs (Chat 2). */
  agentAction: AgentActionRequest;
  /** The agent version whose allowlists govern this call (Chat 2). */
  agentVersion: AgentVersion;
  /** Model routing request (Chat 2). */
  model: ModelGatewayRequest;
  /** Approved model registry (Chat 2). Only registered models are candidates. */
  registry: ApprovedModel[];
  /** Opaque provider input passed to the single boundary. */
  providerInput: Record<string, unknown>;
  /** Optional override for the model gateway decision id. */
  gatewayDecisionId?: string;
  /**
   * Per-attempt cost identity and token estimate (Chat 3 contract). Required
   * when a cost handoff is configured on the options: the gateway cannot
   * reserve budget for an attempt it cannot identify. One attempt — initial,
   * retry, or fallback — is one reservation.
   */
  costAttempt?: {
    readonly executionKey: string;
    readonly attemptKey: string;
    readonly attemptKind: AttemptKind;
    readonly attemptIndex: number;
    readonly inputTokens: number;
    readonly outputTokens: number;
    readonly cachedInputTokens?: number;
  };
}

export interface GovernedProviderCallOptions {
  /** Compliance decision client (typically `ComplianceHubConnector`). */
  compliance: ComplianceDecisionClient;
  /** The single provider execution boundary. */
  provider: ProviderExecutionBoundary;
  /** Signature verifier for compliance decisions (owned by Chat 1). */
  verifySignature?: ComplianceSignatureVerifier;
  /** Explicit policy-version compatibility expectation. */
  policyCompatibility: PolicyVersionCompatibility;
  /** Audit sink for request/decision/provider/failure evidence. */
  audit: AuditSink;
  /** Actor recorded on audit events. */
  actorIdentityId: string;
  /** Injectable clock. */
  now?: () => Date;
  /** Injectable id generator for audit events and decision requests. */
  nextId?: () => string;
  /** Maximum age of a compliance decision. */
  maxDecisionAgeMs?: number;
  /** Issuer recorded on decision receipts. */
  receiptIssuer?: string;
  /**
   * Human approval presented when the Compliance Hub returns
   * `require_approval`. A verified approval only permits ONE re-evaluation of
   * the decision; it never authorizes a provider call by itself. Without a
   * verified approval, `require_approval` produces zero provider calls.
   *
   * The approver identity is NOT part of this option: it must be resolved by
   * the trusted `approverIdentityVerifier`. If no trusted source is supplied,
   * the approval fails closed with zero re-evaluation and zero provider calls.
   */
  approval?: {
    readonly request: ApprovalRequest;
    /**
     * Trusted source that resolves and authenticates the human approver
     * identity (e.g. the Compliance Core approval record or the identity
     * provider). Never a caller-supplied identity.
     */
    readonly approverIdentityVerifier?: ApproverIdentityVerifier;
  };
  /**
   * Durable cost enforcement port (Chat 3). When supplied, the gateway MUST
   * reserve budget for the attempt and durably mark it dispatched before the
   * provider boundary is invoked; either denial returns with ZERO provider
   * calls. When omitted, no cost enforcement is performed by this path — which
   * is only acceptable in tests or in deployments that enforce cost upstream.
   */
  cost?: GovernedCostHandoff;
}

export type GovernedProviderFailureCode =
  | ComplianceGateDenialCode
  | "credential_not_reference"
  | "agent_action_denied"
  | "model_route_denied"
  | "authorization_binding_mismatch"
  | "approval_not_verified"
  | "cost_attempt_identity_missing"
  | "budget_denied"
  | "dispatch_marker_denied"
  | "provider_execution_failed";

export interface GovernedProviderCallResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly correlationId: string;
  readonly appliedPolicies: string[];
  readonly decisionId?: string;
  readonly receipt?: ComplianceDecisionReceipt;
  readonly providerId?: string;
  readonly modelId?: string;
  readonly gatewayDecisionId?: string;
  /** True only once the single provider boundary has actually been invoked. */
  readonly providerCalled: boolean;
  readonly failureCode?: GovernedProviderFailureCode;
}

/**
 * Execute a governed model provider call through the single provider path.
 * Compliance is decided BEFORE the provider boundary is invoked; only an allow
 * decision authorizes the call. Every failure path returns before the provider
 * is reached (zero provider calls).
 */
export async function executeGovernedProviderCall(
  request: GovernedProviderCallRequest,
  options: GovernedProviderCallOptions,
): Promise<GovernedProviderCallResult> {
  const operation = request.operation;
  const now = options.now ?? (() => new Date());
  let counter = 0;
  const nextId =
    options.nextId ??
    (() => `evt_${operation.correlationId}_${(counter += 1)}`.slice(0, 128));

  const fail = async (input: {
    stage: string;
    failureCode: GovernedProviderFailureCode;
    reason: string;
    appliedPolicies?: string[];
    decisionId?: string;
    receipt?: ComplianceDecisionReceipt;
    providerId?: string;
    modelId?: string;
    gatewayDecisionId?: string;
    providerCalled?: boolean;
  }): Promise<GovernedProviderCallResult> => {
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "integration_failure",
        request: operation,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: input.stage,
          failureCode: input.failureCode,
          reason: input.reason,
        },
      }),
    );
    return {
      ok: false,
      reason: input.reason,
      correlationId: operation.correlationId,
      appliedPolicies: input.appliedPolicies ?? [],
      ...(input.decisionId === undefined
        ? {}
        : { decisionId: input.decisionId }),
      ...(input.receipt === undefined ? {} : { receipt: input.receipt }),
      ...(input.providerId === undefined
        ? {}
        : { providerId: input.providerId }),
      ...(input.modelId === undefined ? {} : { modelId: input.modelId }),
      ...(input.gatewayDecisionId === undefined
        ? {}
        : { gatewayDecisionId: input.gatewayDecisionId }),
      providerCalled: input.providerCalled ?? false,
      failureCode: input.failureCode,
    };
  };

  // 1. Credential-reference preflight (raw credentials are prohibited).
  const credentialCheck = assertCredentialReferenceOnly({
    credentialRef: operation.credentialRef,
  });
  if (!credentialCheck.ok) {
    return fail({
      stage: "preflight",
      failureCode: "credential_not_reference",
      reason: credentialCheck.reason,
    });
  }

  // 2. Agent version allowlist (Chat 2). Fails closed on any mismatch.
  if (request.agentAction.agentVersionId !== operation.agentVersionId) {
    return fail({
      stage: "agent_allowlist",
      failureCode: "agent_action_denied",
      reason: "agent action version does not match the governed operation",
    });
  }
  const agentDecision = authorizeAgentAction(
    request.agentAction,
    request.agentVersion,
  );
  if (!agentDecision.allowed) {
    return fail({
      stage: "agent_allowlist",
      failureCode: "agent_action_denied",
      reason: agentDecision.reason,
    });
  }

  // 3. Model gateway routing (Chat 2). Only approved, compliant, capable,
  // healthy models are candidates; no candidate means no provider call.
  const route = decideModelRoute(request.model, request.registry);
  if (!route.allowed || !route.selected) {
    return fail({
      stage: "model_route",
      failureCode: "model_route_denied",
      reason: route.reason,
    });
  }
  const selected = route.selected;

  // 4. Compliance decision gate (Chat 4). Decided BEFORE any provider call.
  const actionFingerprint = computeActionFingerprint({
    tenantId: operation.tenantId,
    organizationId: operation.organizationId,
    environmentId: operation.environmentId,
    connectedSystemId: operation.connectedSystemId,
    operationId: operation.operationId,
    credentialRef: operation.credentialRef,
    actionId: operation.actionId,
    dataClassification: operation.dataClassification,
    parameters: operation.parameters,
  });

  const decisionRequest: ComplianceDecisionRequest = {
    contractVersion: "v1",
    decisionRequestId:
      operation.decisionRequestId ??
      `dr_${operation.correlationId}`.slice(0, 128),
    tenantId: operation.tenantId,
    organizationId: operation.organizationId,
    environmentId: operation.environmentId,
    connectedSystemId: operation.connectedSystemId,
    aiIdentityId: operation.aiIdentityId,
    agentVersionId: operation.agentVersionId,
    action: {
      actionId: operation.actionId,
      actionFingerprint,
      operationId: operation.operationId,
    },
    dataClassification: operation.dataClassification,
    policyVersionId: operation.policyVersionId,
    correlationId: operation.correlationId,
    idempotencyKey: operation.idempotencyKey,
    requestedAt: now().toISOString(),
  };

  await options.audit.record(
    makeAuditEvent({
      id: nextId(),
      type: "integration_request",
      request: operation,
      actorIdentityId: options.actorIdentityId,
      now: now(),
      payload: {
        stage: "request",
        operationId: operation.operationId,
        actionId: operation.actionId,
        actionFingerprint,
        credentialRef: operation.credentialRef,
        policyVersionId: operation.policyVersionId,
        providerId: selected.providerId,
        modelId: selected.modelId,
        parameters: operation.parameters,
      },
    }),
  );

  const gateOptions = {
    client: options.compliance,
    ...(options.verifySignature === undefined
      ? {}
      : { verifySignature: options.verifySignature }),
    policyCompatibility: options.policyCompatibility,
    now,
    ...(options.maxDecisionAgeMs === undefined
      ? {}
      : { maxDecisionAgeMs: options.maxDecisionAgeMs }),
    ...(options.receiptIssuer === undefined
      ? {}
      : { receiptIssuer: options.receiptIssuer }),
  };

  let gate = await authorizeComplianceDecision(decisionRequest, gateOptions);
  let effectiveRequest: ComplianceDecisionRequest = decisionRequest;
  let verifiedApprover:
    { approverIdentityId?: string; approverSource?: string } | undefined;

  // 4a. `require_approval` never authorizes execution. A verified human
  // approval permits exactly ONE re-evaluation; only a subsequent signed
  // `allow` bound to the same action fingerprint authorizes dispatch.
  if (!gate.authorized && gate.code === "require_approval") {
    const requireApprovalGate = gate;
    if (options.approval === undefined) {
      await options.audit.record(
        makeAuditEvent({
          id: nextId(),
          type: "integration_failure",
          request: operation,
          actorIdentityId: options.actorIdentityId,
          now: now(),
          payload: {
            stage: "approval_verification",
            failureCode: "require_approval",
            reason: "no approval presented for a require_approval decision",
          },
        }),
      );
    } else {
      const verification =
        requireApprovalGate.decision === undefined
          ? {
              verified: false,
              reason:
                "require_approval decision was not retained for approval binding (fail closed)",
            }
          : options.approval.approverIdentityVerifier === undefined
            ? {
                verified: false,
                reason:
                  "no trusted approver-identity source configured; approver identity cannot be verified (fail closed)",
              }
            : await verifyApprovalForRequireApproval({
                decision: requireApprovalGate.decision,
                approval: options.approval.request,
                approverIdentityVerifier:
                  options.approval.approverIdentityVerifier,
                expectedAiIdentityId: operation.aiIdentityId,
                expectedAgentVersionId: operation.agentVersionId,
                now: now(),
              });
      if (!verification.verified) {
        await options.audit.record(
          makeAuditEvent({
            id: nextId(),
            type: "integration_failure",
            request: operation,
            actorIdentityId: options.actorIdentityId,
            now: now(),
            payload: {
              stage: "approval_verification",
              failureCode: "approval_not_verified",
              reason: verification.reason,
              approvalId: options.approval.request.id,
              approverIdentityId:
                "approverIdentityId" in verification
                  ? (verification.approverIdentityId ?? null)
                  : null,
              approverSource:
                "approverSource" in verification
                  ? (verification.approverSource ?? null)
                  : null,
            },
          }),
        );
        return fail({
          stage: "approval_verification",
          failureCode: "approval_not_verified",
          reason: verification.reason,
          appliedPolicies: requireApprovalGate.receipt
            ? [requireApprovalGate.receipt.policyVersionId]
            : [],
          ...(requireApprovalGate.decisionId === undefined
            ? {}
            : { decisionId: requireApprovalGate.decisionId }),
          ...(requireApprovalGate.receipt === undefined
            ? {}
            : { receipt: requireApprovalGate.receipt }),
        });
      }

      // Verified approval → exactly one re-evaluation, bound to the approval.
      verifiedApprover = {
        ...("approverIdentityId" in verification
          ? { approverIdentityId: verification.approverIdentityId }
          : {}),
        ...("approverSource" in verification
          ? { approverSource: verification.approverSource }
          : {}),
      };
      effectiveRequest = {
        ...decisionRequest,
        decisionRequestId: `dr_${operation.correlationId}_approval`.slice(
          0,
          128,
        ),
        idempotencyKey: `${operation.idempotencyKey}:approval`.slice(0, 256),
        requestedAt: now().toISOString(),
      };
      gate = await authorizeComplianceDecision(effectiveRequest, gateOptions);
      if (!gate.authorized && gate.code === "require_approval") {
        await options.audit.record(
          makeAuditEvent({
            id: nextId(),
            type: "integration_failure",
            request: operation,
            actorIdentityId: options.actorIdentityId,
            now: now(),
            payload: {
              stage: "approval_verification",
              failureCode: "approval_not_verified",
              reason:
                "Compliance Hub still requires approval after a verified approval (fail closed)",
              approvalId: options.approval.request.id,
            },
          }),
        );
        return fail({
          stage: "approval_verification",
          failureCode: "approval_not_verified",
          reason:
            "Compliance Hub still requires approval after a verified approval (fail closed)",
          appliedPolicies: gate.receipt ? [gate.receipt.policyVersionId] : [],
          ...(gate.decisionId === undefined
            ? {}
            : { decisionId: gate.decisionId }),
          ...(gate.receipt === undefined ? {} : { receipt: gate.receipt }),
        });
      }
    }
  }

  if (!gate.authorized) {
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "compliance_decision",
        request: operation,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: "compliance_decision",
          authorized: false,
          failureCode: gate.code,
          reason: gate.reason,
          decisionId: gate.decisionId ?? null,
          receipt: gate.receipt ?? null,
        },
      }),
    );
    return fail({
      stage: "compliance_decision",
      failureCode: gate.code,
      reason: gate.reason,
      appliedPolicies: gate.receipt ? [gate.receipt.policyVersionId] : [],
      ...(gate.decisionId === undefined ? {} : { decisionId: gate.decisionId }),
      ...(gate.receipt === undefined ? {} : { receipt: gate.receipt }),
    });
  }

  const authorization: ComplianceAuthorization = gate.authorization;

  await options.audit.record(
    makeAuditEvent({
      id: nextId(),
      type: "compliance_decision",
      request: operation,
      actorIdentityId: options.actorIdentityId,
      now: now(),
      payload: {
        stage: "compliance_decision",
        authorized: true,
        outcome: authorization.outcome,
        decisionId: authorization.decisionId,
        policyId: authorization.policyId,
        policyVersionId: authorization.policyVersionId,
        policyVersion: authorization.policyVersion,
        obligations: [...authorization.obligations],
        receipt: authorization.receipt,
        approvalId: options.approval?.request.id ?? null,
        approverIdentityId: verifiedApprover?.approverIdentityId ?? null,
        approverSource: verifiedApprover?.approverSource ?? null,
      },
    }),
  );

  // 5. Defense in depth: the authorization must be gate-issued and bound to
  // this exact request before the provider boundary may be invoked.
  if (
    !isIssuedComplianceAuthorization(authorization) ||
    !authorizationMatchesRequest(authorization, effectiveRequest)
  ) {
    return fail({
      stage: "authorization_binding",
      failureCode: "authorization_binding_mismatch",
      reason:
        "authorization is not bound to the requested action (fail closed)",
      appliedPolicies: [authorization.policyVersionId],
      decisionId: authorization.decisionId,
      receipt: authorization.receipt,
      providerId: selected.providerId,
      modelId: selected.modelId,
    });
  }

  // 6. Single provider execution boundary. Provenance must be present.
  const gatewayDecisionId =
    request.gatewayDecisionId ?? `mgd_${operation.correlationId}`.slice(0, 128);
  const provenance = detectModelGatewayBypass({
    gatewayDecisionId,
    providerId: selected.providerId,
    modelId: selected.modelId,
  });
  if (provenance.bypass) {
    return fail({
      stage: "provider_execution",
      failureCode: "model_route_denied",
      reason: provenance.reason,
      appliedPolicies: [authorization.policyVersionId],
      decisionId: authorization.decisionId,
      receipt: authorization.receipt,
      providerId: selected.providerId,
      modelId: selected.modelId,
      gatewayDecisionId,
    });
  }

  // 5b. Durable cost enforcement (Chat 3). Reserve budget for this attempt,
  // then durably mark it dispatched immediately before the provider call. A
  // denial at either step returns BEFORE the provider boundary: zero provider
  // calls. The reservation is an ESTIMATE-based budget control, not a
  // guaranteed spend cap.
  let reservationId: string | undefined;
  if (options.cost !== undefined) {
    const costAttempt = request.costAttempt;
    if (costAttempt === undefined) {
      return fail({
        stage: "cost_reservation",
        failureCode: "cost_attempt_identity_missing",
        reason:
          "cost enforcement is configured but the attempt identity is missing (fail closed)",
        appliedPolicies: [authorization.policyVersionId],
        decisionId: authorization.decisionId,
        receipt: authorization.receipt,
        providerId: selected.providerId,
        modelId: selected.modelId,
        gatewayDecisionId,
      });
    }
    const reserved = await options.cost.reserve({
      contractVersion: COST_HANDOFF_CONTRACT_VERSION,
      executionKey: costAttempt.executionKey,
      attemptKey: costAttempt.attemptKey,
      attemptKind: costAttempt.attemptKind,
      attemptIndex: costAttempt.attemptIndex,
      providerKey: selected.providerId,
      modelKey: selected.modelId,
      inputTokens: costAttempt.inputTokens,
      outputTokens: costAttempt.outputTokens,
      ...(costAttempt.cachedInputTokens === undefined
        ? {}
        : { cachedInputTokens: costAttempt.cachedInputTokens }),
      occurredAt: now().getTime(),
    });
    if (!isReservationGranted(reserved)) {
      return fail({
        stage: "cost_reservation",
        failureCode: "budget_denied",
        reason: `budget denied for attempt (${reserved.reasonCode})`,
        appliedPolicies: [authorization.policyVersionId],
        decisionId: authorization.decisionId,
        receipt: authorization.receipt,
        providerId: selected.providerId,
        modelId: selected.modelId,
        gatewayDecisionId,
      });
    }
    reservationId = reserved.reservationId;
    const marked = await options.cost.markDispatched({ reservationId });
    if (!isDispatchMarked(marked)) {
      return fail({
        stage: "cost_dispatch",
        failureCode: "dispatch_marker_denied",
        reason:
          marked.status === "denied"
            ? `durable dispatch marker denied (${marked.reasonCode})`
            : "attempt was already marked dispatched; refusing a second provider call",
        appliedPolicies: [authorization.policyVersionId],
        decisionId: authorization.decisionId,
        receipt: authorization.receipt,
        providerId: selected.providerId,
        modelId: selected.modelId,
        gatewayDecisionId,
      });
    }
  }

  try {
    const outcome = await options.provider.execute({
      providerId: selected.providerId,
      modelId: selected.modelId,
      gatewayDecisionId,
      correlationId: operation.correlationId,
      authorization,
      input: request.providerInput,
    });
    // 6a. Settle the reservation with the observed outcome. A settlement
    // denial is recorded but cannot un-call the provider: the reservation is
    // left dispatched, so TTL expiry turns it into a pending-settlement hold
    // rather than freeing the budget.
    if (
      options.cost !== undefined &&
      reservationId !== undefined &&
      request.costAttempt !== undefined
    ) {
      const settled = await options.cost.settle({
        contractVersion: COST_HANDOFF_CONTRACT_VERSION,
        reservationId,
        attemptKey: request.costAttempt.attemptKey,
        providerKey: selected.providerId,
        modelKey: selected.modelId,
        inputTokens: request.costAttempt.inputTokens,
        outputTokens: request.costAttempt.outputTokens,
        ...(request.costAttempt.cachedInputTokens === undefined
          ? {}
          : { cachedInputTokens: request.costAttempt.cachedInputTokens }),
        outcome: outcome.ok ? "succeeded" : "failed",
        occurredAt: now().getTime(),
      });
      if (settled.status === "denied") {
        await options.audit.record(
          makeAuditEvent({
            id: nextId(),
            type: "integration_failure",
            request: operation,
            actorIdentityId: options.actorIdentityId,
            now: now(),
            payload: {
              stage: "cost_settlement",
              failureCode: "cost_settlement_denied",
              reason: settled.reasonCode,
              reservationId,
            },
          }),
        );
      }
    }
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "model_request",
        request: operation,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: "provider_execution",
          providerId: selected.providerId,
          modelId: selected.modelId,
          gatewayDecisionId,
          decisionId: authorization.decisionId,
          ok: outcome.ok,
          reason: outcome.reason,
        },
      }),
    );
    if (!outcome.ok) {
      return fail({
        stage: "provider_execution",
        failureCode: "provider_execution_failed",
        reason: outcome.reason,
        appliedPolicies: [authorization.policyVersionId],
        decisionId: authorization.decisionId,
        receipt: authorization.receipt,
        providerId: selected.providerId,
        modelId: selected.modelId,
        gatewayDecisionId,
        providerCalled: true,
      });
    }
    return {
      ok: true,
      reason: outcome.reason,
      correlationId: operation.correlationId,
      appliedPolicies: [authorization.policyVersionId],
      decisionId: authorization.decisionId,
      receipt: authorization.receipt,
      providerId: selected.providerId,
      modelId: selected.modelId,
      gatewayDecisionId,
      providerCalled: true,
    };
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "provider execution failed";
    return fail({
      stage: "provider_execution",
      failureCode: "provider_execution_failed",
      reason: `provider execution failed (fail closed): ${message}`,
      appliedPolicies: [authorization.policyVersionId],
      decisionId: authorization.decisionId,
      receipt: authorization.receipt,
      providerId: selected.providerId,
      modelId: selected.modelId,
      gatewayDecisionId,
      providerCalled: true,
    });
  }
}

/** Re-exported for callers that build audit events alongside provider calls. */
export type { AuditEvent };
