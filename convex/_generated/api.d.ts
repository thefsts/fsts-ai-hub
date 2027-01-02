/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as apiHub from "../apiHub.js";
import type * as complianceCore from "../complianceCore.js";
import type * as cost_anomalies from "../cost/anomalies.js";
import type * as cost_attribution from "../cost/attribution.js";
import type * as cost_budgets from "../cost/budgets.js";
import type * as cost_lib from "../cost/lib.js";
import type * as cost_pricing from "../cost/pricing.js";
import type * as cost_reservations from "../cost/reservations.js";
import type * as cost_usage from "../cost/usage.js";
import type * as crons from "../crons.js";
import type * as debugEnv from "../debugEnv.js";
import type * as emergencyControls from "../emergencyControls.js";
import type * as health from "../health.js";
import type * as http from "../http.js";
import type * as ingress from "../ingress.js";
import type * as ingressTestSupport from "../ingressTestSupport.js";
import type * as lib_apiHubClient from "../lib/apiHubClient.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_canonical from "../lib/canonical.js";
import type * as lib_config from "../lib/config.js";
import type * as lib_connectorRuntime from "../lib/connectorRuntime.js";
import type * as lib_dispatchGate from "../lib/dispatchGate.js";
import type * as lib_envelope from "../lib/envelope.js";
import type * as lib_governedCoreClient from "../lib/governedCoreClient.js";
import type * as lib_handler from "../lib/handler.js";
import type * as lib_identity from "../lib/identity.js";
import type * as lib_providerRuntime from "../lib/providerRuntime.js";
import type * as lib_rateLimit from "../lib/rateLimit.js";
import type * as lib_reasons from "../lib/reasons.js";
import type * as lib_runtimeConfig from "../lib/runtimeConfig.js";
import type * as lib_signing from "../lib/signing.js";
import type * as lib_validators from "../lib/validators.js";
import type * as providerExecution from "../providerExecution.js";
import type * as rateLimits from "../rateLimits.js";
import type * as runtimeConfig from "../runtimeConfig.js";
import type * as serviceIdentities from "../serviceIdentities.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  apiHub: typeof apiHub;
  complianceCore: typeof complianceCore;
  "cost/anomalies": typeof cost_anomalies;
  "cost/attribution": typeof cost_attribution;
  "cost/budgets": typeof cost_budgets;
  "cost/lib": typeof cost_lib;
  "cost/pricing": typeof cost_pricing;
  "cost/reservations": typeof cost_reservations;
  "cost/usage": typeof cost_usage;
  crons: typeof crons;
  debugEnv: typeof debugEnv;
  emergencyControls: typeof emergencyControls;
  health: typeof health;
  http: typeof http;
  ingress: typeof ingress;
  ingressTestSupport: typeof ingressTestSupport;
  "lib/apiHubClient": typeof lib_apiHubClient;
  "lib/audit": typeof lib_audit;
  "lib/canonical": typeof lib_canonical;
  "lib/config": typeof lib_config;
  "lib/connectorRuntime": typeof lib_connectorRuntime;
  "lib/dispatchGate": typeof lib_dispatchGate;
  "lib/envelope": typeof lib_envelope;
  "lib/governedCoreClient": typeof lib_governedCoreClient;
  "lib/handler": typeof lib_handler;
  "lib/identity": typeof lib_identity;
  "lib/providerRuntime": typeof lib_providerRuntime;
  "lib/rateLimit": typeof lib_rateLimit;
  "lib/reasons": typeof lib_reasons;
  "lib/runtimeConfig": typeof lib_runtimeConfig;
  "lib/signing": typeof lib_signing;
  "lib/validators": typeof lib_validators;
  providerExecution: typeof providerExecution;
  rateLimits: typeof rateLimits;
  runtimeConfig: typeof runtimeConfig;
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
