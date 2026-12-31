import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { GITHUB_MAX_RESPONSE_BYTES, readGitHubJson } from '@/services/updates/githubFile';

let server: http.Server | undefined;

afterEach(async () => {
  if (!server) return;
  server.closeAllConnections();
  await new Promise<void>((resolve) => server!.close(() => resolve()));
  server = undefined;
});

async function serve(handler: http.RequestListener): Promise<string> {
  server = http.createServer(handler);
  await new Promise<void>((resolve) => server!.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${(server.address() as AddressInfo).port}/file.json`;
}

const deps = (timeoutMs = 2_000) => ({ fetch, timeoutMs });

describe('readGitHubJson', () => {
  it('reads JSON and sends only a generic app name', async () => {
    let agent: string | undefined;
    const url = await serve((req, res) => {
      agent = req.headers['user-agent'];
      res.end('{"version":"1.2.3"}');
    });
    await expect(readGitHubJson(url, deps())).resolves.toEqual({ version: '1.2.3' });
    expect(agent).toBe('OpenFareScraper-Proxy');
  });

  it('returns null for a missing file', async () => {
    const url = await serve((_req, res) => res.writeHead(404).end('404: Not Found'));
    await expect(readGitHubJson(url, deps())).resolves.toBeNull();
  });

  it('refuses other statuses, redirects, invalid JSON and large files', async () => {
    let answer: http.RequestListener = (_req, res) => res.writeHead(500).end();
    const url = await serve((req, res) => answer(req, res));
    await expect(readGitHubJson(url, deps())).rejects.toThrow('HTTP 500');
    answer = (_req, res) => res.writeHead(302, { Location: '/other' }).end();
    await expect(readGitHubJson(url, deps())).rejects.toThrow('could not be reached');
    answer = (_req, res) => res.end('<html>');
    await expect(readGitHubJson(url, deps())).rejects.toThrow('invalid JSON');
    answer = (_req, res) => res.end('1'.repeat(GITHUB_MAX_RESPONSE_BYTES + 1));
    await expect(readGitHubJson(url, deps())).rejects.toThrow('too large');
  });

  it('times out', async () => {
    const url = await serve(() => {
      /* never answers */
    });
    await expect(readGitHubJson(url, deps(100))).rejects.toThrow('in time');
  });
});
