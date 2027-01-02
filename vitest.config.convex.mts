import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

/**
 * Root test configuration for the headless Convex backend.
 *
 * Workspace packages run their own tests via Turborepo. This config covers the
 * Convex schema, functions, and HTTP actions that live at the repository root.
 *
 * The `@fsts/*` aliases resolve workspace packages to their TypeScript source
 * so the Convex integration proof can exercise the real Model Gateway and
 * Compliance Hub gate without a build step. They mirror the `paths` entries in
 * the root `tsconfig.json`.
 */
function src(relativePath: string): string {
  return fileURLToPath(new URL(relativePath, import.meta.url));
}

export default defineConfig({
  resolve: {
    alias: {
      "@fsts/contracts": src("./packages/contracts/src/index.ts"),
      "@fsts/config": src("./packages/config/src/index.ts"),
      "@fsts/security": src("./packages/security/src/index.ts"),
      "@fsts/resilience": src("./packages/resilience/src/index.ts"),
      "@fsts/redaction": src("./packages/redaction/src/index.ts"),
      "@fsts/cost-optimization": src(
        "./services/cost-optimization/src/index.ts",
      ),
      "@fsts/model-gateway": src("./services/model-gateway/src/index.ts"),
      "@fsts/agent-runtime": src("./services/agent-runtime/src/index.ts"),
      "@fsts/connector-api-hub": src("./connectors/api-hub/src/index.ts"),
      "@fsts/integration-gateway": src(
        "./services/integration-gateway/src/index.ts",
      ),
      "@fsts/connector-compliance-hub": src(
        "./connectors/compliance-hub/src/index.ts",
      ),
      "@fsts/regulatory-handoff": src(
        "./services/regulatory-handoff/src/index.ts",
      ),
      "@fsts/qa-certification": src("./services/qa-certification/src/index.ts"),
      "@fsts/evidence": src("./packages/evidence/src/index.ts"),
    },
  },
  test: {
    include: ["convex/**/*.test.ts"],
  },
});
