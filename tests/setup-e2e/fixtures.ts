import type { Page } from "@playwright/test";
import type { AgentEvent, AgentSendRequest, AgentSnapshot } from "../../src/application/agent-contract";
import type { ActiveWorkspace, ConfirmProjectRequest, LaunchPlan, ProjectDiscovery, WorkspaceEvent } from "../../src/application/project-contract";

export interface SetupTest {
  next: ProjectDiscovery | null;
  confirms: ConfirmProjectRequest[];
  pending: boolean;
  release: null | (() => void);
  confirmPending: boolean;
  confirmRelease: null | (() => void);
  confirmError: boolean;
  agentListeners: Array<(event: AgentEvent) => void>;
  workspaceListeners: Array<(event: WorkspaceEvent) => void>;
}

export interface FakeAgent {
  agentSnapshot: AgentSnapshot;
  emit: () => void;
  sent: AgentSendRequest[];
  sendMode: "accept" | "reject" | "throw" | "delayed" | "queued";
  releaseSend?: () => void;
}

declare global {
  interface Window { setupTest?: SetupTest; fakeAgent?: FakeAgent }
}

export function discovery(): ProjectDiscovery {
  const vite: LaunchPlan = {
    id: "vite-dev", label: "rondo — dev", projectRoot: "/projects/rondo", appRoot: "/projects/rondo",
    framework: "vite", packageManager: "npm", scriptName: "dev", scriptCommand: "vite",
    configurationFingerprint: "vite-fingerprint", commandDisplay: "npm run dev", executable: "npm", args: ["run", "dev"],
    origin: "http://127.0.0.1:5173", port: 5173, dependenciesPresent: true, diagnostics: [],
    integration: { supported: true, summary: "Development-only bridge.", files: [
      { action: "modify", path: "vite.config.ts", diff: "--- vite.config.ts\n+++ vite.config.ts\n- old config\n+ new config\n  context" },
      { action: "create", path: ".mauxi/launcher.cjs", diff: "+ temporary launcher" },
      { action: "create", path: ".mauxi/runtime/", diff: "+ runtime" },
      { action: "create", path: ".mauxi/bridge.js", diff: "+ preview bridge" },
    ] },
  };

  return {
    discoveryId: "first-discovery", selectedRoot: "/projects/rondo", canonicalRoot: "/projects/rondo", packageJsonPath: "/projects/rondo/package.json",
    git: { repository: true, dirty: false }, rememberedPlanId: null, diagnostics: [], plans: [vite, {
      ...vite, id: "next-start", label: "storefront — start", appRoot: "/projects/rondo/storefront", framework: "next", packageManager: "pnpm",
      scriptName: "start", scriptCommand: "next dev", commandDisplay: "pnpm run start", origin: "http://127.0.0.1:3000", port: 3000,
      integration: { supported: true, summary: "Next.js client integration.", files: [{ action: "create", path: "instrumentation-client.ts", diff: "+ import './.mauxi/bridge'" }] },
    }],
  };
}

export async function selectScript(page: Page, command: string) {
  await page.getByRole("combobox", { name: /Application and script/ }).click();
  await page.getByRole("option").filter({ has: page.getByText(command, { exact: true }) }).click();
}

export function setupTest(page: Page) {
  return page.evaluateHandle(() => {
    if (!window.setupTest) throw new Error("mockDesktop did not install setupTest");

    return window.setupTest;
  });
}

export async function mockDesktop(page: Page) {
  await page.context().route("http://127.0.0.1:5173/**", route => route.fulfill({ contentType: "text/html", body: "<!doctype html><title>Test preview</title><body>Test preview</body>" }));
  await page.addInitScript((initial) => {
    const state: SetupTest = { next: initial, confirms: [], pending: false, release: null, confirmPending: false, confirmRelease: null, confirmError: false, agentListeners: [], workspaceListeners: [] };
    const unmocked = () => { throw new TypeError("This desktop API is not mocked"); };

    window.setupTest = state;
    window.mauxi = {
      getBootstrap: async () => ({ mode: "project", active: null, recoveryConflicts: [] }),
      onWorkspaceEvent: listener => { state.workspaceListeners.push(listener);

      return () => { state.workspaceListeners = state.workspaceListeners.filter(item => item !== listener); }; },
      onAgentEvent: listener => { state.agentListeners.push(listener);

      return () => { state.agentListeners = state.agentListeners.filter((item) => item !== listener); }; },
      agentBootstrap: () => new Promise(() => {}),
      onBrowserState: () => () => {},
      browserState: async () => ({ workspaceId: "test-workspace", owner: "human", generation: 0, revision: 0, releasing: false, activity: "", remaining: 0 }),
      browserHeartbeat: async () => {},
      browserOwner: async () => ({ workspaceId: "test-workspace", owner: "human", generation: 0, revision: 0, releasing: false, activity: "", remaining: 0 }),
      saveCanvas: async () => {},
      releaseCaptures: async () => {},
      onAuditProgress: () => () => {},
      onAuditState: () => () => {},
      onAuditReport: () => () => {},
      onAuditSite: () => () => {},
      auditCancel: async () => {},
      openProject: async () => {
        if (state.pending) await new Promise<void>(resolve => { state.release = resolve; });

        return state.next;
      },
      confirmProject: async request => {
        state.confirms.push(request);

        if (state.confirmPending) await new Promise<void>(resolve => { state.confirmRelease = resolve; });

        if (state.confirmError) throw new Error("Setup failed");

        return {
          workspaceId: "test-workspace", projectRoot: "/projects/rondo", appRoot: "/projects/rondo",
          framework: "vite", packageManager: "npm", commandDisplay: "npm run dev", origin: "http://127.0.0.1:5173", startPath: "/",
          ownership: "owned", status: "connecting-previews", statusDetail: "Waiting for previews…",
          logs: [], connectedPreviews: [], cleanupConflicts: [],
        } satisfies ActiveWorkspace;
      },
      browserTest: unmocked,
      inspectProjectPath: unmocked,
      closeProject: unmocked,
      bridgeReady: unmocked,
      resolveSource: unmocked,
      resolveFixtureSource: unmocked,
      capturePreview: unmocked,
      auditRun: unmocked,
      auditDiscover: unmocked,
      auditSite: unmocked,
      auditOpen: unmocked,
      agentLogin: unmocked,
      agentLogout: unmocked,
      agentRefreshCatalog: unmocked,
      agentSelectModel: unmocked,
      agentSetThinking: unmocked,
      agentSend: unmocked,
      agentStop: unmocked,
      agentDialogResponse: unmocked,
      openAuthUrl: unmocked,
      openAxeHelp: unmocked,
    };
  }, discovery());
  await page.goto("/");
  await page.getByRole("button", { name: "Open Project", exact: true }).click();
  await page.locator(".project-setup").waitFor();
}

/** Opens the workspace with one selected model and an agent whose snapshots and send results the test drives. */
export async function startFakeAgent(page: Page) {
  await mockDesktop(page);
  await page.getByRole("button", { name: "Start project", exact: true }).click();
  await page.locator(".chat-dock").waitFor();
  await page.evaluate(() => {
    const setup = window.setupTest!;

    const agent: FakeAgent = {
      agentSnapshot: {
        ready: true, workspaceId: "test-workspace", sessionId: "session", providers: [],
        models: [{ key: "fake/one", name: "Fake", provider: "fake", id: "one", available: true, supportsImages: true, thinkingLevels: ["off"] }],
        selectedModel: "fake/one", messages: [], thinkingLevel: "off", runState: "idle", status: "Ready",
      },
      emit: () => setup.agentListeners.forEach(listener => listener({ type: "snapshot", snapshot: { ...agent.agentSnapshot } })),
      sent: [],
      sendMode: "accept",
    };

    window.fakeAgent = agent;
    window.mauxi!.agentSend = async request => {
      agent.sent.push(request);

      if (agent.sendMode === "delayed") await new Promise<void>(resolve => { agent.releaseSend = resolve; });

      if (agent.sendMode === "reject") return { accepted: false };

      if (agent.sendMode === "throw") throw new Error("Send failed");

      if (agent.sendMode !== "queued") {
        agent.agentSnapshot.messages = [...agent.agentSnapshot.messages, { id: String(agent.sent.length), role: "user", text: request.text }];
      }

      agent.agentSnapshot.runState = "working";
      agent.emit();

      return { accepted: true };
    };

    agent.emit();
  });
}

/** Waits for every finite animation under `selector` to finish. */
export async function settled(page: Page, selector: string) {
  await page.locator(selector).evaluate(async node => {
    await Promise.all(node.getAnimations({ subtree: true }).filter(animation => animation.effect?.getTiming().iterations !== Infinity).map(animation => animation.finished.catch(() => {})));
  });
}
