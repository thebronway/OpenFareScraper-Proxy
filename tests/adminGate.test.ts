import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { buildUpstreamHeaders, createAdminGate, REFUSED_MESSAGE } from '@/admin/gate';

let upstream: http.Server;
let gate: http.Server;
let gatePort: number;
let received: http.IncomingHttpHeaders[];
let logs: string[];

async function listen(server: http.Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

async function close(server: http.Server): Promise<void> {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

async function startGate(trustProxy: boolean): Promise<void> {
  const upstreamPort = (upstream.address() as AddressInfo).port;
  gate = createAdminGate({
    upstreamHost: '127.0.0.1',
    upstreamPort,
    trustProxy,
    log: (message) => logs.push(message),
  });
  gatePort = await listen(gate);
}

function request(
  headers: Record<string, string> = {},
  options: { method?: string; body?: string; path?: string } = {}
): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port: gatePort,
        path: options.path ?? '/some/path?x=1',
        method: options.method ?? 'GET',
        headers,
        agent: false,
      },
      (res) => {
        let body = '';
        res.setEncoding('utf8');
        res.on('data', (chunk) => (body += chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body }));
      }
    );
    req.on('error', reject);
    if (options.body) req.write(options.body);
    req.end();
  });
}

beforeEach(async () => {
  received = [];
  logs = [];
  upstream = http.createServer((req, res) => {
    received.push(req.headers);
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (chunk) => (body += chunk));
    req.on('end', () => {
      res.writeHead(201, { 'Content-Type': 'application/json', 'Set-Cookie': 'a=b; HttpOnly' });
      res.end(JSON.stringify({ method: req.method, url: req.url, body }));
    });
  });
  await listen(upstream);
});

afterEach(async () => {
  if (gate?.listening) await close(gate);
  await close(upstream);
});

describe('admin gate', () => {
  it('forwards local requests with method, path, body, status and headers intact', async () => {
    await startGate(false);
    const res = await request(
      { 'Content-Type': 'application/json' },
      { method: 'POST', body: '{"a":1}' }
    );
    expect(res.status).toBe(201);
    expect(res.headers['set-cookie']).toEqual(['a=b; HttpOnly']);
    expect(JSON.parse(res.body)).toEqual({ method: 'POST', url: '/some/path?x=1', body: '{"a":1}' });
  });

  it('replaces client headers sent by the browser when TRUST_PROXY is off', async () => {
    await startGate(false);
    await request({
      'X-Forwarded-For': '8.8.8.8',
      'X-Forwarded-Proto': 'https',
      'X-Forwarded-Host': 'evil.example',
      'X-Real-IP': '8.8.4.4',
      Forwarded: 'for=8.8.8.8',
    });
    const headers = received[0];
    expect(headers['x-forwarded-for']).toBe('127.0.0.1');
    expect(headers['x-forwarded-proto']).toBe('http');
    expect(headers['x-forwarded-host']).toBe(`127.0.0.1:${gatePort}`);
    expect(headers['x-real-ip']).toBeUndefined();
    expect(headers.forwarded).toBeUndefined();
  });

  it('passes the proxy-reported client, protocol and host when TRUST_PROXY is on', async () => {
    await startGate(true);
    await request({
      'X-Forwarded-For': '8.8.8.8, 192.168.1.20',
      'X-Forwarded-Proto': 'https',
      'X-Forwarded-Host': 'ofsp.home.lan',
    });
    const headers = received[0];
    expect(headers['x-forwarded-for']).toBe('192.168.1.20');
    expect(headers['x-forwarded-proto']).toBe('https');
    expect(headers['x-forwarded-host']).toBe('ofsp.home.lan');
  });

  it('refuses with 403 when a trusted proxy reports a public client, and never contacts the admin server', async () => {
    await startGate(true);
    const res = await request({ 'X-Forwarded-For': '203.0.113.9' });
    expect(res.status).toBe(403);
    expect(res.body).toContain(REFUSED_MESSAGE);
    expect(received).toHaveLength(0);
    expect(logs.join('\n')).toContain('203.0.113.9');
  });

  it('answers 502 when the admin server is down', async () => {
    await startGate(false);
    await close(upstream);
    const res = await request();
    expect(res.status).toBe(502);
    upstream = http.createServer();
    await listen(upstream);
  });

  it('refuses upgrade requests', async () => {
    await startGate(false);
    const response = await new Promise<string>((resolve, reject) => {
      const socket = net.connect(gatePort, '127.0.0.1', () =>
        socket.write(
          'GET / HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n'
        )
      );
      let data = '';
      socket.setEncoding('utf8');
      socket.on('data', (chunk) => (data += chunk));
      socket.on('end', () => resolve(data));
      socket.on('error', reject);
    });
    expect(response.startsWith('HTTP/1.1 501')).toBe(true);
    expect(received).toHaveLength(0);
  });
});

describe('buildUpstreamHeaders', () => {
  it('drops hop-by-hop headers and headers named in Connection', () => {
    const headers = buildUpstreamHeaders(
      {
        host: 'h',
        connection: 'keep-alive, x-custom-hop',
        'keep-alive': 'timeout=5',
        'x-custom-hop': '1',
        'proxy-authorization': 'Basic abc',
        cookie: 'ofsp=1',
      },
      '10.0.0.1',
      false
    );
    expect(headers.connection).toBeUndefined();
    expect(headers['keep-alive']).toBeUndefined();
    expect(headers['x-custom-hop']).toBeUndefined();
    expect(headers['proxy-authorization']).toBeUndefined();
    expect(headers.cookie).toBe('ofsp=1');
    expect(headers.host).toBe('h');
  });

  it('ignores an unknown protocol from a trusted proxy', () => {
    const headers = buildUpstreamHeaders(
      { host: 'h', 'x-forwarded-proto': 'gopher' },
      '10.0.0.1',
      true
    );
    expect(headers['x-forwarded-proto']).toBe('http');
  });
});
