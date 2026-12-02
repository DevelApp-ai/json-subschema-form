/**
 * CI typecheck wrapper: runs the workspaces typecheck and re-emits each
 * tsc/svelte-check error as a GitHub Actions annotation with file and line,
 * so failing call sites are visible in the check-run annotations.
 * svelte-check runs with --output machine (one JSON diagnostic per line).
 */
import { spawnSync } from "node:child_process";

const run = spawnSync("npm", ["run", "typecheck", "--workspaces", "--if-present"], {
  stdio: ["inherit", "pipe", "pipe"],
  encoding: "utf8",
  shell: process.platform === "win32",
});

const output = `${run.stdout ?? ""}${run.stderr ?? ""}`;
const tscPattern = /^(.+?)\((\d+),(\d+)\): (error TS\d+: .*)$/;
let emitted = 0;
for (const line of output.split("\n")) {
  if (emitted >= 10) break;
  // tsc: path(line,col): error TS
  const match = tscPattern.exec(line.trim());
  if (match) {
    emitted += 1;
    const file = match[1].replace(/^.*\/(?:json-subschema-form\/)?/, "");
    console.log(`::error file=${file},line=${match[2]}::${match[4].replace(/\|/g, "\\|")}`);
    continue;
  }
  // svelte-check --output machine: one JSON diagnostic per line
  const trimmed = line.trim();
  if (!trimmed.startsWith("{")) continue;
  try {
    const diagnostic = JSON.parse(trimmed);
    if (diagnostic.type !== "diagnostic" || diagnostic.level !== "error") continue;
    const file = String(diagnostic.filename ?? "")
      .replace(/^.*\/(?:json-subschema-form\/)?/, "");
    const lineNo = diagnostic.start?.line ?? 1;
    const message = diagnostic.message ?? diagnostic.text ?? "svelte-check error";
    emitted += 1;
    console.log(`::error file=${file},line=${lineNo}::${String(message).replace(/\|/g, "\\|")}`);
  } catch {
    // Not JSON; ignore.
  }
}
process.exit(run.status ?? 0);
