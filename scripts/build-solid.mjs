#!/usr/bin/env node
/**
 * Solid dist build (M15). tsc cannot transform Solid's JSX (that is a
 * babel-preset-solid compile step), so the build is:
 *   1. copy src/ to .build/ and strip .ts/.tsx import extensions (babel has
 *      no rewriteRelativeImportExtensions),
 *   2. babel-compile .build/ (preset-solid + preset-typescript) into dist/,
 *   3. append .js to relative imports in dist/ so plain Node ESM resolves them,
 *   4. emit declarations from the original sources with tsc
 *      (emitDeclarationOnly + rewriteRelativeImportExtensions).
 */
import { cpSync, existsSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const root = join(scriptsDir, "..");
const pkg = join(root, "packages", "solid");

function run(cmd, args, opts = {}) {
  console.log(`> ${cmd} ${args.join(" ")}${opts.cwd ? ` (in ${opts.cwd})` : ""}`);
  const res = spawnSync(cmd, args, { stdio: "inherit", shell: process.platform === "win32", ...opts });
  if (res.status !== 0) {
    throw new Error(`${cmd} ${args.join(" ")} failed with exit ${res.status}`);
  }
}

rmSync(join(pkg, "dist"), { recursive: true, force: true });
rmSync(join(pkg, ".build"), { recursive: true, force: true });
cpSync(join(pkg, "src"), join(pkg, ".build"), { recursive: true });

run(process.execPath, [join(scriptsDir, "strip-import-extensions.mjs"), join(pkg, ".build")]);
run("npx", ["--no-install", "babel", ".build", "--out-dir", "dist", "--extensions", ".ts,.tsx"], { cwd: pkg });
rmSync(join(pkg, ".build"), { recursive: true, force: true });

run(process.execPath, [join(scriptsDir, "fix-import-extensions.mjs"), join(pkg, "dist")]);
run("npx", ["--no-install", "tsc", "-p", "tsconfig.build.json"], { cwd: pkg });

for (const must of ["dist/index.js", "dist/index.d.ts", "dist/FormLogic.js", "dist/RenderObjects.js"]) {
  if (!existsSync(join(pkg, must))) {
    throw new Error(`packages/solid: expected ${must} in the dist build`);
  }
}
console.log("build-solid: dist ready (babel JS + tsc declarations)");
