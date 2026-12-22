import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { Db } from '@/db/index';
import { deletePairingCode, getPairingCode, replacePairingCode, type StoredPairingCode } from '@/db/pairingCode';
import { MAX_PAIRING_FAILURES, PAIRING_CODE_TTL_MS, PAIRING_SECRET_BYTES } from './limits';
import { encodePairingCode } from './pairingCodeFormat';

export type PairingCodeState = 'active' | 'expired' | 'used' | 'locked' | 'superseded';

export function hashPairingSecret(secret: string): string {
  return createHash('sha256').update(secret, 'utf8').digest('hex');
}

/** Compares a secret with the stored hash in constant time. */
export function pairingSecretMatches(secret: string, secretHash: string): boolean {
  const given = Buffer.from(hashPairingSecret(secret), 'hex');
  const stored = Buffer.from(secretHash, 'hex');
  return given.length === stored.length && timingSafeEqual(given, stored);
}

/**
 * Whether a stored code can still pair. A code made before the relay certificate was replaced
 * carries the old fingerprint, so OpenFareScraper would refuse the relay: it is superseded.
 */
export function pairingCodeState(code: StoredPairingCode, now: number, relayFingerprint: string | undefined): PairingCodeState {
  if (code.usedAt !== null) return 'used';
  if (code.failedAttempts >= MAX_PAIRING_FAILURES) return 'locked';
  if (now >= code.expiresAt) return 'expired';
  if (code.relayFingerprint !== relayFingerprint) return 'superseded';
  return 'active';
}

/** True while a code can be redeemed, so the relay accepts one pairing request without a client certificate. */
export function isPairingOpen(db: Db, now: number, relayFingerprint: string | undefined): boolean {
  const code = getPairingCode(db);
  return code !== undefined && pairingCodeState(code, now, relayFingerprint) === 'active';
}

export interface NewPairingCode {
  code: string;
  expiresAt: number;
}

/**
 * Creates a code in place of any earlier one. The code is returned once and only its secret's hash is kept.
 * With replacesInstanceId it is a re-pair code: the certificate it pairs replaces that instance's certificate.
 */
export function createPairingCode(
  db: Db,
  input: { instanceName: string; address: string; relayFingerprint: string; now: number; replacesInstanceId?: number }
): NewPairingCode {
  const secret = randomBytes(PAIRING_SECRET_BYTES).toString('base64url');
  const expiresAt = input.now + PAIRING_CODE_TTL_MS;
  replacePairingCode(db, {
    secretHash: hashPairingSecret(secret),
    instanceName: input.instanceName,
    address: input.address,
    relayFingerprint: input.relayFingerprint,
    createdAt: input.now,
    expiresAt,
    replacesInstanceId: input.replacesInstanceId ?? null,
  });
  return { code: encodePairingCode({ address: input.address, fingerprint: input.relayFingerprint, secret }), expiresAt };
}

export function cancelPairingCode(db: Db): void {
  deletePairingCode(db);
}
