import type { DailyLimits } from '@/config/dailyLimits';
import type { Db } from './index';

/** What the host has set to protect their connection. */
export interface RelayControls {
  paused: boolean;
  limits: DailyLimits;
}

/** The pause switch and daily limits: not paused and no limits if the row is missing. */
export function getRelayControls(db: Db): RelayControls {
  const row = db.prepare('SELECT paused, daily_connection_limit, daily_data_limit_mb FROM admin_settings WHERE id = 1').get() as
    | { paused: number; daily_connection_limit: number | null; daily_data_limit_mb: number | null }
    | undefined;
  return {
    paused: row?.paused === 1,
    limits: { connections: row?.daily_connection_limit ?? null, dataMb: row?.daily_data_limit_mb ?? null },
  };
}

export function setPaused(db: Db, paused: boolean, now: number): void {
  db.prepare(
    `INSERT INTO admin_settings (id, paused, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET paused = excluded.paused, updated_at = excluded.updated_at`
  ).run(paused ? 1 : 0, now);
}

export function setDailyLimits(db: Db, limits: DailyLimits, now: number): void {
  db.prepare(
    `INSERT INTO admin_settings (id, daily_connection_limit, daily_data_limit_mb, updated_at) VALUES (1, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET daily_connection_limit = excluded.daily_connection_limit,
       daily_data_limit_mb = excluded.daily_data_limit_mb, updated_at = excluded.updated_at`
  ).run(limits.connections, limits.dataMb, now);
}
