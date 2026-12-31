import { z } from 'zod';
import { getSiteAccess, getTimeFormat, getUpdateChecks, setSiteAccess, setTimeFormat, setUpdateChecks } from '@/db/adminSettings';
import type { Db } from '@/db/index';
import { getRelayControls, setDailyLimits, setPaused } from '@/db/relayControls';
import { MAX_DAILY_CONNECTIONS, MAX_DAILY_DATA_MB, type DailyLimits } from '@/config/dailyLimits';
import { SITE_ACCESS_MODES, type SiteAccess } from '@/config/siteAccess';
import { TIME_FORMATS, type TimeFormat } from '@/config/timeFormat';

const limit = (max: number, name: string) => {
  const message = `The ${name} limit must be a whole number from 1 to ${max.toLocaleString('en-US')}.`;
  return z.int(message).min(1, message).max(max, message).nullable();
};

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('setTimeFormat'), timeFormat: z.enum(TIME_FORMATS) }).strict(),
  z.object({ action: z.literal('setSiteAccess'), siteAccess: z.enum(SITE_ACCESS_MODES) }).strict(),
  z.object({ action: z.literal('setPaused'), paused: z.boolean() }).strict(),
  z.object({ action: z.literal('setUpdateChecks'), enabled: z.boolean() }).strict(),
  z
    .object({
      action: z.literal('setDailyLimits'),
      connections: limit(MAX_DAILY_CONNECTIONS, 'connection'),
      dataMb: limit(MAX_DAILY_DATA_MB, 'data'),
    })
    .strict(),
]);

export interface AdminSettings {
  timeFormat: TimeFormat;
  siteAccess: SiteAccess;
  paused: boolean;
  dailyLimits: DailyLimits;
  updateChecks: boolean;
}

export interface SettingsActionResult {
  status: 200 | 400;
  body: Record<string, unknown>;
}

export function getAdminSettings(db: Db): AdminSettings {
  const { paused, limits } = getRelayControls(db);
  return { timeFormat: getTimeFormat(db), siteAccess: getSiteAccess(db), paused, dailyLimits: limits, updateChecks: getUpdateChecks(db) };
}

/** Handles POST /api/settings. The caller has already checked the session and request origin. */
export function handleSettingsAction(db: Db, rawBody: unknown, now: number): SettingsActionResult {
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message ?? 'Invalid request.' } };
  }
  const { data } = parsed;
  if (data.action === 'setSiteAccess') setSiteAccess(db, data.siteAccess, now);
  else if (data.action === 'setPaused') setPaused(db, data.paused, now);
  else if (data.action === 'setDailyLimits') setDailyLimits(db, { connections: data.connections, dataMb: data.dataMb }, now);
  else if (data.action === 'setUpdateChecks') setUpdateChecks(db, data.enabled, now);
  else setTimeFormat(db, data.timeFormat, now);
  return { status: 200, body: { settings: getAdminSettings(db) } };
}
