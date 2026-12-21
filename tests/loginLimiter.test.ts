import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import {
  BASE_LOCKOUT_SECONDS,
  checkLockout,
  clearFailures,
  FREE_ATTEMPTS,
  MAX_LOCKOUT_SECONDS,
  recordFailure,
} from '@/services/auth/loginLimiter';

let db: Db;
const NOW = 1_800_000_000_000;

beforeEach(() => {
  db = openDatabase(':memory:');
});

afterEach(() => db.close());

describe('login lockout', () => {
  it('allows the free attempts, then locks for 30 seconds, doubling each time', () => {
    for (let i = 0; i < FREE_ATTEMPTS; i++) {
      expect(recordFailure(db, '10.0.0.5', NOW).allowed).toBe(true);
    }
    expect(recordFailure(db, '10.0.0.5', NOW)).toEqual({
      allowed: false,
      retryAfterSeconds: BASE_LOCKOUT_SECONDS,
    });
    expect(checkLockout(db, '10.0.0.5', NOW + 1000)).toEqual({
      allowed: false,
      retryAfterSeconds: BASE_LOCKOUT_SECONDS - 1,
    });
    expect(checkLockout(db, '10.0.0.5', NOW + BASE_LOCKOUT_SECONDS * 1000).allowed).toBe(true);
    expect(recordFailure(db, '10.0.0.5', NOW).retryAfterSeconds).toBe(BASE_LOCKOUT_SECONDS * 2);
  });

  it('caps the lockout at 15 minutes', () => {
    let last = 0;
    for (let i = 0; i < 40; i++) last = recordFailure(db, '10.0.0.5', NOW).retryAfterSeconds;
    expect(last).toBe(MAX_LOCKOUT_SECONDS);
  });

  it('tracks each address separately', () => {
    for (let i = 0; i <= FREE_ATTEMPTS; i++) recordFailure(db, '10.0.0.5', NOW);
    expect(checkLockout(db, '10.0.0.5', NOW).allowed).toBe(false);
    expect(checkLockout(db, '10.0.0.6', NOW).allowed).toBe(true);
  });

  it('clears failures after a successful sign-in', () => {
    for (let i = 0; i <= FREE_ATTEMPTS; i++) recordFailure(db, '10.0.0.5', NOW);
    clearFailures(db, '10.0.0.5');
    expect(checkLockout(db, '10.0.0.5', NOW).allowed).toBe(true);
    expect(recordFailure(db, '10.0.0.5', NOW).allowed).toBe(true);
  });

  it('forgets failures after a day', () => {
    for (let i = 0; i < FREE_ATTEMPTS; i++) recordFailure(db, '10.0.0.5', NOW);
    checkLockout(db, '10.0.0.5', NOW + 25 * 60 * 60 * 1000);
    expect(recordFailure(db, '10.0.0.5', NOW + 25 * 60 * 60 * 1000).allowed).toBe(true);
  });
});
