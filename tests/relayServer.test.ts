import type https from 'node:https';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import tls from 'node:tls';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRelayServer, NOT_IMPLEMENTED_MESSAGE, type RelayAccess } from '@/relay/server';
import { generateRelayCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';
import { makeClientCertificate } from './helpers/clientCertificates';

let certificate: GeneratedCertificate;
let client: GeneratedCertificate;
let other: GeneratedCertificate;
let pairingOpen = false;
let server: https.Server;
let port: number;

beforeAll(async () => {
  [certificate, client, other] = await Promise.all([generateRelayCertificate(Date.now()), makeClientCertificate(), makeClientCertificate()]);
});

/** Only client is paired. pairingOpen stands in for an active pairing code. */
function access(): RelayAccess {
  return {
    isPaired: (fingerprint) => fingerprint === client.fingerprint,
    isPairingOpen: () => pairingOpen,
    pairingRetryAfter: () => 0,
    pair: () => ({ status: 201, body: { paired: true } }),
  };
}

beforeEach(async () => {
  pairingOpen = false;
  server = createRelayServer(certificate, access(), [client.certPem]);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

/** Trusts only the relay's certificate and checks its fingerprint instead of the hostname, as OpenFareScraper will. */
function pinnedOptions(identity: GeneratedCertificate | null = client): tls.ConnectionOptions {
  return {
    host: '127.0.0.1',
    port,
    ca: certificate.certPem,
    ...(identity ? { cert: identity.certPem, key: identity.keyPem } : {}),
    checkServerIdentity: (_host, cert) =>
      cert.fingerprint256 === certificate.fingerprint ? undefined : new Error('Fingerprint mismatch'),
  };
}

/** Sends raw bytes over TLS and collects everything until the server closes the connection. */
function tlsExchange(payload: string, identity: GeneratedCertificate | null = client): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(pinnedOptions(identity), () => socket.write(payload));
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => (data += chunk));
    socket.on('close', () => resolve(data));
    socket.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? resolve(data) : reject(error)));
  });
}

const PAIR_REQUEST = (body: string) =>
  `POST /pair HTTP/1.1\r\nHost: relay\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\n\r\n${body}`;

describe('relay server', () => {
  it('answers plain HTTP requests with 501', async () => {
    const response = await tlsExchange('GET http://example.com/ HTTP/1.1\r\nHost: example.com\r\n\r\n');
    expect(response.startsWith('HTTP/1.1 501')).toBe(true);
    expect(response).toContain(NOT_IMPLEMENTED_MESSAGE);
  });

  it('refuses CONNECT with 501 and closes the connection', async () => {
    const response = await tlsExchange('CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n');
    expect(response.startsWith('HTTP/1.1 501 Not Implemented')).toBe(true);
    expect(response).toContain('Connection: close');
    expect(response).toContain(NOT_IMPLEMENTED_MESSAGE);
  });

  it('refuses upgrade requests with 501', async () => {
    const response = await tlsExchange(
      'GET / HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n'
    );
    expect(response.startsWith('HTTP/1.1 501')).toBe(true);
  });

  it('answers malformed requests with 400', async () => {
    const response = await tlsExchange('NOT A REQUEST\r\n\r\n');
    expect(response.startsWith('HTTP/1.1 400')).toBe(true);
  });

  it('serves the stored certificate', async () => {
    const fingerprint = await new Promise<string>((resolve, reject) => {
      const socket = tls.connect(pinnedOptions(), () => {
        resolve(socket.getPeerCertificate().fingerprint256);
        socket.destroy();
      });
      socket.on('error', reject);
    });
    expect(fingerprint).toBe(certificate.fingerprint);
  });

  it('never answers plain HTTP without TLS', async () => {
    const response = await new Promise<string>((resolve) => {
      const socket = net.connect(port, '127.0.0.1', () =>
        socket.write('CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n')
      );
      let data = '';
      socket.setEncoding('utf8');
      socket.on('data', (chunk) => (data += chunk));
      socket.on('close', () => resolve(data));
      socket.on('error', () => undefined);
    });
    expect(response).not.toContain('HTTP/1.1');
  });

  it('closes a connection without a client certificate, without answering, when no code is active', async () => {
    expect(await tlsExchange('GET / HTTP/1.1\r\nHost: relay\r\n\r\n', null)).toBe('');
  });

  it('closes a connection with an unpaired certificate when no code is active', async () => {
    expect(await tlsExchange('GET / HTTP/1.1\r\nHost: relay\r\n\r\n', other)).toBe('');
  });

  it('accepts a pairing request while a code is active', async () => {
    pairingOpen = true;
    const response = await tlsExchange(PAIR_REQUEST('{"secret":"x"}'), other);
    expect(response.startsWith('HTTP/1.1 201')).toBe(true);
    expect(response).toContain('{"paired":true}');
  });

  it('lets a pairing connection do nothing but pair', async () => {
    pairingOpen = true;
    expect((await tlsExchange('GET /pair HTTP/1.1\r\nHost: relay\r\n\r\n', null)).startsWith('HTTP/1.1 404')).toBe(true);
    const connect = await tlsExchange('CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n', null);
    expect(connect.startsWith('HTTP/1.1 403')).toBe(true);
  });

  it.each([
    ['not JSON', 'nope', '400'],
    ['the wrong shape', '{"secret":1}', '400'],
    ['extra fields', '{"secret":"x","name":"y"}', '400'],
  ])('refuses a pairing body that is %s', async (_name, body, status) => {
    pairingOpen = true;
    expect((await tlsExchange(PAIR_REQUEST(body), null)).startsWith(`HTTP/1.1 ${status}`)).toBe(true);
  });

  it('refuses a pairing body that is not sent as JSON', async () => {
    pairingOpen = true;
    const response = await tlsExchange('POST /pair HTTP/1.1\r\nHost: relay\r\nContent-Length: 2\r\n\r\n{}', null);
    expect(response.startsWith('HTTP/1.1 415')).toBe(true);
  });

  it('refuses a pairing body over 4 KB', async () => {
    pairingOpen = true;
    const response = await tlsExchange(PAIR_REQUEST(JSON.stringify({ secret: 'x'.repeat(5000) })), null);
    expect(response.startsWith('HTTP/1.1 413')).toBe(true);
  });

  it('refuses TLS 1.2', async () => {
    await expect(
      new Promise<void>((resolve, reject) => {
        const socket = tls.connect({ ...pinnedOptions(), maxVersion: 'TLSv1.2' }, () => {
          socket.destroy();
          resolve();
        });
        socket.on('error', reject);
      })
    ).rejects.toThrow();
  });
});
