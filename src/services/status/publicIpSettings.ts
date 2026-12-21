import { z } from 'zod';

/** The same service OpenFareScraper's connection test uses. Returns {"ip":"203.0.113.7"}. */
export const DEFAULT_PUBLIC_IP_LOOKUP_URL = 'https://api.ipify.org/?format=json';
export const LOOKUP_URL_MAX_LENGTH = 512;

export interface PublicIpLookupSettings {
  enabled: boolean;
  url: string;
  isDefaultUrl: boolean;
  /** Why PUBLIC_IP_LOOKUP_URL was refused. No lookup runs while this is set. */
  error: string | null;
}

/** An https:// URL with no username or password. Returns the normalized URL. */
export const lookupUrlSchema = z
  .string()
  .trim()
  .min(1, 'Enter a lookup URL.')
  .max(LOOKUP_URL_MAX_LENGTH, `The lookup URL must be at most ${LOOKUP_URL_MAX_LENGTH} characters.`)
  .transform((value, ctx) => {
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      ctx.addIssue({ code: 'custom', message: 'Enter a valid URL.' });
      return z.NEVER;
    }
    if (url.protocol !== 'https:') {
      ctx.addIssue({ code: 'custom', message: 'The lookup URL must start with https://.' });
      return z.NEVER;
    }
    if (url.username || url.password) {
      ctx.addIssue({ code: 'custom', message: 'The lookup URL must not contain a username or password.' });
      return z.NEVER;
    }
    return url.href;
  });

const OFF_VALUES = new Set(['false', '0', 'off', 'no']);

/**
 * Reads PUBLIC_IP_LOOKUP (on unless false, 0, off or no) and PUBLIC_IP_LOOKUP_URL (ipify when unset).
 * An invalid URL does not stop the container: the lookup is skipped and the admin page shows why.
 */
export function getLookupSettings(env: Record<string, string | undefined> = process.env): PublicIpLookupSettings {
  const enabled = !OFF_VALUES.has(env.PUBLIC_IP_LOOKUP?.trim().toLowerCase() ?? '');
  const configured = env.PUBLIC_IP_LOOKUP_URL?.trim();
  if (!configured) {
    return { enabled, url: DEFAULT_PUBLIC_IP_LOOKUP_URL, isDefaultUrl: true, error: null };
  }
  const parsed = lookupUrlSchema.safeParse(configured);
  if (!parsed.success) {
    const reason = parsed.error.issues[0]?.message ?? 'Enter a valid URL.';
    return { enabled, url: configured, isDefaultUrl: false, error: `PUBLIC_IP_LOOKUP_URL is not valid. ${reason}` };
  }
  return { enabled, url: parsed.data, isDefaultUrl: parsed.data === DEFAULT_PUBLIC_IP_LOOKUP_URL, error: null };
}
