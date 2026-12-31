import type http from 'node:http';
import type net from 'node:net';
import type { Duplex } from 'node:stream';
import { connectDestination, type ConnectOutcome, type ConnectRefusal } from './destinations/connectDestination';

/** Open tunnels allowed per paired instance. Chromium opens at most 32 connections per proxy, so normal use stays well below. */
export const MAX_TUNNELS_PER_INSTANCE = 64;
/** A tunnel with no traffic in either direction for this long is closed. Chromium reopens connections it needs. */
export const TUNNEL_IDLE_TIMEOUT_MS = 5 * 60_000;
/** A paired connection must send its CONNECT request within this time. */
export const CONNECT_REQUEST_TIMEOUT_MS = 10_000;
export const ONLY_CONNECT_MESSAGE = 'The relay only carries HTTPS, through CONNECT.';

/** A CONNECT refused by the host's pause switch or daily limits, whatever its destination. */
export interface HostRefusal {
  ok: false;
  reason: 'paused' | 'connection limit reached' | 'data limit reached' | 'settings unavailable';
  message: string;
  retryAfterSeconds?: number;
}

/** Applies the host's settings and the destination rules to a CONNECT target and opens a connection to it. Swapped out in tests. */
export type OpenDestination = (authority: string) => Promise<ConnectOutcome | HostRefusal>;

const STATUS_LINES: Record<number, string> = {
  400: '400 Bad Request',
  403: '403 Forbidden',
  429: '429 Too Many Requests',
  502: '502 Bad Gateway',
  503: '503 Service Unavailable',
  504: '504 Gateway Timeout',
};

/** The status for a refused CONNECT: 400 for a malformed target, 502 or 504 when it cannot be reached, 503 while paused, 429 over a daily limit, 403 otherwise. */
export function refusalStatus(reason: ConnectRefusal | HostRefusal['reason']): number {
  switch (reason) {
    case 'invalid target':
      return 400;
    case 'lookup failed':
    case 'connect failed':
      return 502;
    case 'connect timed out':
      return 504;
    case 'paused':
    case 'settings unavailable':
      return 503;
    case 'connection limit reached':
    case 'data limit reached':
      return 429;
    default:
      return 403;
  }
}

export function refusalMessage(reason: ConnectRefusal): string {
  switch (reason) {
    case 'invalid target':
      return 'The CONNECT target must be host:443.';
    case 'port not allowed':
      return 'The relay connects to port 443 only.';
    case 'IPv6 not allowed':
      return 'The relay connects over IPv4 only.';
    case 'site not allowed':
      return 'The relay is set to reach Google and KAYAK only.';
    case 'lookup failed':
      return 'The relay could not look up that hostname.';
    case 'connect failed':
      return 'The relay could not connect to that destination.';
    case 'connect timed out':
      return 'The connection to that destination timed out.';
    default:
      return `The relay does not connect to that destination (${reason}).`;
  }
}

/** Writes a complete HTTP response to a raw socket and closes it. */
export function rejectRawSocket(socket: Duplex, statusLine: string, message: string, retryAfterSeconds?: number): void {
  const body = `${message}\n`;
  socket.end(
    `HTTP/1.1 ${statusLine}\r\n` +
      'Connection: close\r\n' +
      'Content-Type: text/plain; charset=utf-8\r\n' +
      `Content-Length: ${Buffer.byteLength(body)}\r\n` +
      (retryAfterSeconds === undefined ? '' : `Retry-After: ${retryAfterSeconds}\r\n`) +
      '\r\n' +
      body
  );
}

/** Open tunnels per client certificate fingerprint, for the per-instance cap and the admin page's counts. */
export class TunnelCounts {
  private readonly open = new Map<string, number>();

  constructor(readonly limit = MAX_TUNNELS_PER_INSTANCE) {}

  /** Counts a new tunnel for this fingerprint, or returns false if it already has the most allowed. */
  tryAcquire(fingerprint: string): boolean {
    const current = this.open.get(fingerprint) ?? 0;
    if (current >= this.limit) return false;
    this.open.set(fingerprint, current + 1);
    return true;
  }

  release(fingerprint: string): void {
    const current = this.open.get(fingerprint) ?? 0;
    if (current <= 1) this.open.delete(fingerprint);
    else this.open.set(fingerprint, current - 1);
  }

  /** Open tunnels by fingerprint, without fingerprints that have none. */
  snapshot(): Map<string, number> {
    return new Map(this.open);
  }
}

/** Told about each CONNECT, to record activity for the host. Must not throw. */
export interface TunnelActivity {
  opened(fingerprint: string, host: string, socket: net.Socket): void;
  refused(reason: ConnectRefusal | HostRefusal['reason'] | 'too many open tunnels'): void;
}

export interface TunnelOptions {
  fingerprint: string;
  counts: TunnelCounts;
  open?: OpenDestination;
  activity?: TunnelActivity;
  idleTimeoutMs?: number;
  /** Names the instance in log lines. */
  describe?: () => string;
}

/** A CONNECT target as it may safely appear in a log line. */
function loggable(target: string): string {
  return JSON.stringify(target.length > 300 ? `${target.slice(0, 300)}...` : target);
}

/**
 * Opens a tunnel for a CONNECT request on a paired connection. The destination rules decide where it may go;
 * the relay connects to the checked address, answers 200 and then copies bytes both ways. When either side
 * closes, errors or is idle too long, both are closed. A refused destination gets a plain-text reason.
 */
export function openTunnel(req: http.IncomingMessage, client: net.Socket, head: Buffer, options: TunnelOptions): void {
  const { fingerprint, counts } = options;
  const target = req.url ?? '';
  const describe = options.describe ?? (() => 'an instance');
  // Errors end in 'close', which closes the other side
  client.on('error', () => client.destroy());
  // The paired connection's wait for a CONNECT request is over
  client.setTimeout(0);

  if (!counts.tryAcquire(fingerprint)) {
    console.warn(`[Relay] Refused CONNECT to ${loggable(target)} from ${describe()}: too many open tunnels`);
    options.activity?.refused('too many open tunnels');
    rejectRawSocket(client, STATUS_LINES[429], `This instance already has ${counts.limit} open tunnels.`);
    return;
  }
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    counts.release(fingerprint);
  };
  client.once('close', release);

  (options.open ?? connectDestination)(target)
    .then((outcome) => {
      if (outcome.ok) options.activity?.opened(fingerprint, outcome.host, outcome.socket);
      else options.activity?.refused(outcome.reason);
      if (client.destroyed) {
        if (outcome.ok) outcome.socket.destroy();
        return;
      }
      if (!outcome.ok) {
        console.warn(`[Relay] Refused CONNECT to ${loggable(target)} from ${describe()}: ${outcome.reason}`);
        const status = STATUS_LINES[refusalStatus(outcome.reason)];
        if ('message' in outcome) rejectRawSocket(client, status, outcome.message, outcome.retryAfterSeconds);
        else rejectRawSocket(client, status, refusalMessage(outcome.reason));
        return;
      }
      const upstream = outcome.socket;
      const closeBoth = () => {
        client.destroy();
        upstream.destroy();
      };
      upstream.on('error', closeBoth);
      upstream.once('close', closeBoth);
      client.once('close', closeBoth);
      upstream.setNoDelay(true);
      // Activity on the client side covers both directions, since everything from the destination is written to it
      client.setTimeout(options.idleTimeoutMs ?? TUNNEL_IDLE_TIMEOUT_MS);
      client.on('timeout', closeBoth);

      client.write('HTTP/1.1 200 Connection Established\r\n\r\n');
      if (head.length > 0) upstream.write(head);
      client.pipe(upstream);
      upstream.pipe(client);
    })
    .catch((error: unknown) => {
      console.error(`[Relay] CONNECT to ${loggable(target)} from ${describe()} failed:`, error);
      options.activity?.refused('connect failed');
      if (!client.destroyed) rejectRawSocket(client, STATUS_LINES[502], refusalMessage('connect failed'));
    });
}
