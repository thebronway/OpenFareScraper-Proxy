import { describe, expect, it } from 'vitest';
import { checkSameOriginJson } from '@/services/auth/requestGuard';
import { readRequestInfo } from '@/services/auth/requestInfo';

const ORIGIN = 'http://10.0.0.32:4110';

function h(values: Record<string, string>): Headers {
  return new Headers(values);
}

describe('readRequestInfo', () => {
  it('reads the client details the admin gate set', () => {
    expect(
      readRequestInfo(
        h({
          'x-forwarded-for': '10.0.0.5',
          'x-forwarded-proto': 'https',
          'x-forwarded-host': 'ofsp.home.lan',
          host: '127.0.0.1:4199',
          'user-agent': 'UA',
        })
      )
    ).toEqual({ clientAddress: '10.0.0.5', userAgent: 'UA', secure: true, origin: 'https://ofsp.home.lan' });
  });

  it('falls back to plain HTTP and the Host header', () => {
    expect(readRequestInfo(h({ host: '10.0.0.32:4110' }))).toMatchObject({
      clientAddress: 'unknown',
      secure: false,
      origin: ORIGIN,
    });
  });
});

describe('checkSameOriginJson', () => {
  const json = { 'content-type': 'application/json' };

  it('allows a same-origin JSON request', () => {
    expect(checkSameOriginJson(h({ ...json, origin: ORIGIN, 'sec-fetch-site': 'same-origin' }), ORIGIN)).toBeNull();
    expect(checkSameOriginJson(h({ ...json, referer: `${ORIGIN}/` }), ORIGIN)).toBeNull();
  });

  it('rejects cross-site requests', () => {
    expect(checkSameOriginJson(h({ ...json, 'sec-fetch-site': 'cross-site' }), ORIGIN)?.status).toBe(403);
    expect(checkSameOriginJson(h({ ...json, origin: 'http://evil.example' }), ORIGIN)?.status).toBe(403);
    expect(checkSameOriginJson(h({ ...json, referer: 'http://evil.example/x' }), ORIGIN)?.status).toBe(403);
    expect(checkSameOriginJson(h({ ...json, referer: 'not a url' }), ORIGIN)?.status).toBe(403);
  });

  it('rejects requests that are not JSON', () => {
    expect(checkSameOriginJson(h({ origin: ORIGIN, 'content-type': 'text/plain' }), ORIGIN)?.status).toBe(415);
  });
});
