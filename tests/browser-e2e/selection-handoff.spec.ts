import { expect, test } from "@playwright/test";
import { launch, text, toolCall } from "../helpers/fake-provider";
import { selectKnownTarget } from "../helpers/workspace-controls";

test("after handoff the agent receives selections, searches one file and lists targets without knowing the workspace ID", async ({}, testInfo) => {
  const { page, requests, close } = await launch(request => [
    toolCall("workspace_search", JSON.stringify({ path: "src/components/ProofCard.tsx", query: "Run action" })),
    toolCall("browser_targets", "{}"),
  ][request - 1] ?? text("Checked the selected target."), { manualAudit: true });

  try {
    await selectKnownTarget(page, "Desktop", 1);
    await page.getByRole("button", { name: "Select in Desktop", exact: true }).click();

    await page.getByRole("button", { name: "Give agent control", exact: true }).click();
    await expect(page.getByRole("button", { name: "Take back control", exact: true })).toBeVisible();
    await page.getByLabel("Message", { exact: true }).fill("Check this selected target in the previews");
    await page.getByRole("button", { name: "Send", exact: true }).click();

    await expect(page.getByRole("log", { name: "Agent response" })).toContainText("Checked the selected target.", { timeout: 30_000 });
    await expect(page.getByText(/selected element changed/)).toHaveCount(0);
    expect(requests).toHaveLength(3);
    expect(requests[0]).toContain("Selection 1 [desktop]");
    expect(requests[1]).not.toContain("ENOTDIR");
    expect(requests[1]).toMatch(/ProofCard\.tsx:\d+: [^"]*Run action/);
    expect(requests[2]).not.toContain("Stale agent workspace");
    expect(requests[2]).toContain('\\"owner\\":\\"agent\\"');
    expect(requests[2]).toContain('\\"previewId\\":\\"mobile\\"');
    await expect(page.getByRole("button", { name: "Give agent control", exact: true })).toBeVisible();
    await page.screenshot({ path: testInfo.outputPath("handoff-sent.png") });
  } finally { await close(); }
});
