import net from 'node:net';

/**
 * Addresses allowed to open the admin page: loopback, private ranges, the shared range
 * used by CGNAT and VPNs such as Tailscale, and IPv6 unique-local and link-local.
 */
const localAddresses = new net.BlockList();
localAddresses.addSubnet('127.0.0.0', 8, 'ipv4');
localAddresses.addSubnet('10.0.0.0', 8, 'ipv4');
localAddresses.addSubnet('172.16.0.0', 12, 'ipv4');
localAddresses.addSubnet('192.168.0.0', 16, 'ipv4');
localAddresses.addSubnet('100.64.0.0', 10, 'ipv4');
localAddresses.addSubnet('169.254.0.0', 16, 'ipv4');
localAddresses.addAddress('::1', 'ipv6');
localAddresses.addSubnet('fc00::', 7, 'ipv6');
localAddresses.addSubnet('fe80::', 10, 'ipv6');

/**
 * Returns the address in a form BlockList can check, or null if it is not an IP address.
 * IPv4-mapped IPv6 addresses (::ffff:192.168.1.5) become plain IPv4, and zone IDs are dropped.
 */
export function normalizeAddress(address: string | undefined | null): string | null {
  if (!address) return null;
  let value = address.trim();
  const zoneIndex = value.indexOf('%');
  if (zoneIndex !== -1) value = value.slice(0, zoneIndex);
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(value);
  if (mapped) value = mapped[1];
  return net.isIP(value) === 0 ? null : value;
}

export function isLocalAddress(address: string | undefined | null): boolean {
  const normalized = normalizeAddress(address);
  if (!normalized) return false;
  return localAddresses.check(normalized, net.isIPv4(normalized) ? 'ipv4' : 'ipv6');
}

export interface AccessInput {
  /** The TCP peer address of the connection. */
  socketAddress: string | undefined;
  /** The raw X-Forwarded-For header, if any. */
  forwardedFor: string | string[] | undefined;
  trustProxy: boolean;
}

export type AccessResult =
  | { allowed: true; clientAddress: string; viaProxy: boolean }
  | { allowed: false; clientAddress: string | null; reason: string };

/**
 * Decides whether a connection may reach the admin page, and which client address to record.
 * X-Forwarded-For is used only when TRUST_PROXY is on and the connection comes from a local
 * address (the reverse proxy). The rightmost entry is the one the proxy added, so earlier
 * entries, which the browser could have written, are ignored.
 */
export function checkAdminAccess(input: AccessInput): AccessResult {
  const peer = normalizeAddress(input.socketAddress);
  if (!peer || !isLocalAddress(peer)) {
    return { allowed: false, clientAddress: peer, reason: 'not a local network address' };
  }

  const header = Array.isArray(input.forwardedFor)
    ? input.forwardedFor.join(',')
    : input.forwardedFor;
  if (!input.trustProxy || !header || header.trim() === '') {
    return { allowed: true, clientAddress: peer, viaProxy: false };
  }

  const entries = header
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  const client = normalizeAddress(entries[entries.length - 1]);
  if (!client) {
    return { allowed: false, clientAddress: null, reason: 'invalid X-Forwarded-For from proxy' };
  }
  if (!isLocalAddress(client)) {
    return { allowed: false, clientAddress: client, reason: 'not a local network address' };
  }
  return { allowed: true, clientAddress: client, viaProxy: true };
}
