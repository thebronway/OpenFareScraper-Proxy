import https from 'node:https';
import type { Duplex } from 'node:stream';
import type { SecureContextOptions } from 'node:tls';

export const NOT_IMPLEMENTED_MESSAGE =
  'OpenFareScraper-Proxy does not relay traffic in this version.';

function rejectRawSocket(socket: Duplex, statusLine: string, message: string): void {
  const body = `${message}\n`;
  socket.end(
    `HTTP/1.1 ${statusLine}\r\n` +
      'Connection: close\r\n' +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      '\r\n' +
      body
  );
}

export interface RelayCredentials {
  keyPem: string;
  certPem: string;
}

/** Client certificate options. Normal running sets none until pairing (v0.1.5); tests use them to read the client certificate. */
export type RelayClientCertOptions = Pick<https.ServerOptions, 'requestCert' | 'rejectUnauthorized' | 'ca'>;

/**
 * TLS settings for the relay port, used at start and by setSecureContext() when the certificate changes.
 * Both ends are Node.js, so only TLS 1.3 is accepted.
 */
export function relaySecureContextOptions(credentials: RelayCredentials): SecureContextOptions {
  return { key: credentials.keyPem, cert: credentials.certPem, minVersion: 'TLSv1.3' };
}

/**
 * Creates the relay listener, on TLS only. It forwards nothing yet: every request, CONNECT and
 * upgrade is answered with 501 and the connection is closed.
 */
export function createRelayServer(credentials: RelayCredentials, clientCert: RelayClientCertOptions = {}): https.Server {
  const server = https.createServer({ ...relaySecureContextOptions(credentials), ...clientCert }, (req, res) => {
    res.writeHead(501, {
      Connection: 'close',
      'Content-Type': 'text/plain; charset=utf-8',
    });
    res.end(`${NOT_IMPLEMENTED_MESSAGE}\n`);
  });

  server.on('connect', (_req, socket) => {
    rejectRawSocket(socket, '501 Not Implemented', NOT_IMPLEMENTED_MESSAGE);
  });

  server.on('upgrade', (_req, socket) => {
    rejectRawSocket(socket, '501 Not Implemented', NOT_IMPLEMENTED_MESSAGE);
  });

  server.on('clientError', (_err, socket) => {
    if (socket.writable) {
      rejectRawSocket(socket, '400 Bad Request', 'Bad request.');
    } else {
      socket.destroy();
    }
  });

  return server;
}
