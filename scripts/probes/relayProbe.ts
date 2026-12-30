/**
 * Acts as OpenFareScraper's browser traffic against a relay the probe has paired with: loads pages through the
 * relay and checks that sites off the allowed list, refused destinations and plain HTTP are refused. Run it through scripts/probe-relay.sh,
 * after pairing with scripts/probe-pairing.sh.
 *
 *   relayProbe.ts [--address host:port]               run the checks
 *   relayProbe.ts --hold [n] [--address host:port]    keep n tunnels open (default 1) until the relay closes them
 */
import net from 'node:net';
import tls from 'node:tls';
import { parseRelayAddress } from '@/services/pairing/relayAddress';
import { identity, readJson, RELAY_FILE, splitAddress, type Identity, type Relay } from './probeState';

const TIMEOUT_MS = 20_000;
const IP_HOST = 'api.ipify.org';
const PAGE_HOST = 'www.google.com';
/** Not an allowed site, so this check fails while the relay is set to any public site. */
const BLOCKED_HOST = 'example.com';

interface Answer {
  /** The relay's status line, or a note when it closed without answering. */
  statusLine: string;
  /** The connection, open as a tunnel when the status is 200. */
  socket: tls.TLSSocket;
}

/** Opens a pinned, paired TLS connection to the relay, sends one request and resolves with the relay's answer. */
function ask(relay: Relay, client: Identity, request: string): Promise<Answer> {
  const { host, port } = splitAddress(relay.address);
  return new Promise((resolve, reject) => {
    const socket = tls.connect(
      {
        host,
        port,
        servername: net.isIP(host) ? undefined : host,
        minVersion: 'TLSv1.3',
        // The relay certificate is self-signed, so the fingerprint check below replaces the CA check
        rejectUnauthorized: false,
        cert: client.certPem,
        key: client.keyPem,
      },
      () => {
        if (socket.getPeerCertificate().fingerprint256 !== relay.fingerprint) {
          socket.destroy();
          reject(new Error('The relay fingerprint does not match the pinned one.'));
          return;
        }
        socket.write(request);
      }
    );
    let head = Buffer.alloc(0);
    const onData = (chunk: Buffer) => {
      head = Buffer.concat([head, chunk]);
      const end = head.indexOf('\r\n\r\n');
      if (end === -1) return;
      socket.off('data', onData);
      socket.setTimeout(0);
      resolve({ statusLine: head.subarray(0, head.indexOf('\r\n')).toString('utf8'), socket });
    };
    socket.on('data', onData);
    socket.setTimeout(TIMEOUT_MS, () => socket.destroy(new Error('Timed out waiting for the relay.')));
    socket.once('close', () => resolve({ statusLine: '(closed without an answer)', socket }));
    socket.on('error', (error: NodeJS.ErrnoException) => (error.code === 'ECONNRESET' ? undefined : reject(error)));
  });
}

const connectRequest = (target: string) => `CONNECT ${target} HTTP/1.1\r\nHost: ${target}\r\n\r\n`;

/** Opens a tunnel, then TLS to the site through it with normal certificate checks, and returns the HTTP response. */
async function fetchThrough(relay: Relay, client: Identity, hostname: string, path: string): Promise<{ statusLine: string; response?: string; bytes?: number; ms?: number }> {
  const started = Date.now();
  const answer = await ask(relay, client, connectRequest(`${hostname}:443`));
  if (!answer.statusLine.startsWith('HTTP/1.1 200')) {
    answer.socket.destroy();
    return { statusLine: answer.statusLine };
  }
  const response = await new Promise<Buffer>((resolve, reject) => {
    const site = tls.connect({ socket: answer.socket, servername: hostname }, () =>
      site.write(`GET ${path} HTTP/1.1\r\nHost: ${hostname}\r\nUser-Agent: OpenFareScraper-Proxy probe\r\nAccept: */*\r\nConnection: close\r\n\r\n`)
    );
    const chunks: Buffer[] = [];
    site.setTimeout(TIMEOUT_MS, () => site.destroy(new Error(`Timed out loading ${hostname}.`)));
    site.on('data', (chunk: Buffer) => chunks.push(chunk));
    site.on('end', () => resolve(Buffer.concat(chunks)));
    site.on('close', () => resolve(Buffer.concat(chunks)));
    site.on('error', reject);
  });
  answer.socket.destroy();
  return { statusLine: answer.statusLine, response: response.toString('utf8'), bytes: response.length, ms: Date.now() - started };
}

function parseArgs(argv: string[]): { address?: string; hold?: number } {
  const result: { address?: string; hold?: number } = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--address') result.address = argv[++i];
    else if (argv[i] === '--hold') {
      const count = Number(argv[i + 1]);
      if (Number.isInteger(count) && count > 0) {
        result.hold = Math.min(count, 64);
        i += 1;
      } else {
        result.hold = 1;
      }
    } else throw new Error(`Unknown argument: ${argv[i]}`);
  }
  return result;
}

/** Opens tunnels to the IP lookup site and keeps them open, without traffic, until the relay closes each one. */
async function hold(relay: Relay, client: Identity, count: number): Promise<void> {
  const answers = await Promise.all(Array.from({ length: count }, () => ask(relay, client, connectRequest(`${IP_HOST}:443`))));
  const open = answers.filter((answer) => answer.statusLine.startsWith('HTTP/1.1 200'));
  console.log(`${new Date().toISOString()}  Opened ${open.length} of ${count} tunnel(s) to ${IP_HOST}. Ctrl+C stops.`);
  for (const answer of answers) if (!open.includes(answer)) console.log(`  Refused: ${answer.statusLine}`);
  const started = Date.now();
  await Promise.all(
    open.map(
      (answer, index) =>
        new Promise<void>((resolve) => {
          if (answer.socket.destroyed) resolve();
          answer.socket.once('close', () => {
            console.log(`${new Date().toISOString()}  The relay closed tunnel ${index + 1} after ${Math.round((Date.now() - started) / 1000)}s.`);
            resolve();
          });
        })
    )
  );
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const saved = readJson<Relay>(RELAY_FILE);
  if (!saved) throw new Error('No relay paired yet. Pair first with ./scripts/probe-pairing.sh <code>.');
  let address = saved.address;
  if (args.address) {
    const parsed = parseRelayAddress(args.address);
    if (!parsed.ok) throw new Error(parsed.error);
    address = parsed.address;
  }
  const relay = { ...saved, address };
  const client = await identity();
  console.log(`Relaying through ${relay.address} (relay SHA-256 ${relay.fingerprint})`);

  if (args.hold) {
    await hold(relay, client, args.hold);
    return;
  }

  let failures = 0;
  const check = (ok: boolean, label: string, detail: string) => {
    console.log(`${ok ? 'PASS' : 'FAIL'}  ${label}: ${detail}`);
    if (!ok) failures += 1;
  };

  const ip = await fetchThrough(relay, client, IP_HOST, '/?format=json');
  const seen = ip.response ? /"ip":"([^"]+)"/.exec(ip.response)?.[1] : undefined;
  check(seen !== undefined, `Look up the public IP address through ${IP_HOST}`, seen ? `${seen} (${ip.ms} ms)` : ip.statusLine);

  const page = await fetchThrough(relay, client, PAGE_HOST, '/');
  const pageStatus = page.response?.split('\r\n')[0];
  check(
    pageStatus !== undefined && /^HTTP\/1\.1 [23]\d\d/.test(pageStatus),
    `Load https://${PAGE_HOST}/`,
    pageStatus ? `${pageStatus}, ${page.bytes} bytes (${page.ms} ms)` : page.statusLine
  );

  const refusals: [string, string, string][] = [
    ['CONNECT to a site that is not allowed', connectRequest(`${BLOCKED_HOST}:443`), '403'],
    ['CONNECT to a loopback address', connectRequest('127.0.0.1:443'), '403'],
    ['CONNECT to a private address', connectRequest('192.168.1.1:443'), '403'],
    ['CONNECT to port 80', connectRequest(`${IP_HOST}:80`), '403'],
    ['A plain HTTP request', `GET http://${IP_HOST}/ HTTP/1.1\r\nHost: ${IP_HOST}\r\n\r\n`, '405'],
  ];
  for (const [label, request, expected] of refusals) {
    const answer = await ask(relay, client, request);
    answer.socket.destroy();
    check(answer.statusLine.startsWith(`HTTP/1.1 ${expected}`), `${label} is refused`, answer.statusLine);
  }

  console.log(failures === 0 ? 'All checks passed.' : `${failures} check(s) failed.`);
  process.exitCode = failures === 0 ? 0 : 1;
}

main().catch((error: Error) => {
  console.error(`ERROR: ${error.message}`);
  process.exitCode = 1;
});
