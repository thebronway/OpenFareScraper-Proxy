import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { getAuthConfig } from '@/db/authConfig';
import { handleAuthAction, type AuthActionContext } from '@/services/auth/authActions';
import { FREE_ATTEMPTS } from '@/services/auth/loginLimiter';
import { getSessionFromToken } from '@/services/auth/sessions';

let db: Db;
const NOW = 1_800_000_000_000;
const PASSWORD = 'Correct-horse1';

function ctx(overrides: Partial<AuthActionContext> = {}): AuthActionContext {
  return { clientAddress: '10.0.0.5', userAgent: 'Test', sessionToken: undefined, now: NOW, ...overrides };
}

async function setup() {
  return handleAuthAction(
    db,
    { action: 'setup', username: 'admin', password: PASSWORD, confirmPassword: PASSWORD },
    ctx()
  );
}

beforeEach(() => {
  db = openDatabase(':memory:');
});

afterEach(() => db.close());

describe('setup', () => {
  it('sets the password once and signs in', async () => {
    const result = await setup();
    expect(result.status).toBe(200);
    expect(result.cookie?.kind).toBe('set');
    const token = result.cookie?.kind === 'set' ? result.cookie.token : undefined;
    expect(getSessionFromToken(db, token, NOW)).toMatchObject({ username: 'admin' });
    expect(getAuthConfig(db).passwordHash).toMatch(/^[0-9a-f]{128}$/);
  });

  it('refuses a second setup', async () => {
    await setup();
    const again = await setup();
    expect(again.status).toBe(409);
    expect(again.cookie).toBeUndefined();
  });

  it('refuses weak or mismatched passwords', async () => {
    const weak = await handleAuthAction(
      db,
      { action: 'setup', username: 'admin', password: 'weak', confirmPassword: 'weak' },
      ctx()
    );
    expect(weak.status).toBe(400);
    const mismatch = await handleAuthAction(
      db,
      { action: 'setup', username: 'admin', password: PASSWORD, confirmPassword: `${PASSWORD}x` },
      ctx()
    );
    expect(mismatch.status).toBe(400);
    expect(mismatch.body.error).toBe('Passwords do not match.');
    expect(getAuthConfig(db).passwordHash).toBeNull();
  });

  it('refuses usernames with unsupported characters', async () => {
    const result = await handleAuthAction(
      db,
      { action: 'setup', username: 'ad min', password: PASSWORD, confirmPassword: PASSWORD },
      ctx()
    );
    expect(result.status).toBe(400);
  });
});

describe('login', () => {
  it('refuses sign-in before setup', async () => {
    const result = await handleAuthAction(db, { action: 'login', username: 'admin', password: PASSWORD }, ctx());
    expect(result.status).toBe(403);
  });

  it('signs in with the right credentials, ignoring username case', async () => {
    await setup();
    const result = await handleAuthAction(db, { action: 'login', username: 'ADMIN', password: PASSWORD }, ctx());
    expect(result.status).toBe(200);
    expect(result.cookie?.kind).toBe('set');
  });

  it('gives the same answer for a wrong username or password', async () => {
    await setup();
    const wrongUser = await handleAuthAction(db, { action: 'login', username: 'root', password: PASSWORD }, ctx());
    const wrongPass = await handleAuthAction(db, { action: 'login', username: 'admin', password: 'nope' }, ctx());
    expect(wrongUser).toEqual(wrongPass);
    expect(wrongUser.status).toBe(401);
    expect(wrongUser.body.error).toBe('Invalid username or password.');
  });

  it('locks out after repeated failures, even for the right password', async () => {
    await setup();
    for (let i = 0; i < FREE_ATTEMPTS; i++) {
      const r = await handleAuthAction(db, { action: 'login', username: 'admin', password: 'nope' }, ctx());
      expect(r.retryAfterSeconds).toBeUndefined();
    }
    const locking = await handleAuthAction(db, { action: 'login', username: 'admin', password: 'nope' }, ctx());
    expect(locking.status).toBe(401);
    expect(locking.retryAfterSeconds).toBe(30);

    const locked = await handleAuthAction(db, { action: 'login', username: 'admin', password: PASSWORD }, ctx());
    expect(locked.status).toBe(429);
    expect(locked.retryAfterSeconds).toBe(30);

    const otherAddress = await handleAuthAction(
      db,
      { action: 'login', username: 'admin', password: PASSWORD },
      ctx({ clientAddress: '10.0.0.6' })
    );
    expect(otherAddress.status).toBe(200);
  });

  it('rejects malformed requests', async () => {
    expect((await handleAuthAction(db, { action: 'delete' }, ctx())).status).toBe(400);
    expect((await handleAuthAction(db, null, ctx())).status).toBe(400);
    expect(
      (await handleAuthAction(db, { action: 'login', username: 'admin', password: 'x'.repeat(129) }, ctx()))
        .status
    ).toBe(400);
  });
});

describe('logout', () => {
  it('revokes the session and clears the cookie', async () => {
    const created = await setup();
    const token = created.cookie?.kind === 'set' ? created.cookie.token : undefined;
    const result = await handleAuthAction(db, { action: 'logout' }, ctx({ sessionToken: token }));
    expect(result.status).toBe(200);
    expect(result.cookie).toEqual({ kind: 'clear' });
    expect(getSessionFromToken(db, token, NOW)).toBeNull();
  });
});
