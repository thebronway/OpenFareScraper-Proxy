import { describe, expect, it } from 'vitest';
import { formatTimestamp, formatUptime, lookupHost } from '@/components/admin/statusFormat';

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
    expect(formatTimestamp('garbage', 'UTC', 'never')).toBe('never');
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
