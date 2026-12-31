import { getUpdateChecks } from '@/db/adminSettings';
import type { Db } from '@/db/index';
import { getUpdateCheck, type UpdateCheckState } from '@/db/updateCheck';
import { isNewerVersion } from '@/utils/semver';
import { activeAnnouncements, type Announcement } from './announcements';

export interface UpdateStatus {
  currentVersion: string;
  latestVersion: string | null;
  updateAvailable: boolean;
  /** False once the latest version's banner has been dismissed. */
  showUpdateBanner: boolean;
  /** Whether the relay checks GitHub every 24 hours. */
  checksEnabled: boolean;
  checkedAt: string | null;
  /** Why the last check failed, or null. */
  error: string | null;
  announcements: Announcement[];
}

function isDismissed(state: UpdateCheckState, now: number): boolean {
  if (state.dismissedVersion !== state.latestVersion) return false;
  return state.dismissedUntil === null || now < state.dismissedUntil;
}

/** The last update check, as the admin page shows it. Never contacts GitHub. */
export function getUpdateStatus(db: Db, version: string, now: number): UpdateStatus {
  const state = getUpdateCheck(db);
  const updateAvailable = state.latestVersion !== null && isNewerVersion(state.latestVersion, version);
  return {
    currentVersion: version,
    latestVersion: state.latestVersion,
    updateAvailable,
    showUpdateBanner: updateAvailable && !isDismissed(state, now),
    checksEnabled: getUpdateChecks(db),
    checkedAt: state.checkedAt === null ? null : new Date(state.checkedAt).toISOString(),
    error: state.error,
    announcements: activeAnnouncements(state.announcementsJson, version, state.dismissedAnnouncements, now),
  };
}
