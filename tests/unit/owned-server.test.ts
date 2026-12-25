import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, expect, it, vi } from "vitest";
import { WorkspaceManager } from "../../src/application/workspace-manager";
import { JournalStore } from "../../src/infrastructure/instrumentation/journal";
import { availablePort } from "../../src/infrastructure/project/dev-process";
import { WorkspaceStore } from "../../src/infrastructure/project/workspace-store";

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  vi.useRealTimers();

  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** A project whose `vite` command is the given Node script, with `port` in scope. */
async function start(script: string) {
  const directory = await mkdtemp(path.join(os.tmpdir(), "mauxi-owned-server-"));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const root = path.join(directory, "project");
  await mkdir(path.join(root, "node_modules/.bin"), { recursive: true });
  await writeFile(path.join(root, "node_modules/.bin/vite"), `#!/usr/bin/env node\nconst port = Number(process.argv[process.argv.lastIndexOf("--port") + 1]);\n${script}\n`, { mode: 0o755 });
  await writeFile(path.join(root, "package.json"), JSON.stringify({ scripts: { dev: `vite --port ${await availablePort()}` }, dependencies: { react: "19", vite: "7" } }));
  await writeFile(path.join(root, "vite.config.ts"), "export default { plugins: [] };\n");
  const bridge = path.join(directory, "bridge-entry.js"); await writeFile(bridge, "// bridge\n");
  const manager = new WorkspaceManager(new JournalStore(path.join(directory, "journals")), new WorkspaceStore(path.join(directory, "workspaces")), bridge);
  cleanups.push(async () => { await manager.close(); });
  const discovery = await manager.inspect(root);

  return { manager, setup: manager.confirm({ discoveryId: discovery.discoveryId, planId: discovery.plans[0].id, mode: "start" }) };
}

const SERVER = `require("node:http").createServer((request, response) => {
  response.end('<script src="/.mauxi/bridge.js"></script>');
  if (request.url === "/crash") process.exit(3);
}).listen(port, "127.0.0.1");`;

it("keeps the crash reason after the preview connection deadline passes", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true, toFake: ["setTimeout", "clearTimeout"] });
  const { manager, setup } = await start(SERVER);
  const { origin } = await setup;
  await fetch(`${origin}/crash`).catch(() => undefined);
  const detail = () => manager.snapshot().active?.statusDetail;
  await vi.waitFor(() => expect(detail()).toBe("Development server exited with code 3."), { timeout: 10_000 });
  vi.advanceTimersByTime(31_000);
  expect(detail()).toBe("Development server exited with code 3.");
});

it("shows the server's own output when it fails to start", async () => {
  const { setup } = await start('console.error("\\u001b[31mfailed to load config\\u001b[39m\\nError: unexpected token"); process.exit(1);');
  await expect(setup).rejects.toThrow("Development server stopped before it became ready.\n\n");
  await expect(setup).rejects.toThrow("failed to load config\nError: unexpected token");
});

it("collects server output without announcing every line", async () => {
  const { manager, setup } = await start(`for (let line = 0; line < 300; line++) console.log("line " + line);\n${SERVER}`);
  let events = 0; manager.subscribe(() => { events++; });
  expect((await setup).logs).toContain("line 299");
  expect(events).toBeLessThan(10);
});
