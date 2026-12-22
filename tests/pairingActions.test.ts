import { NextRequest } from 'next/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '@/app/api/pairing/route';
import { openDatabase, type Db } from '@/db/index';
import { insertPairedInstance } from '@/db/pairedInstances';
import { getPairingCode } from '@/db/pairingCode';
import { recordPublicIpSuccess } from '@/db/publicIpStatus';
import { insertRelayCertificateIfMissing } from '@/db/relayCertificate';
import { getRelayAddress } from '@/db/relayEndpoint';
import { handlePairingAction } from '@/services/pairing/pairingActions';
import { decodePairingCode } from '@/services/pairing/pairingCodeFormat';
import { configuredRelayPort, getPairingStatus } from '@/services/pairing/pairingStatus';
import type { StatusReport } from '@/services/status/statusReport';

const RELAY_FP = Array.from({ length: 32 }, () => 'CD').join(':');
const NOW = Date.UTC(2026, 11, 21, 12);
const ctx = { version: '0.1.5', now: NOW };

let db: Db | undefined;

afterEach(() => {
  vi.restoreAllMocks();
  db?.close();
  db = undefined;
});

function setup(withCertificate = true): Db {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  db = openDatabase(':memory:');
  if (withCertificate) {
    insertRelayCertificateIfMissing(db, { keyPem: 'k', certPem: 'c', fingerprint: RELAY_FP, createdAt: 1, expiresAt: NOW * 2 });
  }
  return db;
}

describe('handlePairingAction', () => {
  it('creates a code, saves the address, and reports the code without its secret', () => {
    const d = setup();
    const result = handlePairingAction(d, { action: 'createCode', instanceName: '  OpenFareScraper  Dev ', address: 'Relay.Example.com:4101' }, ctx);
    expect(result.status).toBe(200);
    const code = decodePairingCode(result.body.code as string)!;
    expect(code).toMatchObject({ address: 'relay.example.com:4101', fingerprint: RELAY_FP });
    expect(result.body.expiresAt).toBe(new Date(NOW + 15 * 60 * 1000).toISOString());
    expect(getRelayAddress(d)).toBe('relay.example.com:4101');
    const report = result.body.report as StatusReport;
    expect(report.pairing.code).toMatchObject({ instanceName: 'OpenFareScraper Dev', state: 'active', failedAttempts: 0 });
    expect(JSON.stringify(report)).not.toContain(code.secret);
  });

  it('cancels the code', () => {
    const d = setup();
    handlePairingAction(d, { action: 'createCode', instanceName: 'Dev', address: 'relay:4101' }, ctx);
    const result = handlePairingAction(d, { action: 'cancelCode' }, ctx);
    expect(result.status).toBe(200);
    expect(getPairingCode(d)).toBeUndefined();
    expect((result.body.report as StatusReport).pairing.code).toBeNull();
  });

  it.each([
    ['a bad name', { action: 'createCode', instanceName: '<b>', address: 'relay:4101' }, 400],
    ['an empty name', { action: 'createCode', instanceName: ' ', address: 'relay:4101' }, 400],
    ['a bad address', { action: 'createCode', instanceName: 'Dev', address: 'https://relay' }, 400],
    ['extra fields', { action: 'cancelCode', x: 1 }, 400],
    ['an unknown action', { action: 'pair' }, 400],
  ])('refuses %s', (_name, body, status) => {
    const d = setup();
    const result = handlePairingAction(d, body, ctx);
    expect(result.status).toBe(status);
    expect(result.body.error).toEqual(expect.any(String));
    expect(getPairingCode(d)).toBeUndefined();
  });

  it('refuses before the relay has a certificate', () => {
    const d = setup(false);
    expect(handlePairingAction(d, { action: 'createCode', instanceName: 'Dev', address: 'relay:4101' }, ctx).status).toBe(409);
  });

  it('refuses a name already paired, and a full relay', () => {
    const d = setup();
    insertPairedInstance(d, { name: 'Dev', certPem: 'c', fingerprint: 'F', pairedAt: 1, expiresAt: 2 });
    expect(handlePairingAction(d, { action: 'createCode', instanceName: 'dev', address: 'relay:4101' }, ctx).status).toBe(409);
    for (let i = 1; i < 10; i += 1) insertPairedInstance(d, { name: `I${i}`, certPem: 'c', fingerprint: `F${i}`, pairedAt: 1, expiresAt: 2 });
    const full = handlePairingAction(d, { action: 'createCode', instanceName: 'New', address: 'relay:4101' }, ctx);
    expect(full).toMatchObject({ status: 409, body: { error: 'The relay already has 10 paired instances.' } });
  });

  it('creates a re-pair code under the instance name, even when the relay is full', () => {
    const d = setup();
    const target = insertPairedInstance(d, { name: 'Dev', certPem: 'c', fingerprint: 'F', pairedAt: 1, expiresAt: 2 });
    for (let i = 1; i < 10; i += 1) insertPairedInstance(d, { name: `I${i}`, certPem: 'c', fingerprint: `F${i}`, pairedAt: 1, expiresAt: 2 });
    const result = handlePairingAction(d, { action: 'createRepairCode', instanceId: target.id, address: 'relay:4101' }, ctx);
    expect(result.status).toBe(200);
    expect(getPairingCode(d)).toMatchObject({ instanceName: 'Dev', replacesInstanceId: target.id });
    expect((result.body.report as StatusReport).pairing.code).toMatchObject({ instanceName: 'Dev', repair: true });
  });

  it('refuses a re-pair code for an instance that is gone, or with a bad address', () => {
    const d = setup();
    expect(handlePairingAction(d, { action: 'createRepairCode', instanceId: 7, address: 'relay:4101' }, ctx).status).toBe(409);
    const target = insertPairedInstance(d, { name: 'Dev', certPem: 'c', fingerprint: 'F', pairedAt: 1, expiresAt: 2 });
    expect(handlePairingAction(d, { action: 'createRepairCode', instanceId: target.id, address: 'https://relay' }, ctx).status).toBe(400);
    expect(handlePairingAction(d, { action: 'createRepairCode', instanceId: 'x', address: 'relay:4101' }, ctx).status).toBe(400);
    expect(getPairingCode(d)).toBeUndefined();
  });

  it('revokes an instance and its re-pair code, but leaves a code for another instance', () => {
    const d = setup();
    const target = insertPairedInstance(d, { name: 'Dev', certPem: 'c', fingerprint: 'F', pairedAt: 1, expiresAt: 2 });
    const other = insertPairedInstance(d, { name: 'Prod', certPem: 'c', fingerprint: 'G', pairedAt: 1, expiresAt: 2 });
    handlePairingAction(d, { action: 'createRepairCode', instanceId: target.id, address: 'relay:4101' }, ctx);
    const result = handlePairingAction(d, { action: 'revokeInstance', instanceId: target.id }, ctx);
    expect(result.status).toBe(200);
    expect((result.body.report as StatusReport).pairing.instances.map((i) => i.name)).toEqual(['Prod']);
    expect(getPairingCode(d)).toBeUndefined();

    handlePairingAction(d, { action: 'createRepairCode', instanceId: other.id, address: 'relay:4101' }, ctx);
    handlePairingAction(d, { action: 'createCode', instanceName: 'New', address: 'relay:4101' }, ctx);
    insertPairedInstance(d, { name: 'Third', certPem: 'c', fingerprint: 'H', pairedAt: 1, expiresAt: 2 });
    handlePairingAction(d, { action: 'revokeInstance', instanceId: other.id }, ctx);
    expect(getPairingCode(d)).toMatchObject({ instanceName: 'New' });
  });

  it('refuses to revoke an instance that is already gone', () => {
    const d = setup();
    expect(handlePairingAction(d, { action: 'revokeInstance', instanceId: 3 }, ctx)).toMatchObject({ status: 409, body: { error: 'That instance is no longer paired.' } });
  });
});

describe('getPairingStatus', () => {
  it('suggests the public IP address and relay port until an address is saved', () => {
    const d = setup();
    expect(getPairingStatus(d, NOW, 4111).suggestedAddress).toBeNull();
    recordPublicIpSuccess(d, '203.0.113.5', 'https://api.ipify.org', NOW);
    expect(getPairingStatus(d, NOW, 4111)).toMatchObject({ address: null, suggestedAddress: '203.0.113.5:4111', maxInstances: 10, instances: [], code: null });
  });

  it('reports each instance with its id and last connection', () => {
    const d = setup();
    const instance = insertPairedInstance(d, { name: 'Dev', certPem: 'c', fingerprint: 'F', pairedAt: NOW, expiresAt: NOW });
    expect(getPairingStatus(d, NOW).instances[0]).toMatchObject({ id: instance.id, lastConnectedAt: null });
    d.prepare('UPDATE paired_instances SET last_connected_at = ?').run(NOW);
    expect(getPairingStatus(d, NOW).instances[0].lastConnectedAt).toBe(new Date(NOW).toISOString());
  });

  it('reports a code made before the certificate was replaced as superseded', () => {
    const d = setup();
    handlePairingAction(d, { action: 'createCode', instanceName: 'Dev', address: 'relay:4101' }, ctx);
    d.prepare("UPDATE relay_certificate SET fingerprint = 'NEW'").run();
    expect(getPairingStatus(d, NOW).code?.state).toBe('superseded');
  });

  it('reads the relay port like the relay does', () => {
    expect(configuredRelayPort('4111')).toBe(4111);
    expect(configuredRelayPort(undefined)).toBe(4101);
    expect(configuredRelayPort('nope')).toBe(4101);
  });
});

describe('/api/pairing', () => {
  const ORIGIN = 'http://localhost:4100';
  const post = (origin: string) =>
    POST(
      new NextRequest(`${ORIGIN}/api/pairing`, {
        method: 'POST',
        headers: { host: 'localhost:4100', origin, 'content-type': 'application/json' },
        body: JSON.stringify({ action: 'cancelCode' }),
      })
    );

  it('refuses POST without a session', async () => {
    const res = await post(ORIGIN);
    expect(res.status).toBe(401);
    expect(res.headers.get('cache-control')).toBe('no-store');
  });

  it('refuses cross-site POST before checking the session', async () => {
    expect((await post('https://evil.example')).status).toBe(403);
  });
});
