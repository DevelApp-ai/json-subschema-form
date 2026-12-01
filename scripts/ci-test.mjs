/**
 * CI test wrapper: runs the workspaces test suite and surfaces failing test
 * names as GitHub Actions annotations (::error::), so the job's check-run
 * annotations show which tests failed without opening the raw log.
 */
import { spawnSync } from "node:child_process";

const run = spawnSync("npm", ["test", "--workspaces", "--if-present"], {
  stdio: ["inherit", "pipe", "pipe"],
  encoding: "utf8",
  shell: process.platform === "win32",
});

const output = `${run.stdout ?? ""}${run.stderr ?? ""}`;
const lines = output.split("\n");
const failures = [];
for (let i = 0; i < lines.length && failures.length < 10; i++) {
  if (lines[i].includes("not ok")) {
    const detail = lines
      .slice(i + 1, i + 8)
      .find((l) => l.trim().startsWith("error:"))
      ?.trim();
    failures.push(`${lines[i].trim()}${detail ? ` | ${detail}` : ""}`);
  }
}
for (const failure of failures) {
  console.log(`::error::${failure.replace(/\|/g, "\\|")}`);
}
process.exit(run.status ?? 0);
