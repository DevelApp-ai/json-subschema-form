// Boundary gate for packages/core/src: the core must be framework- and DOM-free,
// so any non-relative import (except node: builtins) is a violation.
// Test files are not part of the shipped core and are excluded from this check.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const CORE_SRC = "packages/core/src";
const violations = [];

function walk(dir) {
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      walk(path);
    } else if (path.endsWith(".ts")) {
      checkFile(path);
    }
  }
}

function checkFile(path) {
  const text = readFileSync(path, "utf8");
  const importPattern = /(?:from\s+|import\s*\(\s*)["']([^"'.][^"']*)["']/g;
  for (const match of text.matchAll(importPattern)) {
    const specifier = match[1];
    if (specifier.startsWith("node:")) continue;
    violations.push(`${path}: non-relative import "${specifier}"`);
  }
}

walk(CORE_SRC);

if (violations.length > 0) {
  console.error("Boundary violations in packages/core/src:");
  for (const violation of violations) console.error(` - ${violation}`);
  process.exit(1);
}
console.log("Boundary check passed: packages/core/src has no external imports.");
