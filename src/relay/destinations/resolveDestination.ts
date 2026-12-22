import { promises as dns } from 'node:dns';
import net from 'node:net';
import { blockedReason, type BlockedReason } from './blockedAddresses';
import type { ConnectTarget } from './connectTarget';

/** Looks a hostname up, returning its IPv4 addresses. Swapped out in tests. */
export type LookupIPv4 = (hostname: string) => Promise<string[]>;

export const lookupIPv4: LookupIPv4 = async (hostname) => {
  const answers = await dns.lookup(hostname, { family: 4, all: true });
  return answers.map((answer) => answer.address);
};

export type DestinationRefusal = 'lookup failed' | BlockedReason;

export type Destination =
  | { ok: true; host: string; address: string; port: number }
  | { ok: false; host: string; reason: DestinationRefusal; address?: string };

/**
 * Finds the address to connect to for a parsed target, at the relay, so DNS answers match the relay's location.
 * If any answer is blocked, the destination is refused: a mix of public and local answers is a sign of a DNS
 * rebinding attempt. Connect to the address returned, never the hostname, so a second lookup cannot change it.
 */
export async function resolveDestination(target: ConnectTarget, lookup: LookupIPv4 = lookupIPv4): Promise<Destination> {
  const { host, port } = target;
  let addresses: string[];
  if (net.isIPv4(host)) {
    addresses = [host];
  } else {
    try {
      addresses = await lookup(host);
    } catch {
      return { ok: false, host, reason: 'lookup failed' };
    }
  }
  if (addresses.length === 0) return { ok: false, host, reason: 'lookup failed' };

  for (const address of addresses) {
    const reason = blockedReason(address);
    if (reason) return { ok: false, host, reason, address };
  }
  // The IPv4-only lookup can still be given a non-IPv4 answer by a stub; refuse anything that is not IPv4
  const address = addresses[0];
  if (!net.isIPv4(address)) return { ok: false, host, reason: 'not an IP address', address };
  return { ok: true, host, address, port };
}
