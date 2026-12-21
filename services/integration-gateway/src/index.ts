/**
 * FSTS AI Hub — Integration Gateway.
 *
 * Mediates ALL outbound connectivity. The AI Hub does not hold provider
 * credentials directly; it submits governed operation requests to the API Hub
 * using credential references. It consumes policy references from the
 * Compliance Hub and enforces them.
 *
 * Phase 2 adds the governed execution path:
 *
 *   request → compliance decision gate → (allow only) → API Hub delivery
 *
 * The gate is mandatory and fail-closed: a governed execution that cannot
 * obtain a valid, signed, in-scope, fresh, policy-compatible allow decision is
 * never delivered. Every stage emits redacted audit evidence: the request, the
 * compliance decision, the delivery, and any failure.
 *
 * The gateway never bypasses the API Hub for external calls and never treats a
 * Compliance Hub policy or decision as optional.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  AuditEventSchema,
  canonicalJson,
  type ApiHubOperationRequest,
  type ApiHubOperationResponse,
  type AuditEvent,
  type AuditEventType,
  type ComplianceDecisionReceipt,
  type ComplianceDecisionRequest,
  type PolicyVersionCompatibility,
} from "@fsts/contracts";
import { redact } from "@fsts/redaction";
import { sha256Hex } from "@fsts/security";
import type { ApiHubDeliverySuccess } from "@fsts/connector-api-hub";
import {
  authorizationMatchesRequest,
  authorizeComplianceDecision,
  computeActionFingerprint,
  type ComplianceAuthorization,
  type ComplianceDecisionClient,
  type ComplianceGateDenialCode,
  type ComplianceSignatureVerifier,
} from "@fsts/connector-compliance-hub";

/** Pluggable API Hub client (Phase 1 operation surface). */
export interface ApiHubClient {
  invoke(request: ApiHubOperationRequest): Promise<ApiHubOperationResponse>;
}

/** Pluggable Compliance Hub client (Phase 1 policy surface). */
export interface ComplianceHubClient {
  getApplicablePolicies(input: {
    tenantId: string;
    connectedSystemId: string;
    dataClassification: string;
  }): Promise<ComplianceHubPolicyReferenceLike[]>;
}

interface ComplianceHubPolicyReferenceLike {
  policyVersionId: string;
}

export interface IntegrationRequest {
  operationId: string;
  tenantId: string;
  organizationId: string;
  environmentId: string;
  connectedSystemId: string;
  credentialRef: string;
  parameters: Record<string, unknown>;
  dataClassification: ApiHubOperationRequest["dataClassification"];
  correlationId: string;
  idempotencyKey: string;
  timeoutMs?: number;
}

export interface IntegrationResult {
  ok: boolean;
  response?: ApiHubOperationResponse;
  reason: string;
  /** Policies that applied to this operation. */
  appliedPolicies: string[];
}

/**
 * Invoke an external operation through the API Hub, after resolving applicable
 * Compliance Hub policies. Fails closed: if policy resolution fails, the
 * operation is not attempted.
 *
 * NOTE: this is the Phase 1 policy-resolution path. Governed execution that
 * requires an explicit compliance decision must use `executeGovernedOperation`.
 */
export async function invokeExternalOperation(
  request: IntegrationRequest,
  apiHub: ApiHubClient,
  complianceHub: ComplianceHubClient,
): Promise<IntegrationResult> {
  let policies: ComplianceHubPolicyReferenceLike[];
  try {
    policies = await complianceHub.getApplicablePolicies({
      tenantId: request.tenantId,
      connectedSystemId: request.connectedSystemId,
      dataClassification: request.dataClassification,
    });
  } catch {
    return {
      ok: false,
      reason: "compliance policy resolution failed (fail closed)",
      appliedPolicies: [],
    };
  }

  const apiRequest: ApiHubOperationRequest = {
    contractVersion: "v1",
    operationId: request.operationId,
    tenantId: request.tenantId,
    organizationId: request.organizationId,
    environmentId: request.environmentId,
    connectedSystemId: request.connectedSystemId,
    credentialRef: request.credentialRef,
    parameters: request.parameters,
    dataClassification: request.dataClassification,
    correlationId: request.correlationId,
    idempotencyKey: request.idempotencyKey,
    timeoutMs: request.timeoutMs ?? 30000,
    requestedAt: new Date().toISOString(),
  };

  const response = await apiHub.invoke(apiRequest);
  return {
    ok: response.outcome === "success",
    response,
    reason:
      response.outcome === "success"
        ? "operation succeeded"
        : `operation ${response.outcome}`,
    appliedPolicies: policies.map((p) => p.policyVersionId),
  };
}

/**
 * Guard: the AI Hub must never hold raw provider credentials. Only credential
 * references are permitted.
 */
export function assertCredentialReferenceOnly(input: {
  credentialRef?: string;
  rawCredential?: string;
}): { ok: boolean; reason: string } {
  if (input.rawCredential) {
    return {
      ok: false,
      reason: "raw credentials are prohibited; use a credential reference",
    };
  }
  if (!input.credentialRef) {
    return { ok: false, reason: "missing credential reference" };
  }
  return { ok: true, reason: "credential reference present" };
}

/* ------------------------------------------------------------------------- */
/* Governed execution path (Phase 2)                                          */
/* ------------------------------------------------------------------------- */

/** Audit sink. Implementations persist or forward redacted audit events. */
export interface AuditSink {
  record(event: AuditEvent): Promise<void> | void;
}

/** Delivery boundary the gateway depends on (typically `ApiHubDeliveryClient`). */
export interface ApiHubDeliveryBoundary {
  deliver(request: {
    operation: string;
    tenantId: string;
    organizationId?: string;
    classification: string;
    correlationId: string;
    idempotencyKey: string;
    body: unknown;
  }): Promise<ApiHubDeliverySuccess>;
}

export interface GovernedExecutionRequest extends IntegrationRequest {
  /** Dotted action identifier, e.g. `crm.contact.update`. */
  actionId: string;
  aiIdentityId: string;
  agentVersionId: string;
  /** The policy version the AI Hub believes applies. */
  policyVersionId: string;
  /** Optional override for the compliance decision request id. */
  decisionRequestId?: string;
}

export interface GovernedExecutionOptions {
  /** Compliance decision client (typically `ComplianceHubConnector`). */
  compliance: ComplianceDecisionClient;
  /** API Hub delivery boundary (typically `ApiHubDeliveryClient`). */
  apiHub: ApiHubDeliveryBoundary;
  /** Signature verifier for compliance decisions (owned by Chat 1). */
  verifySignature?: ComplianceSignatureVerifier;
  /** Explicit policy-version compatibility expectation. */
  policyCompatibility: PolicyVersionCompatibility;
  /** Audit sink for request/decision/delivery/failure evidence. */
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
}

export type GovernedExecutionFailureCode =
  | ComplianceGateDenialCode
  | "credential_not_reference"
  | "authorization_binding_mismatch"
  | "delivery_failed";

export interface GovernedExecutionResult {
  readonly ok: boolean;
  readonly reason: string;
  readonly correlationId: string;
  readonly appliedPolicies: string[];
  readonly decisionId?: string;
  readonly receipt?: ComplianceDecisionReceipt;
  readonly delivery?: ApiHubDeliverySuccess;
  /**
   * `accepted` means the API Hub accepted the delivery request; it does NOT
   * mean the downstream operation completed. Completion is tracked separately.
   */
  readonly deliveryState?: "accepted" | "completed";
  readonly completed?: boolean;
  readonly failureCode?: GovernedExecutionFailureCode;
}

export function makeAuditEvent(input: {
  id: string;
  type: AuditEventType;
  request: GovernedExecutionRequest;
  actorIdentityId: string;
  now: Date;
  payload: Record<string, unknown>;
}): AuditEvent {
  const base = {
    contractVersion: "v1" as const,
    id: input.id,
    type: input.type,
    tenantId: input.request.tenantId,
    organizationId: input.request.organizationId,
    environmentId: input.request.environmentId,
    connectedSystemId: input.request.connectedSystemId,
    aiIdentityId: input.request.aiIdentityId,
    agentVersionId: input.request.agentVersionId,
    actorIdentityId: input.actorIdentityId,
    correlationId: input.request.correlationId,
    traceId: input.request.correlationId,
    dataClassification: input.request.dataClassification,
    // Redact every payload before it is recorded or hashed.
    payload: redact(input.payload) as Record<string, unknown>,
    retentionClass: "standard" as const,
    occurredAt: input.now.toISOString(),
  };
  const integrityHash = sha256Hex(canonicalJson(base));
  return AuditEventSchema.parse({ ...base, integrityHash });
}

/**
 * Execute a governed operation. Compliance is decided BEFORE delivery; only an
 * allow decision authorizes the API Hub call. Every stage emits audit evidence
 * and every failure path fails closed.
 */
export async function executeGovernedOperation(
  request: GovernedExecutionRequest,
  options: GovernedExecutionOptions,
): Promise<GovernedExecutionResult> {
  const now = options.now ?? (() => new Date());
  let counter = 0;
  const nextId =
    options.nextId ??
    (() => `evt_${request.correlationId}_${(counter += 1)}`.slice(0, 128));

  const credentialCheck = assertCredentialReferenceOnly({
    credentialRef: request.credentialRef,
  });
  if (!credentialCheck.ok) {
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "integration_failure",
        request,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: "preflight",
          failureCode: "credential_not_reference",
          reason: credentialCheck.reason,
        },
      }),
    );
    return {
      ok: false,
      reason: credentialCheck.reason,
      correlationId: request.correlationId,
      appliedPolicies: [],
      failureCode: "credential_not_reference",
    };
  }

  const actionFingerprint = computeActionFingerprint({
    tenantId: request.tenantId,
    organizationId: request.organizationId,
    environmentId: request.environmentId,
    connectedSystemId: request.connectedSystemId,
    operationId: request.operationId,
    credentialRef: request.credentialRef,
    actionId: request.actionId,
    dataClassification: request.dataClassification,
    parameters: request.parameters,
  });

  const decisionRequest: ComplianceDecisionRequest = {
    contractVersion: "v1",
    decisionRequestId:
      request.decisionRequestId ?? `dr_${request.correlationId}`.slice(0, 128),
    tenantId: request.tenantId,
    organizationId: request.organizationId,
    environmentId: request.environmentId,
    connectedSystemId: request.connectedSystemId,
    aiIdentityId: request.aiIdentityId,
    agentVersionId: request.agentVersionId,
    action: {
      actionId: request.actionId,
      actionFingerprint,
      operationId: request.operationId,
    },
    dataClassification: request.dataClassification,
    policyVersionId: request.policyVersionId,
    correlationId: request.correlationId,
    idempotencyKey: request.idempotencyKey,
    requestedAt: now().toISOString(),
  };

  await options.audit.record(
    makeAuditEvent({
      id: nextId(),
      type: "integration_request",
      request,
      actorIdentityId: options.actorIdentityId,
      now: now(),
      payload: {
        stage: "request",
        operationId: request.operationId,
        actionId: request.actionId,
        actionFingerprint,
        credentialRef: request.credentialRef,
        policyVersionId: request.policyVersionId,
        // Parameters are redacted by makeAuditEvent.
        parameters: request.parameters,
      },
    }),
  );

  const gate = await authorizeComplianceDecision(decisionRequest, {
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
  });

  if (!gate.authorized) {
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "compliance_decision",
        request,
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
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "integration_failure",
        request,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: "compliance_decision",
          failureCode: gate.code,
          reason: gate.reason,
        },
      }),
    );
    return {
      ok: false,
      reason: gate.reason,
      correlationId: request.correlationId,
      appliedPolicies: gate.receipt ? [gate.receipt.policyVersionId] : [],
      ...(gate.decisionId === undefined ? {} : { decisionId: gate.decisionId }),
      ...(gate.receipt === undefined ? {} : { receipt: gate.receipt }),
      failureCode: gate.code,
    };
  }

  const authorization: ComplianceAuthorization = gate.authorization;

  await options.audit.record(
    makeAuditEvent({
      id: nextId(),
      type: "compliance_decision",
      request,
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
      },
    }),
  );

  // Defense in depth: the authorization must still be bound to this exact
  // request and gate-issued before any delivery occurs.
  if (!authorizationMatchesRequest(authorization, decisionRequest)) {
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "integration_failure",
        request,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: "authorization_binding",
          failureCode: "authorization_binding_mismatch",
          reason: "authorization is not bound to the requested action",
        },
      }),
    );
    return {
      ok: false,
      reason:
        "authorization is not bound to the requested action (fail closed)",
      correlationId: request.correlationId,
      appliedPolicies: [authorization.policyVersionId],
      decisionId: authorization.decisionId,
      receipt: authorization.receipt,
      failureCode: "authorization_binding_mismatch",
    };
  }

  try {
    const delivery = await options.apiHub.deliver({
      operation: request.actionId,
      tenantId: request.tenantId,
      organizationId: request.organizationId,
      classification: request.dataClassification,
      correlationId: request.correlationId,
      idempotencyKey: request.idempotencyKey,
      body: request.parameters,
    });
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "integration_delivery",
        request,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: "delivery",
          // Acceptance is recorded as acceptance, never as completion.
          accepted: delivery.accepted,
          deliveryState: delivery.deliveryState,
          completed: delivery.completed,
          duplicate: delivery.duplicate,
          receiptVerified: delivery.receiptVerified,
          status: delivery.status,
          decisionId: authorization.decisionId,
          receiptId: delivery.receipt?.receiptId ?? null,
        },
      }),
    );
    return {
      ok: true,
      reason: delivery.duplicate
        ? "delivery request accepted by API Hub (idempotent duplicate; delivery not confirmed)"
        : "delivery request accepted by API Hub (delivery not confirmed)",
      correlationId: request.correlationId,
      appliedPolicies: [authorization.policyVersionId],
      decisionId: authorization.decisionId,
      receipt: authorization.receipt,
      delivery,
      deliveryState: delivery.deliveryState,
      completed: delivery.completed,
    };
  } catch (error) {
    const code =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      typeof (error as { code: unknown }).code === "string"
        ? (error as { code: string }).code
        : "delivery_failed";
    const message =
      error instanceof Error ? error.message : "API Hub delivery failed";
    await options.audit.record(
      makeAuditEvent({
        id: nextId(),
        type: "integration_failure",
        request,
        actorIdentityId: options.actorIdentityId,
        now: now(),
        payload: {
          stage: "delivery",
          failureCode: code,
          reason: message,
          decisionId: authorization.decisionId,
        },
      }),
    );
    return {
      ok: false,
      reason: `API Hub delivery failed (fail closed): ${message}`,
      correlationId: request.correlationId,
      appliedPolicies: [authorization.policyVersionId],
      decisionId: authorization.decisionId,
      receipt: authorization.receipt,
      failureCode: "delivery_failed",
    };
  }
}

export * from "./provider-execution.js";
