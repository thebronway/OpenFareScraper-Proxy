import type https from 'node:https';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import tls from 'node:tls';
import { afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createRelayServer, NOT_IMPLEMENTED_MESSAGE } from '@/relay/server';
import { generateRelayCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';

let certificate: GeneratedCertificate;
let server: https.Server;
let port: number;

beforeAll(async () => {
  certificate = await generateRelayCertificate(Date.now());
});

beforeEach(async () => {
  server = createRelayServer(certificate);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

/** Trusts only the relay's certificate and checks its fingerprint instead of the hostname, as OpenFareScraper will. */
function pinnedOptions(): tls.ConnectionOptions {
  return {
    host: '127.0.0.1',
    port,
    ca: certificate.certPem,
    checkServerIdentity: (_host, cert) =>
      cert.fingerprint256 === certificate.fingerprint ? undefined : new Error('Fingerprint mismatch'),
  };
}

/** Sends raw bytes over TLS and collects everything until the server closes the connection. */
function tlsExchange(payload: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(pinnedOptions(), () => socket.write(payload));
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => (data += chunk));
    socket.on('end', () => resolve(data));
    socket.on('error', reject);
  });
}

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
