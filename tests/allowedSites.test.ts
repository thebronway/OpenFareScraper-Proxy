import { describe, expect, it } from 'vitest';
import { GOOGLE_COUNTRY_DOMAINS, KAYAK_COUNTRY_DOMAINS } from '@/config/flightSites';
import { isFlightSite } from '@/relay/destinations/allowedSites';

describe('isFlightSite', () => {
  it.each([
    'google.com', 'www.google.com', 'consent.google.com', 'www.gstatic.com', 'fonts.gstatic.com', 'fonts.googleapis.com',
    'www.kayak.com', 'ca.kayak.com', 'content.r9cdn.net', 'cdn9.forter.com', 'api.ipify.org',
    'www.google.co.uk', 'consent.google.de', 'www.google.com.au', 'www.kayak.co.uk', 'www.kayak.de', 'www.kayak.com.mx',
  ])('allows %s', (host) => expect(isFlightSite(host)).toBe(true));

  it.each([
    'example.com', 'notgoogle.com', 'google.com.example', 'www.google.com.example.net', 'google.evil', 'kayak.evil', 'kayak-deals.com',
    'com', 'co.uk', 'storage.googleapis.com', 'googleapis.com', 'x.fonts.googleapis.com', 'ipify.org', 'www.googletagmanager.com', 'x.api.ipify.org',
    '8.8.8.8', '142.250.80.46',
  ])('refuses %s', (host) => expect(isFlightSite(host)).toBe(false));

  it('lists only Google and KAYAK country domains, without duplicates', () => {
    for (const domain of GOOGLE_COUNTRY_DOMAINS) expect(domain).toMatch(/^google\.(com?\.)?[a-z]{2,3}$/);
    for (const domain of KAYAK_COUNTRY_DOMAINS) expect(domain).toMatch(/^kayak\.(com?\.)?[a-z]{2}$/);
    const all = [...GOOGLE_COUNTRY_DOMAINS, ...KAYAK_COUNTRY_DOMAINS];
    expect(new Set(all).size).toBe(all.length);
  });
});
