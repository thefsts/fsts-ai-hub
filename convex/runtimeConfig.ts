/**
 * FSTS AI Hub — internal runtime configuration status.
 *
 * Exposes a safe, non-secret summary of the validated runtime configuration
 * (the shared `@fsts/config` schema bound into the Convex runtime). This is an
 * `internalQuery` so it is NOT part of the public Convex function surface.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import { describeRuntimeConfig } from "./lib/runtimeConfig";

export const summary = internalQuery({
  args: {},
  returns: v.object({
    serviceName: v.string(),
    nodeEnv: v.string(),
    logLevel: v.string(),
    approvedProviders: v.array(v.string()),
    paidModelExecutionEnabled: v.boolean(),
    policyVersionCompatibility: v.union(
      v.null(),
      v.object({
        requiredPolicyVersion: v.string(),
        acceptedPolicyVersions: v.array(v.string()),
        allowNewerPatch: v.boolean(),
        allowNewerMinor: v.boolean(),
      }),
    ),
  }),
  handler: async () => {
    const config = describeRuntimeConfig();
    return {
      serviceName: config.serviceName,
      nodeEnv: config.nodeEnv,
      logLevel: config.logLevel,
      approvedProviders: config.approvedProviders,
      paidModelExecutionEnabled: config.paidModelExecutionEnabled,
      policyVersionCompatibility: config.policyVersionCompatibility ?? null,
    };
  },
});
