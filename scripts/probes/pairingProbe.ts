/**
 * Acts as OpenFareScraper against a relay: pairs with a code, then checks that the relay accepts the
 * paired certificate and closes a connection without one. Run it through scripts/probe-pairing.sh.
 *
 *   pairingProbe.ts <code> [--address host:port]   pair, then run the checks
 *   pairingProbe.ts [--address host:port]          run the checks against the relay paired last
 *   pairingProbe.ts --hold [--address host:port]   keep a paired connection open until the relay closes it, as after a revoke
 */
import fs from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import tls from 'node:tls';
import { decodePairingCode } from '@/services/pairing/pairingCodeFormat';
import { parseRelayAddress } from '@/services/pairing/relayAddress';
import { generateSelfSignedCertificate } from '@/services/tls/certificateGenerator';

const STATE_DIR = path.resolve(process.cwd(), '.probe');
const IDENTITY_FILE = path.join(STATE_DIR, 'identity.json');
const RELAY_FILE = path.join(STATE_DIR, 'relay.json');

interface Identity {
  keyPem: string;
  certPem: string;
  fingerprint: string;
}
interface Relay {
  address: string;
  fingerprint: string;
}

function readJson<T>(file: string): T | undefined {
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as T) : undefined;
}

function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
}

/** The probe's own key pair, made once and kept, as OpenFareScraper keeps its own. */
async function identity(): Promise<Identity> {
  const existing = readJson<Identity>(IDENTITY_FILE);
  if (existing) return existing;
  const created = await generateSelfSignedCertificate('CN=OpenFareScraper-Proxy Probe', Date.now());
  const value = { keyPem: created.keyPem, certPem: created.certPem, fingerprint: created.fingerprint };
  writeJson(IDENTITY_FILE, value);
  console.log(`Created the probe's client certificate (SHA-256 ${value.fingerprint})`);
  return value;
}

function splitAddress(address: string): { host: string; port: number } {
  const index = address.lastIndexOf(':');
  return { host: address.slice(0, index).replace(/^\[|\]$/g, ''), port: Number(address.slice(index + 1)) };
}

interface Exchange {
  /** The raw response, empty if the relay closed the connection without answering. */
  response: string;
  servedFingerprint?: string;
}

/** One TLS connection that pins the relay's fingerprint, optionally presents the client certificate, and sends raw HTTP. */
function exchange(relay: Relay, payload: string, client: Identity | null): Promise<Exchange> {
  const { host, port } = splitAddress(relay.address);
  return new Promise((resolve, reject) => {
    let servedFingerprint: string | undefined;
    const socket = tls.connect(
      {
        host,
        port,
        // SNI takes hostnames only
        servername: net.isIP(host) ? undefined : host,
        minVersion: 'TLSv1.3',
        // The relay certificate is self-signed, so the fingerprint check below replaces the CA check
        rejectUnauthorized: false,
        ...(client ? { cert: client.certPem, key: client.keyPem } : {}),
      },
      () => {
        servedFingerprint = socket.getPeerCertificate().fingerprint256;
        if (servedFingerprint !== relay.fingerprint) {
          socket.destroy();
          reject(new Error(`The relay's fingerprint ${servedFingerprint} does not match the pinned ${relay.fingerprint}.`));
          return;
        }
        socket.write(payload);
      }
    );
    let data = '';
    socket.setEncoding('utf8');
    socket.setTimeout(15_000, () => socket.destroy(new Error('Timed out.')));
    socket.on('data', (chunk) => (data += chunk));
    socket.on('close', () => resolve({ response: data, servedFingerprint }));
    socket.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? resolve({ response: data, servedFingerprint }) : reject(error)));
  });
}

const statusLine = (response: string) => response.split('\r\n')[0] || '(closed without an answer)';
const bodyOf = (response: string) => response.split('\r\n\r\n').slice(1).join('\r\n\r\n').trim();
const GET = (host: string) => `GET / HTTP/1.1\r\nHost: ${host}\r\nConnection: close\r\n\r\n`;

function parseArgs(argv: string[]): { code?: string; address?: string; hold: boolean } {
  const result: { code?: string; address?: string; hold: boolean } = { hold: false };
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--address') result.address = argv[++i];
    else if (argv[i] === '--hold') result.hold = true;
    else result.code = argv[i];
  }
  return result;
}

/**
 * Opens a paired connection and sends nothing, so it stays open until the relay closes it. The relay's HTTP
 * server answers an idle connection with 408 after a while: then the probe connects again and keeps waiting.
 * Resolves with the time the relay closed a connection without answering, as it does when trust is withdrawn.
 */
async function holdUntilClosed(relay: Relay, client: Identity): Promise<Date> {
  for (;;) {
    const openedAt = new Date();
    const { response } = await new Promise<Exchange>((resolve, reject) => {
      const { host, port } = splitAddress(relay.address);
      const socket = tls.connect(
        { host, port, servername: net.isIP(host) ? undefined : host, minVersion: 'TLSv1.3', rejectUnauthorized: false, cert: client.certPem, key: client.keyPem },
        () => {
          if (socket.getPeerCertificate().fingerprint256 !== relay.fingerprint) {
            socket.destroy();
            reject(new Error('The relay fingerprint does not match the pinned one.'));
          }
        }
      );
      let data = '';
      socket.setEncoding('utf8');
      socket.on('data', (chunk) => (data += chunk));
      socket.on('close', () => resolve({ response: data }));
      socket.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? resolve({ response: data }) : reject(error)));
    });
    const closedAt = new Date();
    const held = Math.round((closedAt.getTime() - openedAt.getTime()) / 1000);
    if (response === '') {
      console.log(`${closedAt.toISOString()}  The relay closed the connection without answering, after ${held}s.`);
      return closedAt;
    }
    console.log(`${closedAt.toISOString()}  ${statusLine(response)} after ${held}s. Connecting again...`);
  }
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  let override: string | undefined;
  if (args.address) {
    const parsed = parseRelayAddress(args.address);
    if (!parsed.ok) throw new Error(parsed.error);
    override = parsed.address;
  }
  const client = await identity();
  let failures = 0;
  const check = (ok: boolean, label: string, detail: string) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: ${detail}`);
    if (!ok) failures += 1;
  };

  if (args.hold) {
    const saved = readJson<Relay>(RELAY_FILE);
    if (!saved) throw new Error('No relay paired yet. Pass a pairing code first.');
    const relay = { ...saved, address: override ?? saved.address };
    console.log(`Holding a paired connection to ${relay.address} open. Revoke or re-pair the probe on the admin page now. Ctrl+C stops.`);
    await holdUntilClosed(relay, client);
    const again = await exchange(relay, GET(relay.address), client);
    check(again.response === '', 'Connect again with the same certificate', again.response === '' ? 'closed without an answer' : statusLine(again.response));
    console.log(failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`);
    process.exitCode = failures === 0 ? 0 : 1;
    return;
  }

  let relay: Relay | undefined;
  if (args.code) {
    const code = decodePairingCode(args.code);
    if (!code) throw new Error('That is not an ofsp1: pairing code.');
    relay = { address: override ?? code.address, fingerprint: code.fingerprint };
    console.log(`Pairing with ${relay.address} (relay SHA-256 ${relay.fingerprint})`);
    const body = JSON.stringify({ secret: code.secret });
    const { response } = await exchange(
      relay,
      `POST /pair HTTP/1.1\r\nHost: ${relay.address}\r\nContent-Type: application/json\r\nContent-Length: ${Buffer.byteLength(body)}\r\nConnection: close\r\n\r\n${body}`,
      client
    );
    const paired = response.startsWith('HTTP/1.1 201');
    check(paired, 'Pair with the code', `${statusLine(response)} ${bodyOf(response)}`);
    if (paired) writeJson(RELAY_FILE, relay);
  } else {
    const saved = readJson<Relay>(RELAY_FILE);
    if (!saved) throw new Error('No relay paired yet. Pass a pairing code first.');
    relay = { ...saved, address: override ?? saved.address };
    console.log(`Checking ${relay.address} (relay SHA-256 ${relay.fingerprint})`);
  }

  const withCert = await exchange(relay, GET(relay.address), client);
  check(withCert.response.startsWith('HTTP/1.1 501'), 'Connect with the paired certificate', statusLine(withCert.response));

  const withoutCert = await exchange(relay, GET(relay.address), null);
  check(
    withoutCert.response === '',
    'Connect without a client certificate',
    withoutCert.response === '' ? 'closed without an answer' : `${statusLine(withoutCert.response)} (a pairing code may still be active)`
  );

  console.log(failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: Error) => {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
});
