import { mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it } from "vitest";
import { WorkspaceManager } from "../../src/application/workspace-manager";
import { JournalStore } from "../../src/infrastructure/instrumentation/journal";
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
