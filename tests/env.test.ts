import { describe, expect, it } from 'vitest';
import { parsePort } from '@/config/env';

describe('parsePort', () => {
  it('uses the fallback when unset or blank', () => {
    expect(parsePort(undefined, 4101, 'RELAY_PORT')).toBe(4101);
    expect(parsePort('  ', 4101, 'RELAY_PORT')).toBe(4101);
  });

  it('accepts a valid port', () => {
    expect(parsePort('4111', 4101, 'RELAY_PORT')).toBe(4111);
    expect(parsePort(' 65535 ', 4101, 'RELAY_PORT')).toBe(65535);
  });

  it.each(['0', '65536', '-1', '41.5', 'abc', '4101x'])('rejects %s', (value) => {
    expect(() => parsePort(value, 4101, 'RELAY_PORT')).toThrow(/RELAY_PORT/);
  });
});
