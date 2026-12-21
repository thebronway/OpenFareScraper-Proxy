import type { Db } from './index';

export interface LoginAttempt {
  ipAddress: string;
  failedCount: number;
  lockedUntil: number | null;
  lastAttemptAt: number;
}

interface LoginAttemptRow {
  ip_address: string;
  failed_count: number;
  locked_until: number | null;
  last_attempt_at: number;
}

export function getLoginAttempt(db: Db, ipAddress: string): LoginAttempt | undefined {
  const row = db
    .prepare(
      'SELECT ip_address, failed_count, locked_until, last_attempt_at FROM login_attempts WHERE ip_address = ?'
    )
    .get(ipAddress) as LoginAttemptRow | undefined;
  if (!row) return undefined;
  return {
    ipAddress: row.ip_address,
    failedCount: row.failed_count,
    lockedUntil: row.locked_until,
    lastAttemptAt: row.last_attempt_at,
  };
}

export function saveLoginAttempt(db: Db, attempt: LoginAttempt): void {
  db.prepare(
    `INSERT INTO login_attempts (ip_address, failed_count, locked_until, last_attempt_at)
     VALUES (@ipAddress, @failedCount, @lockedUntil, @lastAttemptAt)
     ON CONFLICT(ip_address) DO UPDATE SET
       failed_count = excluded.failed_count,
       locked_until = excluded.locked_until,
       last_attempt_at = excluded.last_attempt_at`
  ).run(attempt);
}

export function deleteLoginAttempt(db: Db, ipAddress: string): void {
  db.prepare('DELETE FROM login_attempts WHERE ip_address = ?').run(ipAddress);
}

export function deleteAllLoginAttempts(db: Db): void {
  db.prepare('DELETE FROM login_attempts').run();
}

/** Removes records whose last failure is older than the cutoff and that are no longer locked. */
export function deleteStaleLoginAttempts(db: Db, cutoff: number, now: number): void {
  db.prepare(
    'DELETE FROM login_attempts WHERE last_attempt_at < ? AND (locked_until IS NULL OR locked_until <= ?)'
  ).run(cutoff, now);
}
