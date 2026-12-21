import { describe, expect, it } from 'vitest';
import { DEFAULT_PUBLIC_IP_LOOKUP_URL, getLookupSettings, lookupUrlSchema } from '@/services/status/publicIpSettings';

describe('lookupUrlSchema', () => {
  it('accepts and normalizes https URLs', () => {
    expect(lookupUrlSchema.parse('  https://ifconfig.me/ip ')).toBe('https://ifconfig.me/ip');
    expect(lookupUrlSchema.parse('https://EXAMPLE.com')).toBe('https://example.com/');
  });

  it.each([
    ['', 'Enter a lookup URL'],
    ['not a url', 'valid URL'],
    ['http://api.ipify.org/', 'https://'],
    ['ftp://api.ipify.org/', 'https://'],
    ['https://user:pass@api.ipify.org/', 'username or password'],
    [`https://example.com/${'a'.repeat(512)}`, 'at most 512'],
  ])('refuses %j', (value, message) => {
    const result = lookupUrlSchema.safeParse(value);
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain(message);
  });
});

describe('getLookupSettings', () => {
  it('defaults to on with ipify', () => {
    expect(getLookupSettings({})).toEqual({ enabled: true, url: DEFAULT_PUBLIC_IP_LOOKUP_URL, isDefaultUrl: true, error: null });
    expect(getLookupSettings({ PUBLIC_IP_LOOKUP: 'true', PUBLIC_IP_LOOKUP_URL: '  ' }).url).toBe(DEFAULT_PUBLIC_IP_LOOKUP_URL);
  });

  it.each(['false', 'FALSE', ' 0 ', 'off', 'no'])('turns off with PUBLIC_IP_LOOKUP=%j', (value) => {
    expect(getLookupSettings({ PUBLIC_IP_LOOKUP: value }).enabled).toBe(false);
  });

  it('uses PUBLIC_IP_LOOKUP_URL', () => {
    expect(getLookupSettings({ PUBLIC_IP_LOOKUP_URL: 'https://ifconfig.me/ip' })).toEqual({
      enabled: true,
      url: 'https://ifconfig.me/ip',
      isDefaultUrl: false,
      error: null,
    });
  });

  it('reports an invalid URL instead of throwing', () => {
    const settings = getLookupSettings({ PUBLIC_IP_LOOKUP_URL: 'http://api.ipify.org/' });
    expect(settings.enabled).toBe(true);
    expect(settings.error).toBe('PUBLIC_IP_LOOKUP_URL is not valid. The lookup URL must start with https://.');
  });
});
