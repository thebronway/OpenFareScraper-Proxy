import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import {
  deletePairedInstance,
  getPairedInstanceById,
  insertPairedInstance,
  listPairedInstances,
  recordPairedConnection,
  type PairedInstance,
} from '@/db/pairedInstances';
import { deletePairingCodeForInstance, getPairingCode } from '@/db/pairingCode';
import { ConnectionRecorder } from '@/relay/connectionRecorder';
import { MAX_PAIRED_INSTANCES } from '@/services/pairing/limits';
import { decodePairingCode } from '@/services/pairing/pairingCodeFormat';
import { createPairingCode } from '@/services/pairing/pairingCodes';
import { redeemPairingCode } from '@/services/pairing/redeemPairingCode';
import type { GeneratedCertificate } from '@/services/tls/certificateGenerator';
import { makeClientCertificate } from './helpers/clientCertificates';

const RELAY_FP = Array.from({ length: 32 }, () => 'AB').join(':');
const NOW = Date.now();

let db: Db | undefined;
let oldClient: GeneratedCertificate;
let newClient: GeneratedCertificate;

beforeAll(async () => {
  [oldClient, newClient] = await Promise.all([makeClientCertificate(NOW), makeClientCertificate(NOW)]);
});

afterEach(() => {
  db?.close();
  db = undefined;
});

function pairedWith(certificate: GeneratedCertificate, name = 'Production'): { db: Db; instance: PairedInstance } {
  db = openDatabase(':memory:');
  const instance = insertPairedInstance(db, { name, certPem: certificate.certPem, fingerprint: certificate.fingerprint, pairedAt: 1, expiresAt: 2 });
  return { db, instance };
}

function repairCode(d: Db, instance: PairedInstance): string {
  const { code } = createPairingCode(d, { instanceName: instance.name, address: 'relay:4101', relayFingerprint: RELAY_FP, now: NOW, replacesInstanceId: instance.id });
  return decodePairingCode(code)!.secret;
}

const redeem = (d: Db, secret: string, certificate: GeneratedCertificate) =>
  redeemPairingCode(d, { secret, clientCertificate: certificate.certPem, relayFingerprint: RELAY_FP, now: NOW + 1000 });

describe('re-pairing', () => {
  it('replaces the instance certificate in place and keeps its name and last connection', () => {
    const { db, instance } = pairedWith(oldClient);
    recordPairedConnection(db, oldClient.fingerprint, 500);
    const secret = repairCode(db, instance);
    expect(getPairingCode(db)?.replacesInstanceId).toBe(instance.id);

    const result = redeem(db, secret, newClient);
    expect(result).toMatchObject({
      outcome: 'paired',
      replacedFingerprint: oldClient.fingerprint,
      instance: { id: instance.id, name: 'Production', fingerprint: newClient.fingerprint, pairedAt: NOW + 1000, lastConnectedAt: 500 },
    });
    expect(listPairedInstances(db)).toHaveLength(1);
    expect(getPairingCode(db)?.usedAt).toBe(NOW + 1000);
  });

  it('accepts the same certificate again', () => {
    const { db, instance } = pairedWith(oldClient);
    const result = redeem(db, repairCode(db, instance), oldClient);
    expect(result).toMatchObject({ outcome: 'paired', instance: { fingerprint: oldClient.fingerprint } });
  });

  it('refuses a certificate paired to another instance', () => {
    const { db, instance } = pairedWith(oldClient);
    insertPairedInstance(db, { name: 'Other', certPem: newClient.certPem, fingerprint: newClient.fingerprint, pairedAt: 1, expiresAt: 2 });
    expect(redeem(db, repairCode(db, instance), newClient).outcome).toBe('already_paired');
    expect(getPairedInstanceById(db, instance.id)?.fingerprint).toBe(oldClient.fingerprint);
  });

  it(`works when ${MAX_PAIRED_INSTANCES} instances are paired`, () => {
    const { db, instance } = pairedWith(oldClient);
    for (let i = 1; i < MAX_PAIRED_INSTANCES; i += 1) {
      insertPairedInstance(db, { name: `Instance ${i}`, certPem: 'c', fingerprint: `F${i}`, pairedAt: 1, expiresAt: 2 });
    }
    expect(redeem(db, repairCode(db, instance), newClient).outcome).toBe('paired');
  });

  it('refuses when the instance was removed after the code was made', () => {
    const { db, instance } = pairedWith(oldClient);
    const secret = repairCode(db, instance);
    deletePairedInstance(db, instance.id);
    expect(redeem(db, secret, newClient).outcome).toBe('no_code');
    expect(listPairedInstances(db)).toEqual([]);
  });

  it('can be used only once', () => {
    const { db, instance } = pairedWith(oldClient);
    const secret = repairCode(db, instance);
    expect(redeem(db, secret, newClient).outcome).toBe('paired');
    expect(redeem(db, secret, oldClient).outcome).toBe('used');
  });
});

describe('paired instance storage', () => {
  it('deletes one instance and returns it, once', () => {
    const { db, instance } = pairedWith(oldClient);
    insertPairedInstance(db, { name: 'Other', certPem: 'c', fingerprint: 'F', pairedAt: 1, expiresAt: 2 });
    expect(deletePairedInstance(db, instance.id)).toMatchObject({ name: 'Production' });
    expect(deletePairedInstance(db, instance.id)).toBeUndefined();
    expect(listPairedInstances(db).map((i) => i.name)).toEqual(['Other']);
  });

  it('records the last connection by fingerprint', () => {
    const { db, instance } = pairedWith(oldClient);
    expect(instance.lastConnectedAt).toBeNull();
    expect(recordPairedConnection(db, oldClient.fingerprint, 42)).toBe(true);
    expect(recordPairedConnection(db, 'UNKNOWN', 43)).toBe(false);
    expect(getPairedInstanceById(db, instance.id)?.lastConnectedAt).toBe(42);
  });

  it('deletes a code only when it re-pairs the given instance', () => {
    const { db, instance } = pairedWith(oldClient);
    createPairingCode(db, { instanceName: 'New', address: 'relay:4101', relayFingerprint: RELAY_FP, now: NOW });
    deletePairingCodeForInstance(db, instance.id);
    expect(getPairingCode(db)).toMatchObject({ instanceName: 'New', replacesInstanceId: null });
    repairCode(db, instance);
    deletePairingCodeForInstance(db, instance.id + 1);
    expect(getPairingCode(db)).toBeDefined();
    deletePairingCodeForInstance(db, instance.id);
    expect(getPairingCode(db)).toBeUndefined();
  });
});

describe('ConnectionRecorder', () => {
  it('writes at most once a minute per certificate', () => {
    const { db, instance } = pairedWith(oldClient);
    const recorder = new ConnectionRecorder(db);
    recorder.record(oldClient.fingerprint, 1_000);
    recorder.record(oldClient.fingerprint, 30_000);
    expect(getPairedInstanceById(db, instance.id)?.lastConnectedAt).toBe(1_000);
    recorder.record(oldClient.fingerprint, 61_000);
    expect(getPairedInstanceById(db, instance.id)?.lastConnectedAt).toBe(61_000);
  });

  it('writes straight away for a certificate it has not seen, as after a re-pair', () => {
    const { db, instance } = pairedWith(oldClient);
    const recorder = new ConnectionRecorder(db);
    recorder.record(oldClient.fingerprint, 1_000);
    db.prepare('UPDATE paired_instances SET fingerprint = ? WHERE id = ?').run(newClient.fingerprint, instance.id);
    recorder.record(newClient.fingerprint, 2_000);
    expect(getPairedInstanceById(db, instance.id)?.lastConnectedAt).toBe(2_000);
  });
});
