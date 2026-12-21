import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import {
  getRelayCertificate,
  insertRelayCertificateIfMissing,
  replaceRelayCertificate,
  type RelayCertificate,
} from '@/db/relayCertificate';
import { countPairedInstances, insertPairedInstance } from '@/db/pairedInstances';
import { getPairingCode, replacePairingCode } from '@/db/pairingCode';
import { ensureRelayCertificate, replaceRelayCertificateNow } from '@/services/tls/relayCertificate';

let db: Db | undefined;

afterEach(() => {
  db?.close();
  db = undefined;
});

const fake = (fingerprint: string): RelayCertificate => ({
  keyPem: `key-${fingerprint}`,
  certPem: `cert-${fingerprint}`,
  fingerprint,
  createdAt: 1,
  expiresAt: 2,
});

describe('relay certificate storage', () => {
  it('is empty on a new database', () => {
    db = openDatabase(':memory:');
    expect(getRelayCertificate(db)).toBeUndefined();
  });

  it('keeps the first certificate stored', () => {
    db = openDatabase(':memory:');
    insertRelayCertificateIfMissing(db, fake('AA'));
    insertRelayCertificateIfMissing(db, fake('BB'));
    expect(getRelayCertificate(db)).toEqual(fake('AA'));
  });

  it('replaces the stored certificate, or stores one when there is none', () => {
    db = openDatabase(':memory:');
    replaceRelayCertificate(db, fake('AA'));
    expect(getRelayCertificate(db)).toEqual(fake('AA'));
    replaceRelayCertificate(db, fake('BB'));
    expect(getRelayCertificate(db)).toEqual(fake('BB'));
    expect(db.prepare('SELECT COUNT(*) AS n FROM relay_certificate').get()).toEqual({ n: 1 });
  });
});

describe('replaceRelayCertificateNow', () => {
  it('creates a new certificate and stores it in place of the current one', async () => {
    db = openDatabase(':memory:');
    insertRelayCertificateIfMissing(db, fake('AA'));
    const generate = vi.fn(async () => fake('BB'));
    expect(await replaceRelayCertificateNow(db, 200, generate)).toEqual(fake('BB'));
    expect(generate).toHaveBeenCalledWith(200);
    expect(getRelayCertificate(db)).toEqual(fake('BB'));
  });

  it('removes paired instances and the pairing code, which pin the old fingerprint', async () => {
    db = openDatabase(':memory:');
    insertRelayCertificateIfMissing(db, fake('AA'));
    insertPairedInstance(db, { name: 'Production', certPem: 'c', fingerprint: 'F1', pairedAt: 1, expiresAt: 2 });
    replacePairingCode(db, { secretHash: 'h', instanceName: 'Dev', address: 'a:1', relayFingerprint: 'AA', createdAt: 1, expiresAt: 2 });
    await replaceRelayCertificateNow(db, 200, async () => fake('BB'));
    expect(countPairedInstances(db)).toBe(0);
    expect(getPairingCode(db)).toBeUndefined();
  });
});

describe('ensureRelayCertificate', () => {
  it('creates and stores a certificate when there is none', async () => {
    db = openDatabase(':memory:');
    const generate = vi.fn(async () => fake('AA'));
    const result = await ensureRelayCertificate(db, 100, generate);
    expect(generate).toHaveBeenCalledWith(100);
    expect(result).toEqual({ certificate: fake('AA'), created: true });
    expect(getRelayCertificate(db)).toEqual(fake('AA'));
  });

  it('returns the stored certificate without creating another', async () => {
    db = openDatabase(':memory:');
    insertRelayCertificateIfMissing(db, fake('AA'));
    const generate = vi.fn(async () => fake('BB'));
    const result = await ensureRelayCertificate(db, 100, generate);
    expect(generate).not.toHaveBeenCalled();
    expect(result).toEqual({ certificate: fake('AA'), created: false });
  });

  it('keeps a certificate another process stored while this one was generating', async () => {
    const database = openDatabase(':memory:');
    db = database;
    const generate = vi.fn(async () => {
      insertRelayCertificateIfMissing(database, fake('AA'));
      return fake('BB');
    });
    const result = await ensureRelayCertificate(database, 100, generate);
    expect(result).toEqual({ certificate: fake('AA'), created: false });
  });
});
