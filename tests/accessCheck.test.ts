import { describe, expect, it } from 'vitest';
import { checkAdminAccess, isLocalAddress, normalizeAddress } from '@/admin/accessCheck';
import { parseTrustProxy } from '@/config/env';

describe('normalizeAddress', () => {
  it('turns IPv4-mapped IPv6 into IPv4 and drops zone IDs', () => {
    expect(normalizeAddress('::ffff:192.168.1.5')).toBe('192.168.1.5');
    expect(normalizeAddress('::FFFF:10.0.0.1')).toBe('10.0.0.1');
    expect(normalizeAddress('fe80::1%eth0')).toBe('fe80::1');
  });

  it('rejects anything that is not an IP address', () => {
    expect(normalizeAddress(undefined)).toBeNull();
    expect(normalizeAddress('')).toBeNull();
    expect(normalizeAddress('localhost')).toBeNull();
    expect(normalizeAddress('192.168.1.5:4100')).toBeNull();
    expect(normalizeAddress('999.1.1.1')).toBeNull();
  });
});

describe('isLocalAddress', () => {
  it.each([
    '127.0.0.1',
    '127.5.5.5',
    '10.1.2.3',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.5',
    '100.64.0.1',
    '100.127.255.254',
    '169.254.10.10',
    '::1',
    'fd12:3456::1',
    'fe80::1',
    '::ffff:192.168.1.5',
  ])('allows %s', (address) => {
    expect(isLocalAddress(address)).toBe(true);
  });

  it.each([
    '8.8.8.8',
    '172.32.0.1',
    '172.15.255.255',
    '100.128.0.1',
    '192.169.0.1',
    '11.0.0.1',
    '2001:4860:4860::8888',
    '::ffff:8.8.8.8',
    '::',
    '0.0.0.0',
    'not-an-ip',
  ])('refuses %s', (address) => {
    expect(isLocalAddress(address)).toBe(false);
  });
});

describe('checkAdminAccess', () => {
  it('uses the socket address and ignores X-Forwarded-For when TRUST_PROXY is off', () => {
    expect(
      checkAdminAccess({ socketAddress: '192.168.1.5', forwardedFor: '8.8.8.8', trustProxy: false })
    ).toEqual({ allowed: true, clientAddress: '192.168.1.5', viaProxy: false });
  });

  it('refuses a public socket address even when X-Forwarded-For claims a local one', () => {
    for (const trustProxy of [false, true]) {
      const result = checkAdminAccess({
        socketAddress: '203.0.113.9',
        forwardedFor: '192.168.1.5',
        trustProxy,
      });
      expect(result.allowed).toBe(false);
    }
  });

  it('refuses a connection with no socket address', () => {
    expect(
      checkAdminAccess({ socketAddress: undefined, forwardedFor: undefined, trustProxy: true }).allowed
    ).toBe(false);
  });

  it('uses the rightmost X-Forwarded-For entry from a trusted local proxy', () => {
    expect(
      checkAdminAccess({
        socketAddress: '172.18.0.2',
        forwardedFor: '8.8.8.8, 192.168.1.20',
        trustProxy: true,
      })
    ).toEqual({ allowed: true, clientAddress: '192.168.1.20', viaProxy: true });
  });

  it('refuses when a trusted proxy reports a public client', () => {
    const result = checkAdminAccess({
      socketAddress: '172.18.0.2',
      forwardedFor: '192.168.1.20, 203.0.113.9',
      trustProxy: true,
    });
    expect(result).toMatchObject({ allowed: false, clientAddress: '203.0.113.9' });
  });

  it('refuses when a trusted proxy sends an invalid client address', () => {
    const result = checkAdminAccess({
      socketAddress: '172.18.0.2',
      forwardedFor: '192.168.1.20, garbage',
      trustProxy: true,
    });
    expect(result.allowed).toBe(false);
  });

  it('joins repeated X-Forwarded-For headers before taking the rightmost entry', () => {
    expect(
      checkAdminAccess({
        socketAddress: '127.0.0.1',
        forwardedFor: ['8.8.8.8', '10.0.0.7'],
        trustProxy: true,
      })
    ).toEqual({ allowed: true, clientAddress: '10.0.0.7', viaProxy: true });
  });

  it('falls back to the socket address when a trusted proxy sends no header', () => {
    expect(
      checkAdminAccess({ socketAddress: '::ffff:127.0.0.1', forwardedFor: '  ', trustProxy: true })
    ).toEqual({ allowed: true, clientAddress: '127.0.0.1', viaProxy: false });
  });
});

describe('parseTrustProxy', () => {
  it('is on only for "true"', () => {
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy(' TRUE ')).toBe(true);
    expect(parseTrustProxy(undefined)).toBe(false);
    expect(parseTrustProxy('1')).toBe(false);
    expect(parseTrustProxy('yes')).toBe(false);
    expect(parseTrustProxy('false')).toBe(false);
  });
});
