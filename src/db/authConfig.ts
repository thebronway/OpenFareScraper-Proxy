import type { Db } from './index';

export interface AuthConfig {
  username: string;
  passwordHash: string | null;
  passwordSalt: string | null;
}

interface AuthConfigRow {
  username: string;
  password_hash: string | null;
  password_salt: string | null;
}

export function getAuthConfig(db: Db): AuthConfig {
  const row = db
    .prepare('SELECT username, password_hash, password_salt FROM auth_config WHERE id = 1')
    .get() as AuthConfigRow | undefined;
  return {
    username: row?.username ?? 'admin',
    passwordHash: row?.password_hash ?? null,
    passwordSalt: row?.password_salt ?? null,
  };
}

/**
 * Sets the first admin credentials. Returns false if a password is already set, so two
 * setup requests racing each other cannot both succeed.
 */
export function setInitialCredentials(
  db: Db,
  username: string,
  passwordHash: string,
  passwordSalt: string,
  now: number
): boolean {
  const result = db
    .prepare(
      `UPDATE auth_config
       SET username = ?, password_hash = ?, password_salt = ?, updated_at = ?
       WHERE id = 1 AND password_hash IS NULL`
    )
    .run(username, passwordHash, passwordSalt, now);
  return result.changes === 1;
}

/** Replaces the admin password, keeping the username. Used by the reset command. */
export function replacePassword(db: Db, passwordHash: string, passwordSalt: string, now: number): void {
  db.prepare(
    `UPDATE auth_config SET password_hash = ?, password_salt = ?, updated_at = ? WHERE id = 1`
  ).run(passwordHash, passwordSalt, now);
}

/** Replaces the username and password. Used by the credentials card. */
export function updateCredentials(db: Db, username: string, passwordHash: string, passwordSalt: string, now: number): void {
  db.prepare(
    `UPDATE auth_config SET username = ?, password_hash = ?, password_salt = ?, updated_at = ? WHERE id = 1`
  ).run(username, passwordHash, passwordSalt, now);
}
