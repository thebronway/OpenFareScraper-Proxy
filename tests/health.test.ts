import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { recordHeartbeat } from '@/db/heartbeats';
import { getHealth, HEARTBEAT_STALE_MS, RELAY_PROCESS_NAME } from '@/services/health';

let db: Db | undefined;

afterEach(() => {
  if (db?.open) db.close();
  db = undefined;
});

const NOW = 1_800_000_000_000;

function beatAt(target: Db, lastSeenAt: number) {
  recordHeartbeat(target, {
    name: RELAY_PROCESS_NAME,
    pid: 1,
    version: '0.1.0',
    startedAt: lastSeenAt,
    lastSeenAt,
  });
}

describe('getHealth', () => {
  it('is ok with a recent relay heartbeat', () => {
    db = openDatabase(':memory:');
    beatAt(db, NOW - 5_000);
    const result = getHealth(db, '0.1.0', NOW);
    expect(result.httpStatus).toBe(200);
    expect(result.body).toEqual({
      status: 'ok',
      version: '0.1.0',
      relay: { status: 'running', lastSeenAt: new Date(NOW - 5_000).toISOString() },
    });
  });

  it('is ok at exactly the stale limit', () => {
    db = openDatabase(':memory:');
    beatAt(db, NOW - HEARTBEAT_STALE_MS);
    expect(getHealth(db, '0.1.0', NOW).httpStatus).toBe(200);
  });

  it('returns 503 when the heartbeat is stale', () => {
    db = openDatabase(':memory:');
    beatAt(db, NOW - HEARTBEAT_STALE_MS - 1);
    const result = getHealth(db, '0.1.0', NOW);
    expect(result.httpStatus).toBe(503);
    expect(result.body.status).toBe('error');
    expect(result.body.relay.status).toBe('stale');
  });

  it('returns 503 when the relay has never reported', () => {
    db = openDatabase(':memory:');
    const result = getHealth(db, '0.1.0', NOW);
    expect(result.httpStatus).toBe(503);
    expect(result.body.relay).toEqual({ status: 'missing', lastSeenAt: null });
  });

  it('returns 503 without details when the database fails', () => {
    db = openDatabase(':memory:');
    db.close();
    const result = getHealth(db, '0.1.0', NOW);
    expect(result.httpStatus).toBe(503);
    expect(result.body).toEqual({
      status: 'error',
      version: '0.1.0',
      relay: { status: 'unknown', lastSeenAt: null },
    });
  });
});
