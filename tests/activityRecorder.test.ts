import { EventEmitter } from 'node:events';
import type net from 'node:net';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MAX_REACHED_HOSTS_PER_DAY } from '@/db/activity';
import { addBlockedDomains } from '@/db/blockedDomains';
import { saveDailyUsage } from '@/db/dailyUsage';
import { openDatabase, type Db } from '@/db/index';
import { deletePairedInstance, insertPairedInstance, replacePairedCertificate } from '@/db/pairedInstances';
import { ActivityRecorder } from '@/relay/activityRecorder';

let now: number;
let db: Db;
let recorder: ActivityRecorder;

type FakeSocket = net.Socket & { bytesRead: number; bytesWritten: number };
const fakeSocket = () => Object.assign(new EventEmitter(), { bytesRead: 0, bytesWritten: 0 }) as unknown as FakeSocket;
const pair = (name: string, fingerprint: string) => insertPairedInstance(db, { name, certPem: 'c', fingerprint, pairedAt: 1, expiresAt: 2 });
const instances = () => db.prepare('SELECT day, name, connections, bytes FROM instance_usage ORDER BY day, instance_id').all();
const hosts = () => db.prepare('SELECT day, host, connections, bytes FROM reached_domains ORDER BY day, host').all();
const refusals = () => db.prepare('SELECT day, reason, count FROM refused_connections ORDER BY day, reason').all();

beforeEach(() => {
  now = new Date(2026, 11, 30, 12).getTime();
  db = openDatabase(':memory:');
  recorder = new ActivityRecorder(db, () => now);
});
afterEach(() => {
  if (db.open) db.close();
  vi.restoreAllMocks();
});

describe('ActivityRecorder', () => {
  it('counts connections and data per instance and per hostname, each byte twice', () => {
    pair('Home', 'A');
    pair('Dev', 'B');
    const [a, b] = [fakeSocket(), fakeSocket()];
    recorder.opened('A', 'www.google.com', a);
    recorder.opened('B', 'www.google.com', b);
    recorder.opened('B', 'www.kayak.com', fakeSocket());
    a.bytesRead = 100;
    recorder.flush();
    a.bytesWritten = 5;
    b.bytesRead = 1;
    b.emit('close');
    recorder.flush();
    recorder.flush();
    expect(instances()).toEqual([
      { day: '2026-12-30', name: 'Home', connections: 1, bytes: 210 },
      { day: '2026-12-30', name: 'Dev', connections: 2, bytes: 2 },
    ]);
    expect(hosts()).toEqual([
      { day: '2026-12-30', host: 'www.google.com', connections: 2, bytes: 212 },
      { day: '2026-12-30', host: 'www.kayak.com', connections: 1, bytes: 0 },
    ]);
  });

  it('counts refusals by reason', () => {
    recorder.refused('paused');
    recorder.refused('site not allowed');
    recorder.flush();
    recorder.refused('paused');
    recorder.flush();
    expect(refusals()).toEqual([
      { day: '2026-12-30', reason: 'paused', count: 2 },
      { day: '2026-12-30', reason: 'site not allowed', count: 1 },
    ]);
  });

  it('starts a new day at midnight for a tunnel left open', () => {
    pair('Home', 'A');
    const socket = fakeSocket();
    recorder.opened('A', 'www.google.com', socket);
    socket.bytesRead = 10;
    recorder.flush();
    now = new Date(2026, 11, 31, 0, 0, 1).getTime();
    socket.bytesRead = 15;
    recorder.flush();
    expect(instances()).toEqual([
      { day: '2026-12-30', name: 'Home', connections: 1, bytes: 20 },
      { day: '2026-12-31', name: 'Home', connections: 0, bytes: 10 },
    ]);
  });

  it('keeps one history through a re-pair, and keeps it after a revoke', () => {
    const { id } = pair('Home', 'A');
    recorder.opened('A', 'www.google.com', fakeSocket());
    replacePairedCertificate(db, id, { certPem: 'c', fingerprint: 'B', pairedAt: 1, expiresAt: 2 });
    recorder.opened('B', 'www.google.com', fakeSocket());
    deletePairedInstance(db, id);
    recorder.flush();
    expect(instances()).toEqual([{ day: '2026-12-30', name: 'Home', connections: 2, bytes: 0 }]);
  });

  it('keeps counts for the next flush when writing fails, without counting them twice', () => {
    recorder.refused('paused');
    db.exec('ALTER TABLE refused_connections RENAME TO away');
    expect(() => recorder.flush()).toThrow();
    db.exec('ALTER TABLE away RENAME TO refused_connections');
    recorder.flush();
    recorder.flush();
    expect(refusals()).toEqual([{ day: '2026-12-30', reason: 'paused', count: 1 }]);
  });

  it('does not throw into a tunnel when the database cannot be read', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    db.close();
    expect(() => recorder.opened('A', 'www.google.com', fakeSocket())).not.toThrow();
  });

  it('stops adding hostnames at the daily cap but keeps counting known ones', () => {
    for (let i = 0; i < MAX_REACHED_HOSTS_PER_DAY + 5; i += 1) recorder.opened('A', `h${i}.example`, fakeSocket());
    recorder.flush();
    recorder.opened('A', 'h0.example', fakeSocket());
    recorder.opened('A', 'late.example', fakeSocket());
    recorder.flush();
    expect(hosts()).toHaveLength(MAX_REACHED_HOSTS_PER_DAY);
    expect(hosts()[0]).toMatchObject({ host: 'h0.example', connections: 2 });
  });

  it('deletes days older than 30 from every table, even with nothing new to record', () => {
    const start = now;
    now = new Date(2026, 11, 1, 12).getTime();
    recorder.opened('A', 'kept.example', fakeSocket());
    recorder.flush();
    now = new Date(2026, 10, 30, 12).getTime();
    const old = new ActivityRecorder(db, () => now);
    pair('Home', 'A');
    old.opened('A', 'old.example', fakeSocket());
    old.refused('paused');
    old.flush();
    addBlockedDomains(db, new Map([['blocked.example', 1]]), now);
    saveDailyUsage(db, '2026-11-30', { connections: 1, bytes: 1 });
    now = start;
    recorder.flush();
    expect(hosts()).toEqual([{ day: '2026-12-01', host: 'kept.example', connections: 1, bytes: 0 }]);
    for (const table of ['instance_usage', 'refused_connections', 'blocked_domains', 'daily_usage']) {
      expect(db.prepare(`SELECT COUNT(*) AS n FROM ${table}`).get()).toEqual({ n: 0 });
    }
  });
});
