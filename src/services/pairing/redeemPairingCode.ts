import type { Db } from '@/db/index';
import {
  countPairedInstances,
  getPairedInstanceByFingerprint,
  insertPairedInstance,
  pairedInstanceNameExists,
  type PairedInstance,
} from '@/db/pairedInstances';
import { getPairingCode, markPairingCodeUsed, recordPairingCodeFailure } from '@/db/pairingCode';
import { inspectClientCertificate } from './clientCertificate';
import { MAX_PAIRED_INSTANCES } from './limits';
import { pairingCodeState, pairingSecretMatches } from './pairingCodes';

export type RedeemOutcome =
  | { outcome: 'paired'; instance: PairedInstance }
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
 * Only a wrong secret counts toward the code's failure limit.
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
    if (getPairedInstanceByFingerprint(db, certificate.fingerprint)) return { outcome: 'already_paired' };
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
