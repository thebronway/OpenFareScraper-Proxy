import http from 'node:http';
import type https from 'node:https';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { LOOKUP_MAX_RESPONSE_BYTES, lookupPublicIp, parseIpResponse, PublicIpLookupError } from '@/services/status/publicIpLookup';

let server: http.Server | undefined;

afterEach(async () => {
  if (!server) return;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = undefined;
});

/** Starts a local server and returns a URL for it. The lookup is given http.request in place of https. */
async function serve(handler: http.RequestListener): Promise<string> {
  server = http.createServer(handler);
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  return `https://127.0.0.1:${(server.address() as AddressInfo).port}/?format=json`;
}

const deps = (timeoutMs = 2_000) => ({
  request: http.request as unknown as typeof https.request,
  timeoutMs,
});

describe('parseIpResponse', () => {
  it('reads plain text and JSON', () => {
    expect(parseIpResponse('203.0.113.7\n')).toBe('203.0.113.7');
    expect(parseIpResponse('{"ip":"198.51.100.2"}')).toBe('198.51.100.2');
  });

  it('refuses IPv6, invalid JSON and other text', () => {
    expect(() => parseIpResponse('2001:db8::1')).toThrow(PublicIpLookupError);
    expect(() => parseIpResponse('{"ip":"2001:db8::1"}')).toThrow(PublicIpLookupError);
    expect(() => parseIpResponse('{"ip":')).toThrow('invalid JSON');
    expect(() => parseIpResponse('<html>')).toThrow('IPv4');
    expect(() => parseIpResponse('{"ip":5}')).toThrow('IPv4');
  });
});

describe('lookupPublicIp', () => {
  it('returns the address and sends the path and query', async () => {
    let seenUrl = '';
    const url = await serve((req, res) => {
      seenUrl = req.url ?? '';
      res.end('{"ip":"203.0.113.7"}');
    });
    await expect(lookupPublicIp(url, deps())).resolves.toBe('203.0.113.7');
    expect(seenUrl).toBe('/?format=json');
  });

  it('does not follow redirects', async () => {
    const url = await serve((_req, res) => {
      res.writeHead(302, { Location: 'http://10.0.0.1/' });
      res.end();
    });
    await expect(lookupPublicIp(url, deps())).rejects.toThrow('HTTP 302');
  });

  it('refuses a response over the size limit', async () => {
    const url = await serve((_req, res) => res.end('1'.repeat(LOOKUP_MAX_RESPONSE_BYTES + 1)));
    await expect(lookupPublicIp(url, deps())).rejects.toThrow('too large');
  });

  it('times out', async () => {
    const url = await serve(() => {
      /* never answers */
    });
    await expect(lookupPublicIp(url, deps(100))).rejects.toThrow('in time');
  });

  it('reports connection errors', async () => {
    const url = await serve((_req, res) => res.end());
    server!.closeAllConnections();
    await new Promise<void>((resolve) => server!.close(() => resolve()));
    server = undefined;
    await expect(lookupPublicIp(url, deps())).rejects.toBeInstanceOf(PublicIpLookupError);
  });
});
