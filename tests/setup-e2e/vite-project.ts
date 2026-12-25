import { _electron as electron } from "@playwright/test";
import { mkdir, mkdtemp, symlink, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";

/** Launches the built app next to a disposable Vite project; the caller closes `app` and removes `temp`. */
export async function launchWithViteProject() {
  const temp = await mkdtemp(path.join(os.tmpdir(), "mauxi-setup-e2e-"));
  const project = path.join(temp, "project");
  await mkdir(project);
  await writeFile(path.join(project, "package.json"), JSON.stringify({ name: "setup-e2e", scripts: { dev: "vite" }, devDependencies: { vite: "7.3.6" }, dependencies: { react: "19.3.0" } }));
  await writeFile(path.join(project, "vite.config.ts"), 'import { defineConfig } from "vite"; export default defineConfig({ plugins: [] });');
  await writeFile(path.join(project, "index.html"), '<html><body>Setup test project</body></html>');
  await symlink(path.resolve("node_modules"), path.join(project, "node_modules"), "dir");

  const app = await electron.launch({
    args: [path.resolve("dist-electron/main.js")],
    env: { ...process.env, MAUXI_TEST_MODE: "1", MAUXI_PROOF: "0", MAUXI_RENDERER_URL: "", MAUXI_STATE_DIR: path.join(temp, "recovery"), XDG_CONFIG_HOME: path.join(temp, "config") },
  });

  return { temp, project, app };
}
