import { DEFAULT_TIME_FORMAT, isTimeFormat, type TimeFormat } from '@/config/timeFormat';
import type { Db } from './index';

/** The saved time format, or the default if the row is missing or holds an unknown value. */
export function getTimeFormat(db: Db): TimeFormat {
  const row = db.prepare('SELECT time_format FROM admin_settings WHERE id = 1').get() as { time_format: string } | undefined;
  return isTimeFormat(row?.time_format) ? row.time_format : DEFAULT_TIME_FORMAT;
}

export function setTimeFormat(db: Db, timeFormat: TimeFormat, now: number): void {
  db.prepare(
    `INSERT INTO admin_settings (id, time_format, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET time_format = excluded.time_format, updated_at = excluded.updated_at`
  ).run(timeFormat, now);
}
