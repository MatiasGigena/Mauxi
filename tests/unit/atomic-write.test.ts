import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { expect, it } from "vitest";
import { atomicWrite } from "../../src/infrastructure/atomic-write";

it("leaves no temporary file behind when the write cannot be moved into place", async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), "mauxi-atomic-write-"));

  try {
    const occupied = path.join(directory, "occupied"); await mkdir(occupied);
    await expect(atomicWrite(occupied, "content", 0o600)).rejects.toMatchObject({ code: "EISDIR" });
    expect(await readdir(directory)).toEqual(["occupied"]);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
