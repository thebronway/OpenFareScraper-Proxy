/** The probes' saved state in .probe/: the client key pair, made once, and the relay paired last. */
import fs from 'node:fs';
import path from 'node:path';
import { generateSelfSignedCertificate } from '@/services/tls/certificateGenerator';

const STATE_DIR = path.resolve(process.cwd(), '.probe');
const IDENTITY_FILE = path.join(STATE_DIR, 'identity.json');
export const RELAY_FILE = path.join(STATE_DIR, 'relay.json');

export interface Identity {
  keyPem: string;
  certPem: string;
  fingerprint: string;
}
export interface Relay {
  address: string;
  fingerprint: string;
}

export function readJson<T>(file: string): T | undefined {
  return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as T) : undefined;
}

export function writeJson(file: string, value: unknown): void {
  fs.mkdirSync(STATE_DIR, { recursive: true, mode: 0o700 });
  fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
}

/** The probe's own key pair, made once and kept, as OpenFareScraper keeps its own. */
export async function identity(): Promise<Identity> {
  const existing = readJson<Identity>(IDENTITY_FILE);
  if (existing) return existing;
  const created = await generateSelfSignedCertificate('CN=OpenFareScraper-Proxy Probe', Date.now());
  const value = { keyPem: created.keyPem, certPem: created.certPem, fingerprint: created.fingerprint };
  writeJson(IDENTITY_FILE, value);
  console.log(`Created the probe's client certificate (SHA-256 ${value.fingerprint})`);
  return value;
}

export function splitAddress(address: string): { host: string; port: number } {
  const index = address.lastIndexOf(':');
  return { host: address.slice(0, index).replace(/^\[|\]$/g, ''), port: Number(address.slice(index + 1)) };
}
