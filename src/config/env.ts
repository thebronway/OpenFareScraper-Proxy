import { z } from 'zod';

const portSchema = z.coerce.number().int().min(1).max(65535);

/**
 * Reads a TCP port from an environment value, falling back to the default when unset or blank.
 * Throws on anything that is not a whole number from 1 to 65535.
 */
export function parsePort(value: string | undefined, fallback: number, name: string): number {
  if (value === undefined || value.trim() === '') {
    return fallback;
  }
  const result = portSchema.safeParse(value.trim());
  if (!result.success) {
    throw new Error(`${name} must be a whole number from 1 to 65535, got "${value}"`);
  }
  return result.data;
}

export const DEFAULT_ADMIN_PORT = 4100;
export const DEFAULT_RELAY_PORT = 4101;
/** Port the Next.js admin server listens on, on loopback only. The admin gate forwards to it. */
export const DEFAULT_ADMIN_INTERNAL_PORT = 4199;

/** TRUST_PROXY=true lets the admin gate read X-Forwarded-* headers from a reverse proxy on the local network. */
export function parseTrustProxy(value: string | undefined): boolean {
  return value?.trim().toLowerCase() === 'true';
}
