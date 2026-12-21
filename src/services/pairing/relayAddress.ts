import net from 'node:net';

export type AddressResult = { ok: true; address: string } | { ok: false; error: string };

const HOSTNAME_LABEL = /^(?!-)[a-z0-9-]{1,63}(?<!-)$/;
const ADDRESS_ERROR = 'Enter the address as host:port, such as 203.0.113.5:4101, relay.example.com:4101 or [2001:db8::5]:4101.';

function isHostname(host: string): boolean {
  if (host.length > 253) return false;
  const labels = host.split('.');
  // An all-numeric name would be mistaken for a malformed IPv4 address
  if (labels.every((label) => /^\d+$/.test(label))) return false;
  return labels.every((label) => HOSTNAME_LABEL.test(label));
}

/**
 * Checks the address OpenFareScraper will use to reach the relay and returns it in a normal form:
 * a lowercase hostname, an IPv4 address or a bracketed IPv6 address, then a port from 1 to 65535.
 */
export function parseRelayAddress(input: unknown): AddressResult {
  if (typeof input !== 'string') return { ok: false, error: ADDRESS_ERROR };
  const value = input.trim();
  const match = /^(\[[^\]]+\]|[^:[\]]+):(\d{1,5})$/.exec(value);
  if (!match) return { ok: false, error: ADDRESS_ERROR };
  const port = Number(match[2]);
  if (port < 1 || port > 65535) return { ok: false, error: 'The port must be from 1 to 65535.' };
  let host = match[1];
  if (host.startsWith('[')) {
    host = host.slice(1, -1).toLowerCase();
    if (!net.isIPv6(host)) return { ok: false, error: ADDRESS_ERROR };
    return { ok: true, address: `[${host}]:${port}` };
  }
  host = host.toLowerCase();
  if (!net.isIPv4(host) && !isHostname(host)) return { ok: false, error: ADDRESS_ERROR };
  return { ok: true, address: `${host}:${port}` };
}
