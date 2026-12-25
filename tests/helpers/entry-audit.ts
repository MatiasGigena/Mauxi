import { _electron as electron, expect, type ElectronApplication, type Page, type TestInfo } from "@playwright/test";
import { writeFile } from "node:fs/promises";
import path from "node:path";
import type { AuditFinding, AuditReport } from "../../src/application/audit-contract";

/** The Vite audit lab's stylesheet, the overflow planted in both labs' CSS and its fix. */
export const LAB_CSS = path.resolve("fixtures/vite/src/audit-lab/audit-lab.css");
export const PLANTED = "width: 600px; /* planted: fixed width */";
export const FIXED = "max-width: 600px; flex-wrap: wrap;";

declare global { interface Window { lastAuditReport?: AuditReport | null } }

/** Polls until two readings in a row match, such as while the camera flies, and returns the last one. */
export async function stable<T>(read: () => Promise<T>, timeout = 10_000): Promise<T> {
  // The first poll runs at once, maybe before a flight's first frame: it only records, so two readings are always 150 ms apart.
  let last!: T;

  await expect.poll(async () => {
    const now = await read();
    const same = JSON.stringify(now) === JSON.stringify(last);
    last = now;

    return same;
  }, { intervals: [150], timeout }).toBe(true);

  return last;
}

/** The canvas audits its start page as soon as it opens and opens the panel itself; resolves once that run has finished. */
export async function entryAuditSettled(page: Page): Promise<void> {
  await expect(page.getByRole("complementary", { name: "Responsive audit" }).getByRole("button", { name: "Re-run", exact: true })).toBeVisible({ timeout: 150_000 });
}

/** The canvas opens on the live previews; once the entry audit is done, the offer under the top bar puts its snapshots on the canvas. */
export async function showSnapshots(page: Page, timeout = 15_000): Promise<void> {
  const offer = page.getByRole("status", { name: "Audit snapshots ready" });
  await offer.getByRole("button", { name: "Show snapshots" }).click({ timeout });
  await expect(offer).toHaveCount(0);
  // The tiles' entrance and the camera's pull-back are over: what a test measures next is the settled sheet.
  await expect(page.locator('[data-testid="canvas"][data-sheet-entering]')).toHaveCount(0, { timeout });
  await stable(() => page.locator('[aria-label="Camera zoom"]').inputValue(), timeout);
}

/** Opens Mauxi on a fixture route and waits for its entry audit; window.lastAuditReport then holds the newest report. */
export async function launchAudit(fixture: "vite" | "next" | "next-turbopack", route: string, testInfo: TestInfo, bridgeTimeout = 30_000): Promise<{ application: ElectronApplication; page: Page }> {
  const application = await electron.launch({ args: [path.resolve("dist-electron/main.js")], env: { ...process.env, MAUXI_PROOF: "1", XDG_CONFIG_HOME: testInfo.outputPath("profile"), MAUXI_RENDERER_URL: `http://127.0.0.1:44173/?fixture=${fixture}&path=${route}` } });

  try {
    const page = await application.firstWindow();
    await expect(page.locator(".bridge-ready")).toHaveCount(2, { timeout: bridgeTimeout });
    await page.evaluate(() => { window.mauxi!.onAuditReport((report) => { window.lastAuditReport = report; }); });
    await entryAuditSettled(page);

    return { application, page };
  } catch (error) { await application.close(); throw error; }
}

/** The newest report, once it is delivered: it arrives on its own channel, apart from the panel's Re-run button. */
export async function auditReport(page: Page): Promise<AuditReport> {
  await expect.poll(() => page.evaluate(() => !!window.lastAuditReport), { timeout: 150_000 }).toBe(true);

  return (await page.evaluate(() => window.lastAuditReport))!;
}

export async function rerunAudit(page: Page): Promise<AuditReport> {
  await page.evaluate(() => { window.lastAuditReport = null; });
  const panel = page.getByRole("complementary", { name: "Responsive audit" });
  await panel.getByRole("button", { name: "Re-run", exact: true }).click();
  await expect(panel.getByRole("status")).toBeVisible();

  return auditReport(page);
}

export const byTestId = (report: AuditReport, testId: string) => report.findings.filter((finding) => finding.element?.testId === testId);

/** The single finding on an element; fails when there are none or several. */
export function only(report: AuditReport, testId: string): AuditFinding {
  const matches = byTestId(report, testId);
  expect(matches, `findings for ${testId}`).toHaveLength(1);

  return matches[0];
}

/** Writes the report, with image sizes in place of the images, and each snapshot as a JPEG. */
export async function saveReport(report: AuditReport, name: string, testInfo: TestInfo): Promise<void> {
  await writeFile(testInfo.outputPath(`${name}.json`), JSON.stringify({ ...report, snapshots: report.snapshots.map(({ image, ...snapshot }) => ({ ...snapshot, imageBytes: image.length })) }, null, 2));

  for (const snapshot of report.snapshots) await writeFile(testInfo.outputPath(`${name}-${snapshot.profileId}.jpg`), Buffer.from(snapshot.image.split(",")[1], "base64"));
}
