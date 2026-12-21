import type { Db } from '@/db/index';
import { getPairedInstanceByFingerprint, type PairedInstance } from '@/db/pairedInstances';
import { getRelayCertificate } from '@/db/relayCertificate';
import { isPairingOpen } from '@/services/pairing/pairingCodes';
import { pairingResponse } from '@/services/pairing/pairingResponse';
import { redeemPairingCode, type RedeemOutcome } from '@/services/pairing/redeemPairingCode';
import { PairingRateLimiter } from './pairingRateLimiter';
import type { RelayAccess } from './server';

const NO_CERTIFICATE: RedeemOutcome = {
  outcome: 'bad_certificate',
  error: 'Present a client certificate in the TLS handshake to pair.',
};

/** Answers the relay's questions from the database. onPaired runs after a successful pairing, to reload the trusted list. */
export function createRelayAccess(
  db: Db,
  options: { onPaired?: (instance: PairedInstance) => void; limiter?: PairingRateLimiter; now?: () => number } = {}
): RelayAccess {
  const now = options.now ?? Date.now;
  const limiter = options.limiter ?? new PairingRateLimiter();
  return {
    isPaired: (fingerprint) => getPairedInstanceByFingerprint(db, fingerprint) !== undefined,
    isPairingOpen: () => isPairingOpen(db, now(), getRelayCertificate(db)?.fingerprint),
    pairingRetryAfter: (remoteAddress) => limiter.attempt(remoteAddress, now()),
    pair: ({ secret, clientCertificate, remoteAddress }) => {
      const relayFingerprint = getRelayCertificate(db)?.fingerprint ?? '';
      const result = clientCertificate
        ? redeemPairingCode(db, { secret, clientCertificate, relayFingerprint, now: now() })
        : NO_CERTIFICATE;
      if (result.outcome === 'paired') {
        console.log(`[Relay] Paired "${result.instance.name}" from ${remoteAddress} (SHA-256 ${result.instance.fingerprint})`);
        options.onPaired?.(result.instance);
      } else {
        console.warn(`[Relay] Pairing refused from ${remoteAddress}: ${result.outcome}`);
      }
      return pairingResponse(result);
    },
  };
}
