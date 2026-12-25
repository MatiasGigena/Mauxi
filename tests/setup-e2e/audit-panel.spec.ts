import { expect, test, type Page } from "@playwright/test";
import { mockDesktop } from "./fixtures";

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
