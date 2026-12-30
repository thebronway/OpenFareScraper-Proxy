import { FLIGHT_SITE_DOMAINS, FLIGHT_SITE_HOSTS, GOOGLE_COUNTRY_DOMAINS, KAYAK_COUNTRY_DOMAINS } from '@/config/flightSites';

const HOSTS = new Set(FLIGHT_SITE_HOSTS);
const DOMAINS = new Set([...FLIGHT_SITE_DOMAINS, ...GOOGLE_COUNTRY_DOMAINS, ...KAYAK_COUNTRY_DOMAINS]);

/** True for a site flight searches need. Takes a host from parseConnectTarget(), so lowercase without a trailing dot. */
export function isFlightSite(host: string): boolean {
  if (HOSTS.has(host)) return true;
  // Checks the host and each parent domain, so notgoogle.com and google.com.example do not match
  const labels = host.split('.');
  return labels.some((_, index) => DOMAINS.has(labels.slice(index).join('.')));
}
