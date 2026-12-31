import type { ActivityRange } from '@/config/activityRanges';
import type { Usage } from '@/config/dailyLimits';
import {
  getBlockedSince,
  getInstancesSince,
  getReachedSince,
  getRefusalsSince,
  getTotalsSince,
  type HostCount,
  type InstanceActivity,
  type Limited,
} from '@/db/activityHistory';
import { firstDay } from '@/db/blockedDomains';
import type { Db } from '@/db/index';

/** Hostnames listed on the page in each card. */
export const MAX_LISTED_HOSTS = 50;

export interface ActivityReport {
  totals: Usage;
  instances: InstanceActivity[];
  reached: Limited<Usage & { host: string }>;
  refusals: { reason: string; count: number }[];
  blocked: Limited<HostCount>;
}

/** What the relay carried and refused over a range, up to now. */
export function getActivityReport(db: Db, range: ActivityRange, now: number): ActivityReport {
  const day = firstDay(now, range.days);
  // One transaction, so every card shows the same moment while the relay writes
  return db.transaction(() => ({
    totals: getTotalsSince(db, day),
    instances: getInstancesSince(db, day),
    reached: getReachedSince(db, day, MAX_LISTED_HOSTS),
    refusals: getRefusalsSince(db, day),
    blocked: getBlockedSince(db, day, MAX_LISTED_HOSTS),
  }))();
}

const REASON_LABELS: Record<string, string> = {
  'site not allowed': 'Site not allowed',
  'port not allowed': 'Port other than 443',
  'IPv6 not allowed': 'IPv6 address',
  'invalid target': 'Malformed request',
  'lookup failed': 'Hostname not found',
  'connect failed': 'Site could not be reached',
  'connect timed out': 'Site took too long to answer',
  paused: 'Relay paused',
  'settings unavailable': 'Settings could not be read',
  'connection limit reached': 'Daily connection limit reached',
  'data limit reached': 'Daily data limit reached',
  'too many open tunnels': 'Too many connections open at once',
};

/** A recorded refusal reason for the admin page. Any other reason is the kind of blocked address, such as "private network". */
export function refusalLabel(reason: string): string {
  return REASON_LABELS[reason] ?? `Address not allowed (${reason})`;
}
