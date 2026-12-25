import { EventEmitter } from "node:events";
import type { BrowserWindow } from "electron";
import { expect, it, vi } from "vitest";
import { ElectronVisibleBrowser } from "../../src/infrastructure/electron/visible-browser";

const ORIGIN = "http://localhost:3000";

interface FakeDebugger extends EventEmitter { isAttached: () => boolean; sendCommand: (method: string) => Promise<object> }

interface FakeWindow extends EventEmitter { isDestroyed: () => boolean; isVisible: () => boolean; isMinimized: () => boolean; webContents: { debugger: FakeDebugger } }

// SAFETY: targets() and the console operation read only the members present on FakeWindow.
const browserWindow = (window: FakeWindow) => window as BrowserWindow;

/** One desktop preview, answered the way CDP does: a frame's URL and its fragment arrive separately. */
function setup(frame: { url: string; urlFragment?: string } = { url: `${ORIGIN}/app` }) {
  const responses = new Map<string, object>([
    ["Page.getFrameTree", { frameTree: { frame: { id: "shell", url: "http://127.0.0.1:1/", loaderId: "shell" }, childFrames: [{ frame: { ...frame, id: "frame", loaderId: "loader" } }] } }],
    ["Target.getTargets", { targetInfos: [] }],
    ["DOM.getFrameOwner", { backendNodeId: 1 }],
    ["DOM.describeNode", { node: { nodeName: "IFRAME", attributes: ["data-testid", "desktop-preview"] } }],
  ]);

  const debug = Object.assign(new EventEmitter(), { isAttached: () => true, sendCommand: vi.fn(async (method: string) => responses.get(method) ?? {}) });
  const window = Object.assign(new EventEmitter(), { isDestroyed: () => false, isVisible: () => true, isMinimized: () => false, webContents: { debugger: debug } });
  const invalidate = vi.fn();

  return { browser: new ElectronVisibleBrowser(browserWindow(window), "workspace", ORIGIN, "/project", invalidate), debug, invalidate };
}

it("identifies a hash-routed preview by its full URL and blocks callback routes in the hash", async () => {
  expect(await setup({ url: `${ORIGIN}/app`, urlFragment: "#/about" }).browser.targets()).toMatchObject([{ previewId: "desktop", url: `${ORIGIN}/app#/about` }]);
  const blocked = setup({ url: `${ORIGIN}/app`, urlFragment: "#/login" });
  expect(await blocked.browser.targets()).toEqual([]);
  expect(blocked.invalidate).toHaveBeenCalledWith(expect.stringContaining("callback route"));
});

it("reports logged errors by message and other objects only by type", async () => {
  const { browser, debug } = setup();
  const [target] = await browser.targets();
  debug.emit("message", {}, "Runtime.executionContextCreated", { context: { id: 7, auxData: { frameId: "frame" } } });
  debug.emit("message", {}, "Runtime.consoleAPICalled", { type: "error", executionContextId: 7, args: [
    { type: "string", value: "Request failed" },
    { type: "object", subtype: "error", description: "Error: Failed to load cart" },
    { type: "object", description: "Cart" },
  ] });
  const result = await browser.execute({ ...target, generation: 1, operation: "console" }, new AbortController().signal);
  expect(JSON.parse(result.text).entries).toEqual(["error: Request failed Error: Failed to load cart [object]"]);
});

it("connects again after a failed initialization without listening twice", async () => {
  const { browser, debug } = setup();
  debug.sendCommand.mockRejectedValueOnce(new Error("Target busy"));
  await expect(browser.targets()).rejects.toThrow("Target busy");
  expect(await browser.targets()).toHaveLength(1);
  expect(debug.listenerCount("message")).toBe(1);
});
