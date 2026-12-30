import net from 'node:net';
import { isFlightSite } from './allowedSites';
import { parseConnectTarget, type TargetRefusal } from './connectTarget';
import { lookupIPv4, resolveDestination, type DestinationRefusal, type LookupIPv4 } from './resolveDestination';

/** How long a connection to a destination may take to open. */
export const CONNECT_TIMEOUT_MS = 10_000;

export type ConnectRefusal = TargetRefusal | DestinationRefusal | 'site not allowed' | 'connect failed' | 'connect timed out';

export type ConnectOutcome =
  | { ok: true; socket: net.Socket; host: string; address: string; port: number }
  | { ok: false; reason: ConnectRefusal; host?: string; address?: string };

export interface ConnectOptions {
  /** Whether the host may be reached, checked before it is looked up. Defaults to flight sites only. */
  isSiteAllowed?: (host: string) => boolean;
  lookup?: LookupIPv4;
  /** Opens the TCP connection to the checked address. Swapped out in tests. */
  connect?: (address: string, port: number) => net.Socket;
  timeoutMs?: number;
}

const defaultConnect = (address: string, port: number) => net.connect({ host: address, port, family: 4 });

/**
 * Applies the destination rules to a CONNECT target, then connects to the address that was checked. Resolves
 * with an open socket, or the reason the destination was refused or could not be reached.
 */
export async function connectDestination(authority: string, options: ConnectOptions = {}): Promise<ConnectOutcome> {
  const parsed = parseConnectTarget(authority);
  if (!parsed.ok) return { ok: false, reason: parsed.reason };
  if (!(options.isSiteAllowed ?? isFlightSite)(parsed.target.host)) {
    return { ok: false, reason: 'site not allowed', host: parsed.target.host };
  }
  const destination = await resolveDestination(parsed.target, options.lookup ?? lookupIPv4);
  if (!destination.ok) return destination;

  const { host, address, port } = destination;
  const socket = (options.connect ?? defaultConnect)(address, port);
  return new Promise((resolve) => {
    const finish = (outcome: ConnectOutcome) => {
      clearTimeout(timer);
      socket.off('connect', onConnect);
      socket.off('error', onError);
      resolve(outcome);
    };
    const onConnect = () => finish({ ok: true, socket, host, address, port });
    const onError = () => {
      socket.destroy();
      finish({ ok: false, reason: 'connect failed', host, address });
    };
    const timer = setTimeout(() => {
      socket.destroy();
      finish({ ok: false, reason: 'connect timed out', host, address });
    }, options.timeoutMs ?? CONNECT_TIMEOUT_MS);
    socket.once('connect', onConnect);
    socket.once('error', onError);
  });
}
