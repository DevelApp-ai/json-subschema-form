/**
 * CI typecheck wrapper: runs the workspaces typecheck and re-emits each
 * tsc error as a GitHub Actions annotation with file and line, so failing
 * call sites are visible in the check-run annotations.
 */
import { spawnSync } from "node:child_process";

const run = spawnSync("npm", ["run", "typecheck", "--workspaces", "--if-present"], {
  stdio: ["inherit", "pipe", "pipe"],
  encoding: "utf8",
  shell: process.platform === "win32",
});

const output = `${run.stdout ?? ""}${run.stderr ?? ""}`;
const pattern = /^(.+?)\((\d+),(\d+)\): (error TS\d+: .*)$/;
let emitted = 0;
for (const line of output.split("\n")) {
  const match = pattern.exec(line.trim());
  if (match && emitted < 10) {
    emitted += 1;
    const file = match[1].replace(/^.*\/(?:json-subschema-form\/)?/, "");
    console.log(`::error file=${file},line=${match[2]}::${match[4].replace(/\|/g, "\\|")}`);
  }
}
process.exit(run.status ?? 0);
