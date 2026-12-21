import type https from 'node:https';
import type { Db } from '@/db/index';
import { listPairedInstances } from '@/db/pairedInstances';
import { getRelayCertificate } from '@/db/relayCertificate';
import { relaySecureContextOptions } from './server';

export interface SecureContextState {
  /** The relay certificate fingerprint in use. */
  fingerprint: string;
  /** Fingerprints of the trusted client certificates in use, sorted. */
  trusted: string;
}

/** The PEM certificates of every paired instance, for the relay port's trusted list. */
export function trustedCertificates(db: Db): string[] {
  return listPairedInstances(db).map((instance) => instance.certPem);
}

function trustedKey(db: Db): string {
  return listPairedInstances(db)
    .map((instance) => instance.fingerprint)
    .sort()
    .join(',');
}

export function currentSecureContextState(db: Db, fingerprint: string): SecureContextState {
  return { fingerprint, trusted: trustedKey(db) };
}

/**
 * Loads the stored certificate and trusted list into the running server when either differs from the ones in use.
 * New connections use them straight away; open connections keep the old ones until they close.
 * Returns the state now in use.
 */
export function reloadSecureContextIfChanged(db: Db, server: https.Server, current: SecureContextState): SecureContextState {
  const stored = getRelayCertificate(db);
  if (!stored) return current;
  const next = { fingerprint: stored.fingerprint, trusted: trustedKey(db) };
  if (next.fingerprint === current.fingerprint && next.trusted === current.trusted) return current;
  server.setSecureContext(relaySecureContextOptions(stored, trustedCertificates(db)));
  if (next.fingerprint !== current.fingerprint) {
    console.log(`[Relay] Loaded the replaced TLS certificate (SHA-256 ${stored.fingerprint})`);
  }
  if (next.trusted !== current.trusted) {
    console.log(`[Relay] Loaded the paired instances (${next.trusted ? next.trusted.split(',').length : 0} trusted)`);
  }
  return next;
}
