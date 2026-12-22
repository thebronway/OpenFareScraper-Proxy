import type { Db } from '@/db/index';
import {
  countPairedInstances,
  getPairedInstanceByFingerprint,
  getPairedInstanceById,
  insertPairedInstance,
  pairedInstanceNameExists,
  replacePairedCertificate,
  type PairedInstance,
} from '@/db/pairedInstances';
import { getPairingCode, markPairingCodeUsed, recordPairingCodeFailure } from '@/db/pairingCode';
import { inspectClientCertificate } from './clientCertificate';
import { MAX_PAIRED_INSTANCES } from './limits';
import { pairingCodeState, pairingSecretMatches } from './pairingCodes';

export type RedeemOutcome =
  /** For a re-pair, replacedFingerprint is the instance's old certificate, which is no longer trusted. */
  | { outcome: 'paired'; instance: PairedInstance; replacedFingerprint?: string }
  | { outcome: 'no_code' | 'expired' | 'used' | 'locked' | 'wrong_secret' | 'already_paired' | 'limit_reached' | 'name_taken' }
  | { outcome: 'bad_certificate'; error: string };

export interface RedeemInput {
  secret: string;
  /** The certificate the client presented in the TLS handshake, as DER or PEM. */
  clientCertificate: Buffer | string;
  relayFingerprint: string;
  now: number;
}

/**
 * Pairs the client with the active code, in one transaction so two requests cannot both use it.
 * Only a wrong secret counts toward the code's failure limit. A re-pair code replaces its instance's
 * certificate instead of adding an instance, so the name and the instance limit do not apply to it.
 */
export function redeemPairingCode(db: Db, input: RedeemInput): RedeemOutcome {
  return db.transaction((): RedeemOutcome => {
    const code = getPairingCode(db);
    if (!code) return { outcome: 'no_code' };
    const state = pairingCodeState(code, input.now, input.relayFingerprint);
    if (state === 'superseded') return { outcome: 'expired' };
    if (state !== 'active') return { outcome: state };
    if (!pairingSecretMatches(input.secret, code.secretHash)) {
      recordPairingCodeFailure(db);
      return { outcome: 'wrong_secret' };
    }
    const certificate = inspectClientCertificate(input.clientCertificate, input.now);
    if (!certificate.ok) return { outcome: 'bad_certificate', error: certificate.error };
    const holder = getPairedInstanceByFingerprint(db, certificate.fingerprint);
    if (code.replacesInstanceId !== null) {
      const target = getPairedInstanceById(db, code.replacesInstanceId);
      // Revoking an instance deletes its re-pair code, so this is only a safeguard
      if (!target) return { outcome: 'no_code' };
      if (holder && holder.id !== target.id) return { outcome: 'already_paired' };
      if (!markPairingCodeUsed(db, input.now)) return { outcome: 'used' };
      const instance = replacePairedCertificate(db, target.id, {
        certPem: certificate.certPem,
        fingerprint: certificate.fingerprint,
        pairedAt: input.now,
        expiresAt: certificate.expiresAt,
      })!;
      return { outcome: 'paired', instance, replacedFingerprint: target.fingerprint };
    }
    if (holder) return { outcome: 'already_paired' };
    if (countPairedInstances(db) >= MAX_PAIRED_INSTANCES) return { outcome: 'limit_reached' };
    if (pairedInstanceNameExists(db, code.instanceName)) return { outcome: 'name_taken' };
    if (!markPairingCodeUsed(db, input.now)) return { outcome: 'used' };
    const instance = insertPairedInstance(db, {
      name: code.instanceName,
      certPem: certificate.certPem,
      fingerprint: certificate.fingerprint,
      pairedAt: input.now,
      expiresAt: certificate.expiresAt,
    });
    return { outcome: 'paired', instance };
  }).immediate();
}
