import { describe, expect, it } from 'vitest';
import { PairingRateLimiter } from '@/relay/pairingRateLimiter';

describe('PairingRateLimiter', () => {
  it('allows the limit per address, then asks it to wait until the window ends', () => {
    const limiter = new PairingRateLimiter(3, 60_000);
    expect([limiter.attempt('a', 0), limiter.attempt('a', 1), limiter.attempt('a', 2)]).toEqual([0, 0, 0]);
    expect(limiter.attempt('a', 10_000)).toBe(50);
    expect(limiter.attempt('b', 10_000)).toBe(0);
    expect(limiter.attempt('a', 60_000)).toBe(0);
  });
});
