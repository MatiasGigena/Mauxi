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
