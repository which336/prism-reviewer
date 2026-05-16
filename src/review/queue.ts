import { config } from "../config.js";

type ReviewJob = () => Promise<void>;

class ReviewQueue {
  private active = 0;
  private readonly pending: ReviewJob[] = [];

  enqueue(job: ReviewJob): void {
    this.pending.push(job);
    this.drain();
  }

  stats() {
    return {
      active: this.active,
      pending: this.pending.length,
      concurrency: config.REVIEW_CONCURRENCY,
    };
  }

  private drain(): void {
    while (this.active < config.REVIEW_CONCURRENCY && this.pending.length) {
      const job = this.pending.shift();
      if (!job) return;

      this.active += 1;
      void job().finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }
}

export const reviewQueue = new ReviewQueue();
