import type { Usage } from '@/config/dailyLimits';
import type { Db } from './index';

export const DAILY_USAGE_KEEP_DAYS = 30;

/** Usage on a day (YYYY-MM-DD in the container's TZ), or zeros if none is recorded. */
export function getDailyUsage(db: Db, day: string): Usage {
  const row = db.prepare('SELECT connections, bytes FROM daily_usage WHERE day = ?').get(day) as Usage | undefined;
  return row ?? { connections: 0, bytes: 0 };
}

/** Saves a day's totals, replacing them, and keeps the newest DAILY_USAGE_KEEP_DAYS days. Only the relay writes them. */
export function saveDailyUsage(db: Db, day: string, usage: Usage): void {
  db.transaction(() => {
    db.prepare(
      `INSERT INTO daily_usage (day, connections, bytes) VALUES (?, ?, ?)
       ON CONFLICT(day) DO UPDATE SET connections = excluded.connections, bytes = excluded.bytes`
    ).run(day, usage.connections, usage.bytes);
    db.prepare('DELETE FROM daily_usage WHERE day NOT IN (SELECT day FROM daily_usage ORDER BY day DESC LIMIT ?)').run(DAILY_USAGE_KEEP_DAYS);
  }).immediate();
}
