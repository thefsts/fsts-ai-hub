/**
 * FSTS AI Hub — Model Gateway provider endpoint policy.
 *
 * Provider base URLs are security-sensitive: they determine where credentials
 * are sent. This module validates a base URL before it can be registered or
 * used, and fails closed on anything that could enable SSRF:
 *   - only HTTPS is accepted,
 *   - credentials embedded in the URL are rejected,
 *   - localhost, loopback, private, link-local, multicast, unspecified, and
 *     cloud metadata destinations are rejected for both IPv4 and IPv6,
 *   - single-label and private-suffix hostnames are rejected.
 *
 * This validation is deterministic and does not perform DNS resolution. It
 * inspects the literal URL host only; a hostname that resolves to a private
 * address at request time is a deployment-level concern handled by egress
 * controls, not by this pure check.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

export type EndpointValidationResult =
  { ok: true; url: URL } | { ok: false; reason: string };

const MAX_BASE_URL_LENGTH = 2048;

/** Hostnames that are always blocked (cloud metadata / local names). */
const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "metadata",
  "metadata.google.internal",
  "metadata.goog",
  "instance-data",
  "instance-data.ec2.internal",
]);

const BLOCKED_HOSTNAME_SUFFIXES = [
  ".localhost",
  ".local",
  ".internal",
  ".home.arpa",
];

function reject(reason: string): EndpointValidationResult {
  return { ok: false, reason };
}

function parseIPv4(host: string): number[] | undefined {
  const parts = host.split(".");
  if (parts.length !== 4) return undefined;
  const octets: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return undefined;
    // Reject ambiguous leading-zero forms (e.g. octal-style "010").
    if (part.length > 1 && part.startsWith("0")) return undefined;
    const value = Number(part);
    if (!Number.isInteger(value) || value < 0 || value > 255) return undefined;
    octets.push(value);
  }
  return octets;
}

function isBlockedIPv4(octets: number[]): boolean {
  const [a, b, c] = octets as [number, number, number, number];
  if (a === 0) return true; // 0.0.0.0/8 unspecified / current network
  if (a === 10) return true; // 10.0.0.0/8 private
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT (incl. 100.100.100.200 metadata)
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local (incl. 169.254.169.254 metadata)
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12 private
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24 IETF protocol assignments
  if (a === 192 && b === 0 && c === 2) return true; // 192.0.2.0/24 documentation
  if (a === 192 && b === 88 && c === 99) return true; // 192.88.99.0/24 6to4 relay
  if (a === 192 && b === 168) return true; // 192.168.0.0/16 private
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a === 198 && b === 51 && c === 100) return true; // 198.51.100.0/24 documentation
  if (a === 203 && b === 0 && c === 113) return true; // 203.0.113.0/24 documentation
  if (a >= 224) return true; // 224.0.0.0/4 multicast + 240.0.0.0/4 reserved + broadcast
  return false;
}

function parseIPv6(raw: string): number[] | undefined {
  let host = raw;
  if (host.startsWith("[") && host.endsWith("]")) host = host.slice(1, -1);
  const zoneIndex = host.indexOf("%");
  if (zoneIndex !== -1) host = host.slice(0, zoneIndex);
  if (!host.includes(":")) return undefined;

  // Convert an embedded trailing IPv4 literal into two 16-bit groups.
  const tokens = host.split(":");
  const last = tokens[tokens.length - 1];
  if (last && last.includes(".")) {
    const v4 = parseIPv4(last);
    if (!v4) return undefined;
    tokens.pop();
    tokens.push(((v4[0]! << 8) | v4[1]!).toString(16));
    tokens.push(((v4[2]! << 8) | v4[3]!).toString(16));
    host = tokens.join(":");
  }

  const parseGroups = (part: string): number[] | undefined => {
    if (part === "") return [];
    const groups: number[] = [];
    for (const group of part.split(":")) {
      if (!/^[0-9a-fA-F]{1,4}$/.test(group)) return undefined;
      groups.push(parseInt(group, 16));
    }
    return groups;
  };

  const doubleColonParts = host.split("::");
  if (doubleColonParts.length > 2) return undefined;
  if (doubleColonParts.length === 2) {
    const left = parseGroups(doubleColonParts[0]!);
    const right = parseGroups(doubleColonParts[1]!);
    if (!left || !right) return undefined;
    const missing = 8 - left.length - right.length;
    if (missing < 1) return undefined;
    return [...left, ...new Array<number>(missing).fill(0), ...right];
  }
  const groups = parseGroups(host);
  if (!groups || groups.length !== 8) return undefined;
  return groups;
}

function embeddedIPv4FromGroups(groups: number[]): number[] {
  return [
    groups[6]! >> 8,
    groups[6]! & 0xff,
    groups[7]! >> 8,
    groups[7]! & 0xff,
  ];
}

function isBlockedIPv6(groups: number[]): boolean {
  const first = groups[0]!;
  if (groups.every((group) => group === 0)) return true; // :: unspecified
  if (groups.slice(0, 7).every((group) => group === 0) && groups[7] === 1) {
    return true; // ::1 loopback
  }
  if ((first & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local (incl. fd00:ec2::254)
  if ((first & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((first & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (first === 0x2001 && groups[1] === 0x0db8) return true; // 2001:db8::/32 documentation

  // IPv4-mapped ::ffff:0:0/96
  if (
    groups.slice(0, 5).every((group) => group === 0) &&
    groups[5] === 0xffff
  ) {
    return isBlockedIPv4(embeddedIPv4FromGroups(groups));
  }
  // IPv4-compatible ::/96 (deprecated)
  if (groups.slice(0, 6).every((group) => group === 0)) {
    return isBlockedIPv4(embeddedIPv4FromGroups(groups));
  }
  // NAT64 64:ff9b::/96
  if (
    first === 0x0064 &&
    groups[1] === 0xff9b &&
    groups.slice(2, 6).every((group) => group === 0)
  ) {
    return isBlockedIPv4(embeddedIPv4FromGroups(groups));
  }
  // 6to4 2002::/16 embeds an IPv4 address in groups 1-2.
  if (first === 0x2002) {
    const v4 = [
      groups[1]! >> 8,
      groups[1]! & 0xff,
      groups[2]! >> 8,
      groups[2]! & 0xff,
    ];
    return isBlockedIPv4(v4);
  }
  return false;
}

/**
 * Validate a provider base URL against the endpoint policy. Returns the parsed
 * URL when allowed, or a safe reason string when rejected.
 */
export function validateProviderBaseUrl(raw: string): EndpointValidationResult {
  if (typeof raw !== "string" || raw.trim().length === 0) {
    return reject("provider base URL is empty");
  }
  if (raw.length > MAX_BASE_URL_LENGTH) {
    return reject("provider base URL is too long");
  }

  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return reject("provider base URL is not a valid URL");
  }

  if (url.protocol !== "https:") {
    return reject("provider base URL must use HTTPS");
  }
  if (url.username !== "" || url.password !== "") {
    return reject("provider base URL must not embed credentials");
  }

  const hostname = url.hostname.toLowerCase();
  if (hostname.length === 0) {
    return reject("provider base URL has no host");
  }

  const bare =
    hostname.startsWith("[") && hostname.endsWith("]")
      ? hostname.slice(1, -1)
      : hostname;

  // IPv6 literal.
  if (bare.includes(":")) {
    const groups = parseIPv6(bare);
    if (!groups) {
      return reject("provider base URL host is not a valid IPv6 address");
    }
    if (isBlockedIPv6(groups)) {
      return reject(
        "provider base URL points to a blocked network destination",
      );
    }
    return { ok: true, url };
  }

  // IPv4 literal.
  const ipv4 = parseIPv4(bare);
  if (ipv4) {
    if (isBlockedIPv4(ipv4)) {
      return reject(
        "provider base URL points to a blocked network destination",
      );
    }
    return { ok: true, url };
  }

  // Hostname.
  const host = bare.endsWith(".") ? bare.slice(0, -1) : bare;
  if (host.length === 0) {
    return reject("provider base URL has no host");
  }
  if (host === "localhost" || BLOCKED_HOSTNAMES.has(host)) {
    return reject("provider base URL must not target localhost or metadata");
  }
  if (BLOCKED_HOSTNAME_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return reject(
      "provider base URL must not target a local or private hostname",
    );
  }
  if (!host.includes(".")) {
    return reject("provider base URL must use a fully qualified hostname");
  }
  return { ok: true, url };
}
