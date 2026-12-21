import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { getPublicIpStatus } from '@/db/publicIpStatus';
import { PUBLIC_IP_MIN_INTERVAL_MS, refreshPublicIp } from '@/services/status/publicIpRefresh';
import { DEFAULT_PUBLIC_IP_LOOKUP_URL, getLookupSettings } from '@/services/status/publicIpSettings';

let db: Db;
const NOW = 1_800_000_000_000;
const settings = getLookupSettings({});

beforeEach(() => {
  db = openDatabase(':memory:');
});
afterEach(() => db.close());

describe('refreshPublicIp', () => {
  it('records a successful lookup', async () => {
    const lookup = vi.fn().mockResolvedValue('203.0.113.7');
    await expect(refreshPublicIp(db, { now: NOW, settings, lookup })).resolves.toBe('updated');
    expect(lookup).toHaveBeenCalledWith(DEFAULT_PUBLIC_IP_LOOKUP_URL);
    expect(getPublicIpStatus(db)).toEqual({
      ip: '203.0.113.7',
      serviceUrl: DEFAULT_PUBLIC_IP_LOOKUP_URL,
      checkedAt: NOW,
      lastAttemptAt: NOW,
      error: null,
    });
  });

  it('reads the settings from the environment by default', async () => {
    const lookup = vi.fn().mockResolvedValue('203.0.113.7');
    vi.stubEnv('PUBLIC_IP_LOOKUP_URL', 'https://ifconfig.me/ip');
    try {
      await refreshPublicIp(db, { now: NOW, lookup });
    } finally {
      vi.unstubAllEnvs();
    }
    expect(lookup).toHaveBeenCalledWith('https://ifconfig.me/ip');
  });

  it('keeps the last address when a lookup fails', async () => {
    await refreshPublicIp(db, { now: NOW, settings, lookup: async () => '203.0.113.7' });
    const later = NOW + PUBLIC_IP_MIN_INTERVAL_MS;
    const outcome = await refreshPublicIp(db, {
      now: later,
      settings,
      lookup: async () => {
        throw new Error('The lookup service answered HTTP 500.');
      },
    });
    expect(outcome).toBe('failed');
    expect(getPublicIpStatus(db)).toMatchObject({
      ip: '203.0.113.7',
      checkedAt: NOW,
      lastAttemptAt: later,
      error: 'The lookup service answered HTTP 500.',
    });
  });

  it('waits at least a minute between lookups', async () => {
    const lookup = vi.fn().mockResolvedValue('203.0.113.7');
    await refreshPublicIp(db, { now: NOW, settings, lookup });
    await expect(refreshPublicIp(db, { now: NOW + PUBLIC_IP_MIN_INTERVAL_MS - 1, settings, lookup })).resolves.toBe('too_soon');
    await expect(refreshPublicIp(db, { now: NOW + PUBLIC_IP_MIN_INTERVAL_MS, settings, lookup })).resolves.toBe('updated');
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it('shares one lookup between callers', async () => {
    let finish: (ip: string) => void = () => {};
    const lookup = vi.fn(() => new Promise<string>((resolve) => (finish = resolve)));
    const first = refreshPublicIp(db, { now: NOW, settings, lookup });
    const second = refreshPublicIp(db, { now: NOW, settings, lookup });
    finish('203.0.113.7');
    await expect(Promise.all([first, second])).resolves.toEqual(['updated', 'updated']);
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('records an invalid PUBLIC_IP_LOOKUP_URL as the error, without a lookup', async () => {
    const lookup = vi.fn();
    const invalid = getLookupSettings({ PUBLIC_IP_LOOKUP_URL: 'http://api.ipify.org/' });
    await expect(refreshPublicIp(db, { now: NOW, settings: invalid, lookup })).resolves.toBe('failed');
    expect(lookup).not.toHaveBeenCalled();
    expect(getPublicIpStatus(db)?.error).toContain('PUBLIC_IP_LOOKUP_URL is not valid');
  });

  it('does nothing and clears the result when the lookup is off', async () => {
    await refreshPublicIp(db, { now: NOW, settings, lookup: async () => '203.0.113.7' });
    const lookup = vi.fn();
    const off = getLookupSettings({ PUBLIC_IP_LOOKUP: 'false' });
    await expect(refreshPublicIp(db, { now: NOW + PUBLIC_IP_MIN_INTERVAL_MS, settings: off, lookup })).resolves.toBe('disabled');
    expect(lookup).not.toHaveBeenCalled();
    expect(getPublicIpStatus(db)).toBeUndefined();
  });
});
