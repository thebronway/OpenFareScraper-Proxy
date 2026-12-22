import type https from 'node:https';
import type { Db } from '@/db/index';
import { listPairedInstances } from '@/db/pairedInstances';
import { getRelayCertificate } from '@/db/relayCertificate';
import { closeConnectionsNotPaired, relaySecureContextOptions } from './server';

/** How often the relay checks the database for a replaced certificate or a change to the paired instances. */
export const TRUST_RELOAD_INTERVAL_MS = 2_000;

export interface SecureContextState {
  /** The relay certificate fingerprint in use. */
  fingerprint: string;
  /** Fingerprints of the paired client certificates, sorted, as last seen. */
  trusted: string;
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
 * Loads a replaced relay certificate into the running server, for new connections; open ones keep the old
 * certificate until they close. When the paired instances change, closes open connections from certificates
 * no longer paired, as after a revoke or re-pair. New connections check the database, so they are refused
 * straight away. Returns the state now in use.
 */
export function reloadSecureContextIfChanged(db: Db, server: https.Server, current: SecureContextState): SecureContextState {
  const stored = getRelayCertificate(db);
  if (!stored) return current;
  const next = { fingerprint: stored.fingerprint, trusted: trustedKey(db) };
  if (next.fingerprint === current.fingerprint && next.trusted === current.trusted) return current;
  if (next.fingerprint !== current.fingerprint) {
    server.setSecureContext(relaySecureContextOptions(stored));
    console.log(`[Relay] Loaded the replaced TLS certificate (SHA-256 ${stored.fingerprint})`);
  }
  if (next.trusted !== current.trusted) {
    const trusted = new Set(next.trusted ? next.trusted.split(',') : []);
    console.log(`[Relay] Loaded the paired instances (${trusted.size} trusted)`);
    const closed = closeConnectionsNotPaired(server, (fingerprint) => trusted.has(fingerprint));
    if (closed > 0) console.log(`[Relay] Closed ${closed} connection(s) from certificates no longer paired`);
  }
  return next;
}
