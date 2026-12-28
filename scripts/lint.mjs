/**
 * FSTS AI Hub — minimal enforced lint ruleset.
 *
 * Replaces the previous per-package no-op `lint` scripts. It uses the
 * TypeScript compiler already pinned in devDependencies (no new packages, no
 * network, no spending) to parse every source file and enforce a small,
 * high-signal ruleset:
 *
 *   no-debugger        no `debugger` statements
 *   no-console         no console.log/debug/info/trace in source (scripts and
 *                      tests are exempt)
 *   no-ts-directive    no TypeScript ignore/nocheck suppression comments
 *   no-eval            no direct `eval(...)` or `new Function(...)`
 *   no-explicit-any    no `any` type keyword outside tests
 *
 * Usage: node scripts/lint.mjs [directory]
 *
 * Owner: Full Stack Tech & Solutions LLC
 */

import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const targetRoot = path.resolve(process.argv[2] ?? ".");
const REPO_ROOT = path.resolve(import.meta.dirname, "..");

const SKIP_DIRS = new Set([
  "node_modules",
  "dist",
  ".git",
  ".turbo",
  ".convex",
  "coverage",
  "build",
  ".next",
]);

const SOURCE_EXTS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs"]);
const CONSOLE_METHODS = new Set(["log", "debug", "info", "trace"]);

function isTestFile(rel) {
  const base = path.basename(rel);
  return (
    /\.(test|spec)\.[cm]?[jt]sx?$/.test(base) ||
    /TestSupport\.[cm]?[jt]sx?$/.test(base) ||
    rel.split(path.sep).includes("__tests__")
  );
}

function isScriptFile(rel) {
  return rel.split(path.sep)[0] === "scripts";
}

function isGenerated(rel) {
  return (
    rel.includes(`${path.sep}_generated${path.sep}`) || rel.endsWith(".d.ts")
  );
}

function collectFiles(dir, out) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const entry of entries) {
    if (entry.isDirectory()) {
      if (SKIP_DIRS.has(entry.name)) continue;
      collectFiles(path.join(dir, entry.name), out);
    } else if (entry.isFile()) {
      if (!SOURCE_EXTS.has(path.extname(entry.name))) continue;
      const full = path.join(dir, entry.name);
      const rel = path.relative(REPO_ROOT, full);
      if (isGenerated(rel)) continue;
      out.push({ full, rel });
    }
  }
}

function scriptKindFor(file) {
  switch (path.extname(file)) {
    case ".tsx":
      return ts.ScriptKind.TSX;
    case ".jsx":
      return ts.ScriptKind.JSX;
    case ".js":
    case ".mjs":
    case ".cjs":
      return ts.ScriptKind.JS;
    default:
      return ts.ScriptKind.TS;
  }
}

const findings = [];
let filesScanned = 0;

function report(rel, sourceFile, node, rule, message) {
  const { line, character } = sourceFile.getLineAndCharacterOfPosition(
    node.getStart(sourceFile),
  );
  findings.push({
    file: rel,
    line: line + 1,
    column: character + 1,
    rule,
    message,
  });
}

function visit(rel, sourceFile, node, flags) {
  if (ts.isDebuggerStatement(node)) {
    report(
      rel,
      sourceFile,
      node,
      "no-debugger",
      "debugger statement is not allowed",
    );
  }

  if (ts.isCallExpression(node)) {
    const callee = node.expression;
    if (
      !flags.isScript &&
      ts.isPropertyAccessExpression(callee) &&
      ts.isIdentifier(callee.expression) &&
      callee.expression.text === "console" &&
      CONSOLE_METHODS.has(callee.name.text)
    ) {
      report(
        rel,
        sourceFile,
        node,
        "no-console",
        `console.${callee.name.text} is not allowed in source`,
      );
    }
    if (ts.isIdentifier(callee) && callee.text === "eval") {
      report(rel, sourceFile, node, "no-eval", "direct eval() is not allowed");
    }
  }

  if (
    ts.isNewExpression(node) &&
    ts.isIdentifier(node.expression) &&
    node.expression.text === "Function"
  ) {
    report(rel, sourceFile, node, "no-eval", "new Function() is not allowed");
  }

  if (!flags.isTest && node.kind === ts.SyntaxKind.AnyKeyword) {
    report(
      rel,
      sourceFile,
      node,
      "no-explicit-any",
      "explicit `any` is not allowed",
    );
  }

  ts.forEachChild(node, (child) => visit(rel, sourceFile, child, flags));
}

const files = [];
collectFiles(targetRoot, files);

for (const { full, rel } of files) {
  filesScanned += 1;
  const text = fs.readFileSync(full, "utf8");
  const sourceFile = ts.createSourceFile(
    full,
    text,
    ts.ScriptTarget.Latest,
    true,
    scriptKindFor(full),
  );
  const flags = { isTest: isTestFile(rel), isScript: isScriptFile(rel) };
  visit(rel, sourceFile, sourceFile, flags);

  // Suppression directives are checked on raw text so they cannot hide behind
  // comments anywhere in the file.
  const directivePattern = /@ts-(ignore|nocheck)\b/g;
  let match;
  while ((match = directivePattern.exec(text)) !== null) {
    const line = text.slice(0, match.index).split("\n").length;
    findings.push({
      file: rel,
      line,
      column: 1,
      rule: "no-ts-directive",
      message: `@ts-${match[1]} suppression is not allowed`,
    });
  }
}

if (findings.length > 0) {
  for (const f of findings) {
    console.error(`${f.file}:${f.line}:${f.column}  ${f.rule}  ${f.message}`);
  }
  console.error(
    `\nLint failed: ${findings.length} finding(s) across ${filesScanned} files.`,
  );
  process.exit(1);
}

console.log(
  `\u2705 Lint clean \u2014 ${filesScanned} files scanned, 0 findings.`,
);
