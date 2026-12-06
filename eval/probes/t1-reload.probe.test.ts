// Hidden probe for task T1, copied into a candidate checkout as
// tests/unit/zz-t1-probe.test.ts and run with vitest. Uses only the API the task names.
import { describe, expect, it } from "vitest";
import selection from "../../src/application/generated/selection.mjs";
import * as state from "../../src/application/selection-state";
import type { SelectionCapture } from "../../src/application/preview-contract";
import type { StoredSelection } from "../../src/application/selection-state";

const reason = "The preview reloaded; pick this target again.";

function stored(id: string, previewId: "desktop" | "mobile", status: "current" | "stale", repick = false): StoredSelection {
  const capture = { selectionId: id, previewId, documentGeneration: "g1" } as unknown as SelectionCapture;

  return status === "stale"
    ? { capture, status, requiresRepick: true, staleReason: "earlier reason" }
    : { capture, status, ...(repick ? { requiresRepick: true } : {}) };
}

const markAfterReload = (state as Record<string, unknown>).markSelectionsAfterReload as
  ((selections: StoredSelection[], previewId: string) => StoredSelection[]) | undefined;

describe("T1 probe: stale_after_reload", () => {
  it("is exported by the generated module", () => {
    expect(typeof (selection as Record<string, unknown>)["Selection.stale_after_reload"]).toBe("function");
  });

  it("markSelectionsAfterReload is exported", () => {
    expect(typeof markAfterReload).toBe("function");
  });

  it("stales exactly the current selections on the reloaded preview", () => {
    const input = [
      stored("a", "desktop", "current"),
      stored("b", "mobile", "current"),
      stored("c", "desktop", "stale"),
      stored("d", "desktop", "current", true),
      stored("e", "mobile", "stale"),
    ];
    const out = markAfterReload!(input, "desktop");

    expect(out.map((item) => item.status)).toEqual(["stale", "current", "stale", "stale", "stale"]);
    expect(out[0]).toMatchObject({ status: "stale", requiresRepick: true, staleReason: reason });
    expect(out[3]).toMatchObject({ status: "stale", requiresRepick: true, staleReason: reason });
    expect(out[1]).toBe(input[1]);
    expect(out[2]).toBe(input[2]);
    expect(out[2].staleReason).toBe("earlier reason");
    expect(out[4]).toBe(input[4]);
  });

  it("does not mutate its input and handles an empty list", () => {
    const input = [stored("a", "mobile", "current")];
    const copy = structuredClone(input);

    markAfterReload!(input, "mobile");
    expect(input).toEqual(copy);
    expect(markAfterReload!([], "desktop")).toEqual([]);
  });

  it("agrees with a reference on 2000 random selections", () => {
    let seed = 7;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31;
    const input = Array.from({ length: 2000 }, (_, index) =>
      stored(String(index), random() < .5 ? "desktop" : "mobile", random() < .7 ? "current" : "stale", random() < .2));
    const out = markAfterReload!(input, "mobile");
    const expected = input.map((item) => item.status === "current" && item.capture.previewId === "mobile" ? "stale" : item.status);

    expect(out.map((item) => item.status)).toEqual(expected);
  });
});
