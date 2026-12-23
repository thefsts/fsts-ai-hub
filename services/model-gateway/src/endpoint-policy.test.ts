import { describe, expect, it } from "vitest";

import { validateProviderBaseUrl } from "./endpoint-policy.js";

describe("validateProviderBaseUrl", () => {
  it("accepts public HTTPS provider endpoints", () => {
    for (const url of [
      "https://api.openai.com/v1",
      "https://provider-a.example/v1",
      "https://generativelanguage.googleapis.com/v1beta",
      "https://8.8.8.8/v1",
      "https://[2606:4700:4700::1111]/v1",
    ]) {
      const result = validateProviderBaseUrl(url);
      expect(result.ok, url).toBe(true);
    }
  });

  it("requires HTTPS", () => {
    for (const url of [
      "http://api.openai.com/v1",
      "ftp://api.openai.com/v1",
      "file:///etc/passwd",
      "ws://api.openai.com/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects credentials embedded in the URL", () => {
    for (const url of [
      "https://user:pass@api.openai.com/v1",
      "https://user@api.openai.com/v1",
      "https://:pass@api.openai.com/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects localhost and cloud metadata hostnames", () => {
    for (const url of [
      "https://localhost/v1",
      "https://LOCALHOST/v1",
      "https://localhost./v1",
      "https://localhost.localdomain/v1",
      "https://metadata/v1",
      "https://metadata.google.internal/v1",
      "https://metadata.goog/v1",
      "https://instance-data/v1",
      "https://instance-data.ec2.internal/v1",
      "https://api.internal/v1",
      "https://service.local/v1",
      "https://router.home.arpa/v1",
      "https://sub.localhost/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects single-label hostnames", () => {
    for (const url of ["https://intranet/v1", "https://provider/v1"]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects IPv4 loopback, private, link-local, and unspecified addresses", () => {
    for (const url of [
      "https://127.0.0.1/v1",
      "https://127.1.2.3/v1",
      "https://0.0.0.0/v1",
      "https://10.0.0.1/v1",
      "https://172.16.0.1/v1",
      "https://172.31.255.255/v1",
      "https://192.168.1.1/v1",
      "https://169.254.0.1/v1",
      "https://169.254.169.254/v1",
      "https://100.64.0.1/v1",
      "https://100.100.100.200/v1",
      "https://192.0.0.1/v1",
      "https://192.0.2.1/v1",
      "https://198.18.0.1/v1",
      "https://198.51.100.1/v1",
      "https://203.0.113.1/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects IPv4 multicast, reserved, and broadcast addresses", () => {
    for (const url of [
      "https://224.0.0.1/v1",
      "https://239.255.255.255/v1",
      "https://240.0.0.1/v1",
      "https://255.255.255.255/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects octal and hex obfuscated IPv4 addresses", () => {
    for (const url of [
      "https://0x7f000001/v1",
      "https://2130706433/v1",
      "https://0177.0.0.1/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects IPv6 loopback, unspecified, ULA, link-local, multicast, and documentation addresses", () => {
    for (const url of [
      "https://[::1]/v1",
      "https://[::]/v1",
      "https://[fc00::1]/v1",
      "https://[fd00::1]/v1",
      "https://[fd00:ec2::254]/v1",
      "https://[fe80::1]/v1",
      "https://[ff02::1]/v1",
      "https://[2001:db8::1]/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects IPv4-mapped, IPv4-compatible, NAT64, and 6to4 addresses that embed blocked IPv4", () => {
    for (const url of [
      "https://[::ffff:127.0.0.1]/v1",
      "https://[::ffff:169.254.169.254]/v1",
      "https://[::ffff:10.0.0.1]/v1",
      "https://[::127.0.0.1]/v1",
      "https://[64:ff9b::127.0.0.1]/v1",
      "https://[2002:7f00:1::1]/v1",
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });

  it("rejects malformed and oversized URLs", () => {
    for (const url of [
      "",
      "   ",
      "not-a-url",
      "https://",
      `https://api.openai.com/${"a".repeat(3000)}`,
    ]) {
      expect(validateProviderBaseUrl(url).ok, url).toBe(false);
    }
  });
});
