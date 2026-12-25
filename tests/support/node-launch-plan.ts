import type { LaunchPlan } from "../../src/application/project-contract";

export function nodeLaunchPlan(appRoot: string, args: string[]): LaunchPlan {
  return {
    id: "node", label: "node", projectRoot: appRoot, appRoot, framework: "vite", packageManager: "npm", scriptName: "dev", scriptCommand: "node",
    configurationFingerprint: "node", commandDisplay: "node", executable: process.execPath, args, origin: "http://127.0.0.1:0", port: 0,
    dependenciesPresent: true, integration: { supported: true, summary: "", files: [] }, diagnostics: [],
  };
}
