// Fails when a commit subject in the given range is not a Conventional Commit,
// e.g. `fix(audit): …`. Merge commits are skipped. Usage: tsx scripts/check-commits.ts <base>..<head>

import { execFileSync } from "node:child_process";

const range = process.argv[2] ?? "origin/main..HEAD";
const conventional = /^(feat|fix|docs|style|refactor|perf|test|build|ci|chore|revert)(\([a-z0-9/,-]+\))?!?: \S/;

const bad = execFileSync("git", ["log", "--no-merges", "--format=%h %s", range], { encoding: "utf8" })
  .split("\n")
  .filter((line) => line !== "" && !conventional.test(line.slice(line.indexOf(" ") + 1)));

if (bad.length > 0) {
  process.stderr.write(`Commit subjects must be Conventional Commits, such as \`fix(audit): …\`:\n${bad.join("\n")}\n`);
  process.exit(1);
}
