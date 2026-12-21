import { z } from 'zod';
import { getTimeFormat, setTimeFormat } from '@/db/adminSettings';
import type { Db } from '@/db/index';
import { TIME_FORMATS, type TimeFormat } from '@/config/timeFormat';

const actionSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('setTimeFormat'), timeFormat: z.enum(TIME_FORMATS) }).strict(),
]);

export interface AdminSettings {
  timeFormat: TimeFormat;
}

export interface SettingsActionResult {
  status: 200 | 400;
  body: Record<string, unknown>;
}

export function getAdminSettings(db: Db): AdminSettings {
  return { timeFormat: getTimeFormat(db) };
}

/** Handles POST /api/settings. The caller has already checked the session and request origin. */
export function handleSettingsAction(db: Db, rawBody: unknown, now: number): SettingsActionResult {
  const parsed = actionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return { status: 400, body: { error: parsed.error.issues[0]?.message ?? 'Invalid request.' } };
  }
  setTimeFormat(db, parsed.data.timeFormat, now);
  return { status: 200, body: { settings: getAdminSettings(db) } };
}
