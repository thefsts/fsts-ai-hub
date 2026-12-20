/**
 * FSTS AI Hub — API Hub envelope contracts (consumer-side mirror).
 *
 * The API Hub owns the service-to-service delivery boundary: signing, nonce and
 * replay protection, idempotency, receipts, and connector health. The AI Hub
 * does NOT recreate any of that. It consumes the API Hub's envelopes as a
 * client, so this module is a *compatibility projection* of the canonical
 * producer contract, not a second source of truth.
 *
 * Canonical producer:
 *   repository: thefsts/arma-api-hub
 *   baseline:   176c870660be72516f80691b4be72d5d5d271c41 (main) — the
 *               baseline declared by the ARMA intake manifest
 *               (contracts/compliance-core/intake-manifest.json). The vendored
 *               ARMA tree is not present in this repository, so this baseline
 *               is NOT independently verified here; the shapes below were
 *               verified against the vendored source at the time of the
 *               comparison. See docs/integrations/COMPATIBILITY-MATRIX.md.
 *   contracts:  packages/contracts/src/envelopes.ts  (schemaVersion 1.0.0)
 *               packages/contracts/src/primitives.ts
 *
 * Compatibility rules:
 *   - `schemaVersion` is `MAJOR.MINOR.PATCH`; the AI Hub accepts only versions
 *     it declares in `API_HUB_ACCEPTED_SCHEMA_VERSIONS`.
 *   - Envelopes are strict objects; unknown fields are rejected.
 *   - No envelope field may carry secret material. Signatures are opaque and
 *     key IDs are references only.
 *
 * Any change to this file must be reconciled against the pinned producer commit
 * and recorded in docs/integrations/COMPATIBILITY-MATRIX.md.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { z } from "zod";

/** Envelope schema version the AI Hub emits. */
export const API_HUB_ENVELOPE_SCHEMA_VERSION = "1.0.0" as const;

/** Envelope schema versions the AI Hub accepts from the API Hub. */
export const API_HUB_ACCEPTED_SCHEMA_VERSIONS = ["1.0.0"] as const;

/** Contract identifier used in the compatibility matrix. */
export const API_HUB_SERVICE_REQUEST_CONTRACT =
  "apiHub.serviceRequest" as const;
export const API_HUB_SIGNED_RECEIPT_CONTRACT = "apiHub.signedReceipt" as const;
export const API_HUB_ERROR_CONTRACT = "apiHub.apiError" as const;
export const API_HUB_HEALTH_CONTRACT = "apiHub.connectorHealth" as const;

const serviceIdSchema = z
  .string()
  .regex(
    /^[a-z0-9][a-z0-9-]{2,63}$/,
    "serviceId must be lowercase alphanumeric/hyphen",
  );

const keyIdSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9][A-Za-z0-9_.:-]{2,127}$/,
    "keyId must be an opaque identifier",
  );

const opaqueIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9][A-Za-z0-9_.:-]{2,127}$/, "identifier must be opaque");

const nonceSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{20,128}$/, "nonce must be 20-128 URL-safe characters");

/** Epoch milliseconds as a decimal string (wire-safe, no float drift). */
const apiHubTimestampSchema = z
  .string()
  .regex(
    /^\d{1,16}$/,
    "timestamp must be epoch milliseconds as a decimal string",
  );

const sha256HexSchema = z
  .string()
  .regex(/^[0-9a-f]{64}$/, "hash must be a lowercase hex sha256 digest");

const correlationIdSchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_.:-]{8,128}$/,
    "correlationId must be 8-128 opaque characters",
  );

const idempotencyKeySchema = z
  .string()
  .regex(
    /^[A-Za-z0-9_-]{8,128}$/,
    "idempotencyKey must be 8-128 URL-safe characters",
  );

const schemaVersionSchema = z
  .string()
  .regex(/^\d+\.\d+\.\d+$/, "schemaVersion must be MAJOR.MINOR.PATCH");

/** API Hub classification vocabulary (upper-case). */
export const ApiHubDataClassificationSchema = z.enum([
  "PUBLIC",
  "INTERNAL",
  "CONFIDENTIAL",
  "PROTECTED",
  "REGULATED",
]);
export type ApiHubDataClassification = z.infer<
  typeof ApiHubDataClassificationSchema
>;

export const ApiHubSignatureAlgorithmSchema = z.enum([
  "HMAC-SHA256",
  "ED25519",
  "ECDSA-P256-SHA256",
]);
export type ApiHubSignatureAlgorithm = z.infer<
  typeof ApiHubSignatureAlgorithmSchema
>;

export const ApiHubSignatureMetadataSchema = z
  .object({
    algorithm: ApiHubSignatureAlgorithmSchema,
    keyId: keyIdSchema,
    value: z
      .string()
      .regex(
        /^[A-Za-z0-9_+/=-]{16,512}$/,
        "signature value must be opaque encoded",
      ),
    keyVersion: z.number().int().nonnegative().optional(),
  })
  .strict();
export type ApiHubSignatureMetadata = z.infer<
  typeof ApiHubSignatureMetadataSchema
>;

export const ApiHubCorrelationContextSchema = z
  .object({
    correlationId: correlationIdSchema,
    causationId: correlationIdSchema.optional(),
  })
  .strict();
export type ApiHubCorrelationContext = z.infer<
  typeof ApiHubCorrelationContextSchema
>;

export const ApiHubIdempotencyMetadataSchema = z
  .object({
    key: idempotencyKeySchema,
    requestHash: sha256HexSchema,
    expiresAt: apiHubTimestampSchema.optional(),
  })
  .strict();
export type ApiHubIdempotencyMetadata = z.infer<
  typeof ApiHubIdempotencyMetadataSchema
>;

export const ApiHubRoutingSchema = z
  .object({
    source: serviceIdSchema,
    destination: serviceIdSchema,
  })
  .strict();
export type ApiHubRouting = z.infer<typeof ApiHubRoutingSchema>;

export const ApiHubTenantScopeSchema = z
  .object({
    tenantId: opaqueIdSchema,
    organizationId: opaqueIdSchema.optional(),
  })
  .strict();
export type ApiHubTenantScope = z.infer<typeof ApiHubTenantScopeSchema>;

/**
 * Service request envelope — the signed envelope for service-to-service calls.
 * Mirrors `serviceRequestEnvelopeSchema` at the pinned producer commit.
 */
export const ApiHubServiceRequestEnvelopeSchema = z
  .object({
    schemaVersion: schemaVersionSchema,
    requestId: correlationIdSchema,
    serviceId: serviceIdSchema,
    keyId: keyIdSchema,
    timestamp: apiHubTimestampSchema,
    nonce: nonceSchema,
    bodyHash: sha256HexSchema,
    signature: ApiHubSignatureMetadataSchema,
    correlation: ApiHubCorrelationContextSchema,
    idempotency: ApiHubIdempotencyMetadataSchema.optional(),
    routing: ApiHubRoutingSchema,
    tenant: ApiHubTenantScopeSchema.optional(),
    classification: ApiHubDataClassificationSchema,
    operation: z
      .string()
      .regex(
        /^[a-z][A-Za-z0-9]*(\.[a-z][A-Za-z0-9]*)+$/,
        "operation must be dotted",
      ),
  })
  .strict();
export type ApiHubServiceRequestEnvelope = z.infer<
  typeof ApiHubServiceRequestEnvelopeSchema
>;

/**
 * Signed receipt — the verifiable acknowledgement of a delivered request.
 * Mirrors `signedReceiptSchema` at the pinned producer commit.
 */
export const ApiHubSignedReceiptSchema = z
  .object({
    schemaVersion: schemaVersionSchema,
    receiptId: correlationIdSchema,
    subjectId: correlationIdSchema,
    subjectType: z.enum(["SERVICE_REQUEST", "EVENT", "WEBHOOK_DELIVERY"]),
    status: z.enum(["ACCEPTED", "REJECTED", "DUPLICATE", "DEAD_LETTERED"]),
    accepted: z.boolean(),
    receivedBodyHash: sha256HexSchema,
    receiptHash: sha256HexSchema,
    acceptedAt: apiHubTimestampSchema,
    issuer: serviceIdSchema,
    signature: ApiHubSignatureMetadataSchema,
    correlation: ApiHubCorrelationContextSchema,
    reasonCode: z
      .string()
      .regex(/^[A-Z][A-Z0-9_]{2,63}$/)
      .optional(),
  })
  .strict();
export type ApiHubSignedReceipt = z.infer<typeof ApiHubSignedReceiptSchema>;

/**
 * Standard API error — the only error shape the API Hub returns to callers.
 * Mirrors `apiErrorSchema` at the pinned producer commit.
 */
export const ApiHubErrorSchema = z
  .object({
    schemaVersion: schemaVersionSchema,
    error: z
      .string()
      .regex(
        /^[A-Z][A-Z0-9_]{2,63}$/,
        "error must be an uppercase machine code",
      ),
    errorClass: z.enum([
      "AUTHENTICATION",
      "AUTHORIZATION",
      "VERSION",
      "INPUT",
      "NOT_FOUND",
      "STATE",
      "IDEMPOTENCY",
      "REPLAY",
      "RATE_LIMIT",
      "DOWNSTREAM",
      "PERSISTENCE",
      "TRANSPORT",
      "UNAVAILABLE",
      "POLICY",
    ]),
    message: z.string().max(256).optional(),
    requestId: correlationIdSchema.optional(),
    retryable: z.boolean(),
    context: z
      .record(
        z.string(),
        z.union([z.string().max(256), z.number(), z.boolean(), z.null()]),
      )
      .optional(),
  })
  .strict();
export type ApiHubError = z.infer<typeof ApiHubErrorSchema>;

/**
 * Acceptance acknowledgement returned by the API Hub control-plane validation
 * endpoint (`POST /v1/validate`). It is the only response shape the API Hub
 * currently emits on that surface.
 */
export const ApiHubAcceptanceAckSchema = z
  .object({
    accepted: z.literal(true),
    requestId: correlationIdSchema,
  })
  .strict();
export type ApiHubAcceptanceAck = z.infer<typeof ApiHubAcceptanceAckSchema>;

/**
 * Connector health report — per-dependency readiness with fail-closed
 * aggregation. Mirrors `connectorHealthReportSchema` at the pinned producer
 * commit.
 */
export const ApiHubConnectorHealthReportSchema = z
  .object({
    schemaVersion: schemaVersionSchema,
    connectorId: serviceIdSchema,
    status: z.enum(["AVAILABLE", "DEGRADED", "UNAVAILABLE"]),
    checkedAt: apiHubTimestampSchema,
    killSwitchEngaged: z.boolean(),
    dependencies: z.array(
      z
        .object({
          name: z.string().min(1).max(128),
          criticality: z.enum(["REQUIRED", "OPTIONAL"]),
          status: z.enum(["AVAILABLE", "DEGRADED", "UNAVAILABLE"]),
          reasonCode: z
            .string()
            .regex(/^[A-Z][A-Z0-9_]{2,63}$/)
            .optional(),
          latencyMs: z.number().nonnegative().optional(),
        })
        .strict(),
    ),
    correlation: ApiHubCorrelationContextSchema.optional(),
  })
  .strict();
export type ApiHubConnectorHealthReport = z.infer<
  typeof ApiHubConnectorHealthReportSchema
>;

/** Classification mapping between the AI Hub and the API Hub vocabularies. */
const CLASSIFICATION_TO_API_HUB: Record<string, ApiHubDataClassification> = {
  public: "PUBLIC",
  internal: "INTERNAL",
  confidential: "CONFIDENTIAL",
  restricted: "PROTECTED",
  regulated: "REGULATED",
};

const CLASSIFICATION_FROM_API_HUB: Record<string, string> = {
  PUBLIC: "public",
  INTERNAL: "internal",
  CONFIDENTIAL: "confidential",
  PROTECTED: "restricted",
  REGULATED: "regulated",
};

/**
 * Map an AI Hub classification to the API Hub vocabulary. Unknown values throw:
 * an unmapped classification must never be silently downgraded.
 */
export function toApiHubClassification(
  classification: string,
): ApiHubDataClassification {
  const mapped = CLASSIFICATION_TO_API_HUB[classification];
  if (!mapped) {
    throw new Error(`unmapped data classification '${classification}'`);
  }
  return mapped;
}

/** Map an API Hub classification back to the AI Hub vocabulary. */
export function fromApiHubClassification(classification: string): string {
  const mapped = CLASSIFICATION_FROM_API_HUB[classification];
  if (!mapped) {
    throw new Error(`unmapped API Hub classification '${classification}'`);
  }
  return mapped;
}

/** True when the schema version is one the AI Hub accepts. */
export function isAcceptedApiHubSchemaVersion(version: string): boolean {
  return (API_HUB_ACCEPTED_SCHEMA_VERSIONS as readonly string[]).includes(
    version,
  );
}
