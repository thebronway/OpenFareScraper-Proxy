import type https from 'node:https';
import type { Db } from '@/db/index';
import { getRelayCertificate } from '@/db/relayCertificate';
import { relaySecureContextOptions } from './server';

/**
 * Loads the stored certificate into the running server when its fingerprint differs from the one in use.
 * New connections use it straight away; open connections keep the old one until they close.
 * Returns the fingerprint now in use.
 */
export function reloadCertificateIfChanged(db: Db, server: https.Server, currentFingerprint: string): string {
  const stored = getRelayCertificate(db);
  if (!stored || stored.fingerprint === currentFingerprint) return currentFingerprint;
  server.setSecureContext(relaySecureContextOptions(stored));
  console.log(`[Relay] Loaded the replaced TLS certificate (SHA-256 ${stored.fingerprint})`);
  return stored.fingerprint;
}
