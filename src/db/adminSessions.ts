import type { Db } from './index';

export interface AdminSession {
  id: number;
  username: string;
  ipAddress: string;
  userAgent: string | null;
  createdAt: number;
  lastActiveAt: number;
  expiresAt: number;
}

interface AdminSessionRow {
  id: number;
  username: string;
  ip_address: string;
  user_agent: string | null;
  created_at: number;
  last_active_at: number;
  expires_at: number;
}

export interface NewAdminSession {
  tokenHash: string;
  username: string;
  ipAddress: string;
  userAgent: string | null;
  now: number;
  expiresAt: number;
}

function toSession(row: AdminSessionRow): AdminSession {
  return {
    id: row.id,
    username: row.username,
    ipAddress: row.ip_address,
    userAgent: row.user_agent,
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at,
    expiresAt: row.expires_at,
  };
}

export function insertSession(db: Db, session: NewAdminSession): number {
  const result = db
    .prepare(
      `INSERT INTO admin_sessions
         (token_hash, username, ip_address, user_agent, created_at, last_active_at, expires_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      session.tokenHash,
      session.username,
      session.ipAddress,
      session.userAgent,
      session.now,
      session.now,
      session.expiresAt
    );
  return Number(result.lastInsertRowid);
}

/** Returns the session for a token hash, or undefined if there is none or it has expired. */
export function findActiveSession(db: Db, tokenHash: string, now: number): AdminSession | undefined {
  const row = db
    .prepare(
      `SELECT id, username, ip_address, user_agent, created_at, last_active_at, expires_at
       FROM admin_sessions WHERE token_hash = ? AND expires_at > ?`
    )
    .get(tokenHash, now) as AdminSessionRow | undefined;
  return row ? toSession(row) : undefined;
}

export function touchSession(db: Db, id: number, now: number): void {
  db.prepare('UPDATE admin_sessions SET last_active_at = ? WHERE id = ?').run(now, id);
}

export function deleteSessionByHash(db: Db, tokenHash: string): void {
  db.prepare('DELETE FROM admin_sessions WHERE token_hash = ?').run(tokenHash);
}

/** Signs out every session except one. Returns how many were removed. */
export function deleteOtherSessions(db: Db, keepId: number): number {
  return db.prepare('DELETE FROM admin_sessions WHERE id != ?').run(keepId).changes;
}

export function renameSessions(db: Db, username: string): void {
  db.prepare('UPDATE admin_sessions SET username = ?').run(username);
}

export function deleteAllSessions(db: Db): number {
  return db.prepare('DELETE FROM admin_sessions').run().changes;
}

export function deleteExpiredSessions(db: Db, now: number): number {
  return db.prepare('DELETE FROM admin_sessions WHERE expires_at <= ?').run(now).changes;
}
