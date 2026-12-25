import { describe, expect, it } from "vitest";
import { Check } from "typebox/schema";
import { BRIDGE_PROTOCOL, captureSchema, isBridgeMessage, isShellMessage } from "../../src/application/preview-contract";
import { selectionCapture } from "../fixtures/selection";

const envelope = { protocol: BRIDGE_PROTOCOL, session: "session", generation: "document" };
const zoom = { ...envelope, kind: "canvas-zoom", deltaY: -30, deltaMode: 0, clientX: 200, clientY: 100 };

describe("canvas input bridge contract", () => {
  it("rejects unknown actions and invalid envelopes", () => {
    expect(isBridgeMessage({ ...envelope, kind: "canvas-shortcut", action: "click" })).toBe(false);
    expect(isBridgeMessage({ ...zoom, session: null })).toBe(false);
    expect(isBridgeMessage({ ...zoom, generation: {} })).toBe(false);
  });
  it.each([
    { deltaMode: "0" }, { deltaMode: 3 }, { deltaMode: Symbol("invalid") },
    { deltaY: NaN }, { deltaY: Infinity }, { deltaY: 100_001 },
    { clientX: -1 }, { clientX: 10_001 }, { clientY: undefined },
  ])("rejects malformed zoom data: %s", value => {
    expect(isBridgeMessage({ ...zoom, ...value })).toBe(false);
  });
  it("requires an explicit boolean for shell-controlled shortcuts", () => {
    expect(isShellMessage({ ...envelope, kind: "canvas-controls", enabled: true })).toBe(true);
    expect(isShellMessage({ ...envelope, kind: "canvas-controls", enabled: false })).toBe(true);
    expect(isShellMessage({ ...envelope, kind: "canvas-controls", enabled: "yes" })).toBe(false);
  });
  it("accepts a capture whose crop was clipped below one pixel and whose source path resolved to a long one", () => {
    const capture = selectionCapture();
    capture.screenshot.crop.height = 0.5;
    capture.source.filePath = `/${"a".repeat(4_000)}.tsx`;
    capture.fingerprint.sourceKey = `${capture.source.filePath}:1000000:1000000`;
    expect(Check(captureSchema, capture)).toBe(true);
  });
});
