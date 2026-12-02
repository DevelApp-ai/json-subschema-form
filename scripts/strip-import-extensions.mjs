#!/usr/bin/env node
/**
 * Rewrites relative TS import specifiers ("./x.ts", "../y.tsx") to their
 * extensionless form so tools without allowImportingTsExtensions (ng-packagr
 * / ngc, babel) can compile the sources. Used on disposable build copies
 * (Solid dist build) and on the in-place CI checkout before the Angular
 * library build; it never runs on published output.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node strip-import-extensions.mjs <dir>");
  process.exit(1);
}

const pattern = /(\bfrom\s*["'])(\.[^"']*?)\.(ts|tsx)(["'])/g;
let scanned = 0;
let rewritten = 0;

function walk(d) {
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, entry.name);
    if (entry.isDirectory()) {
      walk(p);
    } else if (entry.name.endsWith(".ts") || entry.name.endsWith(".tsx")) {
      scanned += 1;
      const src = readFileSync(p, "utf8");
      const out = src.replace(pattern, (_m, pre, spec, _ext, post) => {
        rewritten += 1;
        return `${pre}${spec}${post}`;
      });
      if (out !== src) writeFileSync(p, out);
    }
  }
}

walk(dir);
console.log(`strip-import-extensions: ${scanned} files scanned, ${rewritten} imports rewritten under ${dir}`);
