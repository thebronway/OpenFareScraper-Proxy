import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { GET, POST } from '@/app/api/updates/route';
import { getDb } from '@/db/index';
import { createSession, SESSION_COOKIE_NAME } from '@/services/auth/sessions';
import { APP_VERSION } from '@/version';

const ORIGIN = 'http://localhost:4100';
const BODY = JSON.stringify({ action: 'dismissUpdate', version: '9.9.9', mode: '24h' });
let cookie = '';

const get = (headers: Record<string, string>) => GET(new NextRequest(`${ORIGIN}/api/updates`, { headers: { host: 'localhost:4100', ...headers } }));
const post = (body: string, headers: Record<string, string> = {}) =>
  POST(
    new NextRequest(`${ORIGIN}/api/updates`, {
      method: 'POST',
      headers: { host: 'localhost:4100', origin: ORIGIN, 'content-type': 'application/json', cookie, ...headers },
      body,
    })
  );

beforeAll(() => {
  getDb().prepare("UPDATE auth_config SET password_hash = 'hash', password_salt = 'salt' WHERE id = 1").run();
  const { token } = createSession(getDb(), { username: 'admin', ipAddress: '127.0.0.1', userAgent: null, now: Date.now() });
  cookie = `${SESSION_COOKIE_NAME}=${token}`;
});

describe('/api/updates', () => {
  it('refuses requests without a session, from another site or with a bad body', async () => {
    expect((await get({})).status).toBe(401);
    expect((await post(BODY, { cookie: '' })).status).toBe(401);
    expect((await post(BODY, { origin: 'https://evil.example' })).status).toBe(403);
    expect((await post('{bad')).status).toBe(400);
    expect((await post('x'.repeat(5000))).status).toBe(413);
  });

  it('returns the update status', async () => {
    const res = await get({ cookie });
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(await res.json()).toMatchObject({ updates: { currentVersion: APP_VERSION, checksEnabled: true } });
    expect((await post(BODY)).status).toBe(200);
  });
});
