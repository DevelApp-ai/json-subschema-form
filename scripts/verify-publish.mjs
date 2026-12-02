#!/usr/bin/env node
/**
 * Verifies the publishable artifacts before anything leaves the building
 * (org decision #73: no silent failures). Runs `npm pack --dry-run --json`
 * for every prepared package and asserts the required tarball entries, so a
 * broken build or manifest fails the pipeline before the publish job.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

const required = {
  core: ["dist/index.js", "dist/index.d.ts"],
  fixtures: ["dist/index.js", "dist/index.d.ts", "fixtures/019-widget-vocabulary.json"],
  react: ["dist/index.js", "dist/index.d.ts"],
  vue: ["dist/index.js", "dist/index.d.ts"],
  svelte: ["dist/index.js", "dist/index.d.ts", "dist/JsfForm.svelte", "dist/widgets/TextWidget.svelte"],
  solid: ["dist/index.js", "dist/index.d.ts"],
  webcomponents: ["dist/index.js", "dist/index.d.ts", "dist/webcomponents.esm.js"],
};

function fail(message) {
  // Emit the failure as a workflow annotation too: raw logs are the failure
  // point of earlier cycles, and the job's annotation table is the surface
  // this pipeline reports through (org decision #73: loud, visible failures).
  const tail = `verify-publish: ${message}`.slice(-3000);
  const escaped = tail
    .replace(/%/g, "%25")
    .replace(/\r/g, "%0D")
    .replace(/\n/g, "%0A");
  console.log(`::error title=verify-publish failed::${escaped || "(no message)"}`);
  console.error(`verify-publish: ${message}`);
  process.exit(1);
}

function pack(dir, packageName) {
  const res = spawnSync("npm", ["pack", "--dry-run", "--json"], {
    cwd: dir,
    encoding: "utf8",
    shell: process.platform === "win32",
  });
  if (res.status !== 0) {
    fail(
      `npm pack --dry-run failed for ${packageName} (exit ${res.status}). ` +
        `stderr: ${(res.stderr ?? "").slice(-1500)} | stdout: ${(res.stdout ?? "").slice(-1500)}`,
    );
  }
  const start = (res.stdout ?? "").indexOf("[");
  if (start < 0) fail(`npm pack --dry-run printed no JSON for ${packageName}. stdout: ${(res.stdout ?? "").slice(-1500)}`);
  let parsed;
  try {
    parsed = JSON.parse((res.stdout ?? "").slice(start));
  } catch (error) {
    fail(
      `npm pack --dry-run output was not JSON for ${packageName}: ${error.message}. ` +
        `stdout: ${(res.stdout ?? "").slice(-1500)}`,
    );
  }
  const entry = Array.isArray(parsed) ? parsed[0] : parsed;
  const files = (entry.files ?? []).map((f) => f.path);
  return { files, name: entry.name, version: entry.version };
}

const version = JSON.parse(readFileSync(join(root, "packages", "core", "package.json"), "utf8")).version;

for (const [name, musts] of Object.entries(required)) {
  const dir = join(root, "packages", name);
  const { files, name: packedName } = pack(dir, name);
  const packed = new Set(files);
  for (const must of musts) {
    if (!packed.has(must)) fail(`packages/${name}: tarball is missing ${must} (packed: ${files.join(", ")})`);
  }
  if (packedName !== `@json-subschema-form/${name}`) {
    fail(`packages/${name}: packed as ${packedName}`);
  }
  console.log(`verify-publish: ${name} packs ${files.length} files, required entries present`);
}

// The Angular library publishes from ng-packagr's generated dist manifest.
const angularDist = join(root, "packages", "angular", "dist");
if (!existsSync(join(angularDist, "package.json"))) {
  fail("packages/angular/dist/package.json missing: run the ng-packagr build first");
}
const angularManifest = JSON.parse(readFileSync(join(angularDist, "package.json"), "utf8"));
if (angularManifest.name !== "@json-subschema-form/angular" || angularManifest.version !== version) {
  fail(`packages/angular/dist manifest is ${angularManifest.name}@${angularManifest.version}, expected @json-subschema-form/angular@${version}`);
}
const { files: angularFiles } = pack(angularDist, "angular");
if (!angularFiles.some((f) => f.endsWith(".d.ts"))) {
  fail(`packages/angular: tarball has no declarations (packed: ${angularFiles.join(", ")})`);
}
console.log(`verify-publish: angular packs ${angularFiles.length} files from the ng-packagr dist`);
console.log("verify-publish: all tarballs verified");
