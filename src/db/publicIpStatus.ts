import type { Db } from './index';

export interface PublicIpStatus {
  /** Last address found. Kept when a later lookup fails. */
  ip: string | null;
  /** Lookup URL that returned ip. */
  serviceUrl: string | null;
  /** When ip was found, in Unix milliseconds. */
  checkedAt: number | null;
  lastAttemptAt: number;
  /** Error from the last attempt, or null when it succeeded. */
  error: string | null;
}

interface PublicIpStatusRow {
  ip: string | null;
  service_url: string | null;
  checked_at: number | null;
  last_attempt_at: number;
  error: string | null;
}

export function getPublicIpStatus(db: Db): PublicIpStatus | undefined {
  const row = db
    .prepare(
      'SELECT ip, service_url, checked_at, last_attempt_at, error FROM public_ip_status WHERE id = 1'
    )
    .get() as PublicIpStatusRow | undefined;
  if (!row) return undefined;
  return {
    ip: row.ip,
    serviceUrl: row.service_url,
    checkedAt: row.checked_at,
    lastAttemptAt: row.last_attempt_at,
    error: row.error,
  };
}

export function recordPublicIpSuccess(db: Db, ip: string, serviceUrl: string, now: number): void {
  db.prepare(
    `INSERT INTO public_ip_status (id, ip, service_url, checked_at, last_attempt_at, error)
     VALUES (1, ?, ?, ?, ?, NULL)
     ON CONFLICT(id) DO UPDATE SET
       ip = excluded.ip,
       service_url = excluded.service_url,
       checked_at = excluded.checked_at,
       last_attempt_at = excluded.last_attempt_at,
       error = NULL`
  ).run(ip, serviceUrl, now, now);
}

/** Records a failed attempt, keeping the last address found. */
export function recordPublicIpFailure(db: Db, error: string, now: number): void {
  db.prepare(
    `INSERT INTO public_ip_status (id, ip, service_url, checked_at, last_attempt_at, error)
     VALUES (1, NULL, NULL, NULL, ?, ?)
     ON CONFLICT(id) DO UPDATE SET last_attempt_at = excluded.last_attempt_at, error = excluded.error`
  ).run(now, error);
}

export function clearPublicIpStatus(db: Db): void {
  db.prepare('DELETE FROM public_ip_status WHERE id = 1').run();
}

/** Marks a lookup as started, without changing the last result. */
export function recordPublicIpAttempt(db: Db, now: number): void {
  db.prepare(
    `INSERT INTO public_ip_status (id, ip, service_url, checked_at, last_attempt_at, error)
     VALUES (1, NULL, NULL, NULL, ?, NULL)
     ON CONFLICT(id) DO UPDATE SET last_attempt_at = excluded.last_attempt_at`
  ).run(now);
}
