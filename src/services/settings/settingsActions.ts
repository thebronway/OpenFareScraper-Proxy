import { z } from 'zod';
import { getSiteAccess, getTimeFormat, setSiteAccess, setTimeFormat } from '@/db/adminSettings';
import type { Db } from '@/db/index';
import { SITE_ACCESS_MODES, type SiteAccess } from '@/config/siteAccess';
import { TIME_FORMATS, type TimeFormat } from '@/config/timeFormat';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('setTimeFormat'), timeFormat: z.enum(TIME_FORMATS) }).strict(),
  z.object({ action: z.literal('setSiteAccess'), siteAccess: z.enum(SITE_ACCESS_MODES) }).strict(),
]);

export interface AdminSettings {
  timeFormat: TimeFormat;
  siteAccess: SiteAccess;
}

export interface SettingsActionResult {
  status: 200 | 400;
  body: Record<string, unknown>;
}

export function getAdminSettings(db: Db): AdminSettings {
  return { timeFormat: getTimeFormat(db), siteAccess: getSiteAccess(db) };
}

/** Handles POST /api/settings. The caller has already checked the session and request origin. */
export function handleSettingsAction(db: Db, rawBody: unknown, now: number): SettingsActionResult {
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message ?? 'Invalid request.' } };
  }
  if (parsed.data.action === 'setSiteAccess') setSiteAccess(db, parsed.data.siteAccess, now);
  else setTimeFormat(db, parsed.data.timeFormat, now);
  return { status: 200, body: { settings: getAdminSettings(db) } };
}
