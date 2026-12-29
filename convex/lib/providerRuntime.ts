/**
 * FSTS AI Hub — provider runtime registry for the governed execution entry
 * point.
 *
 * This is the ONLY place the production provider registry is assembled. For
 * the January 1 internal test candidate it is deliberately EMPTY:
 *
 *   - no live provider is approved,
 *   - no provider adapter is registered,
 *   - no credential reference resolves.
 *
 * An empty registry is not a stub: it is the enforced posture. With no
 * approved provider and no adapter, the Model Gateway refuses to route and the
 * dispatch gate is never even reached, so no outbound call can be made. Any
 * execution attempt returns a blocked result with zero provider calls.
 *
 * Enabling a provider requires an explicit, reviewed change to this file plus
 * an approved credential reference and a compliance decision — none of which
 * is part of this candidate.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type {
  FallbackPolicyRegistration,
  ModelRegistration,
  ProviderAdapter,
  ProviderRegistration,
} from "@fsts/model-gateway";
import type { SecretResolver } from "@fsts/model-gateway";
import { describeRuntimeConfig } from "./runtimeConfig";

export interface ProviderRuntime {
  providers: ProviderRegistration[];
  models: ModelRegistration[];
  fallbackPolicies: FallbackPolicyRegistration[];
  adapters: ProviderAdapter[];
  secretResolver: SecretResolver;
  /** Validated allow-list of model providers (from `@fsts/config`). */
  approvedProviders: string[];
  /** Paid-execution kill switch (from `@fsts/config`, fail-closed false). */
  paidModelExecutionEnabled: boolean;
}

/**
 * The production provider runtime. Empty by design: live providers are OFF
 * for the January 1 internal test candidate.
 *
 * The provider allow-list and the paid-execution kill switch are read from the
 * validated shared configuration (`@fsts/config`) rather than hard-coded, so
 * the runtime posture is driven by the same fail-closed schema every service
 * uses. With the default configuration the allow-list is empty and paid
 * execution is disabled, and no adapter is registered — three independent
 * reasons the gateway cannot route to a live provider.
 */
export function productionProviderRuntime(
  env: Record<string, string | undefined> = process.env,
): ProviderRuntime {
  const config = describeRuntimeConfig(env);
  return {
    providers: [],
    models: [],
    fallbackPolicies: [],
    adapters: [],
    secretResolver: {
      resolve: () => undefined,
    },
    approvedProviders: config.approvedProviders,
    paidModelExecutionEnabled: config.paidModelExecutionEnabled,
  };
}
