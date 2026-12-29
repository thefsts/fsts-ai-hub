#!/usr/bin/env node
/**
 * FSTS AI Hub — configuration validator.
 *
 * Enforces the FSTS Shared Configuration Standard
 * (docs/operations/SHARED-CONFIG-STANDARD.md) against this repository.
 *
 * This is a dependency-free, read-only check. It never prints values from
 * `.env` files and never contacts the network.
 *
 * Exit code 0 = clean (warnings allowed), 1 = one or more errors.
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import { execSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";

const errors = [];
const warnings = [];

function err(rule, message) {
  errors.push({ rule, message });
}

function warn(rule, message) {
  warnings.push({ rule, message });
}

function read(path) {
  return readFileSync(path, "utf8");
}

function readJson(path) {
  try {
    return JSON.parse(read(path));
  } catch (e) {
    err("json", `${path} is not valid JSON: ${e.message}`);
    return null;
  }
}

function trackedFiles() {
  try {
    return execSync("git ls-files", {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

// ---------------------------------------------------------------------------
// 1. .env.example — names only, no secret values, no duplicates
// ---------------------------------------------------------------------------

const ENV_NAME_RE = /^[A-Z][A-Z0-9_]*$/;
// Names that must never carry a value in a committed example file.
const SECRET_NAME_RE =
  /(SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|API_KEY|DEPLOY_KEY|CREDENTIAL)/i;
// Values that look like real credentials regardless of the variable name.
const SECRET_VALUE_RES = [
  /\bgh[pousr]_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bsk_(test|live)_[A-Za-z0-9]{20,}\b/,
  /\bsk-ant-[A-Za-z0-9_-]{20,}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\b/,
  /\b(prod|dev):[a-z0-9-]+:[A-Za-z0-9]{20,}\b/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(?:postgres|postgresql|mysql|mongodb|redis):\/\/[^:\s]+:[^@\s]+@/i,
];

function checkEnvExample() {
  const path = ".env.example";
  if (!existsSync(path)) {
    err("env-example", `${path} is missing`);
    return;
  }

  const lines = read(path).split("\n");
  const seen = new Map();

  lines.forEach((rawLine, idx) => {
    const lineNo = idx + 1;
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) return;

    const eq = line.indexOf("=");
    if (eq === -1) {
      err("env-example", `${path}:${lineNo} is not a NAME=value line`);
      return;
    }

    const name = line.slice(0, eq).trim();
    const value = line.slice(eq + 1).trim();

    if (!ENV_NAME_RE.test(name)) {
      err(
        "env-example",
        `${path}:${lineNo} has an invalid variable name: ${name}`,
      );
    }

    if (seen.has(name)) {
      err(
        "env-example",
        `${path}:${lineNo} duplicates ${name} (first seen line ${seen.get(name)})`,
      );
    }
    seen.set(name, lineNo);

    if (SECRET_NAME_RE.test(name) && value !== "") {
      err(
        "env-example",
        `${path}:${lineNo} ${name} must be blank in a committed example file`,
      );
    }

    for (const re of SECRET_VALUE_RES) {
      if (re.test(value)) {
        err(
          "env-example",
          `${path}:${lineNo} ${name} looks like a committed secret value`,
        );
      }
    }
  });
}

// ---------------------------------------------------------------------------
// 2. No tracked .env files (only .env.example is allowed)
// ---------------------------------------------------------------------------

function checkNoTrackedEnv() {
  const tracked = trackedFiles();
  for (const file of tracked) {
    const base = file.split("/").pop();
    if (
      base === ".env" ||
      (base.startsWith(".env.") && base !== ".env.example")
    ) {
      err(
        "env-tracking",
        `${file} is tracked; only .env.example may be committed`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 3. Headless-service guard — no frontend / Vercel / Clerk in headless services
// ---------------------------------------------------------------------------

const FRONTEND_MARKERS = [
  "next.config.ts",
  "next.config.js",
  "next.config.mjs",
  "vite.config.ts",
  "vite.config.js",
  "index.html",
  "src/App.tsx",
];

function isHeadlessService() {
  const hasConvex = existsSync("convex");
  const hasFrontend = FRONTEND_MARKERS.some((m) => existsSync(m));
  return hasConvex && !hasFrontend;
}

function checkHeadlessGuard() {
  if (!isHeadlessService()) return;

  if (existsSync("vercel.json")) {
    err(
      "headless-guard",
      "vercel.json is present in a headless service; FSTS policy forbids adding a Vercel frontend to a headless service",
    );
  }

  for (const file of trackedFiles()) {
    if (/(^|\/)clerk[^/]*\.(json|ts|js|mjs)$/i.test(file)) {
      err(
        "headless-guard",
        `${file} looks like a Clerk application config in a headless service; FSTS policy forbids adding Clerk to a headless service`,
      );
    }
  }
}

// ---------------------------------------------------------------------------
// 4. Convex binding — declarative convex.json for Convex services
// ---------------------------------------------------------------------------

function checkConvexBinding() {
  if (!existsSync("convex")) return;

  if (!existsSync("convex.json")) {
    err(
      "convex-binding",
      'convex/ exists but convex.json is missing; declare {"functions": "convex/"}',
    );
    return;
  }

  const cfg = readJson("convex.json");
  if (cfg === null) return;
  if (typeof cfg.functions !== "string" || cfg.functions.length === 0) {
    err(
      "convex-binding",
      "convex.json must declare a non-empty `functions` path",
    );
  }
}

// ---------------------------------------------------------------------------
// 5. Vercel config sanity (only when a Vercel config legitimately exists)
// ---------------------------------------------------------------------------

function checkVercelConfig() {
  if (!existsSync("vercel.json")) return;

  const cfg = readJson("vercel.json");
  if (cfg === null) return;

  if (typeof cfg.ignoreCommand !== "string" || cfg.ignoreCommand.length === 0) {
    warn(
      "vercel-config",
      "vercel.json has no ignoreCommand; FSTS standard expects an ignored-build-script guard",
    );
  }
}

// ---------------------------------------------------------------------------
// 6. package.json — engines, pinned package manager, verify chain
// ---------------------------------------------------------------------------

function checkPackageJson() {
  if (!existsSync("package.json")) {
    err("package-json", "package.json is missing");
    return;
  }

  const pkg = readJson("package.json");
  if (pkg === null) return;

  const nodeEngine = pkg.engines?.node ?? "";
  if (!/24/.test(nodeEngine)) {
    warn("package-json", `engines.node is "${nodeEngine}"; standard is >=24`);
  }

  if (!pkg.packageManager) {
    err("package-json", "packageManager must be pinned");
  }

  const verify = pkg.scripts?.verify ?? "";
  if (!verify) {
    err("package-json", "scripts.verify is missing");
  } else {
    if (!verify.includes("scan:secrets")) {
      err("package-json", "scripts.verify must run scan:secrets");
    }
    if (!verify.includes("config:validate")) {
      err("package-json", "scripts.verify must run config:validate");
    }
  }
}

// ---------------------------------------------------------------------------
// 6b. Cross-system integration manifest
// ---------------------------------------------------------------------------

const MANIFEST_PATH = "config/integrations.json";
const MANIFEST_STATUSES = new Set([
  // Lifecycle ladder (weakest -> strongest evidence)
  "declared", // recorded in the manifest only
  "applied", // configuration applied (env vars / identifiers set), not verified
  "verified-in-source-system", // implementation and contract verified in source
  "verified-at-deployment", // verified against a live deployment
  "operational", // end-to-end verified with recorded evidence
  // Non-ladder states
  "configured-pending-endpoint",
  "missing-software-functionality",
  "blocked-by-access", // provider-access blocked
  "blocked-pending-counterpart-contract",
  "owner-approval-required",
  "not-applicable",
]);

/** Verification levels that must be present on every connection record. */
const VERIFICATION_KEYS = [
  "declared",
  "applied",
  "sourceVerified",
  "deploymentVerified",
  "operational",
];

/** Collect the contract version constants declared in packages/contracts. */
function contractVersions() {
  const versions = new Set();
  const dir = "packages/contracts/src";
  if (!existsSync(dir)) return versions;
  for (const name of readdirSync(dir)) {
    if (!name.endsWith(".ts") || name.endsWith(".test.ts")) continue;
    const content = read(`${dir}/${name}`);
    for (const m of content.matchAll(
      /_CONTRACT_VERSION\s*=\s*["']([^"']+)["']/g,
    )) {
      versions.add(m[1]);
    }
  }
  return versions;
}

/** Collect the variable names declared in .env.example. */
function envExampleNames() {
  const names = new Set();
  if (!existsSync(".env.example")) return names;
  for (const raw of read(".env.example").split("\n")) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const eq = line.indexOf("=");
    if (eq > 0) names.add(line.slice(0, eq).trim());
  }
  return names;
}

function checkIntegrationManifest() {
  if (!existsSync(MANIFEST_PATH)) {
    err("integration-manifest", `${MANIFEST_PATH} is missing`);
    return;
  }

  const manifest = readJson(MANIFEST_PATH);
  if (manifest === null) return;

  const systems = manifest.systems ?? {};
  const connections = manifest.connections ?? [];
  const envNames = envExampleNames();
  const versions = contractVersions();

  if (connections.length === 0) {
    err("integration-manifest", `${MANIFEST_PATH} declares no connections`);
  }

  const seen = new Set();
  for (const c of connections) {
    const id = c.id ?? "(no id)";
    if (seen.has(id)) {
      err("integration-manifest", `duplicate connection id: ${id}`);
    }
    seen.add(id);

    for (const field of ["from", "to"]) {
      if (!c[field]) {
        err("integration-manifest", `${id} is missing \`${field}\``);
      } else if (!systems[c[field]]) {
        err(
          "integration-manifest",
          `${id} references unknown system "${c[field]}"`,
        );
      }
    }

    if (!MANIFEST_STATUSES.has(c.status)) {
      err(
        "integration-manifest",
        `${id} has unknown status "${c.status}"; allowed: ${[...MANIFEST_STATUSES].join(", ")}`,
      );
    }

    for (const field of ["baseUrlEnvVar", "credentialRefEnvVar"]) {
      const value = c[field];
      if (value === null || value === undefined) continue;
      if (!envNames.has(value)) {
        err(
          "integration-manifest",
          `${id} ${field} "${value}" is not declared in .env.example`,
        );
      }
    }

    if (c.contractVersion !== null && c.contractVersion !== undefined) {
      if (versions.size > 0 && !versions.has(c.contractVersion)) {
        err(
          "integration-manifest",
          `${id} contractVersion "${c.contractVersion}" does not match any contract constant in packages/contracts`,
        );
      }
    }

    // Every connection must carry an explicit verification block so the
    // manifest distinguishes declared / applied / source-verified /
    // deployment-verified / operational evidence.
    const v = c.verification;
    if (!v || typeof v !== "object") {
      err(
        "integration-manifest",
        `${id} is missing a \`verification\` block (${VERIFICATION_KEYS.join(", ")})`,
      );
    } else {
      for (const key of VERIFICATION_KEYS) {
        if (typeof v[key] !== "boolean") {
          err(
            "integration-manifest",
            `${id} verification.${key} must be a boolean`,
          );
        }
      }
      // Ladder monotonicity: stronger evidence implies the weaker levels.
      if (v.operational && !v.deploymentVerified) {
        err(
          "integration-manifest",
          `${id} cannot be operational without deploymentVerified`,
        );
      }
      if (v.deploymentVerified && !v.sourceVerified) {
        err(
          "integration-manifest",
          `${id} cannot be deploymentVerified without sourceVerified`,
        );
      }
      if (v.sourceVerified && !v.declared) {
        err(
          "integration-manifest",
          `${id} cannot be sourceVerified without declared`,
        );
      }
      // Status must not overstate the evidence.
      if (c.status === "operational" && !v.operational) {
        err(
          "integration-manifest",
          `${id} status "operational" requires verification.operational = true`,
        );
      }
      if (c.status === "verified-in-source-system" && !v.sourceVerified) {
        err(
          "integration-manifest",
          `${id} status "verified-in-source-system" requires verification.sourceVerified = true`,
        );
      }
      if (c.status === "verified-at-deployment" && !v.deploymentVerified) {
        err(
          "integration-manifest",
          `${id} status "verified-at-deployment" requires verification.deploymentVerified = true`,
        );
      }
    }
  }
}

// ---------------------------------------------------------------------------
// 7. CI least privilege
// ---------------------------------------------------------------------------

function checkCiLeastPrivilege() {
  const path = ".github/workflows/ci.yml";
  if (!existsSync(path)) {
    err("ci", `${path} is missing`);
    return;
  }

  const content = read(path);
  if (!/permissions:\s*\n?\s*contents:\s*read/.test(content)) {
    err("ci", `${path} must declare top-level permissions with contents: read`);
  }
}

// ---------------------------------------------------------------------------
// 8. Required governance files
// ---------------------------------------------------------------------------

const REQUIRED_FILES = [
  "CODEOWNERS",
  "SECURITY.md",
  "docs/security/SECRET-MANAGEMENT.md",
  "docs/operations/PHASE-1-CLEANUP-AUDIT.md",
  "docs/operations/SHARED-CONFIG-STANDARD.md",
];

function checkRequiredFiles() {
  for (const file of REQUIRED_FILES) {
    if (!existsSync(file)) {
      err("required-files", `${file} is missing`);
    }
  }
}

// ---------------------------------------------------------------------------
// Run
// ---------------------------------------------------------------------------

function main() {
  checkEnvExample();
  checkNoTrackedEnv();
  checkHeadlessGuard();
  checkConvexBinding();
  checkVercelConfig();
  checkPackageJson();
  checkIntegrationManifest();
  checkCiLeastPrivilege();
  checkRequiredFiles();

  for (const w of warnings) {
    console.warn(`⚠️  [${w.rule}] ${w.message}`);
  }

  if (errors.length === 0) {
    console.log(
      `✅ Config validation clean — 0 errors, ${warnings.length} warning(s).`,
    );
    process.exit(0);
  }

  console.error(`❌ Config validation failed — ${errors.length} error(s):\n`);
  for (const e of errors) {
    console.error(`  [${e.rule}] ${e.message}`);
  }
  console.error(
    "\nSee docs/operations/SHARED-CONFIG-STANDARD.md for the required configuration.",
  );
  process.exit(1);
}

main();
