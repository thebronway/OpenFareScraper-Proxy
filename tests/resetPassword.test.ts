import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { getAuthConfig } from '@/db/authConfig';
import { getLoginAttempt } from '@/db/loginAttempts';
import { handleAuthAction } from '@/services/auth/authActions';
import { recordFailure } from '@/services/auth/loginLimiter';
import { resetAdminPassword } from '@/services/auth/resetPassword';
import { getSessionFromToken } from '@/services/auth/sessions';

let db: Db;
const NOW = 1_800_000_000_000;
const OLD = 'Old-password1';
const NEW = 'New-password2';
const ctx = { clientAddress: '10.0.0.5', userAgent: null, sessionToken: undefined, now: NOW };

beforeEach(() => {
  db = openDatabase(':memory:');
});

afterEach(() => db.close());

describe('resetAdminPassword', () => {
  it('replaces the password, signs out every session and clears lockouts', async () => {
    const created = await handleAuthAction(
      db,
      { action: 'setup', username: 'brian', password: OLD, confirmPassword: OLD },
      ctx
    );
    const token = created.cookie?.kind === 'set' ? created.cookie.token : undefined;
    recordFailure(db, '10.0.0.9', NOW);

    const result = await resetAdminPassword(db, NEW, NEW, NOW + 1);
    expect(result).toEqual({ ok: true, username: 'brian', sessionsRevoked: 1 });
    expect(getSessionFromToken(db, token, NOW + 2)).toBeNull();
    expect(getLoginAttempt(db, '10.0.0.9')).toBeUndefined();

    const oldLogin = await handleAuthAction(db, { action: 'login', username: 'brian', password: OLD }, ctx);
    const newLogin = await handleAuthAction(db, { action: 'login', username: 'brian', password: NEW }, ctx);
    expect(oldLogin.status).toBe(401);
    expect(newLogin.status).toBe(200);
  });

  it('refuses a weak or mismatched password and changes nothing', async () => {
    expect(await resetAdminPassword(db, 'weak', 'weak', NOW)).toMatchObject({ ok: false });
    expect(await resetAdminPassword(db, NEW, OLD, NOW)).toEqual({
      ok: false,
      error: 'Passwords do not match.',
    });
    expect(getAuthConfig(db).passwordHash).toBeNull();
  });
});
