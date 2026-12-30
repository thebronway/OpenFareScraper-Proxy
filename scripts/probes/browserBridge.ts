/**
 * Lets a browser use a relay the probe has paired with, as OpenFareScraper's proxy forwarder will: it accepts plain
 * CONNECT requests and passes them to the relay with the pinned fingerprint and the probe's client certificate.
 * Prints each host and the outcome. Anyone who reaches its port can use the relay, so run it only through
 * scripts/probe-browser-bridge.sh, which publishes no port.
 */
import https from 'node:https';
import net from 'node:net';
import tls from 'node:tls';
import { Server as ProxyChainServer } from 'proxy-chain';
import { parseRelayAddress } from '@/services/pairing/relayAddress';
import { identity, readJson, RELAY_FILE, splitAddress, type Relay } from './probeState';

const PORT = 8899;

/** Fetches the relay's certificate and returns it as PEM, if it matches the pinned fingerprint. */
function fetchPinnedCertificate(relay: Relay): Promise<string> {
  const { host, port } = splitAddress(relay.address);
  return new Promise((resolve, reject) => {
    // The certificate is self-signed, so the fingerprint check replaces the CA check
    const socket = tls.connect({ host, port, servername: net.isIP(host) ? undefined : host, minVersion: 'TLSv1.3', rejectUnauthorized: false }, () => {
      const peer = socket.getPeerX509Certificate();
      socket.destroy();
      if (peer?.fingerprint256 === relay.fingerprint) resolve(peer.toString());
      else reject(new Error('The relay fingerprint does not match the pinned one.'));
    });
    socket.setTimeout(10_000, () => socket.destroy(new Error('Timed out connecting to the relay.')));
    socket.on('error', reject);
  });
}

async function main(): Promise<void> {
  const saved = readJson<Relay>(RELAY_FILE);
  if (!saved) throw new Error('No relay paired yet. Pair first with ./scripts/probe-pairing.sh <code>.');
  const parsed = parseRelayAddress(process.argv[2] ?? saved.address);
  if (!parsed.ok) throw new Error(parsed.error);
  const relay = { ...saved, address: parsed.address };
  const client = await identity();
  const agent = new https.Agent({
    ca: await fetchPinnedCertificate(relay),
    cert: client.certPem,
    key: client.keyPem,
    minVersion: 'TLSv1.3',
    checkServerIdentity: (_host, cert) =>
      cert.fingerprint256 === relay.fingerprint ? undefined : new Error('The relay fingerprint does not match the pinned one.'),
  });

  const server = new ProxyChainServer({
    host: '0.0.0.0',
    port: PORT,
    verbose: false,
    prepareRequestFunction: ({ hostname, port }) => {
      console.log(`CONNECT ${hostname}:${port}`);
      return { requestAuthentication: false, upstreamProxyUrl: `https://${relay.address}`, httpsAgent: agent };
    },
  });
  server.on('tunnelConnectFailed', ({ response }: { response: { statusCode?: number } }) => console.log(`REFUSED with ${response.statusCode}`));
  await server.listen();
  console.log(`Bridge to ${relay.address} listening on port ${PORT}`);
  const stop = () => void server.close(true).then(() => process.exit(0));
  process.on('SIGTERM', stop);
  process.on('SIGINT', stop);
}

main().catch((error: Error) => {
  console.error(`ERROR: ${error.message}`);
  process.exit(1);
});
