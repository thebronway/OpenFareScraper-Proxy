import type https from 'node:https';
import type { AddressInfo } from 'node:net';
import tls from 'node:tls';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { countPairedInstances, deletePairedInstance, listPairedInstances } from '@/db/pairedInstances';
import { getPairingCode } from '@/db/pairingCode';
import { insertRelayCertificateIfMissing } from '@/db/relayCertificate';
import { currentSecureContextState, reloadSecureContextIfChanged } from '@/relay/certificateReload';
import { PairingRateLimiter } from '@/relay/pairingRateLimiter';
import { createRelayAccess } from '@/relay/relayAccess';
import { createRelayServer } from '@/relay/server';
import { ONLY_CONNECT_MESSAGE } from '@/relay/tunnel';
import { decodePairingCode } from '@/services/pairing/pairingCodeFormat';
import { handlePairingAction } from '@/services/pairing/pairingActions';
import { replaceRelayCertificateNow } from '@/services/tls/relayCertificate';
import { createPairingCode } from '@/services/pairing/pairingCodes';
import { generateRelayCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';
import { makeClientCertificate } from './helpers/clientCertificates';

let relayCert: GeneratedCertificate;
let client: GeneratedCertificate;
let db: Db;
let server: https.Server;
let port: number;
let reload: () => void;

beforeAll(async () => {
  [relayCert, client] = await Promise.all([generateRelayCertificate(Date.now()), makeClientCertificate()]);
});

/** Wires the server as src/relay/main.ts does, with a real database. */
async function startRelay(limiter?: PairingRateLimiter): Promise<void> {
  let state = currentSecureContextState(db, relayCert.fingerprint);
  // The relay runs this every 2 seconds, and straight after a pairing
  reload = () => {
    state = reloadSecureContextIfChanged(db, server, state);
  };
  const access = createRelayAccess(db, { limiter, onPaired: () => reload() });
  server = createRelayServer(relayCert, access);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  port = (server.address() as AddressInfo).port;
}

beforeEach(() => {
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  db = openDatabase(':memory:');
  insertRelayCertificateIfMissing(db, relayCert);
});

afterEach(async () => {
  vi.restoreAllMocks();
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  db.close();
});

function newCode(): string {
  const { code } = createPairingCode(db, { instanceName: 'OpenFareScraper Dev', address: `127.0.0.1:${port}`, relayFingerprint: relayCert.fingerprint, now: Date.now() });
  return code;
}

/** Connects as OpenFareScraper will: pin the fingerprint from the code, present the client certificate, send raw HTTP. */
function exchange(payload: string, identity: GeneratedCertificate | null, fingerprint = relayCert.fingerprint): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host: '127.0.0.1',
        port,
        ca: relayCert.certPem,
        minVersion: 'TLSv1.3',
        ...(identity ? { cert: identity.certPem, key: identity.keyPem } : {}),
        checkServerIdentity: (_host, cert) => (cert.fingerprint256 === fingerprint ? undefined : new Error('Fingerprint mismatch')),
      },
      () => socket.write(payload)
    );
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => (data += chunk));
    socket.on('close', () => resolve(data));
    socket.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? resolve(data) : reject(error)));
  });
}

const pairRequest = (secret: string) => {
  const body = JSON.stringify({ secret });
  return `POST /pair HTTP/1.1\r\nHost: relay\r\nContent-Type: application/json\r\nContent-Length: ${body.length}\r\n\r\n${body}`;
};
const GET = 'GET / HTTP/1.1\r\nHost: relay\r\n\r\n';
const status = (response: string) => response.slice(9, 12);

describe('pairing over the relay port', () => {
  it('pairs with a code, then trusts the certificate and refuses everyone else', async () => {
    await startRelay();
    expect(await exchange(GET, client)).toBe('');

    const code = decodePairingCode(newCode())!;
    const response = await exchange(pairRequest(code.secret), client, code.fingerprint);
    expect(status(response)).toBe('201');
    expect(response).toContain('"name":"OpenFareScraper Dev"');
    expect(listPairedInstances(db)).toEqual([expect.objectContaining({ fingerprint: client.fingerprint })]);

    const paired = await exchange(GET, client);
    expect(status(paired)).toBe('405');
    expect(paired).toContain(ONLY_CONNECT_MESSAGE);
    // The code is used up, so pairing is closed again
    expect(await exchange(GET, null)).toBe('');
    expect(await exchange(GET, await makeClientCertificate())).toBe('');
  });

  it('refuses to pair without a client certificate', async () => {
    await startRelay();
    const code = decodePairingCode(newCode())!;
    const response = await exchange(pairRequest(code.secret), null);
    expect(status(response)).toBe('400');
    expect(response).toContain('Present a client certificate');
    expect(countPairedInstances(db)).toBe(0);
  });

  it('counts a wrong secret, and the right one still pairs below the limit', async () => {
    await startRelay();
    const code = decodePairingCode(newCode())!;
    expect(status(await exchange(pairRequest('B'.repeat(43)), client))).toBe('401');
    expect(getPairingCode(db)?.failedAttempts).toBe(1);
    expect(status(await exchange(pairRequest(code.secret), client))).toBe('201');
  });

  it('closes pairing after 5 wrong secrets', async () => {
    await startRelay();
    const code = decodePairingCode(newCode())!;
    for (let i = 0; i < 5; i += 1) {
      expect(status(await exchange(pairRequest('B'.repeat(43)), client))).toBe('401');
    }
    // Pairing is no longer open, so the connection is closed without an answer
    expect(await exchange(pairRequest(code.secret), client)).toBe('');
  });

  it('rate-limits pairing requests per address', async () => {
    await startRelay(new PairingRateLimiter(2, 60_000));
    newCode();
    expect(status(await exchange(pairRequest('B'.repeat(43)), client))).toBe('401');
    expect(status(await exchange(pairRequest('B'.repeat(43)), client))).toBe('401');
    const limited = await exchange(pairRequest('B'.repeat(43)), client);
    expect(status(limited)).toBe('429');
    expect(limited).toMatch(/Retry-After: \d+/i);
    expect(getPairingCode(db)?.failedAttempts).toBe(2);
  });
});

/** A paired connection that sends nothing and stays open. Resolves once it is open; closed resolves when the relay closes it. */
async function holdOpen(identity: GeneratedCertificate): Promise<{ closed: Promise<string> }> {
  return new Promise((resolveOpen, reject) => {
    let data = '';
    let markClosed: (value: string) => void = () => undefined;
    const closed = new Promise<string>((resolve) => (markClosed = resolve));
    const socket = tls.connect(
      { host: '127.0.0.1', port, ca: relayCert.certPem, minVersion: 'TLSv1.3', cert: identity.certPem, key: identity.keyPem, checkServerIdentity: () => undefined },
      // Give the relay a moment to check the certificate before reporting the connection open
      () => setTimeout(() => resolveOpen({ closed }), 50)
    );
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => (data += chunk));
    socket.on('close', () => markClosed(data));
    socket.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? markClosed(data) : reject(error)));
  });
}

async function pairClient(identity: GeneratedCertificate): Promise<void> {
  const code = decodePairingCode(newCode())!;
  expect(status(await exchange(pairRequest(code.secret), identity, code.fingerprint))).toBe('201');
}

describe('revoking and re-pairing over the relay port', () => {
  it('closes an open connection when its instance is revoked, and refuses new ones', async () => {
    await startRelay();
    await pairClient(client);
    const held = await holdOpen(client);
    const [instance] = listPairedInstances(db);
    handlePairingAction(db, { action: 'revokeInstance', instanceId: instance.id }, { version: 'test', now: Date.now() });
    // Refused before the relay reloads, since every handshake checks the database
    expect(await exchange(GET, client)).toBe('');
    reload();
    expect(await held.closed).toBe('');
  });

  it('keeps connections from instances still paired', async () => {
    await startRelay();
    const other = await makeClientCertificate();
    await pairClient(client);
    const { code } = createPairingCode(db, { instanceName: 'Second', address: `127.0.0.1:${port}`, relayFingerprint: relayCert.fingerprint, now: Date.now() });
    expect(status(await exchange(pairRequest(decodePairingCode(code)!.secret), other))).toBe('201');
    const kept = await holdOpen(other);
    const dropped = await holdOpen(client);
    deletePairedInstance(db, listPairedInstances(db).find((i) => i.name === 'OpenFareScraper Dev')!.id);
    reload();
    expect(await dropped.closed).toBe('');
    expect(status(await exchange(GET, other))).toBe('405');
    let keptOpen = true;
    void kept.closed.then(() => (keptOpen = false));
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(keptOpen).toBe(true);
  });

  it('re-pairs with a new certificate, closing the old one', async () => {
    await startRelay();
    const replacement = await makeClientCertificate();
    await pairClient(client);
    const held = await holdOpen(client);
    const [instance] = listPairedInstances(db);
    const result = handlePairingAction(db, { action: 'createRepairCode', instanceId: instance.id, address: `127.0.0.1:${port}` }, { version: 'test', now: Date.now() });
    // The old certificate keeps working until the new one pairs
    expect(status(await exchange(GET, client))).toBe('405');

    const code = decodePairingCode(result.body.code as string)!;
    expect(status(await exchange(pairRequest(code.secret), replacement))).toBe('201');
    expect(listPairedInstances(db)).toEqual([expect.objectContaining({ id: instance.id, name: 'OpenFareScraper Dev', fingerprint: replacement.fingerprint })]);
    expect(await held.closed).toBe('');
    expect(await exchange(GET, client)).toBe('');
    expect(status(await exchange(GET, replacement))).toBe('405');
  });

  it('closes every open paired connection when the relay certificate is replaced', async () => {
    await startRelay();
    await pairClient(client);
    const held = await holdOpen(client);
    await replaceRelayCertificateNow(db, Date.now());
    reload();
    expect(await held.closed).toBe('');
  });

  it('accepts two paired certificates with the same subject name', async () => {
    await startRelay();
    const sameName = await makeClientCertificate();
    await pairClient(client);
    const { code } = createPairingCode(db, { instanceName: 'Second', address: `127.0.0.1:${port}`, relayFingerprint: relayCert.fingerprint, now: Date.now() });
    expect(status(await exchange(pairRequest(decodePairingCode(code)!.secret), sameName))).toBe('201');
    expect(status(await exchange(GET, client))).toBe('405');
    expect(status(await exchange(GET, sameName))).toBe('405');
  });

  it('refuses a paired certificate once it has expired', async () => {
    await startRelay();
    await pairClient(client);
    db.prepare('UPDATE paired_instances SET expires_at = ?').run(Date.now() - 1);
    expect(await exchange(GET, client)).toBe('');
  });

  it('records when a paired instance last connected', async () => {
    await startRelay();
    await pairClient(client);
    expect(listPairedInstances(db)[0].lastConnectedAt).toBeNull();
    const before = Date.now();
    await exchange(GET, client);
    expect(listPairedInstances(db)[0].lastConnectedAt).toBeGreaterThanOrEqual(before);
  });
});
