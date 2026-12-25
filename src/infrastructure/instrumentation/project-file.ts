import { lstat, readFile } from "node:fs/promises";

export const MAX_PROJECT_FILE_BYTES = 524_288;

export interface ProjectFile { content: string; mode: number }

/** Reads a file of the user's project before Mauxi rewrites or restores it, refusing symlinks, other non-files and oversized files. */
export async function readProjectFile(file: string, refusal: string, oversized = refusal): Promise<ProjectFile> {
  const info = await lstat(file);

  if (!info.isFile()) throw new Error(refusal);

  if (info.size > MAX_PROJECT_FILE_BYTES) throw new Error(oversized);

  return { content: await readFile(file, "utf8"), mode: info.mode };
}
