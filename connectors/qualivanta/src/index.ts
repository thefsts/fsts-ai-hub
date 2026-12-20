/**
 * FSTS AI Hub — QUALIVANTA connector.
 *
 * The AI Hub does NOT recreate QUALIVANTA. QA certification, evaluation suites,
 * and certification signing are owned by QUALIVANTA. This connector is the AI
 * Hub's governed client: it submits certification REQUESTS, validates the
 * returned certification RESULTS against the AI Hub contract, and fails closed
 * on anything unexpected.
 *
 * Honest capability statement:
 * - The transport is INJECTED. This package ships no HTTP client, no
 *   credentials, and no live QUALIVANTA endpoint. Wiring a real transport is a
 *   deployment decision that requires QUALIVANTA access and owner approval.
 * - A simulated transport is provided for contract tests only. It is labeled
 *   SIMULATION_ONLY and must never be used in production.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  CertificationResultSchema,
  areArtifactsEquivalent,
  type CertificationRequest,
  type CertificationResult,
} from "@fsts/contracts";
import { verifyCertificationEvidenceIntegrity } from "@fsts/qa-certification";

export interface QualivantaTransportResponse {
  status: number;
  body: unknown;
}

export interface QualivantaTransport {
  get(
    path: string,
    headers: Record<string, string>,
  ): Promise<QualivantaTransportResponse>;
  post(
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<QualivantaTransportResponse>;
}

export interface QualivantaConnectorOptions {
  baseUrl: string;
  transport: QualivantaTransport;
  /** Returns a short-lived service token. Never a hard-coded credential. */
  getServiceToken: () => Promise<string>;
  /**
   * Explicit enablement gate. Defaults to `false` (disabled). A connector that
   * has not been explicitly enabled refuses to construct, so no live QUALIVANTA
   * call can be made by accident.
   */
  enabled?: boolean;
}

/**
 * Recorded blocker for the live QUALIVANTA producer contract.
 *
 * As of this change, the QUALIVANTA producer repository/endpoint could not be
 * confirmed with scoped read-only access: `thefsts/qualivanta` does not resolve
 * for the scoped GitHub token and `git ls-remote` returns "Repository not
 * found". The connector therefore stays disabled until the real producer
 * contract is confirmed and an owner approves a live transport.
 */
export const QUALIVANTA_CONNECTOR_BLOCKER = {
  code: "qualivanta_endpoint_unavailable",
  status: "disabled",
  reason:
    "QUALIVANTA producer contract could not be confirmed with scoped read-only access: thefsts/qualivanta is not resolvable and git ls-remote returns 'Repository not found'.",
} as const;

export class QualivantaConnectorError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.name = "QualivantaConnectorError";
    this.code = code;
  }
}

function isSuccess(status: number): boolean {
  return status >= 200 && status < 300;
}

export class QualivantaConnector {
  private readonly options: QualivantaConnectorOptions;

  constructor(options: QualivantaConnectorOptions) {
    if (options.enabled !== true) {
      throw new QualivantaConnectorError(
        "connector_disabled",
        `${QUALIVANTA_CONNECTOR_BLOCKER.reason} The QUALIVANTA connector is disabled by default; set enabled: true only after the producer contract is verified and a live transport is approved.`,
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
   * Submit a certification request. The response is validated against the
   * contract, must echo the request scope and artifact, and must carry a
   * self-consistent evidence manifest. Any deviation fails closed.
   */
  async submitCertificationRequest(
    request: CertificationRequest,
  ): Promise<CertificationResult> {
    const headers = await this.headers(request.correlationId);
    let response: QualivantaTransportResponse;
    try {
      response = await this.options.transport.post(
        "/v1/certifications",
        request,
        { ...headers, "x-idempotency-key": request.idempotencyKey },
      );
    } catch {
      throw new QualivantaConnectorError(
        "upstream_unavailable",
        "QUALIVANTA transport failed; certification cannot be assumed",
      );
    }
    if (!isSuccess(response.status)) {
      throw new QualivantaConnectorError(
        "upstream_error",
        `QUALIVANTA returned HTTP ${response.status}`,
      );
    }
    const result = this.parseResult(response.body);
    if (result.requestId !== request.id) {
      throw new QualivantaConnectorError(
        "response_scope_mismatch",
        "QUALIVANTA certification result does not reference the submitted request",
      );
    }
    this.assertScopeAndArtifact(request, result);
    return result;
  }

  /**
   * Retrieve the current state of a certification. Used for polling a pending
   * certification and for detecting expiry/revocation/supersession.
   */
  async getCertificationResult(
    certificationId: string,
    correlationId: string,
  ): Promise<CertificationResult> {
    const headers = await this.headers(correlationId);
    let response: QualivantaTransportResponse;
    try {
      response = await this.options.transport.get(
        `/v1/certifications/${encodeURIComponent(certificationId)}`,
        headers,
      );
    } catch {
      throw new QualivantaConnectorError(
        "upstream_unavailable",
        "QUALIVANTA transport failed; certification state is unknown",
      );
    }
    if (response.status === 404) {
      throw new QualivantaConnectorError(
        "certification_not_found",
        "QUALIVANTA has no record of this certification",
      );
    }
    if (!isSuccess(response.status)) {
      throw new QualivantaConnectorError(
        "upstream_error",
        `QUALIVANTA returned HTTP ${response.status}`,
      );
    }
    const result = this.parseResult(response.body);
    if (result.id !== certificationId) {
      throw new QualivantaConnectorError(
        "response_scope_mismatch",
        "QUALIVANTA returned a different certification than requested",
      );
    }
    return result;
  }

  private parseResult(body: unknown): CertificationResult {
    const parsed = CertificationResultSchema.safeParse(body);
    if (!parsed.success) {
      throw new QualivantaConnectorError(
        "invalid_response",
        "QUALIVANTA certification result failed contract validation",
      );
    }
    const integrity = verifyCertificationEvidenceIntegrity(parsed.data);
    if (!integrity.ok) {
      throw new QualivantaConnectorError(
        integrity.reasonCode ?? "evidence_integrity_mismatch",
        integrity.reason ?? "QUALIVANTA evidence manifest failed verification",
      );
    }
    return parsed.data;
  }

  private assertScopeAndArtifact(
    request: CertificationRequest,
    result: CertificationResult,
  ): void {
    const scopeMatches =
      result.tenantId === request.tenantId &&
      result.organizationId === request.organizationId &&
      result.environmentId === request.environmentId &&
      result.connectedSystemId === request.connectedSystemId;
    if (!scopeMatches) {
      throw new QualivantaConnectorError(
        "response_scope_mismatch",
        "QUALIVANTA certification result scope does not match the request",
      );
    }
    if (!areArtifactsEquivalent(result.artifact, request.artifact)) {
      throw new QualivantaConnectorError(
        "response_scope_mismatch",
        "QUALIVANTA certification result artifact does not match the request",
      );
    }
  }
}
