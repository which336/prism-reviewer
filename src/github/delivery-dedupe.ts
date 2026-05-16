export class DeliveryDedupe {
  private readonly seen = new Map<string, number>();
  private readonly ttlMs = 1000 * 60 * 60;

  mark(deliveryId: string | undefined): "new" | "duplicate" | "missing" {
    if (!deliveryId) return "missing";

    this.compact();
    if (this.seen.has(deliveryId)) return "duplicate";

    this.seen.set(deliveryId, Date.now() + this.ttlMs);
    return "new";
  }

  private compact(): void {
    const now = Date.now();
    for (const [deliveryId, expiresAt] of this.seen) {
      if (expiresAt <= now) this.seen.delete(deliveryId);
    }
  }
}

export const deliveryDedupe = new DeliveryDedupe();
