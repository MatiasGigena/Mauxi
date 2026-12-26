import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { WorkspaceManager } from "../../src/application/workspace-manager";
import { JournalStore } from "../../src/infrastructure/instrumentation/journal";
import { applyIntegration, prepareIntegrationPlan } from "../../src/infrastructure/instrumentation/plan";
import { WorkspaceStore } from "../../src/infrastructure/project/workspace-store";

const roots: string[] = [];

afterEach(async () => { await Promise.all(roots.splice(0).map(root => rm(root, { recursive: true, force: true }))); });

async function setup() {
  const directory = await mkdtemp(path.join(os.tmpdir(), "mauxi-startup-recovery-")); roots.push(directory);
  const store = new JournalStore(path.join(directory, "recovery"));

  return { directory, store, manager: new WorkspaceManager(store, new WorkspaceStore(path.join(directory, "workspaces"))) };
}

it("starts without a warning before any recovery directory exists", async () => {
  const { manager } = await setup();
  await manager.initialize();
  expect(manager.snapshot().recoveryConflicts).toEqual([]);
});

it("reports a recovery directory it cannot read instead of assuming it is empty", async () => {
  const { store, manager } = await setup();
  await writeFile(store.directory, "not a directory");
  await manager.initialize();
  expect(manager.snapshot().recoveryConflicts).toEqual([expect.stringContaining(store.directory)]);
});

it.each([
  ["empty", "{}"],
  ["unversioned", JSON.stringify({ transactionId: "damaged" })],
  ["truncated", '{"version":1,'],
])("reports an %s recovery record and still recovers the readable ones", async (_label, damaged) => {
  const { directory, store, manager } = await setup();
  const root = path.join(directory, "project"); await mkdir(root);
  const config = path.join(root, "vite.config.ts"); const original = "export default { plugins: [] };\n";
  await writeFile(config, original);
  const bridge = path.join(directory, "bridge-entry.js"); await writeFile(bridge, "// bridge\n");
  await applyIntegration(await prepareIntegrationPlan(root, "vite"), store, bridge);
  const file = path.join(store.directory, "0-damaged.json"); await writeFile(file, damaged);
  await manager.initialize();
  expect(manager.snapshot().recoveryConflicts).toEqual([expect.stringContaining(file)]);
  expect(await readFile(config, "utf8")).toBe(original);
  expect(await readFile(file, "utf8")).toBe(damaged);
  await expect(store.list()).rejects.toThrow(file);
});
