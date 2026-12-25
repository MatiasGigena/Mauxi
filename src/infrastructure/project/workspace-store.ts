import { createHash } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import path from "node:path";
import { Type } from "typebox";
import { Check } from "typebox/schema";
import { isCanvasState, type CanvasState } from "../../application/canvas-state";
import { atomicWrite } from "../atomic-write";
import { hasErrorCode } from "../error-code";

const StoredWorkspace = Type.Object({
  version: Type.Literal(1),
  projectRoot: Type.String(),
  planId: Type.String(),
  confirmedAt: Type.Optional(Type.String()),
  canvas: Type.Optional(Type.Unknown()),
  startPath: Type.Optional(Type.Unknown()),
});

const StoredStartPath = Type.String();

interface RememberedWorkspace {
  version: 1;
  projectRoot: string;
  planId: string;
  confirmedAt?: string;
  canvas?: CanvasState;
  startPath?: string;
}

export class WorkspaceStore {
  private writes: Promise<void> = Promise.resolve();
  constructor(private readonly directory: string) {}
  private fileFor(root: string): string {
    const id = createHash("sha256").update(root).digest("hex").slice(0, 24);

    return path.join(this.directory, `${id}.json`);
  }
  private async read(root: string): Promise<RememberedWorkspace | null> {
    let content: string;

    try { content = await readFile(this.fileFor(root), "utf8"); }
    catch (error) { if (hasErrorCode(error, "ENOENT")) return null; throw error; }

    try {
      const value: unknown = JSON.parse(content);

      if (!Check(StoredWorkspace, value) || value.projectRoot !== root) return null;
      const { canvas, startPath, ...workspace } = value;
      const remembered: RememberedWorkspace = workspace;

      if (isCanvasState(canvas)) remembered.canvas = canvas;

      if (Check(StoredStartPath, startPath)) remembered.startPath = startPath;

      return remembered;
    } catch { return null; }
  }
  async rememberedPlan(root: string): Promise<string | null> { return (await this.read(root))?.planId ?? null; }
  async startPath(root: string): Promise<string | undefined> { return (await this.read(root))?.startPath; }
  async canvas(root: string): Promise<CanvasState | null> {
    const canvas = (await this.read(root))?.canvas;

    return isCanvasState(canvas) ? this.currentCanvas(canvas) : null;
  }
  private currentCanvas(canvas: CanvasState): CanvasState {
    const { version, camera, boards, linked, focus } = structuredClone(canvas);

    return { version, camera, boards, linked, focus };
  }
  private update(root: string, change: (current: RememberedWorkspace | null) => RememberedWorkspace): Promise<void> {
    const write = this.writes.catch(() => undefined).then(async () => {
      await mkdir(this.directory, { recursive: true, mode: 0o700 });
      await atomicWrite(this.fileFor(root), `${JSON.stringify(change(await this.read(root)), null, 2)}\n`, 0o600);
    });

    this.writes = write;

    return write;
  }
  async remember(root: string, planId: string, startPath = "/"): Promise<void> {
    return this.update(root, (current) => ({ ...current, version: 1, projectRoot: root, planId, startPath, confirmedAt: new Date().toISOString() }));
  }
  async saveCanvas(root: string, canvas: CanvasState): Promise<void> {
    if (!isCanvasState(canvas)) throw new Error("Invalid canvas layout");
    const snapshot = this.currentCanvas(canvas);

    return this.update(root, (current) => {
      if (!current) throw new Error("Workspace has not been confirmed");

      return { ...current, canvas: snapshot };
    });
  }
}
