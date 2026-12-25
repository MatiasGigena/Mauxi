import { hasErrorCode } from "./error-code";

/** Signals every process in the group `pid` leads, or only probes it with signal 0. Returns false when the group is gone. */
export function signalGroup(pid: number, signal: NodeJS.Signals | 0): boolean {
  try { return process.kill(-pid, signal); }
  catch (error) { if (hasErrorCode(error, "ESRCH")) return false; throw error; }
}
