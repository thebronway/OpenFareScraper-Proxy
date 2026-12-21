import type http from 'node:http';
import https from 'node:https';
import type { Duplex } from 'node:stream';
import type { SecureContextOptions, TLSSocket } from 'node:tls';
import { z } from 'zod';

export const NOT_IMPLEMENTED_MESSAGE =
  'OpenFareScraper-Proxy does not relay traffic in this version.';
export const PAIRING_PATH = '/pair';
/** A pairing connection must finish its request within this time. */
export const PAIRING_SOCKET_TIMEOUT_MS = 10_000;
const MAX_PAIRING_BODY_BYTES = 4 * 1024;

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

export interface PairingRequest {
  secret: string;
  /** The certificate the client presented in the handshake, as DER, or undefined if it presented none. */
  clientCertificate: Buffer | undefined;
  remoteAddress: string;
}

export interface PairingResponse {
  status: number;
  body: Record<string, unknown>;
  headers?: Record<string, string>;
}

/** What the relay asks about each connection. The relay process answers from the database. */
export interface RelayAccess {
  isPaired(fingerprint: string): boolean;
  /** True while a pairing code is active, so one connection without a paired certificate may pair. */
  isPairingOpen(): boolean;
  /** Called once per pairing request, before the body is read, to apply the rate limit. Returns seconds to wait, or 0. */
  pairingRetryAfter(remoteAddress: string): number;
  pair(request: PairingRequest): PairingResponse;
}

/**
 * TLS settings for the relay port, used at start and by setSecureContext() when the certificate or the
 * paired instances change. Both ends are Node.js, so only TLS 1.3 is accepted. ca holds only the paired
 * certificates, never the public CA list, so no other client certificate verifies.
 */
export function relaySecureContextOptions(credentials: RelayCredentials, trustedCertificates: readonly string[] = []): SecureContextOptions {
  return { key: credentials.keyPem, cert: credentials.certPem, minVersion: 'TLSv1.3', ca: [...trustedCertificates] };
}

type ConnectionKind = 'paired' | 'pairing';

const pairingBodySchema = z.object({ secret: z.string().min(1).max(200) }).strict();

function sendJson(res: http.ServerResponse, response: PairingResponse): void {
  const body = JSON.stringify(response.body);
  res.writeHead(response.status, {
    Connection: 'close',
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    ...response.headers,
  });
  res.end(body);
}

function peerCertificate(socket: TLSSocket): { raw: Buffer; fingerprint: string } | undefined {
  const peer = socket.getPeerCertificate();
  return peer && peer.raw ? { raw: peer.raw, fingerprint: peer.fingerprint256 } : undefined;
}

function handlePairingRequest(req: http.IncomingMessage, res: http.ServerResponse, socket: TLSSocket, access: RelayAccess): void {
  if (req.method !== 'POST' || req.url !== PAIRING_PATH) {
    sendJson(res, { status: 404, body: { error: `This connection can only pair, with POST ${PAIRING_PATH}.` } });
    return;
  }
  const remoteAddress = socket.remoteAddress ?? 'unknown';
  const retryAfter = access.pairingRetryAfter(remoteAddress);
  if (retryAfter > 0) {
    sendJson(res, { status: 429, body: { error: 'Too many pairing attempts. Try again later.' }, headers: { 'Retry-After': String(retryAfter) } });
    return;
  }
  if (!req.headers['content-type']?.toLowerCase().startsWith('application/json')) {
    sendJson(res, { status: 415, body: { error: 'Send the pairing request as JSON.' } });
    return;
  }
  const chunks: Buffer[] = [];
  let size = 0;
  req.on('data', (chunk: Buffer) => {
    size += chunk.length;
    if (size > MAX_PAIRING_BODY_BYTES) {
      sendJson(res, { status: 413, body: { error: 'The pairing request is too large.' } });
      req.destroy();
      return;
    }
    chunks.push(chunk);
  });
  req.on('end', () => {
    if (res.headersSent) return;
    let parsed: z.ZodSafeParseResult<{ secret: string }>;
    try {
      parsed = pairingBodySchema.safeParse(JSON.parse(Buffer.concat(chunks).toString('utf8')));
    } catch {
      sendJson(res, { status: 400, body: { error: 'The pairing request is not valid JSON.' } });
      return;
    }
    if (!parsed.success) {
      sendJson(res, { status: 400, body: { error: 'The pairing request must be {"secret": "..."}.' } });
      return;
    }
    sendJson(res, access.pair({ secret: parsed.data.secret, clientCertificate: peerCertificate(socket)?.raw, remoteAddress }));
  });
}

/**
 * Creates the relay listener, on TLS only. Every client is asked for a certificate. A connection with a
 * paired certificate gets 501 for now, as the relay forwards nothing yet. Without one, the connection is
 * closed straight after the handshake, unless a pairing code is active: then it may send one POST /pair.
 */
export function createRelayServer(credentials: RelayCredentials, access: RelayAccess, trustedCertificates: readonly string[] = []): https.Server {
  const kinds = new WeakMap<TLSSocket, ConnectionKind>();

  const server = https.createServer(
    { ...relaySecureContextOptions(credentials, trustedCertificates), requestCert: true, rejectUnauthorized: false },
    (req, res) => {
      const socket = req.socket as TLSSocket;
      if (kinds.get(socket) === 'pairing') {
        handlePairingRequest(req, res, socket, access);
        return;
      }
      res.writeHead(501, {
        Connection: 'close',
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end(`${NOT_IMPLEMENTED_MESSAGE}\n`);
    }
  );

  server.on('secureConnection', (socket: TLSSocket) => {
    let kind: ConnectionKind | undefined;
    try {
      const peer = peerCertificate(socket);
      if (socket.authorized && peer && access.isPaired(peer.fingerprint)) kind = 'paired';
      else if (access.isPairingOpen()) kind = 'pairing';
    } catch (error) {
      console.error('[Relay] Could not check a connection:', error);
    }
    if (!kind) {
      socket.destroy();
      return;
    }
    kinds.set(socket, kind);
    if (kind === 'pairing') socket.setTimeout(PAIRING_SOCKET_TIMEOUT_MS, () => socket.destroy());
  });

  server.on('connect', (req: http.IncomingMessage, socket: Duplex) => {
    if (kinds.get(req.socket as TLSSocket) === 'pairing') {
      rejectRawSocket(socket, '403 Forbidden', 'Pair this instance before relaying.');
      return;
    }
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
