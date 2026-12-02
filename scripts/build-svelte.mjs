#!/usr/bin/env node
/**
 * Svelte dist build step 2 (M15): tsc (step 1) emits dist/*.js + dist/*.d.ts
 * for the Solid-free helper modules, whose JS keeps importing the .svelte
 * components; this script copies those .svelte sources next to the emitted
 * files (Svelte library convention: publish .svelte sources, the consumer's
 * compiler processes them).
 */
import { cpSync, existsSync, mkdirSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const pkg = join(scriptsDir, "..", "packages", "svelte");
const src = join(pkg, "src");
const dist = join(pkg, "dist");

if (!existsSync(join(dist, "index.js"))) {
  throw new Error("packages/svelte: run tsc -p tsconfig.build.json first (dist/index.js missing)");
}

for (const component of ["JsfForm.svelte", "JsfNode.svelte"]) {
  cpSync(join(src, component), join(dist, component));
}
mkdirSync(join(dist, "widgets"), { recursive: true });
for (const file of readdirSync(join(src, "widgets"))) {
  if (file.endsWith(".svelte")) {
    cpSync(join(src, "widgets", file), join(dist, "widgets", file));
  }
}

for (const must of ["dist/JsfForm.svelte", "dist/widgets/TextWidget.svelte", "dist/widgets/ArrayWidget.svelte"]) {
  if (!existsSync(join(pkg, must))) {
    throw new Error(`packages/svelte: expected ${must} in the dist build`);
  }
}
console.log("build-svelte: .svelte components copied next to the emitted JS");
