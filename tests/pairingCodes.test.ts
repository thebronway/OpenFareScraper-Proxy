import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { countPairedInstances, insertPairedInstance, listPairedInstances } from '@/db/pairedInstances';
import { getPairingCode } from '@/db/pairingCode';
import { getRelayAddress, setRelayAddress } from '@/db/relayEndpoint';
import { instanceNameSchema } from '@/services/pairing/instanceName';
import { MAX_PAIRED_INSTANCES, MAX_PAIRING_FAILURES, PAIRING_CODE_TTL_MS } from '@/services/pairing/limits';
import { decodePairingCode } from '@/services/pairing/pairingCodeFormat';
import { cancelPairingCode, createPairingCode, hashPairingSecret, isPairingOpen } from '@/services/pairing/pairingCodes';
import { redeemPairingCode } from '@/services/pairing/redeemPairingCode';
import type { GeneratedCertificate } from '@/services/tls/certificateGenerator';
import { makeClientCertificate } from './helpers/clientCertificates';

const RELAY_FP = Array.from({ length: 32 }, () => 'AB').join(':');
const NOW = Date.now();

let db: Db | undefined;
let client: GeneratedCertificate;

beforeAll(async () => {
  client = await makeClientCertificate(NOW);
});

afterEach(() => {
  db?.close();
  db = undefined;
});

function setup(name = 'OpenFareScraper Production') {
  db = openDatabase(':memory:');
  const created = createPairingCode(db, { instanceName: name, address: 'relay.example.com:4101', relayFingerprint: RELAY_FP, now: NOW });
  const secret = decodePairingCode(created.code)!.secret;
  return { db, created, secret };
}

const redeem = (d: Db, secret: string, overrides: Partial<Parameters<typeof redeemPairingCode>[1]> = {}) =>
  redeemPairingCode(d, { secret, clientCertificate: client.certPem, relayFingerprint: RELAY_FP, now: NOW + 1000, ...overrides });

describe('createPairingCode', () => {
  it('returns the code once and stores only the hash of its secret', () => {
    const { db, created, secret } = setup();
    expect(decodePairingCode(created.code)).toEqual({ address: 'relay.example.com:4101', fingerprint: RELAY_FP, secret });
    expect(created.expiresAt).toBe(NOW + PAIRING_CODE_TTL_MS);
    const stored = getPairingCode(db)!;
    expect(stored.secretHash).toBe(hashPairingSecret(secret));
    expect(JSON.stringify(stored)).not.toContain(secret);
    expect(stored).toMatchObject({ instanceName: 'OpenFareScraper Production', failedAttempts: 0, usedAt: null });
  });

  it('replaces an earlier code, which then stops working', () => {
    const { db, secret: first } = setup();
    createPairingCode(db, { instanceName: 'Dev', address: 'a:1', relayFingerprint: RELAY_FP, now: NOW });
    expect(redeem(db, first).outcome).toBe('wrong_secret');
  });
});

describe('isPairingOpen', () => {
  it('is open only while the code is active and matches the relay certificate', () => {
    const { db } = setup();
    expect(isPairingOpen(db, NOW + 1, RELAY_FP)).toBe(true);
    expect(isPairingOpen(db, NOW + PAIRING_CODE_TTL_MS, RELAY_FP)).toBe(false);
    expect(isPairingOpen(db, NOW + 1, 'OTHER')).toBe(false);
    cancelPairingCode(db);
    expect(isPairingOpen(db, NOW + 1, RELAY_FP)).toBe(false);
  });
});

describe('redeemPairingCode', () => {
  it('pairs the client certificate under the code name and uses the code up', () => {
    const { db, secret } = setup();
    const result = redeem(db, secret);
    expect(result).toMatchObject({ outcome: 'paired', instance: { name: 'OpenFareScraper Production', fingerprint: client.fingerprint } });
    expect(listPairedInstances(db)).toEqual([
      expect.objectContaining({ fingerprint: client.fingerprint, pairedAt: NOW + 1000, expiresAt: client.expiresAt }),
    ]);
    expect(redeem(db, secret).outcome).toBe('used');
    expect(isPairingOpen(db, NOW + 2000, RELAY_FP)).toBe(false);
  });

  it('counts wrong secrets and locks the code at the limit', () => {
    const { db, secret } = setup();
    for (let i = 0; i < MAX_PAIRING_FAILURES; i += 1) {
      expect(redeem(db, 'B'.repeat(43)).outcome).toBe('wrong_secret');
    }
    expect(getPairingCode(db)!.failedAttempts).toBe(MAX_PAIRING_FAILURES);
    expect(redeem(db, secret).outcome).toBe('locked');
    expect(countPairedInstances(db)).toBe(0);
  });

  it('refuses an expired code, no code and a code made for a replaced certificate', () => {
    const { db, secret } = setup();
    expect(redeem(db, secret, { now: NOW + PAIRING_CODE_TTL_MS }).outcome).toBe('expired');
    expect(redeem(db, secret, { relayFingerprint: 'OTHER' }).outcome).toBe('expired');
    cancelPairingCode(db);
    expect(redeem(db, secret).outcome).toBe('no_code');
  });

  it('refuses a bad certificate without using the code or counting a failure', () => {
    const { db, secret } = setup();
    expect(redeem(db, secret, { clientCertificate: 'nope' })).toMatchObject({ outcome: 'bad_certificate' });
    expect(getPairingCode(db)).toMatchObject({ failedAttempts: 0, usedAt: null });
  });

  it('refuses a certificate that is already paired', () => {
    const { db, secret } = setup();
    insertPairedInstance(db, { name: 'Other', certPem: client.certPem, fingerprint: client.fingerprint, pairedAt: 1, expiresAt: 2 });
    expect(redeem(db, secret).outcome).toBe('already_paired');
  });

  it('refuses a name already in use, ignoring case', () => {
    const { db, secret } = setup();
    insertPairedInstance(db, { name: 'openfarescraper production', certPem: 'c', fingerprint: 'F', pairedAt: 1, expiresAt: 2 });
    expect(redeem(db, secret).outcome).toBe('name_taken');
  });

  it(`refuses once ${MAX_PAIRED_INSTANCES} instances are paired`, () => {
    const { db, secret } = setup();
    for (let i = 0; i < MAX_PAIRED_INSTANCES; i += 1) {
      insertPairedInstance(db, { name: `Instance ${i}`, certPem: 'c', fingerprint: `F${i}`, pairedAt: i, expiresAt: 2 });
    }
    expect(redeem(db, secret).outcome).toBe('limit_reached');
  });
});

describe('instance names', () => {
  it('trims and collapses spaces', () => {
    expect(instanceNameSchema.parse('  OpenFareScraper   Dev (home) ')).toBe('OpenFareScraper Dev (home)');
  });

  it.each(['', '   ', 'a'.repeat(41), 'bad<name>', 'line\nbreak'])('refuses %j', (name) => {
    expect(instanceNameSchema.safeParse(name).success).toBe(false);
  });
});

describe('relay address storage', () => {
  it('is unset until saved', () => {
    db = openDatabase(':memory:');
    expect(getRelayAddress(db)).toBeUndefined();
    setRelayAddress(db, '10.8.0.2:4101', 1);
    setRelayAddress(db, '10.8.0.3:4101', 2);
    expect(getRelayAddress(db)).toBe('10.8.0.3:4101');
  });
});
