import type https from 'node:https';
import type { AddressInfo } from 'node:net';
import tls from 'node:tls';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { insertRelayCertificateIfMissing } from '@/db/relayCertificate';
import { insertPairedInstance } from '@/db/pairedInstances';
import { currentSecureContextState, reloadSecureContextIfChanged } from '@/relay/certificateReload';
import { createRelayServer, relaySecureContextOptions, type RelayAccess } from '@/relay/server';
import { generateRelayCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';

let first: GeneratedCertificate;
let second: GeneratedCertificate;
let db: Db | undefined;
let server: https.Server | undefined;

beforeAll(async () => {
  [first, second] = await Promise.all([generateRelayCertificate(Date.now()), generateRelayCertificate(Date.now())]);
});

afterEach(async () => {
  vi.restoreAllMocks();
  db?.close();
  db = undefined;
  if (server) {
    server.closeAllConnections();
    const closing = server;
    await new Promise<void>((resolve) => closing.close(() => resolve()));
    server = undefined;
  }
});

/** Replaces the stored row, as the admin page's Replace Certificate will in Phase 2. */
function storeOnly(database: Db, certificate: GeneratedCertificate): void {
  database.prepare('DELETE FROM relay_certificate').run();
  insertRelayCertificateIfMissing(database, certificate);
}

async function servedFingerprint(port: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect({ host: '127.0.0.1', port, rejectUnauthorized: false }, () => {
      // Read before the relay closes this connection, which has no client certificate
      resolve(socket.getPeerCertificate().fingerprint256);
      socket.destroy();
    });
    socket.on('error', reject);
  });
}

const closedAccess: RelayAccess = {
  isPaired: () => false,
  isPairingOpen: () => false,
  pairingRetryAfter: () => 0,
  pair: () => ({ status: 410, body: {} }),
};

describe('reloadSecureContextIfChanged', () => {
  it('leaves the server alone when the fingerprint and paired instances are unchanged', () => {
    db = openDatabase(':memory:');
    storeOnly(db, first);
    const fakeServer = { setSecureContext: vi.fn() } as unknown as https.Server;
    const state = currentSecureContextState(db, first.fingerprint);
    expect(reloadSecureContextIfChanged(db, fakeServer, state)).toBe(state);
    expect(fakeServer.setSecureContext).not.toHaveBeenCalled();
  });

  it('leaves the server alone when nothing is stored', () => {
    db = openDatabase(':memory:');
    const fakeServer = { setSecureContext: vi.fn() } as unknown as https.Server;
    const state = { fingerprint: first.fingerprint, trusted: '' };
    expect(reloadSecureContextIfChanged(db, fakeServer, state)).toBe(state);
    expect(fakeServer.setSecureContext).not.toHaveBeenCalled();
  });

  it('notes a change to the paired instances without reloading the TLS settings', () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    db = openDatabase(':memory:');
    storeOnly(db, first);
    const fakeServer = { setSecureContext: vi.fn() } as unknown as https.Server;
    const before = currentSecureContextState(db, first.fingerprint);
    insertPairedInstance(db, { name: 'Dev', certPem: second.certPem, fingerprint: second.fingerprint, pairedAt: 1, expiresAt: 2 });
    expect(reloadSecureContextIfChanged(db, fakeServer, before)).toEqual({ fingerprint: first.fingerprint, trusted: second.fingerprint });
    expect(fakeServer.setSecureContext).not.toHaveBeenCalled();
  });

  it('never puts client certificates in the TLS settings', () => {
    expect(relaySecureContextOptions(first)).toEqual({ key: first.keyPem, cert: first.certPem, minVersion: 'TLSv1.3' });
  });

  it('serves a replaced certificate to new connections', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    db = openDatabase(':memory:');
    storeOnly(db, first);
    const relay = createRelayServer(first, closedAccess);
    server = relay;
    await new Promise<void>((resolve) => relay.listen(0, '127.0.0.1', resolve));
    const { port } = relay.address() as AddressInfo;
    expect(await servedFingerprint(port)).toBe(first.fingerprint);

    storeOnly(db, second);
    expect(reloadSecureContextIfChanged(db, relay, currentSecureContextState(db, first.fingerprint)).fingerprint).toBe(second.fingerprint);
    expect(await servedFingerprint(port)).toBe(second.fingerprint);
  });
});
