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

/** The fields of /proc/<pid>/stat from the process state on. */
function stat(pid: number): string[] {
  const text = readFileSync(`/proc/${pid}/stat`, "utf8");

  return text.slice(text.lastIndexOf(")") + 2).split(" ");
}

/** A zombie counts as stopped: it may wait for its parent to reap it. */
function alive(pid: number): boolean {
  try { return stat(pid)[0] !== "Z"; } catch { return false; }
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
  const leader = spawn("bash", ["-c", "sleep 30 & a=$!; sleep 30 & echo $a $!; wait"], { detached: true, stdio: ["ignore", "pipe", "ignore"] });
  const children = await new Promise<string>((resolve) => leader.stdout.once("data", (data) => resolve(String(data).trim())));

  await stopSessionProcess(session(leader.pid!, stat(leader.pid!)[19]));
  await new Promise((resolve) => setTimeout(resolve, 100));

  try {
    const left = [leader.pid!, ...children.split(" ").map(Number)].filter(alive).length;

    return left > 0 ? `${left}-members-still-alive` : "ok";
  } finally {
    try { process.kill(-leader.pid!, "SIGKILL"); } catch {}
  }
});

process.stdout.write(`${JSON.stringify(results)}\n`);
