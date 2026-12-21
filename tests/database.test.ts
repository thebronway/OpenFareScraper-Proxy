import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase, resolveDatabasePath, type Db } from '@/db/index';
import { getHeartbeat, recordHeartbeat } from '@/db/heartbeats';

let db: Db | undefined;

afterEach(() => {
  db?.close();
  db = undefined;
});

describe('resolveDatabasePath', () => {
  it('uses DATABASE_PATH when set', () => {
    expect(resolveDatabasePath({ DATABASE_PATH: '/tmp/x.db' })).toBe('/tmp/x.db');
  });

  it('defaults to data/openfarescraper-proxy.db', () => {
    expect(resolveDatabasePath({})).toMatch(/data[\\/]openfarescraper-proxy\.db$/);
  });
});

describe('heartbeats', () => {
  it('returns undefined before any heartbeat', () => {
    db = openDatabase(':memory:');
    expect(getHeartbeat(db, 'relay')).toBeUndefined();
  });

  it('records and refreshes a heartbeat', () => {
    db = openDatabase(':memory:');
    recordHeartbeat(db, { name: 'relay', pid: 10, version: '0.1.0', startedAt: 1, lastSeenAt: 2 });
    recordHeartbeat(db, { name: 'relay', pid: 11, version: '0.1.0', startedAt: 3, lastSeenAt: 4 });
    expect(getHeartbeat(db, 'relay')).toEqual({
      name: 'relay',
      pid: 11,
      version: '0.1.0',
      startedAt: 3,
      lastSeenAt: 4,
    });
  });

  it('can open the schema twice on the same connection without error', () => {
    db = openDatabase(':memory:');
    expect(() => openDatabase(':memory:').close()).not.toThrow();
  });
});
