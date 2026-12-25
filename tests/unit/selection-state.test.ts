import { describe, expect, it } from "vitest";
import { BRIDGE_PROTOCOL, isBridgeMessage, isShellMessage } from "../../src/application/preview-contract";
import { selectionCropToShell } from "../../src/application/selection-geometry";
import { selectionCapture } from "../fixtures/selection";

describe("selection crop geometry", () => {
  it.each([.25, .5, 1, 2])("maps preview pixels through %s camera zoom", (zoom) => {
    const frame = { left: 100, top: 80, right: 100 + 1440 * zoom, bottom: 80 + 900 * zoom };

    const result = selectionCropToShell({ x: 200, y: 100, width: 300, height: 180 }, { width: 1440, height: 900 }, frame,
      { left: 0, top: 0, right: 2000, bottom: 1200 }, { left: 0, top: 0, right: 2000, bottom: 1200 });

    expect(result?.shell).toEqual({ x: 100 + 200 * zoom, y: 80 + 100 * zoom, width: 300 * zoom, height: 180 * zoom });
    expect(result?.preview).toEqual({ x: 200, y: 100, width: 300, height: 180 });
  });

  it("clips to visible canvas while preserving the actual frame-local crop", () => {
    const result = selectionCropToShell({ x: 0, y: 0, width: 300, height: 200 }, { width: 1000, height: 800 },
      { left: -100, top: 20, right: 900, bottom: 820 }, { left: 0, top: 50, right: 800, bottom: 700 }, { left: 0, top: 0, right: 1200, bottom: 900 });

    expect(result).toEqual({ shell: { x: 0, y: 50, width: 200, height: 170 }, preview: { x: 100, y: 30, width: 200, height: 170 } });
  });
});

describe("selection freshness", () => {
  it("accepts bounded marker IDs, never selectors or malformed marker payloads", () => {
    const message = { protocol: BRIDGE_PROTOCOL, kind: "selection-markers", session: "session", generation: "generation-1" };
    expect(isShellMessage({ ...message, selectionIds: [] })).toBe(true);
    expect(isShellMessage({ ...message, selectionIds: ["one", "two"] })).toBe(true);

    for (const selectionIds of [null, "one", [1], [""], ["one", "one"], ["x".repeat(129)], Array.from({ length: 9 }, (_, i) => String(i))]) {
      expect(isShellMessage({ ...message, selectionIds })).toBe(false);
    }
  });

  it("rejects malformed bridge payloads before presentation or IPC use", () => {
    const { previewId: _previewId, workspaceId: _workspaceId, ...bridgeCapture } = selectionCapture();
    expect(isBridgeMessage({
      protocol: BRIDGE_PROTOCOL,
      kind: "selection",
      session: "session",
      generation: "generation-1",
      capture: bridgeCapture,
    })).toBe(true);
    expect(isBridgeMessage({ protocol: BRIDGE_PROTOCOL, kind: "selection", session: "session", generation: "generation-1", capture: {} })).toBe(false);
    expect(isBridgeMessage({ protocol: BRIDGE_PROTOCOL, kind: "selection", session: "session", generation: "generation-1", capture: { ...bridgeCapture, screenshot: { ...bridgeCapture.screenshot, crop: { ...bridgeCapture.screenshot.crop, width: 1e9 } } } })).toBe(false);
    expect(isBridgeMessage({ protocol: BRIDGE_PROTOCOL, kind: "ready", session: "session", generation: "generation-1", url: "file:///forged", viewport: {}, reactGrab: true })).toBe(false);
  });
});
