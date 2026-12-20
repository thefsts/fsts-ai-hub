/**
 * FSTS AI Hub — Canonical JSON serialization.
 *
 * Cross-system integrity binding depends on two parties producing byte-identical
 * bytes for the same logical value. `canonicalJson` is that single, deterministic
 * serialization: object keys are sorted, no insignificant whitespace is emitted,
 * array order is preserved, and unsupported values are rejected rather than
 * silently coerced.
 *
 * This is a serialization rule, not a signing primitive. Signing and hashing
 * remain owned elsewhere (Chat 1 signing primitives; `@fsts/security` digests).
 *
 * Coordination note (Phase 2 Chat 4 / Chat 5): this module is intentionally
 * identical to the shared canonical serializer introduced by Chat 4 so that the
 * QA/regulatory evidence hashing and the Hub integration hashing produce the
 * same bytes for the same logical value. When both branches land, they converge
 * on this single implementation.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

/** Raised when a value cannot be serialized canonically. */
export class CanonicalJsonError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CanonicalJsonError";
  }
}

function normalize(value: unknown, path: string, depth: number): unknown {
  if (depth > 32) {
    throw new CanonicalJsonError(`value nesting exceeds limit at ${path}`);
  }
  if (value === null) return null;

  const kind = typeof value;
  if (kind === "string" || kind === "boolean") return value;
  if (kind === "number") {
    if (!Number.isFinite(value as number)) {
      throw new CanonicalJsonError(`non-finite number at ${path}`);
    }
    return value;
  }
  if (kind === "undefined") return undefined;
  if (kind === "bigint" || kind === "function" || kind === "symbol") {
    throw new CanonicalJsonError(`unsupported value type '${kind}' at ${path}`);
  }

  if (Array.isArray(value)) {
    return value.map((item, index) =>
      normalize(item, `${path}[${index}]`, depth + 1),
    );
  }

  const source = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const key of Object.keys(source).sort()) {
    const normalized = normalize(source[key], `${path}.${key}`, depth + 1);
    // `undefined` members are omitted so that an absent optional field and an
    // explicitly undefined field serialize identically.
    if (normalized !== undefined) out[key] = normalized;
  }
  return out;
}

/**
 * Serialize a value deterministically. Throws `CanonicalJsonError` for values
 * that cannot be represented unambiguously (non-finite numbers, bigint,
 * functions, symbols, excessive nesting).
 */
export function canonicalJson(value: unknown): string {
  const normalized = normalize(value, "$", 0);
  if (normalized === undefined) {
    throw new CanonicalJsonError("value cannot be serialized canonically");
  }
  return JSON.stringify(normalized);
}
