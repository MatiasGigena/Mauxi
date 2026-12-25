import { createServer, type Server, type ServerResponse } from "node:http";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { Type } from "typebox";
import { Value } from "typebox/value";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { AgentSendRequest, AgentSnapshot } from "../../src/application/agent-contract";
import { PiAgentHost } from "../../src/infrastructure/agent/pi-agent-host";
import { ARTIFACT_LIMITS } from "../../src/infrastructure/storage/artifact-budget";
import type { ChatDelta } from "../helpers/fake-provider";

type Reply = (response: ServerResponse, request: number, body: string) => void;

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

const chunk = (delta: ChatDelta & { reasoning_details?: Array<{ type: string; id: string; data: string }> }, finish: string | null = null) => `data: ${JSON.stringify({ id: "fake", object: "chat.completion.chunk", created: 1, model: "one", choices: [{ index: 0, delta, finish_reason: finish }] })}\n\n`;

const start = (response: ServerResponse) => response.writeHead(200, { "content-type": "text/event-stream" });

const answer: Reply = (response) => { start(response).end(`${chunk({ role: "assistant", content: "Answer" })}${chunk({}, "stop")}data: [DONE]\n\n`); };

/** Starts an answer that only ends when the request is aborted. */
const hang: Reply = (response) => { start(response).write(chunk({ role: "assistant", content: "Partial" })); };

async function setup(reply: Reply, streamIdleMs?: number) {
  const bodies: string[] = [];

  const server: Server = createServer((request, response) => {
    let body = ""; request.on("data", (data) => { body += String(data); });
    request.on("end", () => { bodies.push(body); reply(response, bodies.length, body); });
  });

  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  cleanups.push(() => new Promise<void>((resolve) => { server.close(() => resolve()); server.closeAllConnections(); }));
  const { port } = Value.Parse(Type.Object({ port: Type.Integer() }), server.address());
  const root = await mkdtemp(path.join(os.tmpdir(), "mauxi-agent-run-")); cleanups.push(() => rm(root, { recursive: true, force: true }));
  const profile = path.join(root, "profile"); await mkdir(profile);
  const project = path.join(root, "project"); await mkdir(project);
  const model = (id: string) => ({ id, name: id, reasoning: true, input: ["text"], contextWindow: 1_000_000, maxTokens: 1_000, cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 } });
  await writeFile(path.join(profile, "models.json"), JSON.stringify({ providers: { fake: { baseUrl: `http://127.0.0.1:${port}/v1`, apiKey: "test-only", api: "openai-completions", models: [model("one"), model("two")] } } }));
  const host = new PiAgentHost("workspace-1", project, profile, path.join(root, "captures"), undefined, undefined, undefined, streamIdleMs); cleanups.push(() => host.dispose());
  await host.initialize();
  let latest: AgentSnapshot = await host.snapshot();
  host.subscribe((event) => { if (event.type === "snapshot") latest = event.snapshot; });
  await host.selectModel({ workspaceId: "workspace-1", modelKey: "fake/one" });
  const send = (text: string, behavior: AgentSendRequest["behavior"] = "prompt") => host.send({ workspaceId: "workspace-1", text, behavior, selections: [] });

  const idle = async () => {
    await vi.waitUntil(() => latest.runState === "idle", { timeout: 10_000, interval: 10 });

    return latest;
  };

  return { host, profile, bodies, send, idle };
}

describe("agent run lifecycle", () => {
  it("drops messages queued before Stop instead of sending them with the next request", async () => {
    const { host, bodies, send, idle } = await setup((response, request, body) => (request === 1 ? hang : answer)(response, request, body));
    await send("slow request");
    await vi.waitUntil(() => bodies.length === 1);
    await send("cancelled steering", "steer");
    await send("cancelled follow-up", "followUp");
    await host.stop("workspace-1");
    await send("unrelated request");
    await idle();
    expect(bodies.slice(1).join("\n")).toContain("unrelated request");
    expect(bodies.slice(1).join("\n")).not.toMatch(/cancelled (steering|follow-up)/);
  });

  it("keeps counting turns when the SDK retries within one request", async () => {
    const { bodies, send, idle } = await setup((response, request, body) => {
      if (request === 10) response.writeHead(503, { "content-type": "application/json" }).end(JSON.stringify({ error: { message: "Service unavailable" } }));
      else if (request > 45) answer(response, request, body);
      else start(response).end(`${chunk({ role: "assistant", tool_calls: [{ index: 0, id: `call-${request}`, type: "function", function: { name: "workspace_list", arguments: "{}" } }] })}${chunk({}, "tool_calls")}data: [DONE]\n\n`);
    });

    await send("loop");
    expect((await idle()).status).toContain("40-turn limit");
    expect(bodies.length).toBeLessThanOrEqual(41);
  });

  it("returns to idle when conversation storage fails between runs", async () => {
    const { host, profile, send, idle } = await setup(answer);
    await send("first request");
    await idle();
    const filler = path.join(profile, "sessions", "filler"); await mkdir(filler);
    await Promise.all(Array.from({ length: ARTIFACT_LIMITS.sessions.files }, (_, index) => writeFile(path.join(filler, String(index)), "")));
    await expect(host.selectModel({ workspaceId: "workspace-1", modelKey: "fake/two" })).rejects.toThrow(/Storage capacity/);
    await vi.waitUntil(async () => (await host.snapshot()).status.startsWith("Conversation storage failed"));
    expect((await host.snapshot()).runState).toBe("idle");
  });

  it("reports a queued checkpoint that cannot be retired", async () => {
    const { host, bodies, send } = await setup(hang);
    await send("slow request");
    await vi.waitUntil(() => bodies.length === 1);
    await send("queued follow-up", "followUp");
    vi.spyOn(host["changes"]!, "abandonPrepared").mockRejectedValue(new Error("disk full"));
    await host.stop("workspace-1");
    await vi.waitFor(async () => expect((await host.snapshot()).error?.message).toBe("Checkpoint error: disk full"));
  });

  it("leaves credential resolution for conversation summaries to the model runtime", async () => {
    const { host } = await setup(answer);
    const session = host["runtime"]!.session;
    expect(await session["_getSummarizationRequestAuth"](session.model!)).not.toHaveProperty("apiKey");
  });

  it("does not time out a stream that delivers data the SDK turns into no events", async () => {
    const { send, idle } = await setup((response) => {
      start(response);
      let sent = 0;

      const timer = setInterval(() => {
        if (sent++ < 20) response.write(chunk({ reasoning_details: [{ type: "reasoning.encrypted", id: `r${sent}`, data: "abc" }] }));
        else { clearInterval(timer); response.end(`${chunk({ content: "Answer" })}${chunk({}, "stop")}data: [DONE]\n\n`); }
      }, 50);

      response.on("close", () => clearInterval(timer));
    }, 500);

    await send("think for a while");
    expect((await idle()).messages.at(-1)?.text).toBe("Answer");
  });
});
