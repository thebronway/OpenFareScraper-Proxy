import type { Db } from '@/db/index';
import {
  getRelayCertificate,
  insertRelayCertificateIfMissing,
  replaceRelayCertificate,
  type RelayCertificate,
} from '@/db/relayCertificate';
import { generateRelayCertificate, type GeneratedCertificate } from './certificateGenerator';

/**
 * Returns the stored relay certificate, creating and storing one first if there is none.
 * If another process stored one meanwhile, that one is kept and returned.
 */
export async function ensureRelayCertificate(
  db: Db,
  now: number,
  generate: (now: number) => Promise<GeneratedCertificate> = generateRelayCertificate
): Promise<{ certificate: RelayCertificate; created: boolean }> {
  const existing = getRelayCertificate(db);
  if (existing) return { certificate: existing, created: false };
  const generated = await generate(now);
  insertRelayCertificateIfMissing(db, generated);
  const stored = getRelayCertificate(db);
  if (!stored) throw new Error('The relay certificate could not be stored.');
  return { certificate: stored, created: stored.fingerprint === generated.fingerprint };
}

/** Creates a new key and certificate and stores it in place of the current one. Every paired instance must pair again. */
export async function replaceRelayCertificateNow(
  db: Db,
  now: number,
  generate: (now: number) => Promise<GeneratedCertificate> = generateRelayCertificate
): Promise<RelayCertificate> {
  const generated = await generate(now);
  replaceRelayCertificate(db, generated);
  return generated;
}
