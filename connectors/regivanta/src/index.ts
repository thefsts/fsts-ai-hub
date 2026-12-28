/**
 * FSTS AI Hub — REGIVANTA connector.
 *
 * The AI Hub does NOT recreate REGIVANTA. Regulatory submission, regulator
 * correspondence, and approval authority are owned by REGIVANTA. This connector
 * is the AI Hub's governed client: it submits minimum, reference-only handoff
 * envelopes and validates REGIVANTA receipts.
 *
 * Honest capability statement:
 * - The transport is INJECTED. This package ships no HTTP client, no
 *   credentials, and no live REGIVANTA endpoint. Wiring a real transport is a
 *   deployment decision that requires REGIVANTA access and owner/legal approval.
 * - A QA certification pass is never regulatory approval, and this connector
 *   never reports one as the other.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  RegulatoryHandoffReceiptSchema,
  type RegulatoryHandoffEnvelope,
  type RegulatoryHandoffReceipt,
} from "@fsts/contracts";
import { validateRegulatoryHandoffEnvelope } from "@fsts/regulatory-handoff";

export interface RegivantaTransportResponse {
  status: number;
  body: unknown;
}

export interface RegivantaTransport {
  get(
    path: string,
    headers: Record<string, string>,
  ): Promise<RegivantaTransportResponse>;
  post(
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<RegivantaTransportResponse>;
}

export interface RegivantaConnectorOptions {
  baseUrl: string;
  transport: RegivantaTransport;
  /** Returns a short-lived service token. Never a hard-coded credential. */
  getServiceToken: () => Promise<string>;
  /**
   * Explicit enablement gate. Defaults to `false` (disabled). A connector that
   * has not been explicitly enabled refuses to construct, so no live REGIVANTA
   * call can be made by accident.
   */
  enabled?: boolean;
}

/**
 * Recorded blocker for the live REGIVANTA producer contract.
 *
 * As of this change, the REGIVANTA producer repository/endpoint could not be
 * confirmed with scoped read-only access: `thefsts/regivanta` does not resolve
 * for the scoped GitHub token and `git ls-remote` returns "Repository not
 * found". The connector therefore stays disabled until the real producer
 * contract is confirmed and an owner approves a live transport.
 */
export const REGIVANTA_CONNECTOR_BLOCKER = {
  code: "regivanta_endpoint_unavailable",
  status: "disabled",
  reason:
    "REGIVANTA producer contract could not be confirmed with scoped read-only access: thefsts/regivanta is not resolvable and git ls-remote returns 'Repository not found'.",
} as const;

export class RegivantaConnectorError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "RegivantaConnectorError";
    this.code = code;
  }
}

function isSuccess(status: number): boolean {
  return status >= 200 && status < 300;
}

export class RegivantaConnector {
  private readonly options: RegivantaConnectorOptions;

  constructor(options: RegivantaConnectorOptions) {
    if (options.enabled !== true) {
      throw new RegivantaConnectorError(
        "connector_disabled",
        `${REGIVANTA_CONNECTOR_BLOCKER.reason} The REGIVANTA connector is disabled by default; set enabled: true only after the producer contract is verified and a live transport is approved.`,
      );
    }
    this.options = options;
  }

  private async headers(
    correlationId: string,
  ): Promise<Record<string, string>> {
    const token = await this.options.getServiceToken();
    return {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
      "x-correlation-id": correlationId,
    };
  }

  /**
   * Submit a regulatory handoff envelope. The envelope is validated for
   * minimum-data and reference-only evidence BEFORE it leaves the AI Hub. The
   * returned receipt is validated and must reference the same handoff and
   * correlation ID. Any deviation fails closed.
   */
  async submitHandoff(
    envelope: RegulatoryHandoffEnvelope,
  ): Promise<RegulatoryHandoffReceipt> {
    const validated = validateRegulatoryHandoffEnvelope(envelope);
    const headers = await this.headers(validated.correlationId);
    let response: RegivantaTransportResponse;
    try {
      response = await this.options.transport.post("/v1/handoffs", validated, {
        ...headers,
        "x-idempotency-key": validated.idempotencyKey,
      });
    } catch {
      throw new RegivantaConnectorError(
        "upstream_unavailable",
        "REGIVANTA transport failed; acknowledgement cannot be assumed",
      );
    }
    if (!isSuccess(response.status)) {
      throw new RegivantaConnectorError(
        "upstream_error",
        `REGIVANTA returned HTTP ${response.status}`,
      );
    }
    const receipt = this.parseReceipt(response.body);
    if (receipt.handoffId !== validated.id) {
      throw new RegivantaConnectorError(
        "response_scope_mismatch",
        "REGIVANTA receipt does not reference the submitted handoff",
      );
    }
    if (receipt.correlationId !== validated.correlationId) {
      throw new RegivantaConnectorError(
        "correlation_mismatch",
        "REGIVANTA receipt correlation ID does not match the handoff",
      );
    }
    return receipt;
  }

  /**
   * Retrieve the current receipt/status for a handoff. Used to poll for
   * acknowledgement, rejection, revision requests, or submission failures.
   */
  async getHandoffReceipt(
    handoffId: string,
    correlationId: string,
  ): Promise<RegulatoryHandoffReceipt> {
    const headers = await this.headers(correlationId);
    let response: RegivantaTransportResponse;
    try {
      response = await this.options.transport.get(
        `/v1/handoffs/${encodeURIComponent(handoffId)}`,
        headers,
      );
    } catch {
      throw new RegivantaConnectorError(
        "upstream_unavailable",
        "REGIVANTA transport failed; handoff state is unknown",
      );
    }
    if (response.status === 404) {
      throw new RegivantaConnectorError(
        "handoff_not_found",
        "REGIVANTA has no record of this handoff",
      );
    }
    if (!isSuccess(response.status)) {
      throw new RegivantaConnectorError(
        "upstream_error",
        `REGIVANTA returned HTTP ${response.status}`,
      );
    }
    const receipt = this.parseReceipt(response.body);
    if (receipt.handoffId !== handoffId) {
      throw new RegivantaConnectorError(
        "response_scope_mismatch",
        "REGIVANTA returned a different handoff than requested",
      );
    }
    return receipt;
  }

  private parseReceipt(body: unknown): RegulatoryHandoffReceipt {
    const parsed = RegulatoryHandoffReceiptSchema.safeParse(body);
    if (!parsed.success) {
      throw new RegivantaConnectorError(
        "invalid_response",
        "REGIVANTA receipt failed contract validation",
      );
    }
    return parsed.data;
  }
}
