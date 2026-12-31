import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it } from 'vitest';
import { GET, POST } from '@/app/api/settings/route';
import { getDb } from '@/db/index';
import { createSession, SESSION_COOKIE_NAME } from '@/services/auth/sessions';

const DEFAULT_CONTROLS = { paused: false, dailyLimits: { connections: null, dataMb: null }, updateChecks: true };
const ORIGIN = 'http://localhost:4100';
let cookie = '';

function post(body: string, headers: Record<string, string> = {}) {
  return POST(
    new NextRequest(`${ORIGIN}/api/settings`, {
      method: 'POST',
      headers: { host: 'localhost:4100', origin: ORIGIN, 'content-type': 'application/json', cookie, ...headers },
      body,
    })
  );
}

beforeAll(() => {
  // Sessions are only valid once a password is set.
  getDb().prepare("UPDATE auth_config SET password_hash = 'hash', password_salt = 'salt' WHERE id = 1").run();
  const { token } = createSession(getDb(), { username: 'admin', ipAddress: '127.0.0.1', userAgent: null, now: Date.now() });
  cookie = `${SESSION_COOKIE_NAME}=${token}`;
});

describe('/api/settings', () => {
  it('refuses GET and POST without a session', async () => {
    const res = await GET(new NextRequest(`${ORIGIN}/api/settings`, { headers: { host: 'localhost:4100' } }));
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const postRes = await post(JSON.stringify({ action: 'setTimeFormat', timeFormat: '24h' }), { cookie: '' });
    expect(postRes.status).toBe(401);
  });

  it('refuses cross-site and non-JSON POST', async () => {
    expect((await post('{}', { origin: 'https://evil.example' })).status).toBe(403);
    expect((await post('{}', { 'content-type': 'text/plain' })).status).toBe(415);
  });

  it('refuses a large or malformed body', async () => {
    expect((await post(JSON.stringify({ action: 'setTimeFormat', pad: 'x'.repeat(5000) }))).status).toBe(413);
    expect((await post('{not json')).status).toBe(400);
  });

  it('saves and reads the time format for a signed-in session', async () => {
    const res = await post(JSON.stringify({ action: 'setTimeFormat', timeFormat: '24h' }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ settings: { timeFormat: '24h', siteAccess: 'flight_sites', ...DEFAULT_CONTROLS } });

    const getRes = await GET(new NextRequest(`${ORIGIN}/api/settings`, { headers: { host: 'localhost:4100', cookie } }));
    expect(getRes.status).toBe(200);
    expect(await getRes.json()).toEqual({ settings: { timeFormat: '24h', siteAccess: 'flight_sites', ...DEFAULT_CONTROLS } });
  });

  it('refuses an invalid format', async () => {
    const res = await post(JSON.stringify({ action: 'setTimeFormat', timeFormat: 'noon' }));
    expect(res.status).toBe(400);
  });
});
