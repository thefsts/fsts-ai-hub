/**
 * FSTS AI Hub — Digest helpers.
 *
 * Integrity binding across system boundaries needs a single, unambiguous digest
 * function. This module provides SHA-256 over exact bytes. It is a digest, not
 * a signature: signing and verification primitives are owned by Chat 1 and are
 * injected into the connectors rather than implemented here.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { createHash, timingSafeEqual } from "node:crypto";

/** Lower-case hex SHA-256 over the UTF-8 bytes of a string or the exact buffer. */
export function sha256Hex(input: string | Buffer): string {
  const bytes = typeof input === "string" ? Buffer.from(input, "utf8") : input;
  return createHash("sha256").update(bytes).digest("hex");
}

/** Constant-time comparison of two hex digests. Fails closed on any mismatch. */
export function timingSafeEqualHex(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") return false;
  if (a.length !== b.length) return false;
  try {
    return timingSafeEqual(Buffer.from(a, "utf8"), Buffer.from(b, "utf8"));
  } catch {
    return false;
  }
}
