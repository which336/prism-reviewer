// GitHub Webhook 失败后可能重试，同一个 delivery id 不应该触发多次 Review。
export class DeliveryDedupe {
  private readonly seen = new Map<string, number>();
  // 只做 1 小时内存去重，足够覆盖 GitHub 的短期重试场景。
  private readonly ttlMs = 1000 * 60 * 60;

  mark(deliveryId: string | undefined): "new" | "duplicate" | "missing" {
    if (!deliveryId) return "missing";

    this.compact();
    if (this.seen.has(deliveryId)) return "duplicate";

    this.seen.set(deliveryId, Date.now() + this.ttlMs);
    return "new";
  }

  private compact(): void {
    // 清理过期 delivery id，避免 Map 无限增长。
    const now = Date.now();
    for (const [deliveryId, expiresAt] of this.seen) {
      if (expiresAt <= now) this.seen.delete(deliveryId);
    }
  }
}

export const deliveryDedupe = new DeliveryDedupe();
