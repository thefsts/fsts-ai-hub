/**
 * FSTS AI Hub — Model Gateway credential resolution.
 *
 * The gateway never stores, logs, or returns credential values in errors or
 * usage output. Providers are registered with a credential *reference*, which
 * is resolved at call time through an approved server-side resolver.
 *
 * The default resolver reads an allowlisted environment variable whose name is
 * encoded in the reference as `env:MODEL_GATEWAY_<NAME>`. Only the
 * `MODEL_GATEWAY_` prefix is accepted so an arbitrary environment variable can
 * never be exfiltrated by registering a provider with a crafted reference.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

/** Resolves a credential reference to a secret value, or undefined. */
export interface SecretResolver {
  resolve(
    credentialRef: string,
  ): Promise<string | undefined> | string | undefined;
}

const ENV_REF_PREFIX = "env:";
const ENV_NAME_PATTERN = /^[A-Z][A-Z0-9_]{0,127}$/;
const ALLOWED_ENV_PREFIXES = ["MODEL_GATEWAY_"] as const;

/**
 * Parse an `env:` credential reference into an allowlisted environment
 * variable name. Returns undefined for anything that is not an approved
 * environment reference.
 */
export function parseEnvCredentialRef(
  credentialRef: string,
): string | undefined {
  if (!credentialRef.startsWith(ENV_REF_PREFIX)) return undefined;
  const name = credentialRef.slice(ENV_REF_PREFIX.length);
  if (!ENV_NAME_PATTERN.test(name)) return undefined;
  const matchedPrefix = ALLOWED_ENV_PREFIXES.find((prefix) =>
    name.startsWith(prefix),
  );
  if (!matchedPrefix) return undefined;
  // Require a non-empty suffix after the allowlisted prefix.
  if (name.length <= matchedPrefix.length) return undefined;
  return name;
}

/**
 * Default resolver backed by an environment record. Reads only allowlisted
 * `MODEL_GATEWAY_*` variables and never logs the resolved value.
 */
export class EnvSecretResolver implements SecretResolver {
  private readonly env: Record<string, string | undefined>;

  constructor(env: Record<string, string | undefined> = process.env) {
    this.env = env;
  }

  resolve(credentialRef: string): string | undefined {
    const name = parseEnvCredentialRef(credentialRef);
    if (!name) return undefined;
    const value = this.env[name];
    if (typeof value !== "string" || value.trim().length === 0)
      return undefined;
    return value;
  }
}

/** Thrown when a required credential reference cannot be resolved. */
export class MissingCredentialError extends Error {
  readonly credentialRef: string;

  constructor(credentialRef: string) {
    super(`credential reference '${credentialRef}' could not be resolved`);
    this.name = "MissingCredentialError";
    this.credentialRef = credentialRef;
  }
}

/**
 * Resolve a credential reference, failing closed when no value is available.
 * Any error thrown by the resolver is swallowed and replaced with a safe
 * MissingCredentialError so a resolver bug cannot leak secret material.
 */
export async function resolveCredential(
  credentialRef: string,
  resolver: SecretResolver,
): Promise<string> {
  let value: string | undefined;
  try {
    value = await resolver.resolve(credentialRef);
  } catch {
    value = undefined;
  }
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new MissingCredentialError(credentialRef);
  }
  return value;
}
