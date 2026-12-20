/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as cost_anomalies from "../cost/anomalies.js";
import type * as cost_attribution from "../cost/attribution.js";
import type * as cost_budgets from "../cost/budgets.js";
import type * as cost_pricing from "../cost/pricing.js";
import type * as cost_reservations from "../cost/reservations.js";
import type * as cost_usage from "../cost/usage.js";
import type * as emergencyControls from "../emergencyControls.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as ingress from "../ingress.js";
import type * as rateLimits from "../rateLimits.js";
import type * as serviceIdentities from "../serviceIdentities.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  "cost/anomalies": typeof cost_anomalies;
  "cost/attribution": typeof cost_attribution;
  "cost/budgets": typeof cost_budgets;
  "cost/pricing": typeof cost_pricing;
  "cost/reservations": typeof cost_reservations;
  "cost/usage": typeof cost_usage;
  emergencyControls: typeof emergencyControls;
  health: typeof health;
  http: typeof http;
  ingress: typeof ingress;
  rateLimits: typeof rateLimits;
  serviceIdentities: typeof serviceIdentities;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
