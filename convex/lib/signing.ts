/**
 * FSTS AI Hub — Asymmetric signature verification for signed ingress requests.
 *
 * Algorithm: ECDSA over NIST P-256 with SHA-256 (`ecdsa-p256-sha256`). The
 * service identity holds the private key; the Hub stores only the public
 * verification key as base64url-encoded SPKI DER. Signatures are the raw
 * 64-byte r||s form produced by Web Crypto, hex-encoded (128 hex characters).
 *
 * A one-way `secretDigest` is never used to verify a signature: a digest is
 * not the original key. See docs/decisions/0008-signed-request-cryptography.md.
 *
 * Uses the Web Crypto API (`crypto.subtle`), which is available in the Convex
 * default runtime and in Node.js.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { base64UrlToBytes, fromHex, utf8 } from "./canonical";

const ECDSA_PARAMS: EcdsaParams = { name: "ECDSA", hash: "SHA-256" };
const KEY_ALGORITHM: EcKeyImportParams = { name: "ECDSA", namedCurve: "P-256" };

/** Length of a raw P-256 signature (r||s), in bytes. */
export const ECDSA_P256_SIGNATURE_BYTES = 64;

/**
 * Verify an ECDSA P-256 / SHA-256 signature.
 *
 * Returns `false` for any failure: malformed key material, malformed
 * signature, or a signature that does not verify. Never throws.
 */
export async function verifyEcdsaP256Signature(
  publicKeySpkiBase64Url: string,
  message: string,
  signatureHex: string,
): Promise<boolean> {
  try {
    if (!/^[a-f0-9]{128}$/i.test(signatureHex)) return false;
    const keyBytes = base64UrlToBytes(publicKeySpkiBase64Url);
    if (keyBytes.length === 0) return false;
    const key = await crypto.subtle.importKey(
      "spki",
      keyBytes as unknown as BufferSource,
      KEY_ALGORITHM,
      false,
      ["verify"],
    );
    const signature = fromHex(signatureHex);
    if (signature.length !== ECDSA_P256_SIGNATURE_BYTES) return false;
    return await crypto.subtle.verify(
      ECDSA_PARAMS,
      key,
      signature as unknown as BufferSource,
      utf8(message) as unknown as BufferSource,
    );
  } catch {
    return false;
  }
}

/**
 * Compute the SHA-256 fingerprint of a public verification key. Used to make
 * key material identifiable in audit records without exposing it.
 */
export async function publicKeyFingerprint(
  publicKeySpkiBase64Url: string,
): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    base64UrlToBytes(publicKeySpkiBase64Url) as unknown as BufferSource,
  );
  const bytes = new Uint8Array(digest);
  let out = "";
  for (let i = 0; i < bytes.length; i += 1) {
    out += (bytes[i] as number).toString(16).padStart(2, "0");
  }
  return out;
}
