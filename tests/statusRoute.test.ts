import { NextRequest } from 'next/server';
import { describe, expect, it } from 'vitest';
import { GET, POST } from '@/app/api/status/route';

const ORIGIN = 'http://localhost:4100';

describe('/api/status', () => {
  it('refuses GET without a session', async () => {
    const res = await GET(new NextRequest(`${ORIGIN}/api/status`, { headers: { host: 'localhost:4100' } }));
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('refuses POST without a session', async () => {
    const res = await POST(
      new NextRequest(`${ORIGIN}/api/status`, {
        method: 'POST',
        headers: { host: 'localhost:4100', origin: ORIGIN, 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'refreshPublicIp' }),
      })
    );
    expect(res.status).toBe(401);
  });

  it('refuses cross-site POST before checking the session', async () => {
    const res = await POST(
      new NextRequest(`${ORIGIN}/api/status`, {
        method: 'POST',
        headers: { host: 'localhost:4100', origin: 'https://evil.example', 'content-type': 'application/json' },
        body: '{}',
      })
    );
    expect(res.status).toBe(403);
  });
});
