import { describe, expect, it } from 'vitest';
import { decodePairingCode, encodePairingCode, PAIRING_CODE_PREFIX } from '@/services/pairing/pairingCodeFormat';

const contents = {
  address: 'relay.example.com:4101',
  fingerprint: Array.from({ length: 32 }, (_, i) => i.toString(16).padStart(2, '0').toUpperCase()).join(':'),
  secret: 'A'.repeat(43),
};

describe('pairing code format', () => {
  it('round-trips through one ofsp1: string', () => {
    const code = encodePairingCode(contents);
    expect(code.startsWith(PAIRING_CODE_PREFIX)).toBe(true);
    expect(code).toMatch(/^ofsp1:[A-Za-z0-9_-]+$/);
    expect(decodePairingCode(`  ${code}\n`)).toEqual(contents);
  });

  const encodeRaw = (value: unknown) => `${PAIRING_CODE_PREFIX}${Buffer.from(JSON.stringify(value)).toString('base64url')}`;

  it.each([
    ['another prefix', `ofsp2:${encodePairingCode(contents).slice(6)}`],
    ['no prefix', encodePairingCode(contents).slice(6)],
    ['bad base64url', `${PAIRING_CODE_PREFIX}abc+/=`],
    ['not JSON', `${PAIRING_CODE_PREFIX}${Buffer.from('nope').toString('base64url')}`],
    ['a lowercase fingerprint', encodeRaw({ a: contents.address, f: contents.fingerprint.toLowerCase(), s: contents.secret })],
    ['a short secret', encodeRaw({ a: contents.address, f: contents.fingerprint, s: 'abc' })],
    ['extra fields', encodeRaw({ a: contents.address, f: contents.fingerprint, s: contents.secret, x: 1 })],
    ['a missing address', encodeRaw({ f: contents.fingerprint, s: contents.secret })],
    ['an overlong code', `${PAIRING_CODE_PREFIX}${'A'.repeat(1000)}`],
  ])('refuses %s', (_name, code) => {
    expect(decodePairingCode(code)).toBeUndefined();
  });
});
