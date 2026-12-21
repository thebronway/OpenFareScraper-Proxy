import crypto from 'node:crypto';
import type { Db } from '@/db/index';
import { getAuthConfig } from '@/db/authConfig';
import {
  deleteExpiredSessions,
  deleteSessionByHash,
  findActiveSession,
  insertSession,
  touchSession,
} from '@/db/adminSessions';

export const SESSION_COOKIE_NAME = 'ofsp_admin_session';
export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Writes last_active_at at most once a minute per session. */
const TOUCH_INTERVAL_MS = 60 * 1000;
const TOKEN_BYTES = 32;
const USER_AGENT_MAX_LENGTH = 512;

export interface CurrentSession {
  id: number;
  username: string;
}

export function hashSessionToken(token: string): string {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

/** Creates a session and returns the raw token for the cookie. Only its hash is stored. */
export function createSession(
  db: Db,
  input: { username: string; ipAddress: string; userAgent: string | null; now: number }
): { token: string; expiresAt: number } {
  deleteExpiredSessions(db, input.now);
  const token = crypto.randomBytes(TOKEN_BYTES).toString('hex');
  const expiresAt = input.now + SESSION_TTL_MS;
  insertSession(db, {
    tokenHash: hashSessionToken(token),
    username: input.username,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent ? input.userAgent.slice(0, USER_AGENT_MAX_LENGTH) : null,
    now: input.now,
    expiresAt,
  });
  return { token, expiresAt };
}

/** Returns the signed-in session for a cookie value, or null. No session is valid before a password is set. */
export function getSessionFromToken(
  db: Db,
  token: string | undefined,
  now: number
): CurrentSession | null {
  if (!token || !/^[0-9a-f]{64}$/.test(token)) return null;
  if (!getAuthConfig(db).passwordHash) return null;
  const session = findActiveSession(db, hashSessionToken(token), now);
  if (!session) return null;
  if (now - session.lastActiveAt >= TOUCH_INTERVAL_MS) {
    touchSession(db, session.id, now);
  }
  return { id: session.id, username: session.username };
}

export function revokeSessionToken(db: Db, token: string | undefined): void {
  if (!token) return;
  deleteSessionByHash(db, hashSessionToken(token));
}
