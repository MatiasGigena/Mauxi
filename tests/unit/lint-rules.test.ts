import { spawnSync } from "node:child_process";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "../..");
let directory = "";

afterEach(() => rm(directory, { recursive: true, force: true }));

/** Lints one source file with a single vendored rule and returns oxlint's output. */
async function lint(rule: string, source: string): Promise<string> {
  directory = await mkdtemp(path.join(os.tmpdir(), "mauxi-lint-"));
  await writeFile(path.join(directory, "source.ts"), source);
  await writeFile(path.join(directory, ".oxlintrc.json"), JSON.stringify({
    jsPlugins: [{ name: "anti-slop", specifier: path.join(root, "tools/oxlint/anti-slop/index.ts") }],
    rules: { [`anti-slop/${rule}`]: "error" },
  }));

  return spawnSync(path.join(root, "node_modules/.bin/oxlint"), ["--format=unix", "source.ts"], { cwd: directory, encoding: "utf8" }).stdout;
}

it("resolves an alias argument that mentions a type parameter of the same name", async () => {
  const output = await lint("no-unsafe-dictionary-type", `
type Box<T> = Record<string, T>;
export type Nullable<T> = Box<T | null>;
export type Unsafe = Readonly<Box<unknown>>;
`);

  expect(output.match(/no-unsafe-dictionary-type/g)).toHaveLength(1);
  expect(output).toContain("source.ts:4:");
});

it("resolves swapped alias arguments in the scope that passes them", async () => {
  const output = await lint("no-unsafe-dictionary-type", `
type Second<A, B> = Record<string, B>;
type Swapped<A, B> = Second<B, A>;
export type Unsafe = Readonly<Swapped<unknown, string>>;
export type Safe = Readonly<Swapped<string, unknown>>;
`);

  expect(output).toContain("source.ts:4:");
  expect(output).not.toContain("source.ts:5:");
});

it("asks for a SAFETY comment on the condition, not on the function around it", async () => {
  const output = await lint("require-safety-comment-for-type-assertion", `
// SAFETY: unrelated.
export function check(raw: unknown) {
  if ((raw as string).length > 0) return true;
  // SAFETY: callers pass a string.
  while ((raw as string).length > 0) return true;
}
`);

  expect(output).toContain("source.ts:4:");
  expect(output).not.toContain("source.ts:6:");
});
