import type https from 'node:https';
import type { AddressInfo } from 'node:net';
import tls from 'node:tls';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { insertRelayCertificateIfMissing } from '@/db/relayCertificate';
import { reloadCertificateIfChanged } from '@/relay/certificateReload';
import { createRelayServer } from '@/relay/server';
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
      resolve(socket.getPeerCertificate().fingerprint256);
      socket.destroy();
    });
    socket.on('error', reject);
  });
}

describe('reloadCertificateIfChanged', () => {
  it('leaves the server alone when the fingerprint is unchanged', () => {
    db = openDatabase(':memory:');
    storeOnly(db, first);
    const fakeServer = { setSecureContext: vi.fn() } as unknown as https.Server;
    expect(reloadCertificateIfChanged(db, fakeServer, first.fingerprint)).toBe(first.fingerprint);
    expect(fakeServer.setSecureContext).not.toHaveBeenCalled();
  });

  it('leaves the server alone when nothing is stored', () => {
    db = openDatabase(':memory:');
    const fakeServer = { setSecureContext: vi.fn() } as unknown as https.Server;
    expect(reloadCertificateIfChanged(db, fakeServer, first.fingerprint)).toBe(first.fingerprint);
    expect(fakeServer.setSecureContext).not.toHaveBeenCalled();
  });

  it('serves a replaced certificate to new connections', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    db = openDatabase(':memory:');
    storeOnly(db, first);
    const relay = createRelayServer(first);
    server = relay;
    await new Promise<void>((resolve) => relay.listen(0, '127.0.0.1', resolve));
    const { port } = relay.address() as AddressInfo;
    expect(await servedFingerprint(port)).toBe(first.fingerprint);

    storeOnly(db, second);
    expect(reloadCertificateIfChanged(db, relay, first.fingerprint)).toBe(second.fingerprint);
    expect(await servedFingerprint(port)).toBe(second.fingerprint);
  });
});
