/**
 * FSTS AI Hub — internal runtime configuration query tests.
 *
 * Proves the shared `@fsts/config` package is bound into the Convex runtime
 * and that the internal query reports the fail-closed defaults.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { describe, expect, it } from "vitest";
import { convexTest } from "convex-test";
import schema from "./schema";
import { internal } from "./_generated/api";

const modules = import.meta.glob(["./**/*.ts", "!./**/*.test.ts"]);

describe("internal runtimeConfig.summary", () => {
  it("reports the fail-closed defaults", async () => {
    const t = convexTest(schema, modules);
    const summary = await t.query(internal.runtimeConfig.summary, {});
    expect(summary.serviceName).toBe("fsts-ai-hub");
    expect(summary.approvedProviders).toEqual([]);
    expect(summary.paidModelExecutionEnabled).toBe(false);
    expect(summary.policyVersionCompatibility).toBeNull();
  });

  it("returns no secret material", async () => {
    const t = convexTest(schema, modules);
    const summary = await t.query(internal.runtimeConfig.summary, {});
    expect(JSON.stringify(summary)).not.toMatch(
      /secret|token|password|credential|key/i,
    );
  });
});
