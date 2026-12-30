/** Limits and usage are in decimal megabytes, as internet providers count them. */
export const BYTES_PER_MB = 1_000_000;
export const MAX_DAILY_CONNECTIONS = 1_000_000;
export const MAX_DAILY_DATA_MB = 1_000_000;

/** The host's daily limits across every instance. null means no limit. */
export interface DailyLimits {
  connections: number | null;
  dataMb: number | null;
}

/**
 * Suggested beside each setting. Measured on 2026-12-30 with an empty browser cache: a Google Flights search used up to
 * 8 connections and 2.8 MB, and a KAYAK search, which stopped at its anti-bot check, 33 connections and 12.2 MB. At
 * OpenFareScraper's default 150 Google and 100 KAYAK searches a day that is about 4,500 connections and 1,640 MB.
 */
export const SUGGESTED_DAILY_LIMITS = { connections: 7_500, dataMb: 3_000 } as const;

export interface Usage {
  connections: number;
  /** Bytes on the host's internet connection: each relayed byte counts twice, once in and once out. */
  bytes: number;
}

export type ReachedLimit = 'data' | 'connections';

/** The limit that has been reached, or null. Data comes first, because it also closes open tunnels. */
export function reachedLimit(usage: Usage, limits: DailyLimits): ReachedLimit | null {
  if (limits.dataMb !== null && usage.bytes >= limits.dataMb * BYTES_PER_MB) return 'data';
  if (limits.connections !== null && usage.connections >= limits.connections) return 'connections';
  return null;
}

/** The next midnight in the container's TZ, when daily usage starts again. */
export function nextLocalMidnight(now: number): number {
  const date = new Date(now);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime();
}
