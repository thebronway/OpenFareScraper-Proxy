import { EventEmitter } from 'node:events';
import type net from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { nextLocalMidnight, reachedLimit } from '@/config/dailyLimits';
import { DAILY_USAGE_KEEP_DAYS, getDailyUsage, saveDailyUsage } from '@/db/dailyUsage';
import { openDatabase, type Db } from '@/db/index';
import { setDailyLimits, setPaused } from '@/db/relayControls';
import type { ConnectOutcome } from '@/relay/destinations/connectDestination';
import { UsageGuard } from '@/relay/usageGuard';
import { getStatusReport } from '@/services/status/statusReport';

const TARGET = 'www.google.com:443';
const TODAY = '2026-12-30';
let now: number;
let db: Db;

type FakeSocket = net.Socket & { bytesRead: number; bytesWritten: number };

function fakeSocket(): FakeSocket {
  const socket = Object.assign(new EventEmitter(), { bytesRead: 0, bytesWritten: 0, destroyed: false });
  return Object.assign(socket, {
    destroy: () => {
      if (socket.destroyed) return;
      socket.destroyed = true;
      socket.emit('close');
    },
  }) as unknown as FakeSocket;
}

const opened = (socket: net.Socket): ConnectOutcome => ({ ok: true, socket, host: 'www.google.com', address: '142.250.80.4', port: 443 });

/** A guard whose destinations always open, and the sockets it opened. */
function guard() {
  const sockets: FakeSocket[] = [];
  const openAllowed = vi.fn(async (_authority: string): Promise<ConnectOutcome> => {
    const socket = fakeSocket();
    sockets.push(socket);
    return opened(socket);
  });
  return { usage: new UsageGuard(db, openAllowed, () => now), sockets, openAllowed };
}

beforeEach(() => {
  now = new Date(2026, 11, 30, 12).getTime();
  db = openDatabase(':memory:');
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
});
afterEach(() => {
  if (db.open) db.close();
  vi.restoreAllMocks();
});

describe('pause', () => {
  it('refuses new connections, closes open ones, and relays again when resumed', async () => {
    const { usage, sockets, openAllowed } = guard();
    await usage.open(TARGET);
    setPaused(db, true, now);
    expect(await usage.open(TARGET)).toEqual({ ok: false, reason: 'paused', message: 'The host has paused this relay.' });
    expect(openAllowed).toHaveBeenCalledTimes(1);
    usage.check();
    expect(sockets[0].destroyed).toBe(true);
    setPaused(db, false, now);
    usage.check();
    expect(await usage.open(TARGET)).toMatchObject({ ok: true });
  });

  it('closes a connection that was still opening when the relay was paused', async () => {
    const socket = fakeSocket();
    let finish: (outcome: ConnectOutcome) => void = () => undefined;
    const usage = new UsageGuard(db, () => new Promise((resolve) => (finish = resolve)), () => now);
    const pending = usage.open(TARGET);
    setPaused(db, true, now);
    finish(opened(socket));
    expect(await pending).toMatchObject({ ok: false, reason: 'paused' });
    expect(socket.destroyed).toBe(true);
    usage.check();
    expect(getDailyUsage(db, TODAY).connections).toBe(0);
  });

  it('keeps the last settings when they cannot be read, and refuses if there are none', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const paused = guard();
    setPaused(db, true, now);
    paused.usage.check();
    const never = guard();
    db.close();
    expect(await paused.usage.open(TARGET)).toMatchObject({ ok: false, reason: 'paused' });
    expect(await never.usage.open(TARGET)).toMatchObject({ ok: false, reason: 'settings unavailable' });
  });
});

describe('connection limit', () => {
  it('refuses new connections at the limit, keeps open ones, and says when it resets', async () => {
    setDailyLimits(db, { connections: 2, dataMb: null }, now);
    const { usage, sockets } = guard();
    await usage.open(TARGET);
    await usage.open(TARGET);
    expect(await usage.open(TARGET)).toEqual({
      ok: false,
      reason: 'connection limit reached',
      message: "The relay has reached the host's daily limit of 2 connections. It resets at midnight, relay time.",
      retryAfterSeconds: 12 * 60 * 60,
    });
    usage.check();
    expect(sockets.some((socket) => socket.destroyed)).toBe(false);
  });

  it('holds when connections arrive together', async () => {
    setDailyLimits(db, { connections: 3, dataMb: null }, now);
    const { usage, openAllowed } = guard();
    const outcomes = await Promise.all(Array.from({ length: 10 }, () => usage.open(TARGET)));
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(3);
    expect(openAllowed).toHaveBeenCalledTimes(3);
  });

  it('does not count refused or failed connections', async () => {
    const refused = new UsageGuard(db, async () => ({ ok: false, reason: 'site not allowed' }), () => now);
    await refused.open(TARGET);
    refused.check();
    const failed = new UsageGuard(db, async () => Promise.reject(new Error('boom')), () => now);
    await expect(failed.open(TARGET)).rejects.toThrow('boom');
    failed.check();
    expect(getDailyUsage(db, TODAY).connections).toBe(0);
  });

  it('applies a limit lowered below the usage so far', async () => {
    const { usage } = guard();
    await usage.open(TARGET);
    await usage.open(TARGET);
    setDailyLimits(db, { connections: 1, dataMb: null }, now);
    expect(await usage.open(TARGET)).toMatchObject({ ok: false, reason: 'connection limit reached' });
  });
});

describe('data limit', () => {
  it('counts each byte twice, closes open tunnels at the limit and refuses new ones', async () => {
    setDailyLimits(db, { connections: null, dataMb: 1 }, now);
    const { usage, sockets } = guard();
    await usage.open(TARGET);
    sockets[0].bytesRead = 400_000;
    sockets[0].bytesWritten = 99_999;
    usage.check();
    expect(getDailyUsage(db, TODAY)).toEqual({ connections: 1, bytes: 999_998 });
    expect(sockets[0].destroyed).toBe(false);
    sockets[0].bytesWritten = 100_000;
    usage.check();
    expect(sockets[0].destroyed).toBe(true);
    expect(await usage.open(TARGET)).toMatchObject({ ok: false, reason: 'data limit reached', retryAfterSeconds: 12 * 60 * 60 });
  });

  it('counts what passed just before a tunnel closed', async () => {
    const { usage, sockets } = guard();
    await usage.open(TARGET);
    sockets[0].bytesRead = 10;
    sockets[0].destroy();
    usage.check();
    usage.check();
    expect(getDailyUsage(db, TODAY).bytes).toBe(20);
  });
});

describe('days and restarts', () => {
  it('carries on from the saved usage after a restart', async () => {
    setDailyLimits(db, { connections: 1, dataMb: null }, now);
    const first = guard();
    await first.usage.open(TARGET);
    first.usage.save();
    expect(await guard().usage.open(TARGET)).toMatchObject({ ok: false, reason: 'connection limit reached' });
  });

  it('starts again at midnight, counting only new traffic on a tunnel left open', async () => {
    setDailyLimits(db, { connections: 1, dataMb: null }, now);
    const { usage, sockets } = guard();
    await usage.open(TARGET);
    sockets[0].bytesRead = 100;
    usage.check();
    now = new Date(2026, 11, 31, 0, 0, 1).getTime();
    sockets[0].bytesRead = 150;
    expect(await usage.open(TARGET)).toMatchObject({ ok: true });
    usage.check();
    expect(getDailyUsage(db, TODAY)).toEqual({ connections: 1, bytes: 200 });
    expect(getDailyUsage(db, '2026-12-31')).toEqual({ connections: 1, bytes: 100 });
  });

  it('keeps 30 days', () => {
    for (let day = 1; day <= 31; day += 1) saveDailyUsage(db, `2026-10-${String(day).padStart(2, '0')}`, { connections: day, bytes: 0 });
    expect(db.prepare('SELECT COUNT(*) AS n FROM daily_usage').get()).toEqual({ n: DAILY_USAGE_KEEP_DAYS });
    expect(getDailyUsage(db, '2026-10-01').connections).toBe(0);
  });

  it('finds the next midnight across a month end', () => {
    expect(nextLocalMidnight(new Date(2026, 11, 31, 23, 59).getTime())).toBe(new Date(2027, 0, 1).getTime());
  });
});

describe('status', () => {
  it('reports the pause, limits, usage today and the limit reached', () => {
    setPaused(db, true, now);
    setDailyLimits(db, { connections: 5, dataMb: 1 }, now);
    saveDailyUsage(db, TODAY, { connections: 5, bytes: 10 });
    expect(getStatusReport(db, '0.0.0', now).usage).toEqual({
      paused: true,
      limits: { connections: 5, dataMb: 1 },
      today: { connections: 5, bytes: 10 },
      limitReached: 'connections',
      resetsAt: new Date(2026, 11, 31).toISOString(),
    });
  });

  it('puts the data limit before the connection limit', () => {
    expect(reachedLimit({ connections: 5, bytes: 1_000_000 }, { connections: 5, dataMb: 1 })).toBe('data');
    expect(reachedLimit({ connections: 9, bytes: 9 }, { connections: null, dataMb: null })).toBeNull();
  });
});
