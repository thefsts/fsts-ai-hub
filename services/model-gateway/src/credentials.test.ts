import { describe, expect, it } from "vitest";
import {
  EnvSecretResolver,
  MissingCredentialError,
  parseEnvCredentialRef,
  resolveCredential,
  type SecretResolver,
} from "./credentials.js";

describe("parseEnvCredentialRef", () => {
  it("accepts allowlisted MODEL_GATEWAY_ environment references", () => {
    expect(parseEnvCredentialRef("env:MODEL_GATEWAY_OPENAI_API_KEY")).toBe(
      "MODEL_GATEWAY_OPENAI_API_KEY",
    );
  });

  it("rejects non-env, malformed, and non-allowlisted references", () => {
    expect(parseEnvCredentialRef("vault:secret/foo")).toBeUndefined();
    expect(parseEnvCredentialRef("env:lowercase")).toBeUndefined();
    expect(parseEnvCredentialRef("env:AWS_SECRET_ACCESS_KEY")).toBeUndefined();
    expect(parseEnvCredentialRef("env:MODEL_GATEWAY_")).toBeUndefined();
    expect(parseEnvCredentialRef("env:MODEL_GATEWAY_A-B")).toBeUndefined();
  });
});

describe("EnvSecretResolver", () => {
  it("resolves allowlisted variables and ignores everything else", () => {
    const resolver = new EnvSecretResolver({
      MODEL_GATEWAY_OPENAI_API_KEY: "fake-value",
      AWS_SECRET_ACCESS_KEY: "should-never-be-read",
    });
    expect(resolver.resolve("env:MODEL_GATEWAY_OPENAI_API_KEY")).toBe(
      "fake-value",
    );
    expect(resolver.resolve("env:AWS_SECRET_ACCESS_KEY")).toBeUndefined();
  });

  it("treats blank values as missing", () => {
    const resolver = new EnvSecretResolver({
      MODEL_GATEWAY_OPENAI_API_KEY: "   ",
    });
    expect(
      resolver.resolve("env:MODEL_GATEWAY_OPENAI_API_KEY"),
    ).toBeUndefined();
  });
});

describe("resolveCredential", () => {
  it("fails closed when the resolver returns undefined or throws", async () => {
    const missing: SecretResolver = { resolve: () => undefined };
    await expect(
      resolveCredential("env:MODEL_GATEWAY_OPENAI_API_KEY", missing),
    ).rejects.toBeInstanceOf(MissingCredentialError);

    const throwing: SecretResolver = {
      resolve: () => {
        throw new Error("resolver exploded with a secret");
      },
    };
    await expect(
      resolveCredential("env:MODEL_GATEWAY_OPENAI_API_KEY", throwing),
    ).rejects.toBeInstanceOf(MissingCredentialError);
  });

  it("returns a resolved credential value", async () => {
    const resolver: SecretResolver = { resolve: () => "fake-value" };
    await expect(
      resolveCredential("env:MODEL_GATEWAY_OPENAI_API_KEY", resolver),
    ).resolves.toBe("fake-value");
  });
});
