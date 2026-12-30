import type { TimeFormat } from '@/config/timeFormat';

/** Formats whole seconds as "45s", "12m", "3h 12m" or "2d 4h". */
export function formatUptime(seconds: number): string {
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ${minutes % 60}m`;
  return `${Math.floor(hours / 24)}d ${hours % 24}h`;
}

/**
 * Formats an ISO time in the container's timezone, always in en-US, so the server and the
 * browser produce the same text, as OpenFareScraper does. Returns fallback for a missing time.
 */
export function formatTimestamp(iso: string | null, timezone: string, timeFormat: TimeFormat = '12h', fallback = '—'): string {
  if (!iso) return fallback;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return fallback;
  const options: Intl.DateTimeFormatOptions = {
    month: 'numeric',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: timeFormat === '24h' ? 'h23' : 'h12',
  };
  try {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(date);
  }
}

/** The Timezone card's live clock, such as "Mon, Dec 21, 2026, 2:43:05 PM", as in OpenFareScraper. */
export function formatClock(date: Date, timezone: string, timeFormat: TimeFormat): string {
  const options: Intl.DateTimeFormatOptions = {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: timeFormat === '24h' ? 'h23' : 'h12',
  };
  try {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: timezone }).format(date);
  } catch {
    return new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }).format(date);
  }
}

/** Formats bytes in decimal units, as internet providers do: "0.2 MB", "215 MB" or "1.25 GB". */
export function formatData(bytes: number): string {
  const mb = bytes / 1_000_000;
  if (mb >= 999.5) return `${(mb / 1000).toLocaleString('en-US', { maximumFractionDigits: 2 })} GB`;
  return `${mb.toLocaleString('en-US', { maximumFractionDigits: mb < 10 ? 1 : 0 })} MB`;
}

/** The host name of a lookup URL, for "via api.ipify.org". */
export function lookupHost(url: string | null): string | null {
  if (!url) return null;
  try {
    return new URL(url).host;
  } catch {
    return null;
  }
}

/** Formats time left as "14:05", rounding up so a code never shows 0:00 while it still works. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
}

/** Shortens a colon-separated fingerprint to its first and last 3 bytes, enough to compare by eye. */
export function shortFingerprint(fingerprint: string): string {
  const parts = fingerprint.split(':');
  if (parts.length <= 6) return fingerprint;
  return `${parts.slice(0, 3).join(':')}…${parts.slice(-3).join(':')}`;
}

/** "Never connected", "Connected just now" or "Connected 12m ago", from an ISO time. */
export function formatLastConnected(iso: string | null, now: number): string {
  if (!iso) return 'Never connected';
  const seconds = Math.floor((now - Date.parse(iso)) / 1000);
  if (Number.isNaN(seconds)) return 'Never connected';
  if (seconds < 60) return 'Connected just now';
  return `Connected ${formatUptime(seconds)} ago`;
}
