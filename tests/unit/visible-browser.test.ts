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
