import type { Db } from '@/db/index';
import { getPairedInstanceByFingerprint, type PairedInstance } from '@/db/pairedInstances';
import { getRelayCertificate } from '@/db/relayCertificate';
import { isPairingOpen } from '@/services/pairing/pairingCodes';
import { pairingResponse } from '@/services/pairing/pairingResponse';
import { redeemPairingCode, type RedeemOutcome } from '@/services/pairing/redeemPairingCode';
import { ConnectionRecorder } from './connectionRecorder';
import { PairingRateLimiter } from './pairingRateLimiter';
import type { RelayAccess } from './server';

const NO_CERTIFICATE: RedeemOutcome = {
  outcome: 'bad_certificate',
  error: 'Present a client certificate in the TLS handshake to pair.',
};

/** Answers the relay's questions from the database. onPaired runs after a successful pairing, to reload the trusted list. */
export function createRelayAccess(
  db: Db,
  options: { onPaired?: (instance: PairedInstance) => void; limiter?: PairingRateLimiter; recorder?: ConnectionRecorder; now?: () => number } = {}
): RelayAccess {
  const now = options.now ?? Date.now;
  const limiter = options.limiter ?? new PairingRateLimiter();
  const recorder = options.recorder ?? new ConnectionRecorder(db);
  return {
    isPaired: (fingerprint) => {
      const instance = getPairedInstanceByFingerprint(db, fingerprint);
      return instance !== undefined && now() < instance.expiresAt;
    },
    isPairingOpen: () => isPairingOpen(db, now(), getRelayCertificate(db)?.fingerprint),
    pairingRetryAfter: (remoteAddress) => limiter.attempt(remoteAddress, now()),
    pair: ({ secret, clientCertificate, remoteAddress }) => {
      const relayFingerprint = getRelayCertificate(db)?.fingerprint ?? '';
      const result = clientCertificate
        ? redeemPairingCode(db, { secret, clientCertificate, relayFingerprint, now: now() })
        : NO_CERTIFICATE;
      if (result.outcome === 'paired') {
        console.log(
          `[Relay] ${result.replacedFingerprint ? 'Re-paired' : 'Paired'} "${result.instance.name}" from ${remoteAddress} (SHA-256 ${result.instance.fingerprint})`
        );
        options.onPaired?.(result.instance);
      } else {
        console.warn(`[Relay] Pairing refused from ${remoteAddress}: ${result.outcome}`);
      }
      return pairingResponse(result);
    },
    recordConnection: (fingerprint) => recorder.record(fingerprint, now()),
    instanceName: (fingerprint) => getPairedInstanceByFingerprint(db, fingerprint)?.name,
  };
}
