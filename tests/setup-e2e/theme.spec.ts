import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import type { AuditReport } from "../../src/application/audit-contract";
import { mockDesktop } from "./fixtures";

const report: AuditReport = {
  url: "http://127.0.0.1:5173/", route: "/", startedAt: "2026-11-13T00:00:00.000Z", durationMs: 1,
  widthsScanned: 78, profiles: [], snapshots: [], scrollers: [], resolved: [],
  summary: { bug: 1, review: 1, intentional: 0, serious: 1, moderate: 1, minor: 0 },
  findings: [
    { id: "overflow", kind: "target-size", title: "Horizontal scroll at 320–624px", detail: "Box is 600px wide.", fixHint: "Use a fluid width.", criterion: null,
      severity: "serious", classification: "bug", ranges: [[320, 624]], worst: { width: 320, height: 568 }, profiles: [], markers: [],
      element: { selector: "#table", tag: "div", label: "Table", testId: null, source: null, rect: { x: 10, y: 10, width: 600, height: 200 } } },
    { id: "target", kind: "target-size", title: "Small target", detail: "A small target", fixHint: "Enlarge it", criterion: null,
      severity: "moderate", classification: "review", ranges: [[320, 400]], worst: { width: 320, height: 568 }, profiles: [], markers: [],
      element: { selector: "#target", tag: "button", label: "Target", testId: null, source: null, rect: { x: 10, y: 10, width: 20, height: 20 } } },
  ],
};

const DARK_CANVAS = "rgb(17, 18, 22)";
const DARK_SURFACE = "rgb(25, 26, 31)";
const LIGHT = "rgb(255, 255, 255)";

test("dark mode is the default and the choice to switch persists on the launch screen and in the workspace", async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });

  const bridge = await readFile("dist-electron/bridge-entry.js", "utf8");
  await page.route("http://127.0.0.1:5173/**", route => {
    if (new URL(route.request().url()).pathname === "/bridge.js") return route.fulfill({ contentType: "text/javascript", body: bridge });

    return route.fulfill({ contentType: "text/html", body: '<!doctype html><html><body style="font-family:sans-serif;padding:24px"><h1>Coffee that tastes like where it grew</h1><button id="target">Target</button><script type="module" src="/bridge.js"></script></body></html>' });
  });

  await mockDesktop(page);
  const html = page.locator("html");
  const launch = page.locator(".launch-screen");
  const logo = page.locator(".launch-logo");
  await expect(html).toHaveAttribute("data-theme", "dark");
  await expect(launch).toHaveCSS("background-color", DARK_CANVAS);
  await expect(logo).toHaveAttribute("src", /logo-mauxi-text-light/);
  expect(await page.evaluate(() => localStorage.getItem("mauxi-theme"))).toBeNull();
  await page.screenshot({ path: testInfo.outputPath("launch-dark.png") });

  await page.getByRole("button", { name: "Switch to light mode" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(launch).toHaveCSS("background-color", LIGHT);
  await expect(logo).not.toHaveAttribute("src", /logo-mauxi-text-light/);
  await page.screenshot({ path: testInfo.outputPath("launch-light.png") });

  // The choice survives a reload; the workspace opens in it.
  await page.reload();
  await expect(html).toHaveAttribute("data-theme", "light");
  await page.getByRole("button", { name: "Switch to dark mode" }).click();
  await expect(html).toHaveAttribute("data-theme", "dark");

  await page.getByRole("button", { name: "Open Project", exact: true }).click();
  await page.locator(".project-setup").waitFor();
  await page.evaluate(report => {
    window.mauxi!.bridgeReady = async () => {};

    window.mauxi!.auditRun = async () => report;
  }, report);
  await page.getByRole("button", { name: "Start project", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Responsive audit" });
  await expect(panel.getByRole("button", { name: /Horizontal scroll/ })).toBeVisible();
  await panel.getByRole("button", { name: /Horizontal scroll/ }).click();

  const island = page.locator(".topbar .zoom");
  await expect(island).toHaveCSS("background-color", DARK_SURFACE);
  await expect(page.locator(".canvas-background")).toHaveCSS("background-color", DARK_CANVAS);
  await expect(page.locator(".audit-panel")).toHaveCSS("color", "rgb(236, 236, 240)");
  await page.screenshot({ path: testInfo.outputPath("workspace-dark.png") });

  await page.getByRole("button", { name: "Project menu" }).click();
  await page.getByRole("button", { name: "Light mode" }).click();
  await expect(html).toHaveAttribute("data-theme", "light");
  await expect(island).toHaveCSS("background-color", LIGHT);
  await expect(page.locator(".canvas-background")).toHaveCSS("background-color", LIGHT);
  await expect(page.getByRole("button", { name: "Dark mode" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("mauxi-theme"))).toBe("light");
  await page.keyboard.press("Escape");
  await page.screenshot({ path: testInfo.outputPath("workspace-light.png") });
});
