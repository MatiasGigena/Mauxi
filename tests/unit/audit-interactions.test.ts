import { expect, it } from "vitest";
import { AUDIT_PROFILES, type AuditElement } from "../../src/application/audit-contract";
import type { InteractionResult, InteractionRun } from "../../src/application/audit-interactions";
import { buildReport } from "../../src/application/audit-report";
import { runInteractionPass } from "../../src/infrastructure/audit/interaction-pass";

const profile = AUDIT_PROFILES[0];
const element: AuditElement = { selector: "#save", tag: "button", label: "Save", testId: null, source: null, rect: { x: 0, y: 0, width: 80, height: 30 } };
const unmarked: InteractionResult = { done: false, count: 1, issues: [{ kind: "focus-not-visible", variant: "none", element, view: element.rect, detail: "No focus indicator." }] };

/** A page with one focus stop and one disclosure trigger the pass deliberately leaves alone. */
function pass(stop: InteractionResult | Error) {
  const stops = [stop, { done: true, reason: "focus left the page content" }];

  return runInteractionPass({
    step: async ({ action }): Promise<InteractionResult> => {
      if (action === "focus-start") return { count: 1 };

      if (action === "disclosure-list") return { count: 0, skipped: ['button "Share" (#share): its click handler navigates'] };

      if (action !== "focus-measure") return { count: 0 };
      const result = stops.shift()!;

      if (result instanceof Error) throw result;

      return result;
    },
    press: async () => {}, click: async () => {}, hover: async () => {}, settle: async () => {}, resize: async () => {}, capture: async () => "", blockedNavigations: () => 0,
  }, [profile], new AbortController().signal, () => {});
}

const report = (interactions: InteractionRun, previous: ReturnType<typeof buildReport> | null = null) => buildReport({ url: "http://127.0.0.1/", route: "/", startedAt: "", durationMs: 0, samples: [], snapshots: [], interactions, previous });

it("resolves a fixed interaction finding on a page with a deliberately skipped trigger", async () => {
  const before = report(await pass(unmarked));
  expect(before.findings.map((finding) => finding.kind)).toEqual(["focus-not-visible"]);
  const after = report(await pass({ done: false, count: 1 }), before);
  expect(after.interactions?.notes).toEqual([expect.stringContaining("Not activated")]);
  expect(after.resolved).toHaveLength(1);
  expect(after.unverified).toEqual([]);
});

it("keeps an interaction finding unverified when the pass stopped early", async () => {
  const after = report(await pass(new Error("the page reloaded")), report(await pass(unmarked)));
  expect(after.resolved).toEqual([]);
  expect(after.unverified).toHaveLength(1);
});
