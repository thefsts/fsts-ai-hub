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
import { existsSync, readFileSync } from "node:fs";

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
