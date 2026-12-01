/**
 * CI build wrapper: runs the workspaces build suite and re-emits compiler
 * errors (tsc and vue-tsc formats) as GitHub Actions annotations with file
 * and line, so failing call sites are visible in the check-run annotations.
 */
import { spawnSync } from "node:child_process";

const run = spawnSync("npm", ["run", "build", "--workspaces", "--if-present"], {
  stdio: ["inherit", "pipe", "pipe"],
  encoding: "utf8",
  shell: process.platform === "win32",
});

const output = `${run.stdout ?? ""}${run.stderr ?? ""}`;
const patterns = [
  /^(.+?)\((\d+),(\d+)\): (error TS\d+: .*)$/, // tsc: path(line,col): error
  /^(.+?):(\d+):(\d+) - (error TS\d+: .*)$/, // vue-tsc: path:line:col - error
];
let emitted = 0;
for (const raw of output.split("\n")) {
  if (emitted >= 10) break;
  const line = raw.trim();
  for (const pattern of patterns) {
    const match = pattern.exec(line);
    if (match) {
      const file = match[1].replace(/^.*\/(?:json-subschema-form\/)?/, "");
      console.log(`::error file=${file},line=${match[2]}::${match[4].replace(/\|/g, "\\|")}`);
      emitted += 1;
      break;
    }
  }
}
process.exit(run.status ?? 0);
