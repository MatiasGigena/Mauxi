import { access, chmod, mkdtemp, mkdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";
import { afterEach, expect, it } from "vitest";
import { applyIntegration, cleanupIntegration, prepareIntegrationPlan, transactionIdFor } from "../../src/infrastructure/instrumentation/plan";
import { JournalStore, type InstrumentationJournal } from "../../src/infrastructure/instrumentation/journal";
import { stagedRuntime, stopSessionProcess } from "../../src/infrastructure/instrumentation/session-cleanup";

const roots: string[] = [];

afterEach(async () => { for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });

async function setup(config = 'module.exports = { allowedDevOrigins: ["custom.local"], distDir: "build", typescript: { tsconfigPath: "tsconfig.json" } };\n') {
  const base = await mkdtemp(path.join(os.tmpdir(), "mauxi-session-")); roots.push(base);
  const root = path.join(base, "app"); await mkdir(root);
  await symlink(path.resolve("node_modules"), path.join(root, "node_modules"), "dir");
  await writeFile(path.join(root, "next.config.js"), config);
  await writeFile(path.join(root, "tsconfig.json"), '{"compilerOptions":{"strict":true}}\n');
  const bridge = path.join(base, "bridge-entry.js"); await writeFile(bridge, "// bridge\n");
  const store = new JournalStore(path.join(base, "journals"));
  const plan = await prepareIntegrationPlan(root, "next", true);

  return { root, store, plan, bridge, config };
}

it("temporarily adapts Next config and removes only its own edits and private cache", async () => {
  const { root, store, plan, bridge, config } = await setup();
  const beforeTypes = '/// <reference types="next" />\nimport "./build/dev/types/routes.d.ts";\n';
  await writeFile(path.join(root, "next-env.d.ts"), beforeTypes);
  await chmod(path.join(root, "next-env.d.ts"), 0o666);
  const journal = await applyIntegration(plan, store, bridge);
  const require = createRequire(import.meta.url);
  const wrapped = require(path.join(root, "next.config.js"));
  const dev = await wrapped("phase-development-server", {});
  expect(dev.allowedDevOrigins).toEqual(["custom.local", "127.0.0.1"]);
  expect(dev.distDir).toBe(".mauxi/runtime/next");
  expect((await wrapped("phase-production-build", {})).distDir).toBe("build");
  expect(await readFile(path.join(root, "tsconfig.json"), "utf8")).toBe('{"compilerOptions":{"strict":true}}\n');
  await mkdir(path.join(root, ".mauxi/runtime/next"));
  await writeFile(path.join(root, ".mauxi/runtime/next/cache.js"), "compiled bridge");
  const configPath = path.join(root, "next.config.js");
  await writeFile(configPath, (await readFile(configPath, "utf8")).replace('distDir: "build"', 'distDir: "new-build"') + "// new user edit\n");
  await writeFile(path.join(root, "next-env.d.ts"), JSON.parse(await readFile(path.join(root, ".mauxi/runtime/expected-types.json"), "utf8"))[1] + "declare const userAddition: string;\n");
  await writeFile(path.join(root, "new-component.tsx"), "export const Component = () => null;\n");
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("clean");
  expect(await readFile(configPath, "utf8")).toBe(config.replace('distDir: "build"', 'distDir: "new-build"') + "// new user edit\n");
  expect(await readFile(path.join(root, "next-env.d.ts"), "utf8")).toBe(beforeTypes + "declare const userAddition: string;\n");
  expect((await stat(path.join(root, "next-env.d.ts"))).mode & 0o777).toBe(0o666);
  await expect(readFile(path.join(root, "new-component.tsx"))).resolves.toBeTruthy();
  await expect(readFile(path.join(root, ".mauxi/runtime/next/cache.js"))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("clean");
});

const RULES = "<!-- BEGIN:nextjs-agent-rules -->\nNext rules\n<!-- END:nextjs-agent-rules -->\n";

// With agentRules off, Next removes its block from AGENTS.md and deletes a file that holds nothing else; without a block, off keeps Next from adding one.
it.each([
  { name: "no AGENTS.md", content: null, config: "{}", expected: false },
  { name: "only the project's own text", content: "# Our rules\n", config: "{}", expected: false },
  { name: "an unfinished block, which Next leaves alone", content: "<!-- END:nextjs-agent-rules -->\n<!-- BEGIN:nextjs-agent-rules -->\n", config: "{}", expected: false },
  { name: "only Next's block", content: RULES, config: "{}", expected: undefined },
  { name: "Next's block among the project's own text", content: `# Our rules\n\n${RULES}\nMore\n`, config: "{}", expected: undefined },
  { name: "Next's block and the project's own setting", content: RULES, config: "{ agentRules: true }", expected: true },
])("keeps Next from changing AGENTS.md: $name", async ({ content, config, expected }) => {
  const { root, store, plan, bridge } = await setup(`module.exports = ${config};\n`);

  if (content !== null) await writeFile(path.join(root, "AGENTS.md"), content);
  await applyIntegration(plan, store, bridge);
  const dev = await createRequire(import.meta.url)(path.join(root, "next.config.js"))("phase-development-server", {});
  expect(dev.agentRules).toBe(expected);
});

it.each([
  'export default async function config() { return { reactStrictMode: true }; }\n',
])("restores ESM export syntax while preserving new source edits: %s", async config => {
  const { root, store, bridge } = await setup();
  await rm(path.join(root, "next.config.js"));
  await writeFile(path.join(root, "next.config.mjs"), config);
  const plan = await prepareIntegrationPlan(root, "next", true);
  const journal = await applyIntegration(plan, store, bridge);
  const source = await readFile(path.join(root, "next.config.mjs"), "utf8");
  const { transform } = await import("esbuild");
  await expect(transform(source, { loader: "js" })).resolves.toBeTruthy();
  await writeFile(path.join(root, "next.config.mjs"), source + "// user work\n");
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("clean");
  expect(await readFile(path.join(root, "next.config.mjs"), "utf8")).toBe(config + "// user work\n");
});

it("wraps a next.config.mts instead of adding a config that Next would load before it", async () => {
  const { root, store, bridge } = await setup();
  await rm(path.join(root, "next.config.js"));
  const file = path.join(root, "next.config.mts");
  const config = 'import type { NextConfig } from "next";\nexport default { basePath: "/docs" } satisfies NextConfig;\n';
  await writeFile(file, config);
  const plan = await prepareIntegrationPlan(root, "next", true);
  const journal = await applyIntegration(plan, store, bridge);
  await expect(readFile(path.join(root, "next.config.mjs"))).rejects.toMatchObject({ code: "ENOENT" });
  expect(await readFile(file, "utf8")).toContain("__mauxiSession(");
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("clean");
  expect(await readFile(file, "utf8")).toBe(config);
});

it("preserves a modified wrapper and reports a repeatable cleanup conflict", async () => {
  const { root, store, plan, bridge } = await setup();
  const journal = await applyIntegration(plan, store, bridge);
  const file = path.join(root, "next.config.js");
  const changed = (await readFile(file, "utf8")).replace("/* mauxi-owned:session-close */", "/* changed */");
  await writeFile(file, changed);
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("conflicted");
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("conflicted");
  expect(await readFile(file, "utf8")).toBe(changed);
});

it("refuses to reuse a cache directory or follow an integration symlink", async () => {
  const { root, store, plan, bridge } = await setup();
  await mkdir(path.join(root, ".mauxi/runtime"), { recursive: true });
  await writeFile(path.join(root, ".mauxi/runtime/user"), "keep");
  await expect(applyIntegration(plan, store, bridge)).rejects.toThrow("already exists");
  await rm(path.join(root, ".mauxi"), { recursive: true });
  const external = path.join(roots[0], "external"); await mkdir(external);
  await symlink(external, path.join(root, ".mauxi"));
  await expect(applyIntegration(plan, store, bridge)).rejects.toThrow("symlink");
});

it("recovers a setup that failed while claiming its session cache", async () => {
  const { root, store, plan, bridge } = await setup();

  class UnclaimedStore extends JournalStore {
    override async write(journal: InstrumentationJournal) {
      await super.write(journal);

      // Leaves the directory as a full disk would: created, with an owner file that was never filled in.
      if (journal.state === "applying" && !journal.runtime!.created) {
        await mkdir(stagedRuntime(journal.runtime!), { recursive: true });
        await writeFile(path.join(stagedRuntime(journal.runtime!), "owner"), "");
      }
    }
  }

  await expect(applyIntegration(plan, new UnclaimedStore(store.directory), bridge)).rejects.toThrow("EEXIST");
  const cleaned = await cleanupIntegration(transactionIdFor(plan), store);
  expect(cleaned.conflicts).toEqual([]);
  await expect(access(path.join(root, ".mauxi"))).rejects.toMatchObject({ code: "ENOENT" });
  expect((await applyIntegration(plan, store, bridge)).state).toBe("applied");
});

it("preserves a user edit to a generated declaration rather than restoring the whole file", async () => {
  const { root, store, plan, bridge } = await setup();
  const before = '/// <reference types="next" />\n// pre-existing custom declaration\ndeclare const original: number;\n';
  await writeFile(path.join(root, "next-env.d.ts"), before);
  const journal = await applyIntegration(plan, store, bridge);
  const wrapped = createRequire(import.meta.url)(path.join(root, "next.config.js"));
  await wrapped("phase-development-server", {});
  const expected = JSON.parse(await readFile(path.join(root, ".mauxi/runtime/expected-types.json"), "utf8"))[1];
  await writeFile(path.join(root, "next-env.d.ts"), expected.replace('types="next"', 'types="custom-types"'));
  const result = await cleanupIntegration(journal.transactionId, store);
  expect(result.state, result.conflicts.join("\n")).toBe("clean");
  expect(await readFile(path.join(root, "next-env.d.ts"), "utf8")).toBe(before.replace('types="next"', 'types="custom-types"'));
});

it("keeps overlapping user type edits and recovery data on conflict", async () => {
  const { root, store, plan, bridge } = await setup();
  await writeFile(path.join(root, "next-env.d.ts"), '/// <reference types="next" />\nimport "./build/types/routes.d.ts";\n');
  const journal = await applyIntegration(plan, store, bridge);
  await createRequire(import.meta.url)(path.join(root, "next.config.js"))("phase-development-server", {});
  const expected = JSON.parse(await readFile(path.join(root, ".mauxi/runtime/expected-types.json"), "utf8"))[1];
  const userContent = expected.replace('types/routes.d.ts', 'types/user-route.d.ts');
  await writeFile(path.join(root, "next-env.d.ts"), userContent);
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("conflicted");
  expect(await readFile(path.join(root, "next-env.d.ts"), "utf8")).toBe(userContent);
  expect((await cleanupIntegration(journal.transactionId, store)).state).toBe("conflicted");
  await expect(readFile(path.join(root, ".mauxi/runtime/owner"))).resolves.toBeTruthy();
});

it("keeps dollar sequences in a Vite project path literal in its cache directory", async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), "mauxi-session-")); roots.push(base);
  const root = path.join(base, "app$&$'$$"); await mkdir(root);
  await writeFile(path.join(root, "vite.config.ts"), "export default { plugins: [] };\n");
  const plan = await prepareIntegrationPlan(root, "vite", true);
  expect(plan.patch).toContain(`cacheDir: ${JSON.stringify(path.join(root, ".mauxi/runtime/vite"))} }`);
});

it("does not block recovery when the recorded session leader PID now belongs to another process", async () => {
  const base = await mkdtemp(path.join(os.tmpdir(), "mauxi-session-")); roots.push(base);
  const runtime = path.join(base, "app", ".mauxi", "runtime"); await mkdir(runtime, { recursive: true });
  await writeFile(path.join(runtime, "owner"), "token");
  await writeFile(path.join(runtime, "process.json"), JSON.stringify({ pid: process.pid, start: "-1" }));

  const journal: InstrumentationJournal = {
    version: 1, transactionId: "stale-leader", workspaceRoot: path.join(base, "app"), framework: "vite", state: "applied",
    createdAt: new Date(0).toISOString(), updatedAt: new Date(0).toISOString(), patches: [], artifacts: [], conflicts: [],
    runtime: { path: runtime, token: "token", created: true },
  };

  await expect(stopSessionProcess(journal)).resolves.toBeUndefined();
});
