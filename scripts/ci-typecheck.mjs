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
// svelte-check --output machine: `timestamp LEVEL "file" line:col "message"`
const sveltePattern = /^\d+ ERROR "(.+?)" (\d+):(\d+) "(.*)"$/;
const status = run.status ?? 0;
let emitted = 0;

/** Loosely extracts {file, line, message} from a svelte-check machine record. */
function svelteDiagnostic(record) {
  const isError =
    record.level === "error" ||
    record.severity === "error" ||
    record.type === "error" ||
    (record.type === "diagnostic" && record.level === "error");
  if (!isError) return undefined;
  const file = String(record.filename ?? record.file ?? record.filePath ?? "")
    .replace(/^.*\/(?:json-subschema-form\/)?/, "");
  const lineNo = record.start?.line ?? record.range?.start?.line ?? 1;
  const message = record.message ?? record.text ?? "svelte-check error";
  return { file, lineNo, message };
}

for (const rawLine of output.split("\n")) {
  if (emitted >= 10) break;
  const line = rawLine.trim();
  // tsc: path(line,col): error TS
  const match = tscPattern.exec(line);
  if (match) {
    emitted += 1;
    const file = match[1].replace(/^.*\/(?:json-subschema-form\/)?/, "");
    console.log(`::error file=${file},line=${match[2]}::${match[4].replace(/\|/g, "\\|")}`);
    continue;
  }
  // svelte-check machine: 1796188210042 ERROR "src/X.svelte" 12:3 "message"
  const svelteMatch = sveltePattern.exec(line);
  if (svelteMatch) {
    emitted += 1;
    const file = svelteMatch[1].replace(/^.*\/(?:json-subschema-form\/)?/, "");
    console.log(`::error file=${file},line=${svelteMatch[2]}::${svelteMatch[4].replace(/\|/g, "\\|")}`);
    continue;
  }
  // svelte-check --output machine: one JSON record per line
  if (!line.startsWith("{")) continue;
  try {
    const diagnostic = svelteDiagnostic(JSON.parse(line));
    if (diagnostic === undefined) continue;
    emitted += 1;
    const target = diagnostic.file === "" ? "" : `file=${diagnostic.file},line=${diagnostic.lineNo}`;
    console.log(`::error ${target}::${String(diagnostic.message).slice(0, 700).replace(/\|/g, "\\|")}`);
  } catch {
    // Not JSON; ignore.
  }
}

// Fallback: the step failed but nothing matched the known formats (a crashed
// tool or an unexpected output shape). Surface the most informative lines,
// preferring real messages over npm's own error bookkeeping.
if (emitted === 0 && status !== 0) {
  const lines = output
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !/^npm (error|warn)/.test(line) && !line.startsWith(">"));
  const interesting = lines.filter((line) => /error/i.test(line)).slice(-10);
  const chosen = interesting.length > 0 ? interesting : lines.slice(-10);
  for (const line of chosen) {
    console.log(`::error::${line.slice(0, 700).replace(/\|/g, "\\|")}`);
  }
}
process.exit(status);
