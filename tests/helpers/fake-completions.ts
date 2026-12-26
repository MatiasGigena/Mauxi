import { vi } from "vitest";
import type { ChatDelta } from "./fake-provider";

export interface CompletionChunk {
  id: string;
  object: string;
  created: number;
  model: string;
  choices: Array<{ index: number; delta: ChatDelta; finish_reason: string | null }>;
  usage?: { prompt_tokens: number; completion_tokens: number; total_tokens: number };
}

export const waitFor = (predicate: () => boolean) => vi.waitUntil(predicate, { timeout: 6_000, interval: 10 });
