import { constants } from "node:fs";
import { access, mkdir, readFile, stat } from "node:fs/promises";
import path from "node:path";
import { Type } from "typebox";
import { Check } from "typebox/schema";
import { atomicWrite } from "../atomic-write";

const SavedLocation = Type.Object({ version: Type.Literal(1), directory: Type.String() });

export class ProjectPickerLocation {
  private writes: Promise<void> = Promise.resolve();
  constructor(private readonly file: string) {}

  async defaultPath(home: string): Promise<string> {
    await this.writes.catch(() => undefined);

    try {
      const saved: unknown = JSON.parse(await readFile(this.file, "utf8"));

      if (!Check(SavedLocation, saved) || !path.isAbsolute(saved.directory)) return home;

      if (!(await stat(saved.directory)).isDirectory()) return home;
      await access(saved.directory, constants.R_OK | constants.X_OK);

      return saved.directory;
    } catch { return home; }
  }

  remember(directory: string): Promise<void> {
    if (!path.isAbsolute(directory)) return Promise.reject(new Error("Project picker location must be absolute"));

    const write = this.writes.catch(() => undefined).then(async () => {
      await mkdir(path.dirname(this.file), { recursive: true, mode: 0o700 });
      await atomicWrite(this.file, `${JSON.stringify({ version: 1, directory })}\n`, 0o600);
    });

    this.writes = write;

    return write;
  }
}
