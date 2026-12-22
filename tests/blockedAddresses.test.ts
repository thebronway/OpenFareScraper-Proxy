import { describe, expect, it } from 'vitest';
import { blockedReason } from '@/relay/destinations/blockedAddresses';

describe('blockedReason', () => {
  it.each([
    ['0.0.0.0', 'this network'],
    ['0.255.255.255', 'this network'],
    ['10.0.0.0', 'private network'],
    ['10.255.255.255', 'private network'],
    ['100.64.0.0', 'shared address space'],
    ['100.127.255.255', 'shared address space'],
    ['127.0.0.1', 'loopback'],
    ['127.255.255.254', 'loopback'],
    ['169.254.0.1', 'link-local'],
    ['169.254.169.254', 'cloud metadata'],
    ['192.0.0.192', 'cloud metadata'],
    ['100.100.100.200', 'cloud metadata'],
    ['172.16.0.0', 'private network'],
    ['172.31.255.255', 'private network'],
    ['192.0.0.8', 'reserved'],
    ['192.0.2.1', 'documentation'],
    ['192.88.99.1', 'translation'],
    ['192.168.0.1', 'private network'],
    ['192.168.255.255', 'private network'],
    ['198.18.0.1', 'reserved'],
    ['198.19.255.255', 'reserved'],
    ['198.51.100.1', 'documentation'],
    ['203.0.113.1', 'documentation'],
    ['224.0.0.1', 'multicast'],
    ['239.255.255.255', 'multicast'],
    ['240.0.0.1', 'reserved'],
    ['255.255.255.255', 'reserved'],
  ])('blocks IPv4 %s as %s', (address, reason) => {
    expect(blockedReason(address)).toBe(reason);
  });

  it.each([
    ['::', 'this network'],
    ['::1', 'loopback'],
    ['64:ff9b::7f00:1', 'translation'],
    ['64:ff9b:1::1', 'translation'],
    ['100::1', 'reserved'],
    ['2001::1', 'reserved'],
    ['2001:1ff:ffff::1', 'reserved'],
    ['2001:db8::1', 'documentation'],
    ['2002:c0a8:1::1', 'translation'],
    ['3fff::1', 'documentation'],
    ['fc00::1', 'private network'],
    ['fdff:ffff::1', 'private network'],
    ['fd00:ec2::254', 'cloud metadata'],
    ['fe80::1', 'link-local'],
    ['febf::1', 'link-local'],
    ['fec0::1', 'link-local'],
    ['ff02::1', 'multicast'],
  ])('blocks IPv6 %s as %s', (address, reason) => {
    expect(blockedReason(address)).toBe(reason);
  });

  it.each([
    ['::ffff:127.0.0.1', 'loopback'],
    ['::ffff:7f00:1', 'loopback'],
    ['::ffff:10.1.2.3', 'private network'],
    ['::ffff:192.168.1.1', 'private network'],
    ['::ffff:169.254.169.254', 'cloud metadata'],
  ])('blocks IPv4-mapped %s by the IPv4 rules', (address, reason) => {
    expect(blockedReason(address)).toBe(reason);
  });

  it.each(['8.8.8.8', '1.1.1.1', '142.250.80.46', '9.255.255.255', '11.0.0.0', '100.63.255.255', '100.128.0.0',
    '172.15.255.255', '172.32.0.0', '192.167.255.255', '192.169.0.0', '198.17.255.255', '198.20.0.0', '223.255.255.255',
    '2607:f8b0:4004:800::200e', '2001:4860:4860::8888', '::ffff:8.8.8.8'])('allows public %s', (address) => {
    expect(blockedReason(address)).toBeNull();
  });

  it('refuses text that is not an IP address', () => {
    expect(blockedReason('example.com')).toBe('not an IP address');
    expect(blockedReason('')).toBe('not an IP address');
  });
});
