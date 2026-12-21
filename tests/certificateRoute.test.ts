import { NextRequest } from 'next/server';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/certificate/route';
import { getDb } from '@/db/index';
import { getRelayCertificate } from '@/db/relayCertificate';
import { createSession, SESSION_COOKIE_NAME } from '@/services/auth/sessions';
import { ensureRelayCertificate } from '@/services/tls/relayCertificate';

const ORIGIN = 'http://localhost:4100';
let cookie = '';

function post(body: string, headers: Record<string, string> = {}) {
  return POST(
    new NextRequest(`${ORIGIN}/api/certificate`, {
      method: 'POST',
      headers: { host: 'localhost:4100', origin: ORIGIN, 'content-type': 'application/json', cookie, ...headers },
      body,
    })
  );
}

beforeAll(async () => {
  // Sessions are only valid once a password is set.
  getDb().prepare("UPDATE auth_config SET password_hash = 'hash', password_salt = 'salt' WHERE id = 1").run();
  const { token } = createSession(getDb(), { username: 'admin', ipAddress: '127.0.0.1', userAgent: null, now: Date.now() });
  cookie = `${SESSION_COOKIE_NAME}=${token}`;
  await ensureRelayCertificate(getDb(), Date.now());
});

describe('/api/certificate', () => {
  it('refuses POST without a session', async () => {
    const before = getRelayCertificate(getDb())?.fingerprint;
    const res = await post(JSON.stringify({ action: 'replace' }), { cookie: '' });
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect(getRelayCertificate(getDb())?.fingerprint).toBe(before);
  });

  it('refuses cross-site and non-JSON POST', async () => {
    expect((await post(JSON.stringify({ action: 'replace' }), { origin: 'https://evil.example' })).status).toBe(403);
    expect((await post(JSON.stringify({ action: 'replace' }), { 'content-type': 'text/plain' })).status).toBe(415);
  });

  it('refuses a large, malformed or unknown body', async () => {
    expect((await post(JSON.stringify({ action: 'replace', pad: 'x'.repeat(5000) }))).status).toBe(413);
    expect((await post('{not json')).status).toBe(400);
    expect((await post(JSON.stringify({ action: 'remove' }))).status).toBe(400);
  });

  it('replaces the certificate for a signed-in session', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const before = getRelayCertificate(getDb())!.fingerprint;
    const res = await post(JSON.stringify({ action: 'replace' }));
    expect(res.status).toBe(200);
    const data = await res.json();
    const after = getRelayCertificate(getDb())!.fingerprint;
    expect(after).not.toBe(before);
    expect(data.report.certificate.fingerprint).toBe(after);
    expect(JSON.stringify(data)).not.toContain('PRIVATE KEY');
  });
});
