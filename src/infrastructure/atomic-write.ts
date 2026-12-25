import { randomUUID } from "node:crypto";
import { chmod, rename, rm, writeFile } from "node:fs/promises";

/** Replaces a file through a temporary neighbour, so readers never see a partial write and a failure leaves nothing behind. */
export async function atomicWrite(file: string, content: string, mode: number): Promise<void> {
  const temporary = `${file}.mauxi-${randomUUID()}.tmp`;

  try {
    await writeFile(temporary, content, { mode });
    await chmod(temporary, mode); // The umask narrows the mode passed to writeFile.
    await rename(temporary, file);
  } finally { await rm(temporary, { force: true }); }
}
