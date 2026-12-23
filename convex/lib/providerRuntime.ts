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

export interface ProviderRuntime {
  providers: ProviderRegistration[];
  models: ModelRegistration[];
  fallbackPolicies: FallbackPolicyRegistration[];
  adapters: ProviderAdapter[];
  secretResolver: SecretResolver;
}

/**
 * The production provider runtime. Empty by design: live providers are OFF
 * for the January 1 internal test candidate.
 */
export function productionProviderRuntime(): ProviderRuntime {
  return {
    providers: [],
    models: [],
    fallbackPolicies: [],
    adapters: [],
    secretResolver: {
      resolve: () => undefined,
    },
  };
}
