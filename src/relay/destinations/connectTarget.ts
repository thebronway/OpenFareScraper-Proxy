import net from 'node:net';

/** The only port the relay connects to. Everything Google and KAYAK need is HTTPS. */
export const ALLOWED_PORT = 443;
const MAX_HOSTNAME_LENGTH = 253;
const LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;

export interface ConnectTarget {
  /** A lowercase hostname without a trailing dot, or an IPv4 address. */
  host: string;
  port: number;
}

export type TargetRefusal = 'invalid target' | 'port not allowed' | 'IPv6 not allowed';

export type TargetResult = { ok: true; target: ConnectTarget } | { ok: false; reason: TargetRefusal };

/**
 * Parses the target of a CONNECT request, in authority form: host:port or [IPv6]:port. Only port 443 is allowed,
 * and IPv6 literals are refused, because the relay connects over IPv4 only.
 */
export function parseConnectTarget(authority: string): TargetResult {
  const match = /^(?:\[([^\]]+)\]|([^:[\]]+)):(\d{1,5})$/.exec(authority.trim());
  if (!match) return { ok: false, reason: 'invalid target' };
  const [, bracketed, plain, portText] = match;
  const port = Number(portText);
  if (port < 1 || port > 65_535) return { ok: false, reason: 'invalid target' };

  if (bracketed !== undefined) {
    return net.isIPv6(bracketed) ? { ok: false, reason: 'IPv6 not allowed' } : { ok: false, reason: 'invalid target' };
  }
  const host = plain.toLowerCase().replace(/\.$/, '');
  if (!net.isIPv4(host) && !isHostname(host)) return { ok: false, reason: 'invalid target' };
  if (port !== ALLOWED_PORT) return { ok: false, reason: 'port not allowed' };
  return { ok: true, target: { host, port } };
}

function isHostname(host: string): boolean {
  return host.length > 0 && host.length <= MAX_HOSTNAME_LENGTH && host.split('.').every((label) => LABEL.test(label));
}
