import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { getAuthConfig } from '@/db/authConfig';
import { getLoginAttempt } from '@/db/loginAttempts';
import { handleAuthAction, type AuthActionContext } from '@/services/auth/authActions';
import { FREE_ATTEMPTS } from '@/services/auth/loginLimiter';
import { getSessionFromToken } from '@/services/auth/sessions';

let db: Db;
const NOW = 1_800_000_000_000;
const PASSWORD = 'Correct-horse1';
const NEW_PASSWORD = 'Battery-staple2';

function ctx(overrides: Partial<AuthActionContext> = {}): AuthActionContext {
  return { clientAddress: '10.0.0.5', userAgent: 'Test', sessionToken: undefined, now: NOW, ...overrides };
}

function tokenOf(result: Awaited<ReturnType<typeof handleAuthAction>>): string {
  if (result.cookie?.kind !== 'set') throw new Error('expected a session cookie');
  return result.cookie.token;
}

/** Sets the password and returns two signed-in session tokens. */
async function setupWithTwoSessions(): Promise<[string, string]> {
  const first = await handleAuthAction(db, { action: 'setup', username: 'admin', password: PASSWORD, confirmPassword: PASSWORD }, ctx());
  const second = await handleAuthAction(db, { action: 'login', username: 'admin', password: PASSWORD }, ctx({ clientAddress: '10.0.0.6' }));
  return [tokenOf(first), tokenOf(second)];
}

function update(token: string | undefined, overrides: Record<string, unknown> = {}, context: Partial<AuthActionContext> = {}) {
  return handleAuthAction(
    db,
    { action: 'updateCredentials', username: 'operator', currentPassword: PASSWORD, newPassword: NEW_PASSWORD, confirmNewPassword: NEW_PASSWORD, ...overrides },
    ctx({ sessionToken: token, ...context })
  );
}

beforeEach(() => {
  db = openDatabase(':memory:');
});
afterEach(() => db.close());

describe('updateCredentials', () => {
  it('changes the username and password, keeps this session and signs out the others', async () => {
    const [mine, other] = await setupWithTwoSessions();
    const result = await update(mine);
    expect(result.status).toBe(200);
    expect(result.body).toEqual({ ok: true, username: 'operator', sessionsRevoked: 1 });
    expect(result.cookie).toBeUndefined();

    expect(getSessionFromToken(db, mine, NOW)).toMatchObject({ username: 'operator' });
    expect(getSessionFromToken(db, other, NOW)).toBeNull();
    expect(getAuthConfig(db).username).toBe('operator');

    const oldLogin = await handleAuthAction(db, { action: 'login', username: 'operator', password: PASSWORD }, ctx());
    expect(oldLogin.status).toBe(401);
    const newLogin = await handleAuthAction(db, { action: 'login', username: 'operator', password: NEW_PASSWORD }, ctx());
    expect(newLogin.status).toBe(200);
  });

  it('refuses callers who are not signed in', async () => {
    await setupWithTwoSessions();
    expect((await update(undefined)).status).toBe(401);
    expect((await update('f'.repeat(64))).status).toBe(401);
    expect(getAuthConfig(db).username).toBe('admin');
  });

  it('refuses a wrong current password and counts it toward the lockout', async () => {
    const [mine] = await setupWithTwoSessions();
    const wrong = await update(mine, { currentPassword: 'Wrong-password9' });
    expect(wrong.status).toBe(403);
    expect(wrong.body.error).toBe('Current password is incorrect.');
    expect(getLoginAttempt(db, '10.0.0.5')?.failedCount).toBe(1);

    for (let i = 1; i < FREE_ATTEMPTS; i += 1) await update(mine, { currentPassword: 'Wrong-password9' });
    const locking = await update(mine, { currentPassword: 'Wrong-password9' });
    expect(locking.retryAfterSeconds).toBeGreaterThan(0);

    const locked = await update(mine);
    expect(locked.status).toBe(429);
    expect(locked.retryAfterSeconds).toBeGreaterThan(0);
    expect(getAuthConfig(db).username).toBe('admin');
  });

  it('clears the lockout after a successful change', async () => {
    const [mine] = await setupWithTwoSessions();
    await update(mine, { currentPassword: 'Wrong-password9' });
    expect((await update(mine)).status).toBe(200);
    expect(getLoginAttempt(db, '10.0.0.5')).toBeUndefined();
  });

  it.each([
    [{ newPassword: 'weak', confirmNewPassword: 'weak' }, 'at least 10'],
    [{ confirmNewPassword: 'Different-pass3' }, 'do not match'],
    [{ username: 'bad name' }, 'letters, numbers'],
    [{ username: '  ' }, 'required'],
    [{ currentPassword: '' }, 'Current password is required'],
  ])('refuses %j', async (overrides, message) => {
    const [mine] = await setupWithTwoSessions();
    const result = await update(mine, overrides);
    expect(result.status).toBe(400);
    expect(String(result.body.error)).toContain(message);
    expect(getAuthConfig(db).username).toBe('admin');
  });

  it('trims the username and keeps the same password allowed', async () => {
    const [mine] = await setupWithTwoSessions();
    const result = await update(mine, { username: '  admin2 ', newPassword: PASSWORD, confirmNewPassword: PASSWORD });
    expect(result.status).toBe(200);
    expect(getAuthConfig(db).username).toBe('admin2');
  });
});
