#!/usr/bin/env node
/**
 * Angular library build via ng-packagr (M15). ngc cannot consume
 * allowImportingTsExtensions sources, so this script:
 *   1. asserts the core dist build exists and prepares core's publish
 *      manifest (exports -> dist) so ngc resolves @json-subschema-form/core
 *      through its declarations instead of the workspace TS source,
 *   2. strips .ts import extensions from src/ IN PLACE (the CI checkout is
 *      disposable; locally, re-checkout the src afterwards),
 *   3. runs ng-packagr with tsconfig.lib.json (bundler resolution, strict
 *      templates, partial compilation), which compiles src/index.ts (the
 *      same public entry as the workspace exports; ng-packagr requires an
 *      index.ts entryFilePath when an index.ts is parallel to the entry)
 *      into dist/ with FESM bundles and a generated publishable package.json.
 *
 * Every child command's output is captured and, on failure, re-emitted as
 * ::error:: workflow annotations so the real error text surfaces in the
 * GitHub job annotations (raw logs are the failure point of earlier cycles).
 *
 * NOTE: packages/angular/package.json must NOT carry an `exports` map with
 * string values. ng-packagr 19.2's generatePackageExports (write-package
 * transform) runs `exports[subpath] ??= {}` and then assigns export
 * conditions onto each entry; a string entry (e.g. "./package.json":
 * "./package.json") survives the ??= (strings are not nullish) and the
 * assignment throws "Cannot create property 'default' on string
 * './package.json'". The guard for that case only exists in later ng-packagr
 * releases. Dev resolution falls back to `main` (./src/index.ts); ng-packagr
 * generates the full APF exports (types + fesm2022 + ./package.json) in the
 * dist manifest itself.
 *
 * The same applies to `files`: ng-packagr 19.2 copies it verbatim into the
 * generated dist/package.json (it only strips scripts/devDependencies/jest/
 * workspaces/husky), so a source `files: ["src", "dist"]` whitelist makes
 * npm pack the dist against paths that do not exist there and the tarball
 * ends up containing nothing but package.json. Keep `files` off the source
 * manifest; the dist tree itself is the publishable package.
 */
import { existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const scriptsDir = dirname(fileURLToPath(import.meta.url));
const root = join(scriptsDir, "..");
const pkg = join(root, "packages", "angular");

function annotate(title, details) {
  const tail = `${details}`.trim().slice(-3000);
  const escaped = tail
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A");
  console.log(`::error title=${title}::${escaped || "(no output captured)"}`);
}

function run(cmd, args, opts = {}) {
  console.log(`> ${cmd} ${args.join(" ")}${opts.cwd ? ` (in ${opts.cwd})` : ""}`);
  const res = spawnSync(cmd, args, {
    stdio: "pipe",
    encoding: "utf8",
    shell: process.platform === "win32",
    ...opts,
  });
  if (res.stdout) process.stdout.write(res.stdout);
  if (res.stderr) process.stderr.write(res.stderr);
  if (res.status !== 0) {
    annotate(
      `${cmd} failed (exit ${res.status ?? "signal " + (res.signal ?? "unknown")})`,
      res.error ? `${res.error}` : `${res.stdout ?? ""}\n${res.stderr ?? ""}`,
    );
    throw new Error(`${cmd} ${args.join(" ")} failed with exit ${res.status}`);
  }
}

if (!existsSync(join(root, "packages", "core", "dist", "index.d.ts"))) {
  throw new Error(
    "packages/core/dist is missing: build @json-subschema-form/core first " +
      "(ng-packagr needs the core declarations, not the workspace TS source)"
  );
}
// Point core's manifest at dist so ngc resolves declarations (publish shape).
run(process.execPath, [join(scriptsDir, "prepare-publish.mjs"), "--only", "core"]);

// ngc has no allowImportingTsExtensions; strip in place (disposable checkout).
run(process.execPath, [join(scriptsDir, "strip-import-extensions.mjs"), join(pkg, "src")]);
run("npx", ["--no-install", "ng-packagr", "-p", "ng-package.json", "-c", "tsconfig.lib.json"], { cwd: pkg });

if (!existsSync(join(pkg, "dist", "package.json"))) {
  annotate("ng-packagr produced no dist package.json", "");
  throw new Error("packages/angular/dist/package.json missing after ng-packagr");
}
console.log("build-angular: ng-packagr dist ready (src left extension-stripped; CI checkouts are disposable)");
