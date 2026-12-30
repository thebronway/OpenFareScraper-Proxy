import { DEFAULT_TIME_FORMAT, isTimeFormat, type TimeFormat } from '@/config/timeFormat';
import { DEFAULT_SITE_ACCESS, isSiteAccess, type SiteAccess } from '@/config/siteAccess';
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

/** Which sites the relay may reach, or flight sites only if the row is missing or holds an unknown value. */
export function getSiteAccess(db: Db): SiteAccess {
  const row = db.prepare('SELECT site_access FROM admin_settings WHERE id = 1').get() as { site_access: string } | undefined;
  return isSiteAccess(row?.site_access) ? row.site_access : DEFAULT_SITE_ACCESS;
}

export function setSiteAccess(db: Db, siteAccess: SiteAccess, now: number): void {
  db.prepare(
    `INSERT INTO admin_settings (id, site_access, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET site_access = excluded.site_access, updated_at = excluded.updated_at`
  ).run(siteAccess, now);
}
