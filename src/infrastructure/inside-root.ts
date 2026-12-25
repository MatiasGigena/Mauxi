import path from "node:path";

/** Whether candidate is root or below it. Compares the text of absolute paths: resolve symlinks first where they matter. */
export function isInsideRoot(root: string, candidate: string): boolean {
  const relative = path.relative(root, candidate);

  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
