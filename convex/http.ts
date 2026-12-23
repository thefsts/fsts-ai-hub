import { httpRouter } from "convex/server";
import { httpAction } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { handleAuthorizeRequest, type IngressDeps } from "./lib/handler";

const http = httpRouter();

http.route({
  path: "/v1/health",
  method: "GET",
  handler: httpAction(async (ctx) => {
    const health = await ctx.runQuery(internal.health.status, {});
    return Response.json(health, {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
        "Content-Type": "application/json",
        "X-Content-Type-Options": "nosniff",
      },
    });
  }),
});

/**
 * Governed machine-to-machine authorization ingress.
 *
 * The HTTP action calls only internal Convex functions; there is no public
 * Convex function surface. An authorization receipt proves the Hub authorized
 * the request — it is not proof that a product action executed.
 */
http.route({
  path: "/v1/executions/authorize",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const deps: IngressDeps = {
      lookupIdentity: async (keyId) =>
        await ctx.runQuery(internal.ingress.lookupIdentity, { keyId }),
      authorize: async (input) =>
        await ctx.runMutation(internal.ingress.authorize, input),
      recordDenial: async (input) => {
        await ctx.runMutation(internal.ingress.recordDenial, {
          correlationId: input.correlationId,
          keyId: input.keyId,
          reasonCode: input.reasonCode,
          metadata: input.metadata,
          ...(input.environment !== undefined
            ? { environment: input.environment }
            : {}),
          ...(input.tenantId !== undefined
            ? { tenantId: input.tenantId as Id<"tenants"> }
            : {}),
          ...(input.connectedSystemId !== undefined
            ? {
                connectedSystemId:
                  input.connectedSystemId as Id<"connectedSystems">,
              }
            : {}),
        });
      },
    };
    return await handleAuthorizeRequest(request, deps);
  }),
});

export default http;
