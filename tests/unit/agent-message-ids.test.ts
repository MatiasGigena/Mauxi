import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { PiAgentHost } from "../../src/infrastructure/agent/pi-agent-host";

it("gives a prompt delivered after compaction an id no earlier message had", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "mauxi-message-ids-"));
  const host = new PiAgentHost("workspace-1", process.cwd(), path.join(root, "profile"), path.join(root, "captures"));

  try {
    await host.initialize();
    const session = host["runtime"]!.session;
    const history = session.sessionManager;
    const usage = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, totalTokens: 0, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0, total: 0 } };
    const ask = (text: string) => history.appendMessage({ role: "user", content: [{ type: "text", text }], timestamp: 1 });
    const reply = (text: string) => history.appendMessage({ role: "assistant", content: [{ type: "text", text }], api: "openai-completions", provider: "fake", model: "fake", usage, stopReason: "stop", timestamp: 1 });

    const users = async () => {
      session["_refreshFinalizedContext"]();

      return (await host.snapshot()).messages.filter((message) => message.role === "user");
    };

    ask("one"); reply("1"); const kept = ask("two"); reply("2"); ask("three"); reply("3"); reply("4");
    const before = await users();
    history.appendCompaction("summary", kept, 1);
    ask("four");
    const after = await users();
    expect(after.map(({ id, text }) => ({ id, text })).slice(0, 2)).toEqual(before.slice(1).map(({ id, text }) => ({ id, text })));
    expect(new Set([...before, ...after].map((message) => message.id)).size).toBe(4);
  } finally {
    await host.dispose();
    await rm(root, { recursive: true, force: true });
  }
});
