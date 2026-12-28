/**
 * FSTS AI Hub — API Hub envelope delivery client.
 *
 * The API Hub owns the service-to-service delivery boundary: signing, nonce and
 * replay protection, idempotency, receipts, and connector health. This client
 * does NOT recreate any of that. It builds a compatible service request
 * envelope, delegates signing to an injected signer, submits the envelope, and
 * validates the API Hub's signed receipt or error contract.
 *
 * Fail-closed rules:
 *   - outbound delivery is DISABLED unless explicitly enabled;
 *   - an envelope is never sent without a signer and a service token;
 *   - only schema versions declared in `API_HUB_ACCEPTED_SCHEMA_VERSIONS` are
 *     accepted from the API Hub;
 *   - a receipt is bound to the originating request (request id, correlation
 *     id, body hash, subject type) and its signature is verified against an
 *     injected trusted key before it is accepted as delivery evidence;
 *   - acceptance is NOT completion: a success result records an accepted
 *     delivery request, never a completed delivery;
 *   - a non-2xx response, a rejected receipt, an idempotency conflict, a
 *     malformed body, a timeout, or an open circuit all fail closed;
 *   - every call is bounded by a timeout, a hard attempt ceiling, and an
 *     optional circuit breaker.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import {
  API_HUB_ENVELOPE_SCHEMA_VERSION,
  ApiHubAcceptanceAckSchema,
  ApiHubConnectorHealthReportSchema,
  ApiHubErrorSchema,
  ApiHubServiceRequestEnvelopeSchema,
  ApiHubSignedReceiptSchema,
  canonicalJson,
  isAcceptedApiHubSchemaVersion,
  toApiHubClassification,
  type ApiHubAcceptanceAck,
  type ApiHubConnectorHealthReport,
  type ApiHubError,
  type ApiHubServiceRequestEnvelope,
  type ApiHubSignatureAlgorithm,
  type ApiHubSignatureMetadata,
  type ApiHubSignedReceipt,
} from "@fsts/contracts";
import { sha256Hex } from "@fsts/security";
import {
  CircuitOpenError,
  OperationTimeoutError,
  executeWithResilience,
  withTimeout,
  type CircuitBreaker,
  type RetryPolicy,
} from "@fsts/resilience";

export interface ApiHubEnvelopeTransport {
  post(
    path: string,
    body: unknown,
    headers: Record<string, string>,
  ): Promise<{ status: number; body: unknown }>;
  get?(
    path: string,
    headers: Record<string, string>,
  ): Promise<{ status: number; body: unknown }>;
}

/** Injected signer. Signing primitives are owned by Chat 1 / the API Hub. */
export interface ApiHubRequestSigner {
  sign(
    canonical: string,
  ): Promise<ApiHubSignatureMetadata> | ApiHubSignatureMetadata;
}

/**
 * A trusted API Hub receipt-verification key. The AI Hub does not hold signing
 * primitives; verification is delegated to an injected key implementation
 * (Chat 1 / the API Hub) that returns true only for a valid signature over the
 * canonical receipt string.
 */
export interface ApiHubTrustedReceiptKey {
  readonly keyId: string;
  readonly algorithm: ApiHubSignatureAlgorithm;
  verify(canonical: string, signatureValue: string): Promise<boolean> | boolean;
}

/**
 * Canonical receipt string: the receipt serialized as canonical JSON with the
 * `signature` member removed. The API Hub receipt contract does not define a
 * signing string, so the AI Hub pins this deterministic rule; a receipt is
 * never accepted as delivery evidence unless an injected trusted key verifies
 * it over exactly these bytes.
 */
export function canonicalReceiptString(receipt: ApiHubSignedReceipt): string {
  const { signature: _signature, ...unsigned } = receipt;
  return canonicalJson(unsigned);
}

export type ApiHubDeliveryErrorCode =
  | "outbound_disabled"
  | "invalid_request"
  | "missing_signer"
  | "missing_service_token"
  | "unsupported_transport"
  | "invalid_response"
  | "schema_version_unsupported"
  | "idempotency_conflict"
  | "rejected"
  | "upstream_error"
  | "timeout"
  | "circuit_open"
  | "untrusted_receipt_key"
  | "untrusted_receipt_issuer"
  | "invalid_receipt_signature"
  | "receipt_binding_mismatch"
  | "receipt_missing";

export class ApiHubDeliveryError extends Error {
  readonly code: ApiHubDeliveryErrorCode;
  readonly retryable: boolean;
  readonly status?: number;
  readonly apiError?: ApiHubError;
  readonly receipt?: ApiHubSignedReceipt;
  constructor(
    code: ApiHubDeliveryErrorCode,
    message: string,
    extra: {
      retryable?: boolean;
      status?: number;
      apiError?: ApiHubError;
      receipt?: ApiHubSignedReceipt;
    } = {},
  ) {
    super(message);
    this.name = "ApiHubDeliveryError";
    this.code = code;
    this.retryable = extra.retryable ?? false;
    if (extra.status !== undefined) this.status = extra.status;
    if (extra.apiError !== undefined) this.apiError = extra.apiError;
    if (extra.receipt !== undefined) this.receipt = extra.receipt;
  }
}

export interface ApiHubDeliveryRequest {
  /** Dotted operation identifier, e.g. `crm.contact.update`. */
  operation: string;
  tenantId: string;
  organizationId?: string;
  /** AI Hub data classification (lower-case). Mapped to the API Hub vocabulary. */
  classification: string;
  correlationId: string;
  idempotencyKey: string;
  /** Operation body. Only its hash is bound into the envelope. */
  body: unknown;
  /** Override the routing destination. */
  destination?: string;
}

/**
 * Result of a delivery attempt. `accepted` means the API Hub accepted the
 * request; it does NOT mean the downstream operation completed. Completion is
 * a separate, later signal that this client never infers from acceptance.
 */
export interface ApiHubDeliverySuccess {
  readonly accepted: true;
  /** Always false for an acceptance response; completion is tracked separately. */
  readonly completed: false;
  readonly deliveryState: "accepted";
  readonly duplicate: boolean;
  readonly status: number;
  readonly correlationId: string;
  readonly receipt?: ApiHubSignedReceipt;
  readonly ack?: ApiHubAcceptanceAck;
  /** True only when the receipt signature verified against a trusted key. */
  readonly receiptVerified: boolean;
}

export interface ApiHubDeliveryClientOptions {
  baseUrl: string;
  transport: ApiHubEnvelopeTransport;
  getServiceToken: () => Promise<string>;
  /** Injected signer. Without one, delivery fails closed. */
  signer?: ApiHubRequestSigner;
  /** Envelope `serviceId` / routing source. Defaults to `fsts-ai-hub`. */
  serviceId?: string;
  /** Default routing destination. Defaults to `fsts-api-hub`. */
  destination?: string;
  /** Outbound delivery is disabled unless explicitly enabled. */
  outboundDeliveryEnabled?: boolean;
  timeoutMs?: number;
  retry?: RetryPolicy;
  breaker?: CircuitBreaker;
  now?: () => Date;
  nonce?: () => string;
  sleep?: (ms: number) => Promise<void>;
  random?: () => number;
  healthPath?: string;
  /**
   * Trusted keys used to verify API Hub receipt signatures. With no trusted
   * key, a signed receipt is rejected (`untrusted_receipt_key`) and never
   * accepted as delivery evidence.
   */
  trustedReceiptKeys?: readonly ApiHubTrustedReceiptKey[];
  /** Trusted receipt issuers. Defaults to `["fsts-api-hub"]`. */
  trustedReceiptIssuers?: readonly string[];
  /**
   * Whether an unsigned acceptance acknowledgement may be treated as an
   * accepted request. Defaults to false: an unsigned ack is not delivery
   * evidence and fails closed.
   */
  acceptUnsignedAck?: boolean;
}

const DEFAULT_SERVICE_ID = "fsts-ai-hub";
const DEFAULT_DESTINATION = "fsts-api-hub";
const DEFAULT_DELIVERY_PATH = "/v1/service-requests";
const DEFAULT_HEALTH_PATH = "/v1/connectors/health";
const DEFAULT_TIMEOUT_MS = 10_000;
const DEFAULT_RETRY: RetryPolicy = Object.freeze({
  maxAttempts: 2,
  baseDelayMs: 250,
  maxDelayMs: 2_000,
  jitterRatio: 0.2,
});

const DEFAULT_TRUSTED_RECEIPT_ISSUERS: readonly string[] = Object.freeze([
  "fsts-api-hub",
]);

const DOTTED_OPERATION = /^[a-z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)+$/;
const CORRELATION_ID = /^[A-Za-z0-9_.:-]{8,128}$/;
const IDEMPOTENCY_KEY = /^[A-Za-z0-9_-]{8,128}$/;

/**
 * Canonical request string bound by the API Hub signature:
 * `METHOD\npath\ntimestamp\nnonce\nbodyHash`.
 */
export function canonicalRequestString(input: {
  method: string;
  path: string;
  timestamp: string;
  nonce: string;
  bodyHash: string;
}): string {
  return [
    input.method.toUpperCase(),
    input.path,
    input.timestamp,
    input.nonce,
    input.bodyHash,
  ].join("\n");
}

function defaultNonce(): string {
  // 24 random bytes -> 32 URL-safe characters, within the 20..128 nonce rule.
  const bytes = new Uint8Array(24);
  const cryptoObj = globalThis.crypto;
  cryptoObj.getRandomValues(bytes);
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export interface BuildEnvelopeInput {
  serviceId: string;
  destination: string;
  operation: string;
  tenantId: string;
  organizationId?: string;
  classification: string;
  correlationId: string;
  idempotencyKey: string;
  body: unknown;
  now: () => Date;
  nonce: () => string;
  signer: ApiHubRequestSigner;
  path?: string;
}

/**
 * Build and validate a signed service request envelope. The body is hashed with
 * canonical JSON so both parties bind identical bytes.
 */
export async function buildServiceRequestEnvelope(
  input: BuildEnvelopeInput,
): Promise<ApiHubServiceRequestEnvelope> {
  const path = input.path ?? DEFAULT_DELIVERY_PATH;
  const bodyHash = sha256Hex(canonicalJson(input.body));
  const timestamp = String(input.now().getTime());
  const nonce = input.nonce();
  const canonical = canonicalRequestString({
    method: "POST",
    path,
    timestamp,
    nonce,
    bodyHash,
  });
  const signature = await input.signer.sign(canonical);

  const envelope = {
    schemaVersion: API_HUB_ENVELOPE_SCHEMA_VERSION,
    requestId: input.correlationId,
    serviceId: input.serviceId,
    keyId: signature.keyId,
    timestamp,
    nonce,
    bodyHash,
    signature,
    correlation: { correlationId: input.correlationId },
    idempotency: { key: input.idempotencyKey, requestHash: bodyHash },
    routing: { source: input.serviceId, destination: input.destination },
    ...(input.organizationId === undefined
      ? { tenant: { tenantId: input.tenantId } }
      : {
          tenant: {
            tenantId: input.tenantId,
            organizationId: input.organizationId,
          },
        }),
    classification: toApiHubClassification(input.classification),
    operation: input.operation,
  };
  return ApiHubServiceRequestEnvelopeSchema.parse(envelope);
}

export class ApiHubDeliveryClient {
  private readonly options: ApiHubDeliveryClientOptions;

  constructor(options: ApiHubDeliveryClientOptions) {
    this.options = options;
  }

  private get serviceId(): string {
    return this.options.serviceId ?? DEFAULT_SERVICE_ID;
  }

  private get destination(): string {
    return this.options.destination ?? DEFAULT_DESTINATION;
  }

  /**
   * Deliver an operation through the API Hub. Returns a validated success on
   * 2xx acceptance or an idempotent duplicate; throws `ApiHubDeliveryError` on
   * every failure path.
   */
  async deliver(
    request: ApiHubDeliveryRequest,
  ): Promise<ApiHubDeliverySuccess> {
    if (this.options.outboundDeliveryEnabled !== true) {
      throw new ApiHubDeliveryError(
        "outbound_disabled",
        "API Hub outbound delivery is disabled by configuration",
      );
    }
    if (!this.options.signer) {
      throw new ApiHubDeliveryError(
        "missing_signer",
        "API Hub delivery requires an injected signer",
      );
    }
    if (
      !DOTTED_OPERATION.test(request.operation) ||
      !CORRELATION_ID.test(request.correlationId) ||
      !IDEMPOTENCY_KEY.test(request.idempotencyKey)
    ) {
      throw new ApiHubDeliveryError(
        "invalid_request",
        "API Hub delivery request failed validation",
      );
    }
    try {
      toApiHubClassification(request.classification);
    } catch {
      throw new ApiHubDeliveryError(
        "invalid_request",
        "unmapped data classification",
      );
    }

    const signer = this.options.signer;
    const timeoutMs = this.options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
    const retry = this.options.retry ?? DEFAULT_RETRY;
    const now = this.options.now ?? (() => new Date());
    const nonce = this.options.nonce ?? defaultNonce;

    try {
      return await executeWithResilience({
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
          if (error instanceof ApiHubDeliveryError) return error.retryable;
          return false;
        },
        operation: async () => {
          const token = await this.options.getServiceToken();
          if (token.trim().length === 0) {
            throw new ApiHubDeliveryError(
              "missing_service_token",
              "API Hub service token was unavailable",
            );
          }
          const envelope = await buildServiceRequestEnvelope({
            serviceId: this.serviceId,
            destination: request.destination ?? this.destination,
            operation: request.operation,
            tenantId: request.tenantId,
            ...(request.organizationId === undefined
              ? {}
              : { organizationId: request.organizationId }),
            classification: request.classification,
            correlationId: request.correlationId,
            idempotencyKey: request.idempotencyKey,
            body: request.body,
            now,
            nonce,
            signer,
            path: DEFAULT_DELIVERY_PATH,
          });
          const { status, body } = await withTimeout(
            this.options.transport.post(DEFAULT_DELIVERY_PATH, envelope, {
              "content-type": "application/json",
              authorization: `Bearer ${token}`,
              "x-correlation-id": request.correlationId,
              "x-idempotency-key": request.idempotencyKey,
            }),
            timeoutMs,
            "API Hub delivery timed out",
          );
          return this.interpretResponse(status, body, {
            requestId: envelope.requestId,
            correlationId: request.correlationId,
            bodyHash: envelope.bodyHash,
          });
        },
      });
    } catch (error) {
      if (error instanceof ApiHubDeliveryError) throw error;
      if (error instanceof OperationTimeoutError) {
        throw new ApiHubDeliveryError(
          "timeout",
          "API Hub delivery timed out (fail closed)",
          { retryable: true },
        );
      }
      if (error instanceof CircuitOpenError) {
        throw new ApiHubDeliveryError(
          "circuit_open",
          "API Hub circuit is open (fail closed)",
          { retryable: true },
        );
      }
      throw new ApiHubDeliveryError(
        "upstream_error",
        "API Hub delivery failed (fail closed)",
        { retryable: false },
      );
    }
  }

  private async interpretResponse(
    status: number,
    body: unknown,
    expected: { requestId: string; correlationId: string; bodyHash: string },
  ): Promise<ApiHubDeliverySuccess> {
    if (status >= 200 && status < 300) {
      const receipt = ApiHubSignedReceiptSchema.safeParse(body);
      if (receipt.success) {
        const r = receipt.data;
        if (!isAcceptedApiHubSchemaVersion(r.schemaVersion)) {
          throw new ApiHubDeliveryError(
            "schema_version_unsupported",
            `API Hub receipt schema version '${r.schemaVersion}' is not accepted`,
            { status },
          );
        }
        // Bind the receipt to the originating request BEFORE trusting it.
        this.assertReceiptBinding(r, expected, status);
        // Verify the receipt signature against a trusted key (fail closed).
        await this.verifyReceiptSignature(r, status);
        if (r.status === "ACCEPTED" && r.accepted) {
          return {
            accepted: true,
            completed: false,
            deliveryState: "accepted",
            duplicate: false,
            status,
            correlationId: expected.correlationId,
            receipt: r,
            receiptVerified: true,
          };
        }
        if (r.status === "DUPLICATE" && r.accepted) {
          return {
            accepted: true,
            completed: false,
            deliveryState: "accepted",
            duplicate: true,
            status,
            correlationId: expected.correlationId,
            receipt: r,
            receiptVerified: true,
          };
        }
        const conflict =
          r.status === "REJECTED" &&
          /CONFLICT|IDEMPOTENCY/.test(r.reasonCode ?? "");
        throw new ApiHubDeliveryError(
          conflict ? "idempotency_conflict" : "rejected",
          conflict
            ? "API Hub rejected a conflicting duplicate request"
            : `API Hub did not accept the request (${r.status})`,
          { status, receipt: r },
        );
      }
      const ack = ApiHubAcceptanceAckSchema.safeParse(body);
      if (ack.success) {
        if (this.options.acceptUnsignedAck !== true) {
          throw new ApiHubDeliveryError(
            "receipt_missing",
            "API Hub returned an unsigned acceptance ack; a signed receipt is required as delivery evidence (fail closed)",
            { status },
          );
        }
        if (ack.data.requestId !== expected.requestId) {
          throw new ApiHubDeliveryError(
            "receipt_binding_mismatch",
            "API Hub acceptance ack request id does not match the originating request",
            { status },
          );
        }
        return {
          accepted: true,
          completed: false,
          deliveryState: "accepted",
          duplicate: false,
          status,
          correlationId: expected.correlationId,
          ack: ack.data,
          receiptVerified: false,
        };
      }
      throw new ApiHubDeliveryError(
        "invalid_response",
        "API Hub response failed contract validation",
        { status },
      );
    }

    const parsedError = ApiHubErrorSchema.safeParse(body);
    if (!parsedError.success) {
      throw new ApiHubDeliveryError(
        "invalid_response",
        `API Hub returned status ${status} with an invalid error body`,
        { status, retryable: status >= 500 || status === 429 },
      );
    }
    const apiError = parsedError.data;
    if (!isAcceptedApiHubSchemaVersion(apiError.schemaVersion)) {
      throw new ApiHubDeliveryError(
        "schema_version_unsupported",
        `API Hub error schema version '${apiError.schemaVersion}' is not accepted`,
        { status },
      );
    }
    if (apiError.errorClass === "IDEMPOTENCY") {
      throw new ApiHubDeliveryError(
        "idempotency_conflict",
        "API Hub reported an idempotency conflict",
        { status, apiError },
      );
    }
    const retryable = apiError.retryable || status >= 500 || status === 429;
    throw new ApiHubDeliveryError(
      "upstream_error",
      `API Hub returned status ${status} (${apiError.error})`,
      { status, apiError, retryable },
    );
  }

  /**
   * Bind a receipt to the originating request. A receipt that does not echo
   * the request id, correlation id, and body hash — or that claims a subject
   * type other than SERVICE_REQUEST, or comes from an untrusted issuer — is
   * rejected and never accepted as delivery evidence.
   */
  private assertReceiptBinding(
    receipt: ApiHubSignedReceipt,
    expected: { requestId: string; correlationId: string; bodyHash: string },
    status: number,
  ): void {
    if (receipt.subjectType !== "SERVICE_REQUEST") {
      throw new ApiHubDeliveryError(
        "receipt_binding_mismatch",
        "API Hub receipt subject type is not SERVICE_REQUEST",
        { status, receipt },
      );
    }
    if (receipt.subjectId !== expected.requestId) {
      throw new ApiHubDeliveryError(
        "receipt_binding_mismatch",
        "API Hub receipt subject id does not match the originating request id",
        { status, receipt },
      );
    }
    if (receipt.correlation.correlationId !== expected.correlationId) {
      throw new ApiHubDeliveryError(
        "receipt_binding_mismatch",
        "API Hub receipt correlation id does not match the originating request",
        { status, receipt },
      );
    }
    if (receipt.receivedBodyHash !== expected.bodyHash) {
      throw new ApiHubDeliveryError(
        "receipt_binding_mismatch",
        "API Hub receipt body hash does not match the originating request body",
        { status, receipt },
      );
    }
    const trustedIssuers =
      this.options.trustedReceiptIssuers ?? DEFAULT_TRUSTED_RECEIPT_ISSUERS;
    if (!trustedIssuers.includes(receipt.issuer)) {
      throw new ApiHubDeliveryError(
        "untrusted_receipt_issuer",
        `API Hub receipt issuer '${receipt.issuer}' is not trusted`,
        { status, receipt },
      );
    }
  }

  /**
   * Verify a receipt signature against an injected trusted key. With no trusted
   * key configured, or a key/algorithm mismatch, or a failed verification, the
   * receipt is rejected (fail closed).
   */
  private async verifyReceiptSignature(
    receipt: ApiHubSignedReceipt,
    status: number,
  ): Promise<void> {
    const trustedKeys = this.options.trustedReceiptKeys ?? [];
    const key = trustedKeys.find(
      (candidate) => candidate.keyId === receipt.signature.keyId,
    );
    if (!key) {
      throw new ApiHubDeliveryError(
        "untrusted_receipt_key",
        `API Hub receipt key '${receipt.signature.keyId}' is not trusted`,
        { status, receipt },
      );
    }
    if (key.algorithm !== receipt.signature.algorithm) {
      throw new ApiHubDeliveryError(
        "invalid_receipt_signature",
        "API Hub receipt signature algorithm does not match the trusted key",
        { status, receipt },
      );
    }
    let verified = false;
    try {
      verified =
        (await key.verify(
          canonicalReceiptString(receipt),
          receipt.signature.value,
        )) === true;
    } catch {
      verified = false;
    }
    if (!verified) {
      throw new ApiHubDeliveryError(
        "invalid_receipt_signature",
        "API Hub receipt signature could not be verified against the trusted key (fail closed)",
        { status, receipt },
      );
    }
  }

  /** Fetch and validate the API Hub connector health report. */
  async getConnectorHealth(
    correlationId?: string,
  ): Promise<ApiHubConnectorHealthReport> {
    const get = this.options.transport.get;
    if (!get) {
      throw new ApiHubDeliveryError(
        "unsupported_transport",
        "API Hub transport does not support health reads",
      );
    }
    const token = await this.options.getServiceToken();
    if (token.trim().length === 0) {
      throw new ApiHubDeliveryError(
        "missing_service_token",
        "API Hub service token was unavailable",
      );
    }
    const headers: Record<string, string> = {
      authorization: `Bearer ${token}`,
    };
    if (correlationId !== undefined)
      headers["x-correlation-id"] = correlationId;
    const { status, body } = await get.call(
      this.options.transport,
      this.options.healthPath ?? DEFAULT_HEALTH_PATH,
      headers,
    );
    if (status < 200 || status >= 300) {
      throw new ApiHubDeliveryError(
        "upstream_error",
        `API Hub health returned status ${status}`,
        { status, retryable: status >= 500 || status === 429 },
      );
    }
    const parsed = ApiHubConnectorHealthReportSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiHubDeliveryError(
        "invalid_response",
        "API Hub connector health report failed contract validation",
      );
    }
    if (!isAcceptedApiHubSchemaVersion(parsed.data.schemaVersion)) {
      throw new ApiHubDeliveryError(
        "schema_version_unsupported",
        `API Hub health schema version '${parsed.data.schemaVersion}' is not accepted`,
      );
    }
    return parsed.data;
  }
}
