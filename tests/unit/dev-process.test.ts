import os from "node:os";
import { expect, it, vi } from "vitest";
import { OwnedDevProcess } from "../../src/infrastructure/project/dev-process";
import { nodeLaunchPlan } from "../support/node-launch-plan";

async function logged(script: string, last: string): Promise<string[]> {
  const lines: string[] = [];
  const owner = new OwnedDevProcess(line => lines.push(line), () => undefined);

  try {
    owner.start(nodeLaunchPlan(os.tmpdir(), ["-e", script]));
    await vi.waitFor(() => expect(lines).toContain(last), { timeout: 5_000 });

    return lines;
  } finally { await owner.stop(100); }
}

it("keeps stdout and stderr lines apart and decodes characters split across chunks", async () => {
  expect(await logged(`
    process.stdout.write("building ");
    setTimeout(() => process.stderr.write("error x\\n"), 100);
    setTimeout(() => process.stdout.write(Buffer.from([0xe2, 0x86])), 200);
    setTimeout(() => process.stdout.write(Buffer.from([0x92])), 300);
  `, "building \u2192")).toEqual(["error x", "building \u2192"]);
});

it("keeps an unfinished last line written after the launcher exits", async () => {
  const child = 'setTimeout(() => process.stdout.write("late"), 300)';
  expect(await logged(`require("node:child_process").spawn(process.execPath, ["-e", ${JSON.stringify(child)}], { stdio: "inherit" }).unref();`, "late")).toEqual(["late"]);
});
