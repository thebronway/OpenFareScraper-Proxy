import type { Db } from '@/db/index';
import {
  deleteLoginAttempt,
  deleteStaleLoginAttempts,
  getLoginAttempt,
  saveLoginAttempt,
} from '@/db/loginAttempts';

/** The same lockout as OpenFareScraper: four free attempts, then 30 seconds, doubling up to 15 minutes. */
export const FREE_ATTEMPTS = 4;
export const BASE_LOCKOUT_SECONDS = 30;
export const MAX_LOCKOUT_SECONDS = 15 * 60;
/** Failures older than this are forgotten. */
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;

export interface LockoutStatus {
  allowed: boolean;
  retryAfterSeconds: number;
}

export function checkLockout(db: Db, ipAddress: string, now: number): LockoutStatus {
  deleteStaleLoginAttempts(db, now - STALE_AFTER_MS, now);
  const attempt = getLoginAttempt(db, ipAddress);
  if (!attempt?.lockedUntil || now >= attempt.lockedUntil) {
    return { allowed: true, retryAfterSeconds: 0 };
  }
  return {
    allowed: false,
    retryAfterSeconds: Math.max(1, Math.ceil((attempt.lockedUntil - now) / 1000)),
  };
}

/** Records a failed sign-in and returns the lockout that now applies. */
export function recordFailure(db: Db, ipAddress: string, now: number): LockoutStatus {
  const previous = getLoginAttempt(db, ipAddress);
  const failedCount = (previous?.failedCount ?? 0) + 1;
  let lockedUntil: number | null = null;
  if (failedCount > FREE_ATTEMPTS) {
    const seconds = Math.min(
      MAX_LOCKOUT_SECONDS,
      BASE_LOCKOUT_SECONDS * 2 ** (failedCount - FREE_ATTEMPTS - 1)
    );
    lockedUntil = now + seconds * 1000;
  }
  saveLoginAttempt(db, { ipAddress, failedCount, lockedUntil, lastAttemptAt: now });
  return lockedUntil
    ? { allowed: false, retryAfterSeconds: Math.ceil((lockedUntil - now) / 1000) }
    : { allowed: true, retryAfterSeconds: 0 };
}

export function clearFailures(db: Db, ipAddress: string): void {
  deleteLoginAttempt(db, ipAddress);
}
