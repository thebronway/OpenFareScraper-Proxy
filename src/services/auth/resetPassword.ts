import type { Db } from '@/db/index';
import { getAuthConfig, replacePassword } from '@/db/authConfig';
import { deleteAllSessions } from '@/db/adminSessions';
import { deleteAllLoginAttempts } from '@/db/loginAttempts';
import { hashPassword } from './password';
import { findPasswordProblem } from './passwordRules';

export type ResetResult =
  | { ok: true; username: string; sessionsRevoked: number }
  | { ok: false; error: string };

/**
 * Replaces the admin password, signs out every session and clears sign-in lockouts.
 * Run from the host with docker exec, so only someone with access to the host can use it.
 */
export async function resetAdminPassword(
  db: Db,
  password: string,
  confirmPassword: string,
  now: number
): Promise<ResetResult> {
  const problem = findPasswordProblem(password);
  if (problem) return { ok: false, error: problem };
  if (password !== confirmPassword) return { ok: false, error: 'Passwords do not match.' };

  const { passwordHash, passwordSalt } = await hashPassword(password);
  const sessionsRevoked = db.transaction(() => {
    replacePassword(db, passwordHash, passwordSalt, now);
    deleteAllLoginAttempts(db);
    return deleteAllSessions(db);
  })();
  return { ok: true, username: getAuthConfig(db).username, sessionsRevoked };
}
