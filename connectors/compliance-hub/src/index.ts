/**
 * FSTS AI Hub — Compliance Hub connector.
 *
 * The Compliance Hub supplies applicable policies, control references, and
 * compliance DECISIONS. The AI Hub enforces them. The Compliance Hub does not
 * execute product actions and the AI Hub does not recreate compliance logic.
 *
 * Two surfaces are exposed:
 *   - `getApplicablePolicies` — policy supply (Phase 1).
 *   - `requestDecision`       — the pre-execution compliance decision (Phase 2).
 *
 * Every response is runtime-validated. Every call is bounded by a timeout,
 * a hard attempt ceiling, and an optional circuit breaker so a failing
 * Compliance Hub cannot be amplified into a retry storm.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  ComplianceDecisionRequestSchema,
  ComplianceDecisionSchema,
  ComplianceHubPolicyReferenceSchema,
  type ComplianceDecision,
  type ComplianceDecisionRequest,
  type ComplianceHubPolicyReference,
} from "@fsts/contracts";
import {
  OperationTimeoutError,
  executeWithResilience,
  withTimeout,
  type CircuitBreaker,
  type RetryPolicy,
} from "@fsts/resilience";

export interface ComplianceHubTransport {
  get(
    path: string,
    query: Record<string, string>,
    headers: Record<string, string>,
  ): Promise<{ status: number; body: unknown }>;
  /** Required for the decision surface. Optional so policy-only transports keep working. */
  post?(
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<{ status: number; body: unknown }>;
}

export interface ComplianceHubConnectorOptions {
  baseUrl: string;
  transport: ComplianceHubTransport;
  getServiceToken: () => Promise<string>;
  /** Hard timeout for a decision request, in milliseconds. */
  timeoutMs?: number;
  /** Bounded retry policy for the decision surface. */
  retry?: RetryPolicy;
  /** Optional circuit breaker shared across decision calls. */
  breaker?: CircuitBreaker;
  /** Injectable sleep/random for deterministic tests. */
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
}

export class ComplianceHubConnectorError extends Error {
  readonly code: string;
  /** True when the failure is a dependency failure that may be retried. */
  readonly retryable: boolean;
  constructor(code: string, message: string, retryable = false) {
    super(message);
    this.name = "ComplianceHubConnectorError";
    this.code = code;
    this.retryable = retryable;
  }
}

const DEFAULT_DECISION_TIMEOUT_MS = 10_000;
const DEFAULT_DECISION_RETRY: RetryPolicy = Object.freeze({
  maxAttempts: 2,
  baseDelayMs: 200,
  maxDelayMs: 1_000,
  jitterRatio: 0.2,
});

export class ComplianceHubConnector {
  private readonly options: ComplianceHubConnectorOptions;

  constructor(options: ComplianceHubConnectorOptions) {
    this.options = options;
  }

  async getApplicablePolicies(input: {
    tenantId: string;
    connectedSystemId: string;
    dataClassification: string;
  }): Promise<ComplianceHubPolicyReference[]> {
    const token = await this.options.getServiceToken();
    if (token.trim().length === 0) {
      throw new ComplianceHubConnectorError(
        "missing_service_token",
        "Compliance Hub service token was unavailable",
      );
    }

    const { status, body } = await this.options.transport.get(
      "/v1/policies/applicable",
      {
        tenantId: input.tenantId,
        connectedSystemId: input.connectedSystemId,
        dataClassification: input.dataClassification,
      },
      {
        authorization: `Bearer ${token}`,
      },
    );

    if (status < 200 || status >= 300) {
      throw new ComplianceHubConnectorError(
        "upstream_error",
        "Compliance Hub did not return a successful response",
      );
    }

    if (!Array.isArray(body)) {
      throw new ComplianceHubConnectorError(
        "invalid_response",
        "Compliance Hub response was not an array",
      );
    }

    const policies: ComplianceHubPolicyReference[] = [];
    for (const item of body) {
      const parsed = ComplianceHubPolicyReferenceSchema.safeParse(item);
      if (!parsed.success) {
        throw new ComplianceHubConnectorError(
          "invalid_policy",
          "Compliance Hub policy failed contract validation",
        );
      }
      policies.push(parsed.data);
    }
    return policies;
  }

  /**
   * Request a compliance decision for a governed action.
   *
   * Fails closed: an invalid request is never sent, a non-2xx response is an
   * error, and a response that does not validate against the strict decision
   * contract (including a missing signature) is rejected as `invalid_response`.
   */
  async requestDecision(
    request: ComplianceDecisionRequest,
  ): Promise<ComplianceDecision> {
    const parsed = ComplianceDecisionRequestSchema.safeParse(request);
    if (!parsed.success) {
      throw new ComplianceHubConnectorError(
        "invalid_request",
        "Compliance Hub decision request failed contract validation",
      );
    }
    const post = this.options.transport.post;
    if (!post) {
      throw new ComplianceHubConnectorError(
        "unsupported_transport",
        "Compliance Hub transport does not support decision requests",
      );
    }

    const timeoutMs = this.options.timeoutMs ?? DEFAULT_DECISION_TIMEOUT_MS;
    const retry = this.options.retry ?? DEFAULT_DECISION_RETRY;

    return executeWithResilience({
      ...(this.options.breaker === undefined
        ? {}
        : { breaker: this.options.breaker }),
      ...(this.options.sleep === undefined
        ? {}
        : { sleep: this.options.sleep }),
      ...(this.options.random === undefined
        ? {}
        : { random: this.options.random }),
      retry,
      isRetryable: (error) => {
        if (error instanceof OperationTimeoutError) return true;
        if (error instanceof ComplianceHubConnectorError)
          return error.retryable;
        return false;
      },
      operation: async () => {
        const token = await this.options.getServiceToken();
        if (token.trim().length === 0) {
          throw new ComplianceHubConnectorError(
            "missing_service_token",
            "Compliance Hub service token was unavailable",
          );
        }
        const { status, body } = await withTimeout(
          post.call(this.options.transport, "/v1/decisions", parsed.data, {
            "content-type": "application/json",
            authorization: `Bearer ${token}`,
            "x-correlation-id": parsed.data.correlationId,
          }),
          timeoutMs,
          "Compliance Hub decision request timed out",
        );
        if (status < 200 || status >= 300) {
          throw new ComplianceHubConnectorError(
            "upstream_error",
            `Compliance Hub returned status ${status}`,
            status >= 500 || status === 429,
          );
        }
        const decision = ComplianceDecisionSchema.safeParse(body);
        if (!decision.success) {
          throw new ComplianceHubConnectorError(
            "invalid_response",
            "Compliance Hub decision failed contract validation",
          );
        }
        return decision.data;
      },
    });
  }
}

export * from "./gate.js";

export * from "./approval.js";
