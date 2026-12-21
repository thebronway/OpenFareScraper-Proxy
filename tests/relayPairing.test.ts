import type https from 'node:https';
import type { AddressInfo } from 'node:net';
import tls from 'node:tls';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { countPairedInstances, listPairedInstances } from '@/db/pairedInstances';
import { getPairingCode } from '@/db/pairingCode';
import { insertRelayCertificateIfMissing } from '@/db/relayCertificate';
import { currentSecureContextState, reloadSecureContextIfChanged, trustedCertificates } from '@/relay/certificateReload';
import { PairingRateLimiter } from '@/relay/pairingRateLimiter';
import { createRelayAccess } from '@/relay/relayAccess';
import { createRelayServer, NOT_IMPLEMENTED_MESSAGE } from '@/relay/server';
import { decodePairingCode } from '@/services/pairing/pairingCodeFormat';
import { createPairingCode } from '@/services/pairing/pairingCodes';
import { generateRelayCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';
import { makeClientCertificate } from './helpers/clientCertificates';

let relayCert: GeneratedCertificate;
let client: GeneratedCertificate;
let db: Db;
let server: https.Server;
let port: number;

beforeAll(async () => {
  [relayCert, client] = await Promise.all([generateRelayCertificate(Date.now()), makeClientCertificate()]);
});

/** Wires the server as src/relay/main.ts does, with a real database. */
async function startRelay(limiter?: PairingRateLimiter): Promise<void> {
  let state = currentSecureContextState(db, relayCert.fingerprint);
  const access = createRelayAccess(db, {
    limiter,
    onPaired: () => {
      state = reloadSecureContextIfChanged(db, server, state);
    },
  });
  server = createRelayServer(relayCert, access, trustedCertificates(db));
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
    expect(status(paired)).toBe('501');
    expect(paired).toContain(NOT_IMPLEMENTED_MESSAGE);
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
