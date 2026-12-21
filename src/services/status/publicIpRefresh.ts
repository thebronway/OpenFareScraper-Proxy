import type { Db } from '@/db/index';
import { clearPublicIpStatus, getPublicIpStatus, recordPublicIpAttempt, recordPublicIpFailure, recordPublicIpSuccess } from '@/db/publicIpStatus';
import { lookupPublicIp } from './publicIpLookup';
import { getLookupSettings, type PublicIpLookupSettings } from './publicIpSettings';

/** Interval for the relay's timer. */
export const PUBLIC_IP_REFRESH_INTERVAL_MS = 30 * 60 * 1000;
/** Minimum time between lookups, so reloading the page cannot hammer the service. */
export const PUBLIC_IP_MIN_INTERVAL_MS = 60 * 1000;

export type RefreshOutcome = 'updated' | 'failed' | 'too_soon' | 'disabled';

export interface RefreshOptions {
  now: number;
  /** Read from the environment when not given. */
  settings?: PublicIpLookupSettings;
  lookup?: (url: string) => Promise<string>;
}

/** The lookup running in this process, so two callers share one request. */
let inFlight: Promise<RefreshOutcome> | null = null;

export function refreshPublicIp(db: Db, options: RefreshOptions): Promise<RefreshOutcome> {
  const settings = options.settings ?? getLookupSettings();
  if (!settings.enabled) {
    clearPublicIpStatus(db);
    return Promise.resolve('disabled');
  }
  if (inFlight) return inFlight;
  const last = getPublicIpStatus(db);
  if (last && options.now - last.lastAttemptAt < PUBLIC_IP_MIN_INTERVAL_MS) {
    return Promise.resolve('too_soon');
  }
  if (settings.error) {
    recordPublicIpFailure(db, settings.error, options.now);
    return Promise.resolve('failed');
  }

  // Record the attempt first, so the other process sees it and waits out the interval.
  recordPublicIpAttempt(db, options.now);
  const lookup = options.lookup ?? ((url: string) => lookupPublicIp(url));
  inFlight = lookup(settings.url)
    .then((ip): RefreshOutcome => {
      recordPublicIpSuccess(db, ip, settings.url, options.now);
      return 'updated';
    })
    .catch((error: unknown): RefreshOutcome => {
      const message = error instanceof Error ? error.message : 'The lookup failed.';
      recordPublicIpFailure(db, message, options.now);
      return 'failed';
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}
