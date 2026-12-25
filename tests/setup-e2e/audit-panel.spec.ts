import { expect, test, type Page } from "@playwright/test";
import { defaultCanvas, type CanvasState } from "../../src/application/canvas-state";
import { BRIDGE_PROTOCOL } from "../../src/application/preview-contract";
import type { AuditFinding, AuditReport } from "../../src/application/audit-contract";
import { mockDesktop } from "./fixtures";

type AuditEvents = { state: (running: boolean) => void; report: (report: AuditReport) => void };

declare global { interface Window { auditEvents?: AuditEvents; savedCanvas?: CanvasState } }

const finding: AuditFinding = {
  id: "target-size:1", kind: "target-size", title: "Small target", detail: "A small target", fixHint: "Enlarge it", criterion: null, severity: "moderate", classification: "review",
  ranges: [[320, 320]], worst: { width: 320, height: 568 }, profiles: [], markers: [], element: null,
};

const report: AuditReport = {
  url: "http://127.0.0.1:5173/", route: "/", startedAt: "2026-01-01T00:00:00.000Z", durationMs: 1, widthsScanned: 1, profiles: [], snapshots: [], scrollers: [], resolved: [],
  summary: { bug: 0, review: 1, intentional: 0, serious: 0, moderate: 1, minor: 0 }, findings: [finding],
};

/** Lets the page's own test code send the audit events the host would. */
async function captureAuditEvents(page: Page) {
  await page.evaluate(() => {
    const events: AuditEvents = { state: () => {}, report: () => {} };
    window.auditEvents = events;
    window.mauxi!.onAuditState = listener => { events.state = listener;

    return () => {}; };

    window.mauxi!.onAuditReport = listener => { events.report = listener;

    return () => {}; };
  });
}

async function startProject(page: Page) {
  await page.getByRole("button", { name: "Start project", exact: true }).click();
  await expect(page.getByTestId("canvas")).toBeVisible();
}

test("cancelling page discovery leaves no error behind", async ({ page }) => {
  await mockDesktop(page);
  await page.evaluate(() => {
    let stop: (() => void) | undefined;
    window.mauxi!.auditDiscover = () => new Promise((_, reject) => { stop = () => reject(new Error("Audit cancelled")); });
    window.mauxi!.auditCancel = async () => { stop?.(); };
  });
  await startProject(page);
  await page.getByRole("button", { name: "Responsive audit", exact: true }).click();
  const panel = page.getByRole("complementary", { name: "Responsive audit" });
  await panel.getByRole("button", { name: "Audit the whole site" }).click();
  await panel.getByRole("button", { name: "Cancel", exact: true }).click();
  await expect(panel.getByRole("button", { name: "Run audit" })).toBeVisible();
  await expect(panel.getByRole("alert")).toHaveCount(0);
});

for (const { width, opens } of [{ width: 1050, opens: 0 }, { width: 1300, opens: 1 }]) {
  test(`an arriving audit ${opens ? "opens the panel" : "leaves the panel closed"} at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await mockDesktop(page);
    await captureAuditEvents(page);
    await startProject(page);
    const panel = page.getByRole("complementary", { name: "Responsive audit" });
    await page.evaluate(() => window.auditEvents!.state(true));
    await expect(page.getByRole("slider", { name: "Resize a live preview to a measured width" })).toBeVisible();
    await expect(panel).toHaveCount(opens);
    await page.evaluate(report => { window.auditEvents!.report(report); window.auditEvents!.state(false); }, report);
    await expect(page.locator(".snapshot-offer, .audit-stage, .audit-launcher-count, .audit-findings").first()).toBeVisible();
    await expect(panel).toHaveCount(opens);
  });
}

test("the width scope follows its preview when it is resized another way", async ({ page }) => {
  await mockDesktop(page);
  await captureAuditEvents(page);
  await startProject(page);
  await page.evaluate(report => window.auditEvents!.report(report), report);
  const scope = page.getByRole("slider", { name: "Resize a live preview to a measured width" });
  await scope.press("End");
  await expect(scope).toHaveAttribute("aria-valuetext", /^1920 px, Desktop preview/);
  await scope.press("Home");
  await scope.press("ArrowRight");
  await page.getByRole("button", { name: "Hide audit panel" }).click();
  await page.getByRole("button", { name: "Fit everything in view" }).click();
  await page.getByRole("button", { name: "Mobile actions", exact: true }).click();
  await page.getByLabel("Width", { exact: true }).fill("600");
  await page.getByRole("button", { name: "Apply viewport" }).click();
  await expect(scope).toHaveAttribute("aria-valuetext", /^600 px, Mobile preview/);
});

test("Escape cancels the element picker first, then closes the finding", async ({ page }) => {
  await page.setViewportSize({ width: 1920, height: 1200 });
  await mockDesktop(page);
  await captureAuditEvents(page);
  await page.evaluate(() => { window.mauxi!.bridgeReady = async () => {}; });
  await startProject(page);
  await page.evaluate(report => window.auditEvents!.report(report), report);
  await page.locator('iframe[data-testid="mobile-preview"]').contentFrame().locator("body").evaluate((body, protocol) => {
    const url = new URL(location.href);
    const { mauxiSession: session, mauxiParent: parent } = Object.fromEntries(url.searchParams);
    window.parent.postMessage({ protocol, kind: "ready", session, generation: "test", url: url.href, viewport: { width: 390, height: 844 }, reactGrab: false }, parent);
  }, BRIDGE_PROTOCOL);
  const card = page.getByRole("complementary", { name: "Responsive audit" }).getByRole("button", { name: /Small target/ }).first();
  await card.click();
  await expect(card).toHaveAttribute("aria-expanded", "true");
  const select = page.getByRole("button", { name: "Select in Mobile", exact: true });
  await select.press("Enter");
  await expect(select).toHaveAttribute("aria-pressed", "true");
  await page.keyboard.press("Escape");
  await expect(select).toHaveAttribute("aria-pressed", "false");
  await expect(card).toHaveAttribute("aria-expanded", "true");
  await page.keyboard.press("Escape");
  await expect(card).toHaveAttribute("aria-expanded", "false");
});

test("ignored findings are saved with the project and hidden when it is reopened", async ({ page }) => {
  await mockDesktop(page);
  await captureAuditEvents(page);
  await page.evaluate(canvas => {
    const confirm = window.mauxi!.confirmProject;
    window.mauxi!.confirmProject = async request => ({ ...await confirm(request), canvas });
    window.mauxi!.saveCanvas = async ({ canvas }) => { window.savedCanvas = canvas; };
  }, { ...defaultCanvas(), ignoredFindings: [finding.id] });
  await startProject(page);
  await page.evaluate(report => window.auditEvents!.report(report), report);
  const ignored = page.getByRole("region", { name: "Ignored", exact: true });
  await ignored.getByRole("button", { name: /Small target/ }).click();
  await ignored.getByRole("button", { name: "Restore" }).click();
  await expect(ignored).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => window.savedCanvas?.ignoredFindings)).toEqual([]);
  await page.getByRole("button", { name: "Ignore", exact: true }).click();
  await expect.poll(() => page.evaluate(() => window.savedCanvas?.ignoredFindings)).toEqual([finding.id]);
});
