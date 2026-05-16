import { EventEmitter } from "node:events";
import type { ReviewResult } from "./types.js";

export type ReviewRunEvent =
  | { type: "phase"; runId: string; message: string; at: string }
  | { type: "chunk"; runId: string; chunk: string; at: string }
  | { type: "result"; runId: string; result: ReviewResult; at: string }
  | { type: "error"; runId: string; error: string; at: string };

class ReviewRunStore {
  private readonly events = new EventEmitter();
  private readonly history = new Map<string, ReviewRunEvent[]>();

  append(event: ReviewRunEvent): void {
    const current = this.history.get(event.runId) ?? [];
    current.push(event);
    this.history.set(event.runId, current.slice(-200));
    this.events.emit(event.runId, event);
  }

  phase(runId: string, message: string): void {
    this.append({ type: "phase", runId, message, at: new Date().toISOString() });
  }

  chunk(runId: string, chunk: string): void {
    this.append({ type: "chunk", runId, chunk, at: new Date().toISOString() });
  }

  result(runId: string, result: ReviewResult): void {
    this.append({ type: "result", runId, result, at: new Date().toISOString() });
  }

  error(runId: string, error: unknown): void {
    this.append({
      type: "error",
      runId,
      error: error instanceof Error ? error.message : String(error),
      at: new Date().toISOString(),
    });
  }

  historyFor(runId: string): ReviewRunEvent[] {
    return this.history.get(runId) ?? [];
  }

  subscribe(runId: string, listener: (event: ReviewRunEvent) => void): () => void {
    this.events.on(runId, listener);
    return () => this.events.off(runId, listener);
  }
}

export const reviewRuns = new ReviewRunStore();
