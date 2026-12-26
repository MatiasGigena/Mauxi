import { expect, type ElectronApplication, type Page } from "@playwright/test";
import { readdir, readlink } from "node:fs/promises";
import path from "node:path";
import { entryAuditSettled } from "./entry-audit";
import { closeProject as closeWorkspace } from "./workspace-controls";

export function packagedEnvironment(home: string, bin: string) {
  return {
    HOME: home, XDG_CONFIG_HOME: path.join(home, "config"), XDG_CACHE_HOME: path.join(home, "cache"),
    PATH: `${bin}:/usr/bin:/bin`, APPIMAGE_EXTRACT_AND_RUN: "1", NEXT_TELEMETRY_DISABLED: "1", PI_TELEMETRY: "0",
    ...Object.fromEntries(["DISPLAY", "XAUTHORITY", "DBUS_SESSION_BUS_ADDRESS", "XDG_RUNTIME_DIR", "LANG"].flatMap(key => process.env[key] ? [[key, process.env[key]!]] : [])),
  };
}

export async function projectProcesses(root: string): Promise<number[]> {
  const result: number[] = [];

  for (const pid of await readdir("/proc")) {
    if (!/^\d+$/.test(pid)) continue;

    try {
      const cwd = await readlink(`/proc/${pid}/cwd`);

      if (cwd === root || cwd.startsWith(`${root}/`)) result.push(Number(pid));
    } catch {}
  }

  return result;
}

export async function openProject(app: ElectronApplication, page: Page, root: string, timeouts: { window?: number; bridges?: number; ready?: number } = {}) {
  await app.evaluate(({ dialog }, selected) => { dialog.showOpenDialog = async () => ({ canceled: false, filePaths: [selected] }); }, root);
  await page.getByRole("button", { name: "Open Project", exact: true }).click();
  const next = app.waitForEvent("window", { timeout: timeouts.window });
  await page.getByRole("button", { name: "Start project", exact: true }).click();
  page = await next;
  await expect(page.locator(".bridge-ready")).toHaveCount(2, { timeout: timeouts.bridges ?? 60_000 });
  await expect.poll(() => page.evaluate(async () => (await window.mauxi!.agentBootstrap()).ready), { timeout: timeouts.ready }).toBe(true);

  await entryAuditSettled(page);

  return page;
}

export async function closeProject(app: ElectronApplication, page: Page, timeout?: number) {
  const next = app.waitForEvent("window");
  await closeWorkspace(page);
  page = await next;
  await expect(page.getByRole("button", { name: "Open Project", exact: true })).toBeVisible({ timeout });

  return page;
}
