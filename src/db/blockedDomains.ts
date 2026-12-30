import type { Db } from './index';

/** Different hostnames kept per day. Later ones that day are not recorded, so the table cannot grow without limit. */
export const MAX_BLOCKED_HOSTS_PER_DAY = 500;
export const BLOCKED_DOMAINS_KEEP_DAYS = 30;

export interface BlockedDomain {
  day: string;
  host: string;
  count: number;
  lastBlockedAt: number;
}

/** The calendar day of a time in the container's TZ, as YYYY-MM-DD. */
export function localDay(time: number): string {
  const date = new Date(time);
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-');
}

/** Adds these counts to today's, by hostname, and deletes days older than BLOCKED_DOMAINS_KEEP_DAYS. */
export function addBlockedDomains(db: Db, counts: ReadonlyMap<string, number>, now: number): void {
  const day = localDay(now);
  const oldest = new Date(now);
  oldest.setDate(oldest.getDate() - (BLOCKED_DOMAINS_KEEP_DAYS - 1));
  const update = db.prepare('UPDATE blocked_domains SET count = count + ?, last_blocked_at = ? WHERE day = ? AND host = ?');
  const insert = db.prepare(
    `INSERT INTO blocked_domains (day, host, count, last_blocked_at)
     SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM blocked_domains WHERE day = ?) < ?`
  );
  db.transaction(() => {
    for (const [host, count] of counts) {
      if (update.run(count, now, day, host).changes === 0) insert.run(day, host, count, now, day, MAX_BLOCKED_HOSTS_PER_DAY);
    }
    db.prepare('DELETE FROM blocked_domains WHERE day < ?').run(localDay(oldest.getTime()));
  }).immediate();
}

/** Blocked hostnames, newest day first and most blocked first within a day. */
export function getBlockedDomains(db: Db): BlockedDomain[] {
  return db
    .prepare('SELECT day, host, count, last_blocked_at AS lastBlockedAt FROM blocked_domains ORDER BY day DESC, count DESC, host')
    .all() as BlockedDomain[];
}
