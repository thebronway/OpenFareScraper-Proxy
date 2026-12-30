/** Which sites the relay may reach: Google and KAYAK only, or any public site. */
export const SITE_ACCESS_MODES = ['flight_sites', 'any_public'] as const;
export type SiteAccess = (typeof SITE_ACCESS_MODES)[number];

export const DEFAULT_SITE_ACCESS: SiteAccess = 'flight_sites';

export function isSiteAccess(value: unknown): value is SiteAccess {
  return SITE_ACCESS_MODES.some((mode) => mode === value);
}
