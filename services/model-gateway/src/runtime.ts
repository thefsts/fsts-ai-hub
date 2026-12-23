/**
 * FSTS AI Hub — Model Gateway runtime composition root.
 *
 * The Model Gateway requires a per-attempt dispatch gate. This module is the
 * runtime wiring that supplies the PRODUCTION Chat 3-backed gate
 * (`CostPipelineDispatchGate`) and constructs the gateway with it, so the
 * required check cannot be omitted when the gateway is composed for runtime
 * use.
 *
 * Every initial call, retry, and fallback still goes through the single
 * `ModelGateway.execute()` attempt loop; this factory does not add a second
 * execution path. It only binds the gate to the durable cost pipeline.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import type { AuthenticatedUsageContext } from "@fsts/contracts";
import {
  CostPipelineDispatchGate,
  type CostPipelineAuthFactory,
  type CostPipelineClient,
} from "./cost-pipeline-gate.js";
import { ModelGateway, type ModelGatewayOptions } from "./gateway.js";

export interface GovernedModelGatewayRuntimeOptions<
  TAuth = AuthenticatedUsageContext,
> extends Omit<ModelGatewayOptions, "dispatchGate"> {
  /** Transport binding to the Chat 3 durable cost pipeline. */
  costClient: CostPipelineClient<TAuth>;
  /** Trusted Chat 1 authorization handoff for each cost-pipeline call. */
  authorize: CostPipelineAuthFactory<TAuth>;
  /** Injectable clock (epoch millis) for the reservation timestamp. */
  costNow?: () => number;
}

/**
 * Construct the governed Model Gateway with the production Chat 3-backed
 * dispatch gate as its required `dispatchGate`.
 */
export function createGovernedModelGateway<TAuth = AuthenticatedUsageContext>(
  options: GovernedModelGatewayRuntimeOptions<TAuth>,
): ModelGateway {
  const { costClient, authorize, costNow, ...gatewayOptions } = options;
  const dispatchGate = new CostPipelineDispatchGate<TAuth>({
    client: costClient,
    authorize,
    ...(costNow !== undefined ? { now: costNow } : {}),
  });
  return new ModelGateway({ ...gatewayOptions, dispatchGate });
}
