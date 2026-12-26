import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { BRIDGE_PROTOCOL, type BridgeToShellMessage } from "../../src/application/preview-contract";

declare global { interface Window { bridgeMessages?: BridgeToShellMessage[] } }

const ORIGIN = "http://127.0.0.1:5173";

const latest = <Kind extends BridgeToShellMessage["kind"]>(page: Page, kind: Kind) => page.evaluate(
  kind => window.bridgeMessages!.filter((message): message is Extract<BridgeToShellMessage, { kind: Kind }> => message.kind === kind).at(-1), kind);

/** Loads a page body with the built bridge in a frame, under a parent that only records what the bridge sends. */
async function openBridge(page: Page, body: string) {
  const bridge = await readFile("dist-electron/bridge-entry.js", "utf8");
  const frameUrl = `/page?mauxiSession=session&mauxiPreview=desktop&mauxiParent=${encodeURIComponent(ORIGIN)}`;

  await page.route(`${ORIGIN}/**`, route => {
    const { pathname } = new URL(route.request().url());

    if (pathname === "/bridge.js") return route.fulfill({ contentType: "text/javascript", body: bridge });

    const content = pathname === "/shell"
      ? `<script>window.bridgeMessages=[];addEventListener("message",event=>window.bridgeMessages.push(event.data))</script><iframe id="preview" style="border:0;width:800px;height:600px" src="${frameUrl}"></iframe>`
      : pathname === "/inner" ? `<section style="padding:10px"><button style="width:200px;height:100px">Inner</button></section>`
        : `${body}<script type="module" src="/bridge.js"></script>`;

    return route.fulfill({ contentType: "text/html", body: `<!doctype html><body style="margin:0">${content}</body>` });
  });
  await page.goto(`${ORIGIN}/shell`);
  await expect.poll(() => latest(page, "ready")).toBeTruthy();

  return page.frameLocator("#preview");
}

async function startPicker(page: Page) {
  const { generation, session } = (await latest(page, "ready"))!;
  await page.evaluate(message => document.querySelector("iframe")!.contentWindow!.postMessage(message, "*"),
    { protocol: BRIDGE_PROTOCOL, session, generation, kind: "selection-mode", enabled: true });
  await expect.poll(() => page.frameLocator("#preview").locator("html").evaluate(node => getComputedStyle(node).cursor)).toBe("crosshair");
}

test("an element picked inside a rich-text editor carries none of its text", async ({ page }) => {
  const frame = await openBridge(page, `<div contenteditable><p id="draft" style="margin:0;height:40px">private draft</p></div>`);
  await startPicker(page);
  await frame.locator("#draft").click();
  await expect.poll(() => latest(page, "selection")).toBeTruthy();
  const selection = (await latest(page, "selection"))!;
  expect(selection.capture.element.tag).toBe("p");
  expect(JSON.stringify(selection)).not.toContain("private draft");
});

test("cycling overlaps over a same-origin iframe never leaves the picked document", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  const frame = await openBridge(page, `<main style="padding:20px"><iframe src="/inner" style="display:block;border:0;width:400px;height:200px"></iframe></main>`);
  await startPicker(page);
  await frame.locator("body").evaluate(() => window.focus());
  await page.mouse.move(60, 60); await page.mouse.move(100, 80);
  await expect(frame.locator("[data-mauxi-picker-label] strong")).toHaveText("iframe");

  for (const tag of ["main", "iframe"]) {
    await page.keyboard.press("]");
    await expect(frame.locator("[data-mauxi-picker-label] strong")).toHaveText(tag);
  }

  await page.keyboard.press("Enter");
  await expect.poll(async () => (await latest(page, "selection"))?.capture.element.tag).toBe("iframe");
  expect(errors).toEqual([]);
});

test("a form the page handles itself does not mark the next click's navigation as form-originated", async ({ page }) => {
  const frame = await openBridge(page, `<form id="search"><button>Search</button></form><form id="results"><button>Results</button></form><button id="about">About</button>
    <script>
      search.addEventListener("submit", event => event.preventDefault());
      results.addEventListener("submit", event => { event.preventDefault(); setTimeout(() => history.pushState(null, "", "/results"), 50); });
      about.addEventListener("click", () => history.pushState(null, "", "/about"));
    </script>`);

  await frame.getByRole("button", { name: "Results" }).click();
  await expect.poll(() => latest(page, "route")).toMatchObject({ url: `${ORIGIN}/results`, safe: false });
  await frame.getByRole("button", { name: "Search" }).click();
  await frame.getByRole("button", { name: "About" }).click();
  await expect.poll(() => latest(page, "route")).toMatchObject({ url: `${ORIGIN}/about`, safe: true });
});
