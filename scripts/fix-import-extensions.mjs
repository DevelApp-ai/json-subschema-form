#!/usr/bin/env node
/**
 * Appends ".js" to relative extensionless import specifiers in emitted ESM
 * files when the target resolves inside the same tree, so the output is
 * loadable by plain Node ESM as well as bundlers. Companion of
 * strip-import-extensions.mjs (which runs before babel).
 */
import { readdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";

const dir = process.argv[2];
if (!dir) {
  console.error("usage: node fix-import-extensions.mjs <dir>");
  process.exit(1);
}

const pattern = /(\bfrom\s*["'])(\.[^"']*?)(["'])/g;
let scanned = 0;
let rewritten = 0;

function walk(d) {
  for (const entry of readdirSync(d, { withFileTypes: true })) {
    const p = join(d, entry.name);
    if (entry.isDirectory()) {
      walk(p);
    } else if (entry.name.endsWith(".js")) {
      scanned += 1;
      const src = readFileSync(p, "utf8");
      const out = src.replace(pattern, (m, pre, spec, post) => {
        const target = join(d, spec);
        if (existsSync(`${target}.js`)) {
          rewritten += 1;
          return `${pre}${spec}.js${post}`;
        }
        return m;
      });
      if (out !== src) writeFileSync(p, out);
    }
  }
}

walk(dir);
console.log(`fix-import-extensions: ${scanned} files scanned, ${rewritten} imports extended under ${dir}`);
