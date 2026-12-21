import type { Db } from '@/db/index';
import { getAuthConfig, setInitialCredentials } from '@/db/authConfig';
import { checkLockout, clearFailures, recordFailure } from './loginLimiter';
import { hashPassword, verifyPassword } from './password';
import { createSession, revokeSessionToken } from './sessions';
import { updateAdminCredentials } from './updateCredentials';
import { authActionSchema } from './validation';

export interface AuthActionContext {
  clientAddress: string;
  userAgent: string | null;
  sessionToken: string | undefined;
  now: number;
}

export type SessionCookie = { kind: 'set'; token: string; expiresAt: number } | { kind: 'clear' };

export interface AuthActionResult {
  status: number;
  body: Record<string, unknown>;
  retryAfterSeconds?: number;
  cookie?: SessionCookie;
}

function failure(status: number, error: string, retryAfterSeconds?: number): AuthActionResult {
  return { status, body: { error }, retryAfterSeconds };
}

/** Handles setup, sign-in, sign-out and credential changes for POST /api/auth. */
export async function handleAuthAction(
  db: Db,
  rawBody: unknown,
  ctx: AuthActionContext
): Promise<AuthActionResult> {
  const parsed = authActionSchema.safeParse(rawBody);
  if (!parsed.success) {
    return failure(400, parsed.error.issues[0]?.message ?? 'Validation failed.');
  }
  const data = parsed.data;

  if (data.action === 'logout') {
    revokeSessionToken(db, ctx.sessionToken);
    return { status: 200, body: { ok: true, authenticated: false }, cookie: { kind: 'clear' } };
  }

  if (data.action === 'updateCredentials') {
    const result = await updateAdminCredentials(db, data, ctx);
    if (!result.ok) return failure(result.status, result.error, result.retryAfterSeconds);
    return { status: 200, body: { ok: true, username: result.username, sessionsRevoked: result.sessionsRevoked } };
  }

  if (data.action === 'setup') {
    if (getAuthConfig(db).passwordHash) {
      return failure(409, 'The admin password has already been set.');
    }
    const { passwordHash, passwordSalt } = await hashPassword(data.password);
    if (!setInitialCredentials(db, data.username, passwordHash, passwordSalt, ctx.now)) {
      return failure(409, 'The admin password has already been set.');
    }
    console.log(`[Auth] Admin password set from ${ctx.clientAddress}`);
    const session = createSession(db, {
      username: data.username,
      ipAddress: ctx.clientAddress,
      userAgent: ctx.userAgent,
      now: ctx.now,
    });
    return {
      status: 200,
      body: { ok: true, authenticated: true },
      cookie: { kind: 'set', ...session },
    };
  }

  const lockout = checkLockout(db, ctx.clientAddress, ctx.now);
  if (!lockout.allowed) {
    return failure(
      429,
      `Too many failed sign-in attempts. Try again in ${lockout.retryAfterSeconds}s.`,
      lockout.retryAfterSeconds
    );
  }

  const config = getAuthConfig(db);
  if (!config.passwordHash) {
    return failure(403, 'Set the admin password first.');
  }

  // Check the password even when the username is wrong, so timing does not reveal which was wrong
  const passwordValid = await verifyPassword(data.password, config.passwordHash, config.passwordSalt);
  const usernameValid = data.username.toLowerCase() === config.username.toLowerCase();
  if (!passwordValid || !usernameValid) {
    const after = recordFailure(db, ctx.clientAddress, ctx.now);
    console.warn(`[Auth] Failed sign-in from ${ctx.clientAddress}`);
    return failure(
      401,
      'Invalid username or password.',
      after.allowed ? undefined : after.retryAfterSeconds
    );
  }

  clearFailures(db, ctx.clientAddress);
  const session = createSession(db, {
    username: config.username,
    ipAddress: ctx.clientAddress,
    userAgent: ctx.userAgent,
    now: ctx.now,
  });
  return {
    status: 200,
    body: { ok: true, authenticated: true },
    cookie: { kind: 'set', ...session },
  };
}
