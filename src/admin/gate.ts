import http from 'node:http';
import type { Duplex } from 'node:stream';
import { checkAdminAccess } from './accessCheck';

export const REFUSED_MESSAGE =
  'The OpenFareScraper-Proxy admin page accepts connections from the local network only.';

/** Headers that describe the client or the connection. The gate replaces them with values it has checked. */
const CLIENT_HEADERS = [
  'x-forwarded-for',
  'x-forwarded-proto',
  'x-forwarded-host',
  'x-forwarded-port',
  'x-real-ip',
  'forwarded',
];

/** Hop-by-hop headers, which apply to one connection only and must not be passed on. */
const HOP_BY_HOP_HEADERS = [
  'connection',
  'keep-alive',
  'proxy-connection',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
];

export interface AdminGateOptions {
  upstreamHost: string;
  upstreamPort: number;
  trustProxy: boolean;
  log?: (message: string) => void;
}

function firstHeader(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.split(',')[0]?.trim() || undefined;
}

/**
 * Builds the headers sent to the admin server. Only the gate sets the X-Forwarded-* headers,
 * so the admin server can trust them. Protocol and host come from the proxy only when the
 * request came through a trusted proxy.
 */
export function buildUpstreamHeaders(
  incoming: http.IncomingHttpHeaders,
  clientAddress: string,
  viaProxy: boolean
): http.OutgoingHttpHeaders {
  const headers: http.OutgoingHttpHeaders = { ...incoming };

  for (const token of (incoming.connection ?? '').split(',')) {
    const name = token.trim().toLowerCase();
    if (name) delete headers[name];
  }
  for (const name of [...CLIENT_HEADERS, ...HOP_BY_HOP_HEADERS]) {
    delete headers[name];
  }

  const host = incoming.host ?? '';
  let proto = 'http';
  let forwardedHost = host;
  if (viaProxy) {
    const proxyProto = firstHeader(incoming['x-forwarded-proto'])?.toLowerCase();
    if (proxyProto === 'http' || proxyProto === 'https') proto = proxyProto;
    forwardedHost = firstHeader(incoming['x-forwarded-host']) ?? host;
  }

  headers['x-forwarded-for'] = clientAddress;
  headers['x-forwarded-proto'] = proto;
  headers['x-forwarded-host'] = forwardedHost;
  return headers;
}

function refuseSocket(socket: Duplex, statusLine: string, message: string): void {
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

/**
 * Creates the server on the admin port. It refuses connections from outside the local network,
 * then passes each request to the admin server, which listens on loopback only.
 */
export function createAdminGate(options: AdminGateOptions): http.Server {
  const log = options.log ?? ((message: string) => console.warn(message));
  const agent = new http.Agent({ keepAlive: true });

  const server = http.createServer((req, res) => {
    const access = checkAdminAccess({
      socketAddress: req.socket.remoteAddress,
      forwardedFor: req.headers['x-forwarded-for'],
      trustProxy: options.trustProxy,
    });

    if (!access.allowed) {
      log(`[AdminGate] Refused ${access.clientAddress ?? 'unknown address'}: ${access.reason}`);
      res.writeHead(403, { Connection: 'close', 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(`${REFUSED_MESSAGE}\n`);
      return;
    }

    const upstream = http.request(
      {
        host: options.upstreamHost,
        port: options.upstreamPort,
        method: req.method,
        path: req.url,
        headers: buildUpstreamHeaders(req.headers, access.clientAddress, access.viaProxy),
        agent,
      },
      (upstreamRes) => {
        res.writeHead(upstreamRes.statusCode ?? 502, upstreamRes.statusMessage, upstreamRes.headers);
        upstreamRes.pipe(res);
      }
    );

    upstream.on('error', (error) => {
      log(`[AdminGate] Admin server request failed: ${error.message}`);
      if (!res.headersSent) {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('The admin server is not responding.\n');
      } else {
        res.destroy();
      }
    });

    res.on('close', () => {
      if (!res.writableFinished) upstream.destroy();
    });

    req.pipe(upstream);
  });

  // The admin page does not use WebSockets or CONNECT
  server.on('upgrade', (_req, socket) => {
    refuseSocket(socket, '501 Not Implemented', 'Upgrades are not supported.');
  });
  server.on('connect', (_req, socket) => {
    refuseSocket(socket, '501 Not Implemented', 'CONNECT is not supported on the admin port.');
  });
  server.on('clientError', (_err, socket) => {
    if (socket.writable) {
      refuseSocket(socket, '400 Bad Request', 'Bad request.');
    } else {
      socket.destroy();
    }
  });
  server.on('close', () => agent.destroy());

  return server;
}
