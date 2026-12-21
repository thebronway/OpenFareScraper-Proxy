export const PAIRING_ATTEMPTS_PER_WINDOW = 10;
export const PAIRING_WINDOW_MS = 10 * 60 * 1000;
const MAX_TRACKED_ADDRESSES = 1000;

/**
 * Counts pairing requests per source address in a fixed window, in the relay's memory.
 * The pairing code's own limit of 5 wrong secrets applies on top of this.
 */
export class PairingRateLimiter {
  private readonly windows = new Map<string, { start: number; count: number }>();

  constructor(
    private readonly limit = PAIRING_ATTEMPTS_PER_WINDOW,
    private readonly windowMs = PAIRING_WINDOW_MS
  ) {}

  /** Records an attempt. Returns 0 if it is allowed, or the whole seconds until the address may try again. */
  attempt(address: string, now: number): number {
    const current = this.windows.get(address);
    if (!current || now - current.start >= this.windowMs) {
      this.prune(now);
      this.windows.set(address, { start: now, count: 1 });
      return 0;
    }
    if (current.count >= this.limit) return Math.max(1, Math.ceil((current.start + this.windowMs - now) / 1000));
    current.count += 1;
    return 0;
  }

  private prune(now: number): void {
    for (const [address, window] of this.windows) {
      if (now - window.start >= this.windowMs) this.windows.delete(address);
    }
    // Bounds memory if many addresses try at once; the oldest entries go first
    while (this.windows.size >= MAX_TRACKED_ADDRESSES) {
      const oldest = this.windows.keys().next().value;
      if (oldest === undefined) break;
      this.windows.delete(oldest);
    }
  }
}
