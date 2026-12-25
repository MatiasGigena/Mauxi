import { contextBridge, ipcRenderer } from "electron";

function subscribe<T>(channel: string) {
  return (callback: (value: T) => void) => {
    const listener = (_event: Electron.IpcRendererEvent, value: T) => callback(value);
    ipcRenderer.on(channel, listener);

    return () => { ipcRenderer.removeListener(channel, listener); };
  };
}

const api: NonNullable<Window["mauxi"]> = {
  browserState() { return ipcRenderer.invoke("mauxi:browser-state"); },
  browserOwner(input) { return ipcRenderer.invoke("mauxi:browser-owner", input); },
  browserHeartbeat(workspaceId) { return ipcRenderer.invoke("mauxi:browser-heartbeat", workspaceId); },
  browserTest(input) { return ipcRenderer.invoke("mauxi:browser-test", input); },
  onBrowserState: subscribe("mauxi:browser-state"),
  getBootstrap() { return ipcRenderer.invoke("mauxi:get-bootstrap"); },
  openProject() { return ipcRenderer.invoke("mauxi:open-project"); },
  inspectProjectPath(selectedPath) { return ipcRenderer.invoke("mauxi:inspect-project-path", selectedPath); },
  confirmProject(input) { return ipcRenderer.invoke("mauxi:confirm-project", input); },
  saveCanvas(input) { return ipcRenderer.invoke("mauxi:save-canvas", input); },
  closeProject() { return ipcRenderer.invoke("mauxi:close-project"); },
  bridgeReady(input) { return ipcRenderer.invoke("mauxi:bridge-ready", input); },
  resolveSource(input) { return ipcRenderer.invoke("mauxi:resolve-source", input); },
  resolveFixtureSource(input) { return ipcRenderer.invoke("mauxi:resolve-fixture-source", input); },
  capturePreview(input) { return ipcRenderer.invoke("mauxi:capture-preview", input); },
  auditRun(input) { return ipcRenderer.invoke("mauxi:audit-run", input); },
  auditCancel() { return ipcRenderer.invoke("mauxi:audit-cancel"); },
  auditDiscover(input) { return ipcRenderer.invoke("mauxi:audit-discover", input); },
  auditSite(input) { return ipcRenderer.invoke("mauxi:audit-site", input); },
  auditOpen(input) { return ipcRenderer.invoke("mauxi:audit-open", input); },
  onAuditSite: subscribe("mauxi:audit-site"),
  onAuditProgress: subscribe("mauxi:audit-progress"),
  onAuditState: subscribe("mauxi:audit-state"),
  onAuditReport: subscribe("mauxi:audit-report"),
  releaseCaptures(files) { return ipcRenderer.invoke("mauxi:release-captures", files); },
  agentBootstrap() { return ipcRenderer.invoke("mauxi:agent-bootstrap"); },
  agentLogin(input) { return ipcRenderer.invoke("mauxi:agent-login", input); },
  agentLogout(input) { return ipcRenderer.invoke("mauxi:agent-logout", input); },
  agentRefreshCatalog(workspaceId) { return ipcRenderer.invoke("mauxi:agent-refresh-catalog", workspaceId); },
  agentSelectModel(input) { return ipcRenderer.invoke("mauxi:agent-select-model", input); },
  agentSetThinking(input) { return ipcRenderer.invoke("mauxi:agent-set-thinking", input); },
  agentSend(input) { return ipcRenderer.invoke("mauxi:agent-send", input); },
  agentStop(workspaceId) { return ipcRenderer.invoke("mauxi:agent-stop", workspaceId); },
  agentDialogResponse(input) { return ipcRenderer.invoke("mauxi:agent-dialog-response", input); },
  openAuthUrl(url) { return ipcRenderer.invoke("mauxi:open-auth-url", url); },
  openAxeHelp(url) { return ipcRenderer.invoke("mauxi:open-axe-help", url); },
  onAgentEvent: subscribe("mauxi:agent-event"),
  onWorkspaceEvent: subscribe("mauxi:workspace-event"),
};

contextBridge.exposeInMainWorld("mauxi", api);
