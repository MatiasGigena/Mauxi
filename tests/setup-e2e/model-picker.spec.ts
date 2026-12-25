import { expect, test, type Page } from "@playwright/test";
import type { AgentModelView, AgentSnapshot } from "../../src/application/agent-contract";
import { mockDesktop } from "./fixtures";
import { writeFile } from "node:fs/promises";


function setupTest(page: Page) {
  return page.evaluateHandle(() => {
    if (!window.setupTest) throw new Error("mockDesktop did not install setupTest");

    return window.setupTest;
  });
}

for (const width of [1500]) {
  test(`onboarding-style model select searches, navigates and hides providers at ${width}px`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 950 });
    await mockDesktop(page);
    await page.getByRole("button", { name: "Start project", exact: true }).click();
    await (await setupTest(page)).evaluate(state => {
      const model = (provider: string, id: string, name: string, supportsImages = true, available = true): AgentModelView => ({ key: `${provider}/${id}`, provider, id, name, available, supportsImages, thinkingLevels: ["off", "low"] });

      const snapshot: AgentSnapshot = {
        ready: true, workspaceId: "test-workspace",
        providers: [{ id: "openai-codex", name: "OpenAI Codex", authenticated: true, authMethods: [] }, { id: "anthropic", name: "Anthropic", authenticated: true, authMethods: [] }, ...Array.from({ length: 14 }, (_, index) => ({ id: `other-${index}`, name: `Other provider ${index}`, authenticated: false, authMethods: [] }))],
        models: [model("openai-codex", "gpt-6-sol", "GPT-6 Sol"), model("openai-codex", "gpt-6-luna", "GPT-6 Luna"), model("openai-codex", "gpt-6-astra", "GPT-6 Astra"), model("openai-codex", "gpt-5.3-codex-spark", "GPT-5.3 Codex Spark", false), model("anthropic", "claude-opus-5-5", "Claude Opus 5.5"), model("unconfigured", "hidden", "Unavailable model", false, false)],
        selectedModel: "openai-codex/gpt-6-sol", messages: [], thinkingLevel: "off", runState: "idle", status: "Ready",
      };

      const emit = () => state.agentListeners.forEach(listener => listener({ type: "snapshot", snapshot }));
      window.mauxi!.agentSelectModel = async ({ modelKey }) => { snapshot.selectedModel = modelKey; emit(); };

      window.mauxi!.agentSetThinking = async ({ level }) => { snapshot.thinkingLevel = level; emit(); };

      emit();
    });
    await page.getByRole("button", { name: "Models & providers", exact: true }).click();
    const settings = page.getByRole("region", { name: "Models and providers", exact: true });
    const trigger = settings.getByRole("combobox", { name: /Model/ });
    const providers = settings.locator(".provider-list");
    const details = settings.locator(".model-details");
    await expect(settings.locator(".script-select-caption")).toHaveCount(0);
    const thinking = settings.getByRole("group", { name: "Thinking level" });

    for (const level of ["off", "low"]) {
      await expect(thinking.getByRole("button", { name: level, exact: true })).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    }

    await thinking.getByRole("button", { name: "low", exact: true }).click();
    await expect(thinking.getByRole("button", { name: "low", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(thinking.getByRole("button", { name: "low", exact: true })).toHaveCSS("box-shadow", "none");
    await page.screenshot({ path: testInfo.outputPath("model-settings.png") });
    const chat = page.locator(".chat-dock");
    const closedHeight = await chat.evaluate(node => node.getBoundingClientRect().height);
    await expect(trigger).toHaveText("GPT-6 Sol");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(providers).toBeVisible();
    const providerEntries = providers.getByRole("region", { name: "Provider list" });
    const providerRows = providerEntries.locator("article");
    const providerHeight = 216;
    expect(await providerEntries.evaluate(node => node.clientHeight)).toBeLessThanOrEqual(providerHeight);
    expect(await providerEntries.evaluate(node => node.scrollHeight)).toBeGreaterThan(providerHeight);
    const fourthBottom = await providerRows.nth(3).evaluate(node => node.getBoundingClientRect().bottom);
    const fifthTop = await providerRows.nth(4).evaluate(node => node.getBoundingClientRect().top);
    const visibleBottom = await providerEntries.evaluate(node => node.getBoundingClientRect().bottom);
    expect(fourthBottom).toBeLessThanOrEqual(visibleBottom + 1);
    expect(fifthTop).toBeGreaterThanOrEqual(visibleBottom - 1);
    await providerEntries.evaluate(node => { node.scrollTop = node.clientHeight; });
    expect(await providerEntries.evaluate(node => node.scrollTop)).toBeGreaterThan(0);
    await providerEntries.evaluate(node => { node.scrollTop = 0; });
    await trigger.hover();
    await expect(trigger).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await page.mouse.down();
    await expect(trigger).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
    await expect(trigger).toHaveCSS("box-shadow", "none");
    await page.mouse.up();
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await expect(details).toHaveAttribute("aria-hidden", "true");
    await expect(details).toHaveAttribute("inert", "");
    await expect(details).toHaveCSS("opacity", "0");
    await expect(details).toHaveCSS("transition-duration", "0.09s");
    await expect(details).toHaveCSS("transition-delay", "0s, 0s");
    await expect(details).toHaveCSS("position", "absolute");
    await expect(settings.getByRole("group", { name: "Thinking level" })).toHaveCount(0);
    const models = settings.getByRole("listbox", { name: "Model" });
    await expect(models.getByRole("option")).toHaveCount(5);
    await expect(models.getByText("No image support", { exact: true })).toHaveCount(1);
    await expect(models.getByText("OpenAI Codex", { exact: true })).toBeVisible();
    await expect(models.getByText("Anthropic", { exact: true })).toBeVisible();
    const selected = models.getByRole("option", { name: /GPT-6 Sol/ });
    await expect(selected).toHaveAttribute("aria-selected", "true");
    await expect(selected.locator(".lucide-check")).toHaveCount(1);
    expect(await models.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
    await page.waitForFunction(() => !document.querySelector(".chat-dock")!.getAnimations({ subtree: true }).some(animation => animation.effect?.getTiming().iterations !== Infinity && animation.playState === "running"));
    const openHeight = await chat.evaluate(node => node.getBoundingClientRect().height);
    expect(openHeight).toBeLessThan(closedHeight);
    const menuGap = await settings.evaluate(node => node.getBoundingClientRect().bottom - node.querySelector(".script-select-popup")!.getBoundingClientRect().bottom);
    expect(menuGap).toBeLessThanOrEqual(14);
    expect(await settings.evaluate(node => node.scrollHeight - node.clientHeight)).toBeLessThanOrEqual(1);
    await page.screenshot({ path: testInfo.outputPath("model-select.png") });

    await models.evaluate(node => { node.scrollTop = 45; });
    const firstOption = models.getByRole("option").first();
    const optionBounds = (await firstOption.boundingBox())!;
    const listBounds = (await models.boundingBox())!;
    const scrollBeforeHover = await models.evaluate(node => node.scrollTop);
    expect(scrollBeforeHover).toBeGreaterThan(0);
    await page.mouse.move(optionBounds.x + optionBounds.width / 2, Math.max(optionBounds.y + 2, listBounds.y + 2));
    await expect(firstOption).toHaveAttribute("data-active", "true");
    expect(await models.evaluate(node => node.scrollTop)).toBeCloseTo(scrollBeforeHover, 0);

    const search = page.getByRole("searchbox", { name: "Search models" });
    await search.fill("gpt-6");
    await expect(models.getByRole("option")).toHaveCount(3);
    await expect(models.getByText("Anthropic", { exact: true })).toHaveCount(0);
    await search.fill("Anthropic");
    await expect(models.getByRole("option")).toHaveCount(1);
    expect(await chat.evaluate(node => node.getBoundingClientRect().height)).toBeLessThan(openHeight - 100);
    await search.fill("no such model");
    await expect(models.getByRole("status")).toHaveText("No models match “no such model”.");
    await search.fill("spark");
    await expect(models.getByRole("option")).toContainText("No image support");
    await search.press("Escape");
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await expect(details).not.toHaveAttribute("aria-hidden", "true");
    await expect(details).toHaveCSS("opacity", "1");
    await expect(details).toHaveCSS("transition-duration", "0s");
    expect(await chat.evaluate(node => node.getBoundingClientRect().height)).toBeCloseTo(closedHeight, 1);

    await trigger.press("ArrowDown");
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    await search.fill("gpt-6");
    await trigger.focus();
    await trigger.press("ArrowDown");
    await expect(trigger).toHaveAttribute("aria-activedescendant", /option-1$/);
    await trigger.press("Enter");
    const picker = page.getByRole("button", { name: "Models & providers", exact: true });
    await expect(picker).toHaveAttribute("aria-expanded", "false");
    await expect(picker).toContainText("GPT-6 Luna");
    await expect(settings).toHaveCount(0);
    await expect(picker).toBeFocused();
    await expect(page.getByRole("textbox", { name: "Message", exact: true })).toBeVisible();
    await picker.click();
    await expect(trigger).toContainText("GPT-6 Luna");
    await expect(details).not.toHaveAttribute("inert", "");

    await trigger.click();
    await expect(details).toHaveCSS("opacity", "0");
    await trigger.click();
    await expect(details).toHaveCSS("transition-duration", "0.16s, 0.16s");
    await expect(details).toHaveCSS("opacity", "1");
    await page.emulateMedia({ reducedMotion: "reduce" });
    await trigger.click();
    await expect(details).toHaveCSS("transform", "none");
    await expect(settings.locator(".script-select-popup")).toHaveCSS("animation-name", "none");
    await trigger.click();
    await expect(details).toHaveCSS("opacity", "1");

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await trigger.click();
    await models.getByRole("option", { name: /Claude Opus/ }).click();
    await expect(picker).toHaveAttribute("aria-expanded", "false");
    await expect(picker).toContainText("Claude Opus 5.5");
    await expect(settings).toHaveCount(0);
    await expect(picker).toBeFocused();

    await picker.click();
    await page.evaluate(() => { window.mauxi!.agentSelectModel = async () => { throw new Error("Model selection failed"); }; });
    await trigger.click();
    await models.getByRole("option", { name: /GPT-6 Sol/ }).click();
    await expect(picker).toHaveAttribute("aria-expanded", "true");
    await expect(settings).toBeVisible();
    await expect(page.getByRole("alert")).toHaveText("Model selection failed");
    await expect(trigger).toContainText("Claude Opus 5.5");
  });
}

for (const { key, expected } of [{ key: "Home", expected: "Alpha" }, { key: "End", expected: "Zulu" }, { key: "z", expected: "Zulu" }]) {
  test(`closed model picker honors ${key} before Enter selects`, async ({ page }, testInfo) => {
    await mockDesktop(page);
    await page.getByRole("button", { name: "Start project", exact: true }).click();
    await (await setupTest(page)).evaluate(state => {
      const snapshot: AgentSnapshot = {
        ready: true, workspaceId: "test-workspace", providers: [{ id: "fake", name: "Fake", authenticated: true, authMethods: [] }],
        models: ["Alpha", "Middle", "Zulu"].map(name => ({ key: `fake/${name}`, provider: "fake", id: name, name, available: true, supportsImages: true, thinkingLevels: ["off"] })),
        selectedModel: "fake/Middle", messages: [], thinkingLevel: "off", runState: "idle", status: "Ready",
      };

      window.mauxi!.agentSelectModel = async ({ modelKey }) => {
        snapshot.selectedModel = modelKey;
        state.agentListeners.forEach(listener => listener({ type: "snapshot", snapshot }));
      };

      state.agentListeners.forEach(listener => listener({ type: "snapshot", snapshot }));
    });
    const picker = page.getByRole("button", { name: "Models & providers", exact: true });
    await picker.click();
    const trigger = page.getByRole("combobox", { name: "Model", exact: true });
    await expect(trigger).toHaveAttribute("aria-expanded", "false");
    await trigger.press(key);
    await expect(trigger).toHaveAttribute("aria-expanded", "true");
    const active = page.getByRole("option", { name: `${expected} (Fake)`, exact: true });
    await writeFile(testInfo.outputPath("keyboard-opening.json"), JSON.stringify({ key, expected, active: await page.locator('.model-option[data-active="true"] .model-name').innerText() }, null, 2));
    await page.screenshot({ path: testInfo.outputPath("keyboard-opening.png") });
    await expect(active).toHaveAttribute("data-active", "true");
    await trigger.press("Enter");
    await expect(picker).toContainText(expected);
    await expect(picker).toHaveAttribute("aria-expanded", "false");
  });
}

test("typing on the closed model picker skips the selected model", async ({ page }) => {
  await mockDesktop(page);
  await page.getByRole("button", { name: "Start project", exact: true }).click();
  await (await setupTest(page)).evaluate(state => {
    const snapshot: AgentSnapshot = {
      ready: true, workspaceId: "test-workspace", providers: [{ id: "fake", name: "Fake", authenticated: true, authMethods: [] }],
      models: ["GPT-4", "GPT-5"].map(name => ({ key: `fake/${name}`, provider: "fake", id: name, name, available: true, supportsImages: true, thinkingLevels: ["off"] })),
      selectedModel: "fake/GPT-5", messages: [], thinkingLevel: "off", runState: "idle", status: "Ready",
    };

    state.agentListeners.forEach(listener => listener({ type: "snapshot", snapshot }));
  });
  await page.getByRole("button", { name: "Models & providers", exact: true }).click();
  await page.getByRole("combobox", { name: "Model", exact: true }).press("g");
  await expect(page.getByRole("option", { name: "GPT-4 (Fake)", exact: true })).toHaveAttribute("data-active", "true");
});
