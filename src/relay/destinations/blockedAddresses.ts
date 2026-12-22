import net from 'node:net';

/** Why an address is refused. Shown to the host and kept with refused connections. */
export type BlockedReason =
  | 'this network'
  | 'private network'
  | 'shared address space'
  | 'loopback'
  | 'link-local'
  | 'cloud metadata'
  | 'reserved'
  | 'documentation'
  | 'multicast'
  | 'translation'
  | 'not an IP address';

interface Rule {
  network: string;
  prefix: number;
  family: 'ipv4' | 'ipv6';
  reason: BlockedReason;
}

/**
 * Addresses the relay never connects to, from the IANA special-purpose registries, so a paired instance cannot
 * reach the host's own network. IPv4-mapped IPv6 addresses (::ffff:a.b.c.d) are matched by the IPv4 rules, as
 * net.BlockList does. Metadata addresses come first, so they are reported as such rather than as link-local.
 */
const RULES: Rule[] = [
  // Cloud metadata: AWS, Azure, GCP and others; Oracle; Alibaba; AWS over IPv6
  { network: '169.254.169.254', prefix: 32, family: 'ipv4', reason: 'cloud metadata' },
  { network: '192.0.0.192', prefix: 32, family: 'ipv4', reason: 'cloud metadata' },
  { network: '100.100.100.200', prefix: 32, family: 'ipv4', reason: 'cloud metadata' },
  { network: 'fd00:ec2::254', prefix: 128, family: 'ipv6', reason: 'cloud metadata' },

  { network: '0.0.0.0', prefix: 8, family: 'ipv4', reason: 'this network' },
  { network: '10.0.0.0', prefix: 8, family: 'ipv4', reason: 'private network' },
  { network: '100.64.0.0', prefix: 10, family: 'ipv4', reason: 'shared address space' },
  { network: '127.0.0.0', prefix: 8, family: 'ipv4', reason: 'loopback' },
  { network: '169.254.0.0', prefix: 16, family: 'ipv4', reason: 'link-local' },
  { network: '172.16.0.0', prefix: 12, family: 'ipv4', reason: 'private network' },
  { network: '192.0.0.0', prefix: 24, family: 'ipv4', reason: 'reserved' },
  { network: '192.0.2.0', prefix: 24, family: 'ipv4', reason: 'documentation' },
  { network: '192.88.99.0', prefix: 24, family: 'ipv4', reason: 'translation' },
  { network: '192.168.0.0', prefix: 16, family: 'ipv4', reason: 'private network' },
  { network: '198.18.0.0', prefix: 15, family: 'ipv4', reason: 'reserved' },
  { network: '198.51.100.0', prefix: 24, family: 'ipv4', reason: 'documentation' },
  { network: '203.0.113.0', prefix: 24, family: 'ipv4', reason: 'documentation' },
  { network: '224.0.0.0', prefix: 4, family: 'ipv4', reason: 'multicast' },
  { network: '240.0.0.0', prefix: 4, family: 'ipv4', reason: 'reserved' },

  { network: '::', prefix: 128, family: 'ipv6', reason: 'this network' },
  { network: '::1', prefix: 128, family: 'ipv6', reason: 'loopback' },
  { network: '64:ff9b::', prefix: 96, family: 'ipv6', reason: 'translation' },
  { network: '64:ff9b:1::', prefix: 48, family: 'ipv6', reason: 'translation' },
  { network: '100::', prefix: 64, family: 'ipv6', reason: 'reserved' },
  { network: '2001::', prefix: 23, family: 'ipv6', reason: 'reserved' },
  { network: '2001:db8::', prefix: 32, family: 'ipv6', reason: 'documentation' },
  { network: '2002::', prefix: 16, family: 'ipv6', reason: 'translation' },
  { network: '3fff::', prefix: 20, family: 'ipv6', reason: 'documentation' },
  { network: 'fc00::', prefix: 7, family: 'ipv6', reason: 'private network' },
  { network: 'fe80::', prefix: 10, family: 'ipv6', reason: 'link-local' },
  { network: 'fec0::', prefix: 10, family: 'ipv6', reason: 'link-local' },
  { network: 'ff00::', prefix: 8, family: 'ipv6', reason: 'multicast' },
];

const LISTS = RULES.map((rule) => {
  const list = new net.BlockList();
  list.addSubnet(rule.network, rule.prefix, rule.family);
  return { list, reason: rule.reason };
});

/** The reason an IP address is refused, or null if it is a public address the relay may reach. */
export function blockedReason(address: string): BlockedReason | null {
  const version = net.isIP(address);
  if (version === 0) return 'not an IP address';
  const family = version === 4 ? 'ipv4' : 'ipv6';
  for (const { list, reason } of LISTS) {
    if (list.check(address, family)) return reason;
  }
  return null;
}
