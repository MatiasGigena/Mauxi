// Hidden probe for task T2. Run from a candidate checkout with
//   bash -c 'ulimit -n 64 && npx tsx <this file> <case>'
// while ~250 extra processes are alive. It only uses the public
// stopSessionProcess API, so any correct fix passes.

import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const cleanupModule = path.resolve("src/infrastructure/instrumentation/session-cleanup.ts");
const { stopSessionProcess } = await import(cleanupModule);

function session(pid: number, start: string) {
  const dir = mkdtempSync(path.join(tmpdir(), "mauxi-probe-"));

  writeFileSync(path.join(dir, "owner"), "token");
  writeFileSync(path.join(dir, "process.json"), JSON.stringify({ pid, start }));

  return { version: 1, runtime: { path: dir, token: "token", created: true } };
}

function startTime(pid: number): string {
  const stat = readFileSync(`/proc/${pid}/stat`, "utf8");

  return stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19];
}

function alive(pid: number): boolean {
  try { process.kill(pid, 0); return true; } catch { return false; }
}

const results: Record<string, string> = {};

const only = process.argv[2];

async function probe(name: string, run: () => Promise<string>) {
  if (only !== undefined && only !== name) return;

  try { results[name] = await run(); } catch (error) { results[name] = `threw: ${(error as Error).message.slice(0, 160)}`; }
}

// 1. Leader already gone, nothing left in its group: must resolve without EMFILE.
await probe("dead_group_resolves", async () => {
  await stopSessionProcess(session(4_000_000 - 7, "1"));

  return "ok";
});

// 2. Leader gone but a descendant still runs in its group: must refuse (found the live member).
await probe("orphan_descendant_detected", async () => {
  const leader = spawn("bash", ["-c", "sleep 30 & echo $!; exit 0"], { detached: true, stdio: ["ignore", "pipe", "ignore"] });
  const childPid = Number(await new Promise<string>((resolve) => leader.stdout.once("data", (data) => resolve(String(data).trim()))));

  await new Promise((resolve) => leader.once("exit", resolve));
  await new Promise((resolve) => setTimeout(resolve, 100));

  try {
    await stopSessionProcess(session(leader.pid!, "1"));

    return "resolved-without-detecting";
  } catch (error) {
    return /descendants remain/.test((error as Error).message) ? "ok" : `wrong-error: ${(error as Error).message.slice(0, 120)}`;
  } finally {
    try { process.kill(-leader.pid!, "SIGKILL"); } catch {}
    try { process.kill(childPid, "SIGKILL"); } catch {}
  }
});

// 3. Live group: must stop every member and resolve.
await probe("live_group_stopped", async () => {
  const leader = spawn("bash", ["-c", "sleep 30 & sleep 30 & wait"], { detached: true, stdio: "ignore" });

  await new Promise((resolve) => setTimeout(resolve, 150));
  await stopSessionProcess(session(leader.pid!, startTime(leader.pid!)));
  await new Promise((resolve) => setTimeout(resolve, 100));

  return alive(leader.pid!) ? "leader-still-alive" : "ok";
});

process.stdout.write(`${JSON.stringify(results)}\n`);
