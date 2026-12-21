import { describe, expect, it } from 'vitest';
import { parseRelayAddress } from '@/services/pairing/relayAddress';

describe('parseRelayAddress', () => {
  it.each([
    ['203.0.113.5:4101', '203.0.113.5:4101'],
    ['  Relay.Example.COM:4101 ', 'relay.example.com:4101'],
    ['[2001:DB8::5]:4111', '[2001:db8::5]:4111'],
    ['relay:1', 'relay:1'],
    ['10.8.0.2:65535', '10.8.0.2:65535'],
  ])('accepts %s', (input, expected) => {
    expect(parseRelayAddress(input)).toEqual({ ok: true, address: expected });
  });

  it.each([
    ['no port', '203.0.113.5'],
    ['port 0', 'relay.example.com:0'],
    ['port too high', 'relay.example.com:65536'],
    ['unbracketed IPv6', '2001:db8::5:4101'],
    ['bad IPv6', '[2001:zz::1]:4101'],
    ['bad IPv4', '256.1.1.1:4101'],
    ['a scheme', 'https://relay.example.com:4101'],
    ['a path', 'relay.example.com:4101/x'],
    ['a user', 'me@relay.example.com:4101'],
    ['an underscore', 'my_relay:4101'],
    ['a label starting with a hyphen', '-relay.example.com:4101'],
    ['empty', ''],
    ['not a string', 4101],
  ])('refuses %s', (_name, input) => {
    expect(parseRelayAddress(input)).toMatchObject({ ok: false, error: expect.any(String) });
  });
});
