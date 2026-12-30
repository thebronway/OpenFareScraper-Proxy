import { EventEmitter } from 'node:events';
import type net from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSiteAccess } from '@/db/adminSettings';
import { addBlockedDomains, getBlockedDomains, localDay, MAX_BLOCKED_HOSTS_PER_DAY } from '@/db/blockedDomains';
import { openDatabase, type Db } from '@/db/index';
import { SiteRules } from '@/relay/siteRules';

const DAY_MS = 24 * 60 * 60_000;
const NOW = new Date(2026, 11, 29, 12).getTime();
let db: Db;

beforeEach(() => {
  db = openDatabase(':memory:');
});
afterEach(() => {
  if (db.open) db.close();
  vi.restoreAllMocks();
});

function rules() {
  const lookup = vi.fn().mockResolvedValue(['93.184.215.14']);
  const connect = () => {
    const socket = Object.assign(new EventEmitter(), { destroy: vi.fn() }) as unknown as net.Socket;
    setTimeout(() => socket.emit('connect'), 0);
    return socket;
  };
  return { site: new SiteRules(db, { lookup, connect }, () => NOW), lookup };
}

describe('SiteRules', () => {
  it('applies a changed setting to the next connection', async () => {
    const { site } = rules();
    expect(await site.open('example.com:443')).toMatchObject({ ok: false, reason: 'site not allowed' });
    expect(await site.open('www.kayak.com:443')).toMatchObject({ ok: true });
    setSiteAccess(db, 'any_public', 1);
    expect(await site.open('example.com:443')).toMatchObject({ ok: true });
    setSiteAccess(db, 'flight_sites', 2);
    expect(await site.open('example.com:443')).toMatchObject({ ok: false, reason: 'site not allowed' });
  });

  it('still refuses local addresses when any public site is allowed', async () => {
    const { site, lookup } = rules();
    setSiteAccess(db, 'any_public', 1);
    lookup.mockResolvedValue(['192.168.1.1']);
    expect(await site.open('router.example:443')).toMatchObject({ ok: false, reason: 'private network' });
    expect(await site.open('127.0.0.1:443')).toMatchObject({ ok: false, reason: 'loopback' });
  });

  it('allows flight sites only when the setting cannot be read', async () => {
    const { site } = rules();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    setSiteAccess(db, 'any_public', 1);
    db.close();
    expect(await site.open('example.com:443')).toMatchObject({ ok: false, reason: 'site not allowed' });
  });

  it('asks for tunnels to be closed once, after going back to flight sites only', async () => {
    const { site } = rules();
    expect(site.mustCloseTunnels()).toBe(false);
    setSiteAccess(db, 'any_public', 1);
    // Only the connection sees the setting before it changes back
    await site.open('example.com:443');
    setSiteAccess(db, 'flight_sites', 2);
    expect(site.mustCloseTunnels()).toBe(true);
    expect(site.mustCloseTunnels()).toBe(false);
  });

  it('records blocked hostnames when flushed, and no other refusals', async () => {
    const { site } = rules();
    await site.open('example.com:443');
    await site.open('example.com:443');
    await site.open('www.google.com:80');
    expect(getBlockedDomains(db)).toEqual([]);
    site.flush();
    site.flush();
    expect(getBlockedDomains(db)).toEqual([{ day: '2026-12-29', host: 'example.com', count: 2, lastBlockedAt: NOW }]);
  });
});

describe('blocked domains table', () => {
  it('adds to the same day and starts a new count the next day', () => {
    addBlockedDomains(db, new Map([['a.example', 1]]), NOW);
    addBlockedDomains(db, new Map([['a.example', 2]]), NOW + 1);
    addBlockedDomains(db, new Map([['a.example', 5]]), NOW + DAY_MS);
    expect(getBlockedDomains(db).map(({ day, count }) => [day, count])).toEqual([['2026-12-30', 5], ['2026-12-29', 3]]);
  });

  it('deletes days older than 30 days', () => {
    addBlockedDomains(db, new Map([['old.example', 1]]), NOW - 30 * DAY_MS);
    addBlockedDomains(db, new Map([['kept.example', 1]]), NOW - 29 * DAY_MS);
    addBlockedDomains(db, new Map([['new.example', 1]]), NOW);
    expect(getBlockedDomains(db).map(({ host }) => host)).toEqual(['new.example', 'kept.example']);
  });

  it('stops adding hostnames at the daily cap but keeps counting known ones', () => {
    addBlockedDomains(db, new Map(Array.from({ length: MAX_BLOCKED_HOSTS_PER_DAY + 5 }, (_, i) => [`h${i}.example`, 1])), NOW);
    addBlockedDomains(db, new Map([['h0.example', 1], ['late.example', 1]]), NOW);
    const rows = getBlockedDomains(db);
    expect(rows).toHaveLength(MAX_BLOCKED_HOSTS_PER_DAY);
    expect(rows[0]).toMatchObject({ host: 'h0.example', count: 2 });
  });

  it('uses the local calendar day', () => {
    expect(localDay(new Date(2026, 0, 5, 23, 59).getTime())).toBe('2026-01-05');
  });
});
