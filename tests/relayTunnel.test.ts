import type https from 'node:https';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import tls from 'node:tls';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { connectDestination } from '@/relay/destinations/connectDestination';
import { closeConnectionsNotPaired, createRelayServer, openTunnelCounts, type RelayServerOptions } from '@/relay/server';
import { refusalStatus, TunnelCounts } from '@/relay/tunnel';
import { generateRelayCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';
import { makeClientCertificate } from './helpers/clientCertificates';

let relayCert: GeneratedCertificate;
let client: GeneratedCertificate;
let paired: Set<string>;
let relay: https.Server;
let relayPort: number;
let echo: net.Server;
let echoPort: number;
/** Sockets the echo server accepted, so tests can see the destination side close. */
let destinations: net.Socket[];
let closedPort: number;

beforeAll(async () => {
  [relayCert, client] = await Promise.all([generateRelayCertificate(Date.now()), makeClientCertificate()]);
});

/** Public stand-in answers for test hostnames. Each connects to the local echo server unless it is meant to fail. */
const ANSWERS: Record<string, string[]> = {
  'echo.test': ['142.250.80.4'],
  'refused.test': ['142.250.80.5'],
  'slow.test': ['142.250.80.6'],
  'local.test': ['127.0.0.1'],
  'mixed.test': ['142.250.80.4', '10.0.0.1'],
};

function openDestination(authority: string) {
  return connectDestination(authority, {
    isSiteAllowed: () => true,
    lookup: async (hostname) => {
      const answers = ANSWERS[hostname];
      if (!answers) throw new Error('ENOTFOUND');
      return answers;
    },
    connect: (address) => {
      if (address === '142.250.80.5') return net.connect(closedPort, '127.0.0.1');
      // Never connects, so the connect timeout fires
      if (address === '142.250.80.6') return new net.Socket();
      return net.connect(echoPort, '127.0.0.1');
    },
    timeoutMs: 200,
  });
}

async function startRelay(options: RelayServerOptions = {}): Promise<void> {
  relay = createRelayServer(
    relayCert,
    {
      isPaired: (fingerprint) => paired.has(fingerprint),
      isPairingOpen: () => false,
      pairingRetryAfter: () => 0,
      pair: () => ({ status: 410, body: {} }),
      instanceName: () => 'OpenFareScraper Dev',
    },
    { openDestination, ...options }
  );
  await new Promise<void>((resolve) => relay.listen(0, '127.0.0.1', resolve));
  relayPort = (relay.address() as AddressInfo).port;
}

beforeEach(async () => {
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  paired = new Set([client.fingerprint]);
  destinations = [];
  echo = net.createServer((socket) => {
    destinations.push(socket);
    socket.on('error', () => undefined);
    socket.pipe(socket);
  });
  await new Promise<void>((resolve) => echo.listen(0, '127.0.0.1', resolve));
  echoPort = (echo.address() as AddressInfo).port;
  // A port with nothing listening, for a failed connection
  const spare = net.createServer();
  await new Promise<void>((resolve) => spare.listen(0, '127.0.0.1', resolve));
  closedPort = (spare.address() as AddressInfo).port;
  await new Promise<void>((resolve) => spare.close(() => resolve()));
});

afterEach(async () => {
  vi.restoreAllMocks();
  // Tunnels are no longer HTTP connections, so closeAllConnections() does not reach them
  closeConnectionsNotPaired(relay, () => false);
  relay.closeAllConnections();
  await new Promise<void>((resolve) => relay.close(() => resolve()));
  for (const socket of destinations) socket.destroy();
  await new Promise<void>((resolve) => echo.close(() => resolve()));
});

interface Tunnel {
  socket: tls.TLSSocket;
  /** The relay's answer to the CONNECT, up to and including the blank line. */
  head: string;
  /** Everything received after the answer. */
  received: () => string;
  closed: Promise<void>;
}

/** Opens a paired TLS connection, sends a CONNECT with optional early bytes, and resolves once the relay answers. */
function connect(target: string, early = '', identity: GeneratedCertificate = client): Promise<Tunnel> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      { host: '127.0.0.1', port: relayPort, ca: relayCert.certPem, minVersion: 'TLSv1.3', cert: identity.certPem, key: identity.keyPem, checkServerIdentity: () => undefined },
      () => socket.write(`CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n${early}`)
    );
    let data = '';
    let head: string | undefined;
    let markClosed: () => void = () => undefined;
    const closed = new Promise<void>((done) => (markClosed = done));
    const tunnel = () => ({ socket, head: head ?? data, received: () => (head === undefined ? '' : data.slice(head.length)), closed });
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => {
      data += chunk;
      if (head === undefined && data.includes('\r\n\r\n')) {
        head = data.slice(0, data.indexOf('\r\n\r\n') + 4);
        resolve(tunnel());
      }
    });
    socket.on('close', () => {
      markClosed();
      resolve(tunnel());
    });
    socket.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? undefined : reject(error)));
  });
}

/** Waits until check passes, for effects that happen on the next turn of the event loop. */
async function eventually(check: () => boolean, timeoutMs = 2_000): Promise<void> {
  const start = Date.now();
  while (!check()) {
    if (Date.now() - start > timeoutMs) throw new Error('Timed out waiting.');
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

const status = (tunnel: Tunnel) => tunnel.head.slice(9, 12);

describe('relay tunnels', () => {
  it('opens a tunnel and carries bytes both ways', async () => {
    await startRelay();
    const tunnel = await connect('echo.test:443');
    expect(tunnel.head).toBe('HTTP/1.1 200 Connection Established\r\n\r\n');
    tunnel.socket.write('hello');
    await eventually(() => tunnel.received() === 'hello');
    tunnel.socket.end();
    await tunnel.closed;
  });

  it('forwards bytes sent straight after the CONNECT request', async () => {
    await startRelay();
    const tunnel = await connect('echo.test:443', 'early');
    await eventually(() => tunnel.received() === 'early');
  });

  it.each([
    ['a malformed target', 'echo.test', '400'],
    ['a port other than 443', 'echo.test:80', '403'],
    ['an IPv6 literal', '[2607:f8b0::1]:443', '403'],
    ['a loopback address', '127.0.0.1:443', '403'],
    ['a hostname with a local answer', 'local.test:443', '403'],
    ['a mix of public and private answers', 'mixed.test:443', '403'],
    ['a cloud metadata address', '169.254.169.254:443', '403'],
    ['a hostname that does not resolve', 'missing.test:443', '502'],
    ['a destination that refuses the connection', 'refused.test:443', '502'],
    ['a destination that does not answer', 'slow.test:443', '504'],
  ])('refuses %s', async (_name, target, expected) => {
    await startRelay();
    const tunnel = await connect(target);
    expect(status(tunnel)).toBe(expected);
    expect(tunnel.head).toContain('Connection: close');
    await tunnel.closed;
    expect(destinations).toHaveLength(0);
  });

  it('logs a refusal with the instance name and target', async () => {
    await startRelay();
    await (await connect('local.test:443')).closed;
    expect(console.warn).toHaveBeenCalledWith('[Relay] Refused CONNECT to "local.test:443" from "OpenFareScraper Dev": loopback');
  });

  it('closes the tunnel when the destination closes', async () => {
    await startRelay();
    const tunnel = await connect('echo.test:443');
    await eventually(() => destinations.length === 1);
    destinations[0].destroy();
    await tunnel.closed;
  });

  it('closes the destination when the instance closes', async () => {
    await startRelay();
    const tunnel = await connect('echo.test:443');
    await eventually(() => destinations.length === 1);
    tunnel.socket.destroy();
    await eventually(() => destinations[0].destroyed || destinations[0].readyState === 'closed');
  });

  it('closes an idle tunnel and its destination', async () => {
    await startRelay({ tunnelIdleTimeoutMs: 150 });
    const tunnel = await connect('echo.test:443');
    await eventually(() => destinations.length === 1);
    await tunnel.closed;
    await eventually(() => destinations[0].destroyed || destinations[0].readyState === 'closed');
  });

  it('keeps a tunnel with traffic open past the idle timeout', async () => {
    await startRelay({ tunnelIdleTimeoutMs: 200 });
    const tunnel = await connect('echo.test:443');
    let open = true;
    void tunnel.closed.then(() => (open = false));
    for (let i = 0; i < 4; i += 1) {
      tunnel.socket.write('x');
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    expect(open).toBe(true);
  });

  it('answers a paired connection that sends no request with 408', async () => {
    await startRelay({ connectRequestTimeoutMs: 100 });
    const response = await new Promise<string>((resolve) => {
      const socket = tls.connect(
        { host: '127.0.0.1', port: relayPort, ca: relayCert.certPem, cert: client.certPem, key: client.keyPem, checkServerIdentity: () => undefined }
      );
      let data = '';
      socket.setEncoding('utf8');
      socket.on('data', (chunk) => (data += chunk));
      socket.on('close', () => resolve(data));
      socket.on('error', () => undefined);
    });
    expect(response.startsWith('HTTP/1.1 408')).toBe(true);
  });

  it('does not apply the request timeout to an open tunnel', async () => {
    await startRelay({ connectRequestTimeoutMs: 100 });
    const tunnel = await connect('echo.test:443');
    await new Promise((resolve) => setTimeout(resolve, 250));
    tunnel.socket.write('still here');
    await eventually(() => tunnel.received() === 'still here');
  });

  it('refuses tunnels over the per-instance cap with 429, and allows one again after a close', async () => {
    await startRelay({ maxTunnelsPerInstance: 2 });
    const first = await connect('echo.test:443');
    await connect('echo.test:443');
    const third = await connect('echo.test:443');
    expect(status(third)).toBe('429');
    expect(third.head).toContain('Connection: close');
    first.socket.destroy();
    await eventually(() => openTunnelCounts(relay).get(client.fingerprint) === 1);
    expect(status(await connect('echo.test:443'))).toBe('200');
  });

  it('reports each opened and refused connection to the activity recorder', async () => {
    const opened: string[][] = [];
    const refused: string[] = [];
    const activity = { opened: (fingerprint: string, host: string) => void opened.push([fingerprint, host]), refused: (reason: string) => void refused.push(reason) };
    await startRelay({ activity, maxTunnelsPerInstance: 1 });
    await connect('local.test:443');
    await connect('refused.test:443');
    await eventually(() => openTunnelCounts(relay).size === 0);
    await connect('ECHO.test:443');
    await connect('echo.test:443');
    expect(opened).toEqual([[client.fingerprint, 'echo.test']]);
    expect(refused).toEqual(['loopback', 'connect failed', 'too many open tunnels']);
  });

  it('counts open tunnels per fingerprint, including refused ones only while they are open', async () => {
    await startRelay();
    const a = await connect('echo.test:443');
    await connect('echo.test:443');
    await (await connect('local.test:443')).closed;
    await eventually(() => openTunnelCounts(relay).get(client.fingerprint) === 2);
    a.socket.destroy();
    await eventually(() => openTunnelCounts(relay).get(client.fingerprint) === 1);
  });

  it('closes tunnels and their destinations when the instance is no longer paired', async () => {
    await startRelay();
    const tunnel = await connect('echo.test:443');
    await eventually(() => destinations.length === 1);
    paired.clear();
    expect(closeConnectionsNotPaired(relay, (fingerprint) => paired.has(fingerprint))).toBe(1);
    await tunnel.closed;
    await eventually(() => destinations[0].destroyed || destinations[0].readyState === 'closed');
    await eventually(() => openTunnelCounts(relay).size === 0);
  });

  it('closes the destination if the instance leaves while the relay is connecting', async () => {
    let finish: () => void = () => undefined;
    const gate = new Promise<void>((resolve) => (finish = resolve));
    await startRelay({
      openDestination: async (authority) => {
        await gate;
        return openDestination(authority);
      },
    });
    const socket = tls.connect(
      { host: '127.0.0.1', port: relayPort, ca: relayCert.certPem, cert: client.certPem, key: client.keyPem, checkServerIdentity: () => undefined },
      () => socket.write('CONNECT echo.test:443 HTTP/1.1\r\nHost: echo.test:443\r\n\r\n')
    );
    socket.on('error', () => undefined);
    await eventually(() => openTunnelCounts(relay).size === 1);
    socket.destroy();
    await eventually(() => openTunnelCounts(relay).size === 0);
    finish();
    await eventually(() => destinations.length === 1);
    await eventually(() => destinations[0].destroyed || destinations[0].readyState === 'closed');
  });
});

describe('tunnel helpers', () => {
  it('maps each refusal to a status', () => {
    expect(refusalStatus('invalid target')).toBe(400);
    expect(refusalStatus('port not allowed')).toBe(403);
    expect(refusalStatus('IPv6 not allowed')).toBe(403);
    expect(refusalStatus('loopback')).toBe(403);
    expect(refusalStatus('cloud metadata')).toBe(403);
    expect(refusalStatus('lookup failed')).toBe(502);
    expect(refusalStatus('connect failed')).toBe(502);
    expect(refusalStatus('connect timed out')).toBe(504);
  });

  it('counts up to the limit and back down', () => {
    const counts = new TunnelCounts(2);
    expect(counts.tryAcquire('A')).toBe(true);
    expect(counts.tryAcquire('A')).toBe(true);
    expect(counts.tryAcquire('A')).toBe(false);
    expect(counts.tryAcquire('B')).toBe(true);
    counts.release('A');
    expect(counts.snapshot()).toEqual(new Map([['A', 1], ['B', 1]]));
    counts.release('A');
    counts.release('B');
    expect(counts.snapshot().size).toBe(0);
  });
});

describe('refusals from the host settings', () => {
  it('answers 503 while paused, without a retry time', async () => {
    await startRelay({ openDestination: async () => ({ ok: false, reason: 'paused', message: 'The host has paused this relay.' }) });
    const tunnel = await connect('echo.test:443');
    await tunnel.closed;
    expect(tunnel.head).toMatch(/^HTTP\/1\.1 503 /);
    expect(tunnel.head).not.toContain('Retry-After');
    expect(tunnel.received()).toBe('The host has paused this relay.\n');
    expect(destinations).toHaveLength(0);
  });

  it('answers 429 with the retry time over a daily limit', async () => {
    await startRelay({
      openDestination: async () => ({ ok: false, reason: 'data limit reached', message: 'Limit reached.', retryAfterSeconds: 90 }),
    });
    const tunnel = await connect('echo.test:443');
    await tunnel.closed;
    expect(tunnel.head).toMatch(/^HTTP\/1\.1 429 /);
    expect(tunnel.head).toContain('Retry-After: 90\r\n');
    expect(tunnel.received()).toBe('Limit reached.\n');
  });
});
