import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import type { AuditFinding, AuditReport, AuditSnapshot } from "../../src/application/audit-contract";
import { defaultCanvas } from "../../src/application/canvas-state";
import { AuditBoards, auditMatrix } from "../../src/presentation/AuditBoards";

const snapshot = (profileId: string): AuditSnapshot => ({ profileId, label: profileId, width: 320, height: 568, image: "data:image/jpeg;base64,", imageHeight: 568 });

it("counts a finding on every tile it was seen at, wherever its marker is", () => {
  const finding: AuditFinding = {
    id: "focus", kind: "focus-not-visible", title: "Focus is not visible", detail: "", fixHint: "", criterion: null, severity: "serious", classification: "bug", element: null,
    ranges: [[320, 320]], worst: { width: 320, height: 568 }, profiles: ["phone-sm"], markers: [{ profileId: "focus-phone-sm", rect: { x: 0, y: 0, width: 20, height: 20 } }],
  };

  const report: AuditReport = {
    url: "http://127.0.0.1:5173/", route: "/", startedAt: "2026-01-01T00:00:00.000Z", durationMs: 1, widthsScanned: 1, profiles: [], scrollers: [], resolved: [],
    snapshots: ["phone-sm", "focus-phone-sm", "tablet"].map(snapshot), findings: [finding],
    summary: { bug: 1, review: 0, intentional: 0, serious: 1, moderate: 0, minor: 0 },
  };

  const canvas = defaultCanvas();

  const html = renderToStaticMarkup(<AuditBoards matrix={auditMatrix(report, null, Object.values(canvas.boards))} report={report} forming={false} camera={canvas.camera} selected={null} spotlight={null} ignored={new Set()}
    expanded={new Set()} peek={null} panelOpen={false} onSelect={vi.fn()} onExpand={vi.fn()} onPeek={vi.fn()} onShow={vi.fn()} onExpandStage={vi.fn()} onUnstage={vi.fn()} />);

  expect([...html.matchAll(/aria-label="(\S+) snapshot, (\d+)/g)].map(([, name, count]) => [name, Number(count)])).toEqual([["phone-sm", 1], ["focus-phone-sm", 1], ["tablet", 0]]);
});
