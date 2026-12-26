// Fails when repository Markdown points at something that does not exist:
// a relative link or heading anchor, an `npm run <script>` that package.json
// lacks, or a vendored directory with only one of LICENSE and UPSTREAM.md.

import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";

import packageJson from "../package.json" with { type: "json" };

const root = join(import.meta.dirname, "..");
const scripts = new Set(Object.keys(packageJson.scripts));
const problems: string[] = [];

function repositoryFiles(pattern: string): string[] {
  return execFileSync("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", pattern], { cwd: root, encoding: "utf8" })
    .split("\0")
    .filter((file) => file !== "" && !file.startsWith("fixtures/") && existsSync(join(root, file)));
}

const markdown = repositoryFiles("*.md");

function slug(heading: string): string {
  return heading
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>|`|\*/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^\p{L}\p{N}\s_-]/gu, "")
    .replace(/\s/g, "-");
}

function anchors(file: string): Set<string> {
  const text = readFileSync(file, "utf8").replace(/```[\s\S]*?```/g, "");

  return new Set([...text.matchAll(/^#{1,6}\s+(.+)$/gm)].map((match) => slug(match[1])));
}

for (const file of markdown) {
  const text = readFileSync(join(root, file), "utf8");

  for (const [, target] of text.matchAll(/\]\(([^)\s]+)\)/g)) {
    if (/^[a-z]+:/i.test(target)) continue;

    const [path, anchor] = target.split("#");
    const resolved = path === "" ? join(root, file) : join(root, dirname(file), decodeURIComponent(path));

    if (!existsSync(resolved)) {
      problems.push(`${file}: link to missing ${relative(root, resolved)}`);
    } else if (anchor !== undefined && resolved.endsWith(".md") && !anchors(resolved).has(anchor)) {
      problems.push(`${file}: link to missing heading #${anchor} in ${relative(root, resolved)}`);
    }
  }

  for (const [, script] of text.matchAll(/npm run ([\w:-]+)/g)) {
    if (!scripts.has(script)) problems.push(`${file}: \`npm run ${script}\` is not a package.json script`);
  }
}

for (const upstream of markdown.filter((file) => file.endsWith("/UPSTREAM.md"))) {
  const license = join(root, dirname(upstream), "LICENSE");

  if (!existsSync(license) || !statSync(license).isFile()) problems.push(`${upstream}: vendored code needs a LICENSE beside it`);
}

for (const license of repositoryFiles("*/LICENSE")) {
  if (!existsSync(join(root, dirname(license), "UPSTREAM.md"))) problems.push(`${license}: vendored code needs an UPSTREAM.md beside it`);
}

if (problems.length > 0) {
  process.stderr.write(`${problems.join("\n")}\n`);
  process.exit(1);
}

process.stdout.write(`docs: ${markdown.length} Markdown files, every link, anchor and npm script resolves\n`);
