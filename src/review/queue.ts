import { config } from "../config.js";

type ReviewJob = () => Promise<void>;

// 一个很轻量的内存队列，用来限制同时跑多少个 Review。
// 如果以后要做多实例部署，可以把这里替换成 Redis / BullMQ / 云队列。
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

      // job 在后台异步运行；结束后释放 active 名额，再继续取下一个任务。
      this.active += 1;
      void job().finally(() => {
        this.active -= 1;
        this.drain();
      });
    }
  }
}

export const reviewQueue = new ReviewQueue();
