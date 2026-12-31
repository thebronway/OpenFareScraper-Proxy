import { z } from 'zod';
import { getUpdateChecks } from '@/db/adminSettings';
import type { Db } from '@/db/index';
import { getUpdateCheck, recordUpdateAttempt, recordUpdateResult, type UpdateCheckState } from '@/db/updateCheck';
import { announcementsSchema } from './announcements';
import { GitHubFileError, readGitHubJson } from './githubFile';

const RAW_BASE = 'https://raw.githubusercontent.com/thebronway/OpenFareScraper-Proxy/main';
export const PACKAGE_URL = `${RAW_BASE}/package.json`;
export const ANNOUNCEMENTS_URL = `${RAW_BASE}/.github/announcements.json`;

/** How often the relay looks whether a check is due. */
export const UPDATE_CHECK_POLL_MS = 60 * 1000;
export const UPDATE_CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;
export const UPDATE_CHECK_RETRY_MS = 60 * 60 * 1000;

export type UpdateCheckOutcome = 'checked' | 'failed' | 'not_due' | 'disabled';

export interface UpdateCheckOptions {
  now: number;
  /** Check Now: runs even when the setting is off or a check is not due. */
  force?: boolean;
  readJson?: (url: string) => Promise<unknown>;
}

const packageSchema = z.object({ version: z.string().regex(/^\d+\.\d+\.\d+$/) });

/** A day after a check, or an hour after one that failed. Restarts do not cause extra checks. */
export function isUpdateCheckDue(state: UpdateCheckState, now: number): boolean {
  if (state.lastAttemptAt === null || state.lastAttemptAt > now) return true;
  const unfinished = state.error !== null || state.checkedAt === null || state.checkedAt < state.lastAttemptAt;
  return now - state.lastAttemptAt >= (unfinished ? UPDATE_CHECK_RETRY_MS : UPDATE_CHECK_INTERVAL_MS);
}

async function readLatestVersion(readJson: (url: string) => Promise<unknown>): Promise<string> {
  const parsed = packageSchema.safeParse(await readJson(PACKAGE_URL));
  if (!parsed.success) throw new GitHubFileError('The latest version could not be read from GitHub.');
  return parsed.data.version;
}

async function readAnnouncements(readJson: (url: string) => Promise<unknown>): Promise<string> {
  // A missing file means there are no announcements
  const parsed = announcementsSchema.safeParse((await readJson(ANNOUNCEMENTS_URL)) ?? []);
  if (!parsed.success) throw new GitHubFileError('The announcements on GitHub are not valid.');
  return JSON.stringify(parsed.data);
}

/** The check running in this process, so two callers share one. */
let inFlight: Promise<UpdateCheckOutcome> | null = null;

async function runCheck(db: Db, now: number, readJson: (url: string) => Promise<unknown>): Promise<UpdateCheckOutcome> {
  const [version, announcements] = await Promise.allSettled([readLatestVersion(readJson), readAnnouncements(readJson)]);
  const failure = [version, announcements].find((result) => result.status === 'rejected');
  const reason: unknown = failure?.reason;
  const error = failure ? (reason instanceof Error ? reason.message : 'The update check failed.') : null;
  recordUpdateResult(
    db,
    {
      latestVersion: version.status === 'fulfilled' ? version.value : null,
      announcementsJson: announcements.status === 'fulfilled' ? announcements.value : null,
      error,
    },
    now
  );
  return error === null ? 'checked' : 'failed';
}

/** Reads the latest version and the announcements from GitHub's main branch. A failure keeps the last ones read. */
export async function checkForUpdates(db: Db, options: UpdateCheckOptions): Promise<UpdateCheckOutcome> {
  const { now, force = false, readJson = (url: string) => readGitHubJson(url) } = options;
  if (!force && !getUpdateChecks(db)) return 'disabled';
  if (inFlight) return inFlight;
  if (!force && !isUpdateCheckDue(getUpdateCheck(db), now)) return 'not_due';

  recordUpdateAttempt(db, now);
  inFlight = runCheck(db, now, readJson).finally(() => {
    inFlight = null;
  });
  return inFlight;
}
