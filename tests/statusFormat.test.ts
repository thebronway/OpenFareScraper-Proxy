import { describe, expect, it } from 'vitest';
import { formatClock, formatCountdown, formatTimestamp, formatUptime, lookupHost } from '@/components/admin/statusFormat';

describe('formatUptime', () => {
  it.each([
    [0, '0s'],
    [59, '59s'],
    [60, '1m'],
    [3599, '59m'],
    [3600, '1h 0m'],
    [11_520, '3h 12m'],
    [86_400, '1d 0h'],
    [187_200, '2d 4h'],
  ])('%i seconds is %s', (seconds, text) => {
    expect(formatUptime(seconds)).toBe(text);
  });
});

describe('formatTimestamp', () => {
  it('formats in the given timezone, in en-US', () => {
    expect(formatTimestamp('2026-12-21T19:43:05.000Z', 'America/New_York')).toBe('12/21/2026, 2:43:05 PM');
  });

  it('falls back to UTC for an invalid timezone, and to a dash for a missing time', () => {
    expect(formatTimestamp('2026-12-21T19:43:05.000Z', 'Not/AZone')).toBe('12/21/2026, 7:43:05 PM');
    expect(formatTimestamp(null, 'UTC')).toBe('—');
    expect(formatTimestamp('garbage', 'UTC', '12h', 'never')).toBe('never');
  });

  it('uses a 24-hour clock when asked', () => {
    expect(formatTimestamp('2026-12-21T19:43:05.000Z', 'America/New_York', '24h')).toBe('12/21/2026, 14:43:05');
    expect(formatTimestamp('2026-12-21T05:03:05.000Z', 'UTC', '24h')).toBe('12/21/2026, 05:03:05');
    expect(formatTimestamp('2026-12-21T00:03:05.000Z', 'UTC', '24h')).toBe('12/21/2026, 00:03:05');
    expect(formatTimestamp('2026-12-21T00:03:05.000Z', 'UTC', '12h')).toBe('12/21/2026, 12:03:05 AM');
  });
});

describe('formatClock', () => {
  const date = new Date('2026-12-21T19:43:05.000Z');

  it('formats the live clock in 12-hour and 24-hour time', () => {
    expect(formatClock(date, 'America/New_York', '12h')).toBe('Mon, Dec 21, 2026, 2:43:05 PM');
    expect(formatClock(date, 'America/New_York', '24h')).toBe('Mon, Dec 21, 2026, 14:43:05');
  });

  it('falls back to UTC for an invalid timezone', () => {
    expect(formatClock(date, 'Not/AZone', '24h')).toBe('Mon, Dec 21, 2026, 19:43:05');
  });
});

describe('lookupHost', () => {
  it('returns the host of a URL', () => {
    expect(lookupHost('https://api.ipify.org/?format=json')).toBe('api.ipify.org');
    expect(lookupHost('https://example.com:8443/ip')).toBe('example.com:8443');
    expect(lookupHost(null)).toBeNull();
    expect(lookupHost('nope')).toBeNull();
  });
});

describe('formatCountdown', () => {
  it.each([
    [15 * 60 * 1000, '15:00'],
    [61_000, '1:01'],
    [500, '0:01'],
    [0, '0:00'],
    [-5000, '0:00'],
  ])('formats %i ms as %s', (ms, expected) => {
    expect(formatCountdown(ms)).toBe(expected);
  });
});
