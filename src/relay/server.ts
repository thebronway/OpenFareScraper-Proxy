import type http from 'node:http';
import https from 'node:https';
import type { Duplex } from 'node:stream';
import type { SecureContextOptions, TLSSocket } from 'node:tls';
import { z } from 'zod';
import {
  CONNECT_REQUEST_TIMEOUT_MS,
  ONLY_CONNECT_MESSAGE,
  openTunnel,
  rejectRawSocket,
  TunnelCounts,
  type OpenDestination,
  type TunnelActivity,
} from './tunnel';

export const PAIRING_PATH = '/pair';
/** A pairing connection must finish its request within this time. */
export const PAIRING_SOCKET_TIMEOUT_MS = 10_000;
const MAX_PAIRING_BODY_BYTES = 4 * 1024;
const PAIRING_ONLY_MESSAGE = `This connection can only pair, with POST ${PAIRING_PATH}.`;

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
  /** True if the certificate with this SHA-256 fingerprint is paired and has not expired. */
  isPaired(fingerprint: string): boolean;
  /** True while a pairing code is active, so one connection without a paired certificate may pair. */
  isPairingOpen(): boolean;
  /** Called once per pairing request, before the body is read, to apply the rate limit. Returns seconds to wait, or 0. */
  pairingRetryAfter(remoteAddress: string): number;
  pair(request: PairingRequest): PairingResponse;
  /** Called when a paired certificate opens a connection, to record when the instance last connected. */
  recordConnection?(fingerprint: string): void;
  /** The paired instance's name, for log lines. Called only when a CONNECT is refused. */
  instanceName?(fingerprint: string): string | undefined;
}

/** Settings swapped out in tests. */
export interface RelayServerOptions {
  /** Applies the destination rules and opens the connection. Defaults to connectDestination(). */
  openDestination?: OpenDestination;
  /** Records what each instance reaches and what is refused. */
  activity?: TunnelActivity;
  maxTunnelsPerInstance?: number;
  connectRequestTimeoutMs?: number;
  tunnelIdleTimeoutMs?: number;
}

/**
 * TLS settings for the relay port, used at start and by setSecureContext() when the certificate is replaced.
 * Both ends are Node.js, so only TLS 1.3 is accepted. Client certificates are trusted by fingerprint, not by a
 * TLS trusted list: OpenSSL finds trusted certificates by subject name, so two paired certificates with the same
 * name would refuse one of them. The handshake still proves the client holds the certificate's private key.
 */
export function relaySecureContextOptions(credentials: RelayCredentials): SecureContextOptions {
  return { key: credentials.keyPem, cert: credentials.certPem, minVersion: 'TLSv1.3' };
}

type ConnectionKind = 'paired' | 'pairing';

/** Each relay server's open paired connections, by client certificate fingerprint. */
const pairedConnections = new WeakMap<https.Server, Map<string, Set<TLSSocket>>>();
/** Each relay server's open tunnels, by client certificate fingerprint. */
const tunnelCounts = new WeakMap<https.Server, TunnelCounts>();

/** Open tunnels per client certificate fingerprint, without fingerprints that have none. */
export function openTunnelCounts(server: https.Server): Map<string, number> {
  return tunnelCounts.get(server)?.snapshot() ?? new Map();
}

function trackPairedConnection(server: https.Server, fingerprint: string, socket: TLSSocket): void {
  const byFingerprint = pairedConnections.get(server);
  if (!byFingerprint) return;
  let sockets = byFingerprint.get(fingerprint);
  if (!sockets) {
    sockets = new Set();
    byFingerprint.set(fingerprint, sockets);
  }
  sockets.add(socket);
  socket.once('close', () => {
    sockets.delete(socket);
    if (sockets.size === 0 && byFingerprint.get(fingerprint) === sockets) byFingerprint.delete(fingerprint);
  });
}

/**
 * Closes every open connection whose client certificate is no longer paired, as after a revoke, a re-pair or
 * a replaced relay certificate. Returns how many were closed.
 */
export function closeConnectionsNotPaired(server: https.Server, isPaired: (fingerprint: string) => boolean): number {
  const byFingerprint = pairedConnections.get(server);
  if (!byFingerprint) return 0;
  let closed = 0;
  for (const [fingerprint, sockets] of byFingerprint) {
    if (isPaired(fingerprint)) continue;
    for (const socket of sockets) {
      socket.destroy();
      closed += 1;
    }
    byFingerprint.delete(fingerprint);
  }
  return closed;
}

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
    sendJson(res, { status: 404, body: { error: PAIRING_ONLY_MESSAGE } });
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
 * paired, unexpired certificate may send one CONNECT request, which becomes a tunnel to a destination the rules
 * allow; any other request gets 405. Without one, the connection is closed straight after the handshake, unless a
 * pairing code is active: then it may send one POST /pair. Paired connections are tracked, so
 * closeConnectionsNotPaired() can close them, and their tunnels, when trust is withdrawn.
 */
export function createRelayServer(credentials: RelayCredentials, access: RelayAccess, options: RelayServerOptions = {}): https.Server {
  const kinds = new WeakMap<TLSSocket, ConnectionKind>();
  const fingerprints = new WeakMap<TLSSocket, string>();
  const counts = new TunnelCounts(options.maxTunnelsPerInstance);
  const describe = (fingerprint: string) => () => {
    try {
      const name = access.instanceName?.(fingerprint);
      if (name) return JSON.stringify(name);
    } catch {
      // Fall back to the fingerprint
    }
    return `SHA-256 ${fingerprint.slice(0, 11)}`;
  };

  const server = https.createServer(
    // A client certificate is asked for but not checked against a CA, so the fingerprint check below decides
    { ...relaySecureContextOptions(credentials), requestCert: true, rejectUnauthorized: false },
    (req, res) => {
      const socket = req.socket as TLSSocket;
      if (kinds.get(socket) === 'pairing') {
        handlePairingRequest(req, res, socket, access);
        return;
      }
      res.writeHead(405, {
        Allow: 'CONNECT',
        Connection: 'close',
        'Content-Type': 'text/plain; charset=utf-8',
      });
      res.end(`${ONLY_CONNECT_MESSAGE}\n`);
    }
  );

  pairedConnections.set(server, new Map());
  tunnelCounts.set(server, counts);

  // A listener here stops the HTTP server destroying a timed-out connection itself, so a paired one gets an answer
  server.on('timeout', (socket: TLSSocket) => {
    if (kinds.get(socket) === 'paired') rejectRawSocket(socket, '408 Request Timeout', 'Send a CONNECT request.');
    else socket.destroy();
  });

  server.on('secureConnection', (socket: TLSSocket) => {
    let kind: ConnectionKind | undefined;
    let peer: ReturnType<typeof peerCertificate>;
    try {
      peer = peerCertificate(socket);
      if (peer && access.isPaired(peer.fingerprint)) kind = 'paired';
      else if (access.isPairingOpen()) kind = 'pairing';
    } catch (error) {
      console.error('[Relay] Could not check a connection:', error);
    }
    if (!kind) {
      socket.destroy();
      return;
    }
    kinds.set(socket, kind);
    if (kind === 'pairing') {
      socket.setTimeout(PAIRING_SOCKET_TIMEOUT_MS, () => socket.destroy());
      return;
    }
    fingerprints.set(socket, peer!.fingerprint);
    socket.setTimeout(options.connectRequestTimeoutMs ?? CONNECT_REQUEST_TIMEOUT_MS);
    trackPairedConnection(server, peer!.fingerprint, socket);
    try {
      access.recordConnection?.(peer!.fingerprint);
    } catch (error) {
      console.error('[Relay] Could not record a connection:', error);
    }
  });

  server.on('connect', (req: http.IncomingMessage, socket: Duplex, head: Buffer) => {
    const tlsSocket = req.socket as TLSSocket;
    const fingerprint = fingerprints.get(tlsSocket);
    if (kinds.get(tlsSocket) !== 'paired' || !fingerprint) {
      rejectRawSocket(socket, '403 Forbidden', 'Pair this instance before relaying.');
      return;
    }
    openTunnel(req, tlsSocket, head, {
      fingerprint,
      counts,
      open: options.openDestination,
      activity: options.activity,
      idleTimeoutMs: options.tunnelIdleTimeoutMs,
      describe: describe(fingerprint),
    });
  });

  server.on('upgrade', (req: http.IncomingMessage, socket: Duplex) => {
    if (kinds.get(req.socket as TLSSocket) === 'paired') rejectRawSocket(socket, '405 Method Not Allowed', ONLY_CONNECT_MESSAGE);
    else rejectRawSocket(socket, '404 Not Found', PAIRING_ONLY_MESSAGE);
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
