import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { setInitialCredentials } from '@/db/authConfig';
import {
  createSession,
  getSessionFromToken,
  hashSessionToken,
  revokeSessionToken,
  SESSION_TTL_MS,
} from '@/services/auth/sessions';

let db: Db;
const NOW = 1_800_000_000_000;

beforeEach(() => {
  db = openDatabase(':memory:');
  setInitialCredentials(db, 'admin', 'a'.repeat(128), 'b'.repeat(32), NOW);
});

afterEach(() => db.close());

function lastActive(): number {
  return (db.prepare('SELECT last_active_at AS t FROM admin_sessions').get() as { t: number }).t;
}

describe('sessions', () => {
  it('creates a session that the token finds, storing only the hash', () => {
    const { token, expiresAt } = createSession(db, {
      username: 'admin',
      ipAddress: '10.0.0.5',
      userAgent: 'Test',
      now: NOW,
    });
    expect(token).toMatch(/^[0-9a-f]{64}$/);
    expect(expiresAt).toBe(NOW + SESSION_TTL_MS);
    const stored = db.prepare('SELECT token_hash, ip_address FROM admin_sessions').get() as {
      token_hash: string;
      ip_address: string;
    };
    expect(stored.token_hash).toBe(hashSessionToken(token));
    expect(stored.token_hash).not.toBe(token);
    expect(stored.ip_address).toBe('10.0.0.5');
    expect(getSessionFromToken(db, token, NOW + 1000)).toMatchObject({ username: 'admin' });
  });

  it('rejects missing, malformed, unknown and expired tokens', () => {
    const { token } = createSession(db, { username: 'admin', ipAddress: 'x', userAgent: null, now: NOW });
    expect(getSessionFromToken(db, undefined, NOW)).toBeNull();
    expect(getSessionFromToken(db, 'short', NOW)).toBeNull();
    expect(getSessionFromToken(db, 'f'.repeat(64), NOW)).toBeNull();
    expect(getSessionFromToken(db, token, NOW + SESSION_TTL_MS)).toBeNull();
  });

  it('accepts no session while no password is set', () => {
    const fresh = openDatabase(':memory:');
    const { token } = createSession(fresh, { username: 'admin', ipAddress: 'x', userAgent: null, now: NOW });
    expect(getSessionFromToken(fresh, token, NOW)).toBeNull();
    fresh.close();
  });

  it('updates last activity at most once a minute', () => {
    const { token } = createSession(db, { username: 'admin', ipAddress: 'x', userAgent: null, now: NOW });
    getSessionFromToken(db, token, NOW + 30_000);
    expect(lastActive()).toBe(NOW);
    getSessionFromToken(db, token, NOW + 60_000);
    expect(lastActive()).toBe(NOW + 60_000);
  });

  it('revokes a session', () => {
    const { token } = createSession(db, { username: 'admin', ipAddress: 'x', userAgent: null, now: NOW });
    revokeSessionToken(db, token);
    expect(getSessionFromToken(db, token, NOW)).toBeNull();
  });

  it('removes expired sessions when a new one is created', () => {
    createSession(db, { username: 'admin', ipAddress: 'x', userAgent: null, now: NOW });
    createSession(db, { username: 'admin', ipAddress: 'x', userAgent: null, now: NOW + SESSION_TTL_MS + 1 });
    const count = (db.prepare('SELECT COUNT(*) AS n FROM admin_sessions').get() as { n: number }).n;
    expect(count).toBe(1);
  });
});
