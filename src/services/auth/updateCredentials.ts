import type { Db } from '@/db/index';
import { deleteOtherSessions, renameSessions } from '@/db/adminSessions';
import { getAuthConfig, updateCredentials } from '@/db/authConfig';
import { checkLockout, clearFailures, recordFailure } from './loginLimiter';
import { hashPassword, verifyPassword } from './password';
import { getSessionFromToken } from './sessions';

export interface UpdateCredentialsInput {
  username: string;
  currentPassword: string;
  newPassword: string;
}

export interface UpdateCredentialsContext {
  clientAddress: string;
  sessionToken: string | undefined;
  now: number;
}

export type UpdateCredentialsResult =
  | { ok: true; username: string; sessionsRevoked: number }
  | { ok: false; status: 401 | 403 | 429; error: string; retryAfterSeconds?: number };

/**
 * Changes the admin username and password for a signed-in session. A wrong current password counts
 * toward the sign-in lockout, so a stolen session cannot be used to guess it. Every other session is
 * signed out; this one stays signed in.
 */
export async function updateAdminCredentials(
  db: Db,
  input: UpdateCredentialsInput,
  ctx: UpdateCredentialsContext
): Promise<UpdateCredentialsResult> {
  const session = getSessionFromToken(db, ctx.sessionToken, ctx.now);
  if (!session) return { ok: false, status: 401, error: 'Sign in to change the credentials.' };

  const lockout = checkLockout(db, ctx.clientAddress, ctx.now);
  if (!lockout.allowed) {
    return {
      ok: false,
      status: 429,
      error: `Too many failed attempts. Try again in ${lockout.retryAfterSeconds}s.`,
      retryAfterSeconds: lockout.retryAfterSeconds,
    };
  }

  const config = getAuthConfig(db);
  if (!config.passwordHash || !(await verifyPassword(input.currentPassword, config.passwordHash, config.passwordSalt))) {
    const after = recordFailure(db, ctx.clientAddress, ctx.now);
    console.warn(`[Auth] Failed credentials change from ${ctx.clientAddress}`);
    return {
      ok: false,
      status: 403,
      error: 'Current password is incorrect.',
      retryAfterSeconds: after.allowed ? undefined : after.retryAfterSeconds,
    };
  }

  const { passwordHash, passwordSalt } = await hashPassword(input.newPassword);
  const sessionsRevoked = db.transaction(() => {
    updateCredentials(db, input.username, passwordHash, passwordSalt, ctx.now);
    renameSessions(db, input.username);
    clearFailures(db, ctx.clientAddress);
    return deleteOtherSessions(db, session.id);
  })();
  console.log(`[Auth] Admin credentials changed from ${ctx.clientAddress}. ${sessionsRevoked} other session(s) signed out.`);
  return { ok: true, username: input.username, sessionsRevoked };
}
