/**
 * Confirms that OpenFareScraper's proxy forwarder (proxy-chain) can reach the relay over TLS through its own
 * https.Agent, pinning the relay's fingerprint and sending a client certificate. The forwarder here is set up
 * as OpenFareScraper would set it up; OpenFareScraper's own code is not used.
 */
import type http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import type { AddressInfo } from 'node:net';
import type { TLSSocket } from 'node:tls';
import { Server as ProxyChainServer } from 'proxy-chain';
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { createRelayServer } from '@/relay/server';
import { generateRelayCertificate, generateSelfSignedCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';

interface SeenConnect {
  target: string | undefined;
  /** The client certificate's fingerprint, or undefined when none was sent. */
  clientFingerprint: string | undefined;
}

let relayCert: GeneratedCertificate;
let clientCert: GeneratedCertificate;
let otherCert: GeneratedCertificate;
let relay: https.Server | undefined;
let forwarder: ProxyChainServer | undefined;

beforeAll(async () => {
  [relayCert, clientCert, otherCert] = await Promise.all([
    generateRelayCertificate(Date.now()),
    generateSelfSignedCertificate('CN=OpenFareScraper', Date.now()),
    generateRelayCertificate(Date.now()),
  ]);
});

afterEach(async () => {
  if (forwarder) {
    await forwarder.close(true);
    forwarder = undefined;
  }
  if (relay) {
    relay.closeAllConnections();
    const closing = relay;
    await new Promise<void>((resolve) => closing.close(() => resolve()));
    relay = undefined;
  }
});

/** Starts the relay with clientCert paired, and records each CONNECT it receives. */
async function startRelay(seen: SeenConnect[]): Promise<number> {
  const server = createRelayServer(
    relayCert,
    {
      isPaired: (fingerprint) => fingerprint === clientCert.fingerprint,
      isPairingOpen: () => false,
      pairingRetryAfter: () => 0,
      pair: () => ({ status: 410, body: {} }),
    },
    [clientCert.certPem]
  );
  // Runs before the relay's own handler, which ends the socket
  server.prependListener('connect', (req: http.IncomingMessage) => {
    const peer = (req.socket as TLSSocket).getPeerCertificate();
    seen.push({ target: req.url, clientFingerprint: peer && 'fingerprint256' in peer ? peer.fingerprint256 : undefined });
  });
  relay = server;
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return (server.address() as AddressInfo).port;
}

/** The agent OpenFareScraper would build: trust only the pinned certificate, and optionally present a client certificate. */
function pinnedAgent(pinnedFingerprint: string, pinnedCertPem: string, client?: GeneratedCertificate): https.Agent {
  return new https.Agent({
    ca: pinnedCertPem,
    cert: client?.certPem,
    key: client?.keyPem,
    minVersion: 'TLSv1.3',
    // The relay is reached by IP address or any name, so the pinned fingerprint replaces the hostname check
    checkServerIdentity: (_host, cert) =>
      cert.fingerprint256 === pinnedFingerprint
        ? undefined
        : new Error('The relay certificate does not match the paired fingerprint.'),
  });
}

async function startForwarder(relayPort: number, agent: https.Agent): Promise<number> {
  const server = new ProxyChainServer({
    host: '127.0.0.1',
    port: 0,
    verbose: false,
    prepareRequestFunction: () => ({
      requestAuthentication: false,
      upstreamProxyUrl: `https://127.0.0.1:${relayPort}`,
      httpsAgent: agent,
    }),
  });
  forwarder = server;
  await server.listen();
  return server.port;
}

/** Sends a CONNECT to the forwarder, as Chromium does, and returns its response. */
function connectThrough(forwarderPort: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const socket = net.connect(forwarderPort, '127.0.0.1', () =>
      socket.write('CONNECT www.google.com:443 HTTP/1.1\r\nHost: www.google.com:443\r\n\r\n')
    );
    let data = '';
    socket.setEncoding('utf8');
    socket.on('data', (chunk) => (data += chunk));
    socket.on('close', () => resolve(data));
    socket.on('error', reject);
  });
}

describe('proxy-chain through the TLS relay', () => {
  it('reaches the relay with a pinned fingerprint and a client certificate', async () => {
    const seen: SeenConnect[] = [];
    const relayPort = await startRelay(seen);
    const forwarderPort = await startForwarder(relayPort, pinnedAgent(relayCert.fingerprint, relayCert.certPem, clientCert));

    const response = await connectThrough(forwarderPort);

    expect(seen).toEqual([{ target: 'www.google.com:443', clientFingerprint: clientCert.fingerprint }]);
    // The relay refuses CONNECT with 501 in this version, and proxy-chain passes that on
    expect(response).toContain('UPSTREAM501');
  });

  it('stops before sending anything when the relay certificate does not match the pin', async () => {
    const seen: SeenConnect[] = [];
    const relayPort = await startRelay(seen);
    // Pinned to another certificate, as if the relay's certificate had been replaced or impersonated
    const forwarderPort = await startForwarder(relayPort, pinnedAgent(otherCert.fingerprint, relayCert.certPem, clientCert));

    const response = await connectThrough(forwarderPort);

    expect(seen).toEqual([]);
    expect(response).toMatch(/^HTTP\/1\.1 5\d\d/);
    expect(response).not.toContain('UPSTREAM');
  });

  it('stops when the relay certificate is not the trusted one', async () => {
    const seen: SeenConnect[] = [];
    const relayPort = await startRelay(seen);
    const forwarderPort = await startForwarder(relayPort, pinnedAgent(otherCert.fingerprint, otherCert.certPem, clientCert));

    const response = await connectThrough(forwarderPort);

    expect(seen).toEqual([]);
    expect(response).not.toContain('UPSTREAM');
  });

  it('is closed by the relay before any request when no client certificate is sent', async () => {
    const seen: SeenConnect[] = [];
    const relayPort = await startRelay(seen);
    const forwarderPort = await startForwarder(relayPort, pinnedAgent(relayCert.fingerprint, relayCert.certPem));

    await connectThrough(forwarderPort);

    expect(seen).toEqual([]);
  });
});
