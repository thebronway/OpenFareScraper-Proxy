import { z } from 'zod';

export const PAIRING_CODE_PREFIX = 'ofsp1:';

/** What a pairing code carries. OpenFareScraper connects to address, checks the relay's fingerprint, then sends secret. */
export interface PairingCodeContents {
  address: string;
  /** SHA-256 fingerprint of the relay certificate, colon-separated uppercase hex. */
  fingerprint: string;
  /** The one-time secret, base64url. */
  secret: string;
}

const FINGERPRINT = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const SECRET = /^[A-Za-z0-9_-]{43}$/;

const payloadSchema = z
  .object({
    a: z.string().min(1).max(300),
    f: z.string().regex(FINGERPRINT),
    s: z.string().regex(SECRET),
  })
  .strict();

export function isPairingSecret(value: unknown): value is string {
  return typeof value === 'string' && SECRET.test(value);
}

/** Encodes the contents as one string: the version prefix, then base64url JSON. */
export function encodePairingCode(contents: PairingCodeContents): string {
  const json = JSON.stringify({ a: contents.address, f: contents.fingerprint, s: contents.secret });
  return `${PAIRING_CODE_PREFIX}${Buffer.from(json, 'utf8').toString('base64url')}`;
}

/** Reads a pairing code, or returns undefined if it is not one this version understands. */
export function decodePairingCode(code: string): PairingCodeContents | undefined {
  const trimmed = code.trim();
  if (!trimmed.startsWith(PAIRING_CODE_PREFIX) || trimmed.length > 1000) return undefined;
  const body = trimmed.slice(PAIRING_CODE_PREFIX.length);
  if (!/^[A-Za-z0-9_-]+$/.test(body)) return undefined;
  let json: unknown;
  try {
    json = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return undefined;
  }
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) return undefined;
  return { address: parsed.data.a, fingerprint: parsed.data.f, secret: parsed.data.s };
}
