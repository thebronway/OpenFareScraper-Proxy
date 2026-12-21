import http from 'node:http';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createRelayServer, NOT_IMPLEMENTED_MESSAGE } from '@/relay/server';

let server: http.Server;
let port: number;

beforeEach(async () => {
  server = createRelayServer();
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

/** Sends raw bytes and collects everything until the server closes the connection. */
function rawExchange(payload: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(port, '127.0.0.1', () => socket.write(payload));
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => (data += chunk));
    socket.on('end', () => resolve(data));
    socket.on('error', reject);
  });
}

describe('relay server', () => {
  it('answers plain HTTP requests with 501', async () => {
    const response = await rawExchange('GET http://example.com/ HTTP/1.1\r\nHost: example.com\r\n\r\n');
    expect(response.startsWith('HTTP/1.1 501')).toBe(true);
    expect(response).toContain(NOT_IMPLEMENTED_MESSAGE);
  });

  it('refuses CONNECT with 501 and closes the connection', async () => {
    const response = await rawExchange(
      'CONNECT example.com:443 HTTP/1.1\r\nHost: example.com:443\r\n\r\n'
    );
    expect(response.startsWith('HTTP/1.1 501 Not Implemented')).toBe(true);
    expect(response).toContain('Connection: close');
    expect(response).toContain(NOT_IMPLEMENTED_MESSAGE);
  });

  it('refuses upgrade requests with 501', async () => {
    const response = await rawExchange(
      'GET / HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n\r\n'
    );
    expect(response.startsWith('HTTP/1.1 501')).toBe(true);
  });

  it('answers malformed requests with 400', async () => {
    const response = await rawExchange('NOT A REQUEST\r\n\r\n');
    expect(response.startsWith('HTTP/1.1 400')).toBe(true);
  });
});
