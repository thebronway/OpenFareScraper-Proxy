import { UPDATE_SNOOZE_MS, type UpdateDismissMode } from '@/config/updates';
import type { Db } from './index';

/** Dismissed announcement ids kept. The oldest are dropped first. */
export const MAX_DISMISSED_ANNOUNCEMENTS = 200;

export interface UpdateCheckState {
  /** Last version found. Kept when a later check fails. */
  latestVersion: string | null;
  /** Last valid announcements file, as JSON. */
  announcementsJson: string;
  /** When GitHub last answered in full, in Unix milliseconds. */
  checkedAt: number | null;
  lastAttemptAt: number | null;
  /** Error from the last attempt, or null when it succeeded. */
  error: string | null;
  dismissedVersion: string | null;
  /** When the dismissed version shows again, or null for never. */
  dismissedUntil: number | null;
  dismissedAnnouncements: string[];
}

interface UpdateCheckRow {
  latest_version: string | null;
  announcements_json: string;
  checked_at: number | null;
  last_attempt_at: number | null;
  error: string | null;
  dismissed_version: string | null;
  dismissed_until: number | null;
  dismissed_announcements_json: string;
}

function parseIds(json: string): string[] {
  try {
    const parsed: unknown = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

export function getUpdateCheck(db: Db): UpdateCheckState {
  const row = db.prepare('SELECT * FROM update_check WHERE id = 1').get() as UpdateCheckRow | undefined;
  return {
    latestVersion: row?.latest_version ?? null,
    announcementsJson: row?.announcements_json ?? '[]',
    checkedAt: row?.checked_at ?? null,
    lastAttemptAt: row?.last_attempt_at ?? null,
    error: row?.error ?? null,
    dismissedVersion: row?.dismissed_version ?? null,
    dismissedUntil: row?.dismissed_until ?? null,
    dismissedAnnouncements: parseIds(row?.dismissed_announcements_json ?? '[]'),
  };
}

function ensureRow(db: Db): void {
  db.prepare('INSERT OR IGNORE INTO update_check (id) VALUES (1)').run();
}

/** Marks a check as started, so the other process does not start one too. */
export function recordUpdateAttempt(db: Db, now: number): void {
  ensureRow(db);
  db.prepare('UPDATE update_check SET last_attempt_at = ? WHERE id = 1').run(now);
}

export interface UpdateCheckResult {
  /** Null keeps the saved version. */
  latestVersion: string | null;
  /** Null keeps the saved announcements. */
  announcementsJson: string | null;
  error: string | null;
}

/** Saves what could be read. checked_at only moves when there was no error. */
export function recordUpdateResult(db: Db, result: UpdateCheckResult, now: number): void {
  ensureRow(db);
  db.prepare(
    `UPDATE update_check SET
       latest_version = COALESCE(@latestVersion, latest_version),
       announcements_json = COALESCE(@announcementsJson, announcements_json),
       checked_at = CASE WHEN @error IS NULL THEN @now ELSE checked_at END,
       last_attempt_at = @now,
       error = @error
     WHERE id = 1`
  ).run({ ...result, now });
}

export function dismissUpdate(db: Db, version: string, mode: UpdateDismissMode, now: number): void {
  ensureRow(db);
  db.prepare('UPDATE update_check SET dismissed_version = ?, dismissed_until = ? WHERE id = 1').run(
    version,
    mode === '24h' ? now + UPDATE_SNOOZE_MS : null
  );
}

export function dismissAnnouncement(db: Db, id: string): void {
  db.transaction(() => {
    ensureRow(db);
    const ids = getUpdateCheck(db).dismissedAnnouncements.filter((existing) => existing !== id);
    ids.push(id);
    db.prepare('UPDATE update_check SET dismissed_announcements_json = ? WHERE id = 1').run(
      JSON.stringify(ids.slice(-MAX_DISMISSED_ANNOUNCEMENTS))
    );
  }).immediate();
}
