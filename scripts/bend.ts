// Runs the pinned Bend toolchain for the selection rules.
//
//   tsx scripts/bend.ts proof   prove LAWS.bend with PROOF.bend
//   tsx scripts/bend.ts build   regenerate src/application/generated/selection.mjs
//   tsx scripts/bend.ts check   everything CI enforces (see checks below)
//
// The binary is downloaded once into node_modules/.cache, checked against the
// sha256 below, and never taken from PATH, so every machine builds the same file.

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const version = "2.0.39";
const archiveSha256 = "6cf462fd8f70b094a4950ebb709a9c4ffd8f1d1189d9cedf1fd63cd5d041c7ab";
const archive = `bend-${version}-linux-x64.tar.gz`;
const root = join(import.meta.dirname, "..");
const home = join(root, "node_modules", ".cache", "bend", version);
const binary = join(home, "bend", "bin", "bend");
const source = "bend/selection.bend";
const generated = "src/application/generated/selection.mjs";
const declarations = "src/application/generated/selection.d.mts";
const lawsLock = "bend/LAWS.sha256";

function fail(message: string): never {
  process.stderr.write(`bend: ${message}\n`);
  process.exit(1);
}

function sha256(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function install(): void {
  if (existsSync(binary)) return;

  if (process.platform !== "linux" || process.arch !== "x64") fail(`the pinned Bend ${version} build is linux-x64 only`);
  mkdirSync(home, { recursive: true });
  const download = join(home, archive);
  const url = `https://github.com/bendlang/bend/releases/download/v${version}/${archive}`;
  const fetched = spawnSync("curl", ["--proto", "=https", "--tlsv1.2", "-fsSL", "-o", download, url], { stdio: "inherit" });

  if (fetched.status !== 0) fail(`downloading ${url} failed`);

  if (sha256(download) !== archiveSha256) fail(`${archive} does not match its pinned sha256; not installed`);
  const unpacked = spawnSync("tar", ["-xzf", download, "-C", home, "--warning=no-unknown-keyword"], { stdio: "inherit" });

  if (unpacked.status !== 0) fail(`unpacking ${archive} failed`);
}

function bend(args: string[]) {
  install();
  const run = spawnSync(binary, args, { cwd: root, encoding: "utf8", env: { ...process.env, BEND_NO_TELEMETRY: "1" } });

  return { status: run.status ?? 1, output: `${run.stdout}${run.stderr}` };
}

function proof(): void {
  const run = bend(["PROOF.bend"]);
  process.stdout.write(run.output);

  if (run.status !== 0 || !run.output.includes("ALL PROOFS CHECK")) fail("PROOF.bend does not prove every law in LAWS.bend");
}

function build(out: string): void {
  const run = bend([source, "-o", out]);

  if (run.status !== 0) fail(`building ${source} failed:\n${run.output}`);
}

function checkLawsLock(): void {
  const expected = readFileSync(join(root, lawsLock), "utf8").trim();

  if (sha256(join(root, "LAWS.bend")) === expected) return;
  fail(
    "LAWS.bend changed. Its laws are maintainer-owned: never edit, weaken or delete a law to make a proof pass. "
      + `Revert LAWS.bend and propose the change to a maintainer, who updates ${lawsLock} (sha256sum LAWS.bend) with it.`,
  );
}

function checkGenerated(): void {
  const dir = mkdtempSync(join(tmpdir(), "mauxi-bend-"));

  try {
    const fresh = join(dir, "selection.mjs");
    build(fresh);

    if (readFileSync(fresh, "utf8") !== readFileSync(join(root, generated), "utf8")) {
      fail(`${generated} does not match ${source}. Never hand-edit it; run \`npm run bend:build\`.`);
    }
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

// The module is imported here, not at the top, so that build and proof still run when it is missing or broken.
async function checkDeclarations(): Promise<void> {
  const declared = [...readFileSync(join(root, declarations), "utf8").matchAll(/^\s*"([\w.]+)":/gm)].map((match) => match[1]);
  const { default: selection } = await import("../src/application/generated/selection.mjs");
  const exported = new Set(Object.keys(selection));
  const missing = declared.filter((name) => !exported.has(name));

  if (declared.length === 0) fail(`${declarations} declares no Bend functions`);

  if (missing.length > 0) {
    fail(`${declarations} declares ${missing.join(", ")}, which ${generated} does not export. Only non-IO defs are exported.`);
  }
}

const command = process.argv[2];

if (command === "proof") {
  proof();
} else if (command === "build") {
  build(join(root, generated));
} else if (command === "check") {
  checkLawsLock();
  proof();
  checkGenerated();
  await checkDeclarations();
  process.stdout.write("bend: laws locked, proofs check, generated module fresh, declarations exported\n");
} else {
  fail("usage: tsx scripts/bend.ts proof|build|check");
}
