import { describe, expect, it } from 'vitest';
import { parseConnectTarget } from '@/relay/destinations/connectTarget';

describe('parseConnectTarget', () => {
  it('accepts a hostname on port 443, lowercased without a trailing dot', () => {
    expect(parseConnectTarget('WWW.Google.com.:443')).toEqual({ ok: true, target: { host: 'www.google.com', port: 443 } });
    expect(parseConnectTarget('www.kayak.com:443')).toEqual({ ok: true, target: { host: 'www.kayak.com', port: 443 } });
  });

  it('accepts an IPv4 address on port 443', () => {
    expect(parseConnectTarget('142.250.80.46:443')).toEqual({ ok: true, target: { host: '142.250.80.46', port: 443 } });
  });

  it.each(['www.google.com:80', 'www.google.com:8443', 'www.google.com:22', '142.250.80.46:80'])('refuses %s for its port', (target) => {
    expect(parseConnectTarget(target)).toEqual({ ok: false, reason: 'port not allowed' });
  });

  it('refuses IPv6 literals, including IPv4-mapped ones', () => {
    expect(parseConnectTarget('[2607:f8b0:4004:800::200e]:443')).toEqual({ ok: false, reason: 'IPv6 not allowed' });
    expect(parseConnectTarget('[::ffff:127.0.0.1]:443')).toEqual({ ok: false, reason: 'IPv6 not allowed' });
  });

  it.each([
    'www.google.com',
    ':443',
    'www.google.com:',
    'www.google.com:0',
    'www.google.com:65536',
    'www.google.com:443:443',
    '[not-an-ip]:443',
    'user@www.google.com:443',
    'www.goo_gle.com:443',
    '-bad.example.com:443',
    'bad-.example.com:443',
    'a..b.com:443',
    `${'a'.repeat(64)}.com:443`,
    `${'a.'.repeat(127)}com:443`,
    'http://www.google.com:443',
    'www.google.com/path:443',
  ])('refuses %s as invalid', (target) => {
    expect(parseConnectTarget(target)).toEqual({ ok: false, reason: 'invalid target' });
  });
});
