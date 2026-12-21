// @peculiar/x509 needs a Reflect metadata polyfill, imported before the library (see its README)
import 'reflect-metadata';
import { X509Certificate as NodeX509Certificate } from 'node:crypto';
import { BasicConstraintsExtension, PemConverter, X509CertificateGenerator } from '@peculiar/x509';

export const CERTIFICATE_VALIDITY_YEARS = 10;
/** notBefore is set this far in the past, so a peer whose clock runs slightly behind still accepts the certificate. */
export const CLOCK_SKEW_ALLOWANCE_MS = 60 * 60 * 1000;
export const RELAY_CERTIFICATE_NAME = 'CN=OpenFareScraper-Proxy';

const ALGORITHM = { name: 'ECDSA', namedCurve: 'P-256', hash: 'SHA-256' } as const;

export interface GeneratedCertificate {
  /** PKCS#8 private key, PEM encoded. */
  keyPem: string;
  certPem: string;
  /** SHA-256 fingerprint of the certificate, as colon-separated uppercase hex (Node's fingerprint256). */
  fingerprint: string;
  /** Unix milliseconds. */
  createdAt: number;
  /** The certificate's notAfter, in Unix milliseconds. */
  expiresAt: number;
}

/** Adds whole years in UTC, truncated to whole seconds as X.509 stores them. */
function addYearsToSeconds(ms: number, years: number): number {
  const date = new Date(ms);
  date.setUTCFullYear(date.getUTCFullYear() + years);
  return Math.floor(date.getTime() / 1000) * 1000;
}

/** 16 random bytes as hex, with the top bit clear (positive) and the first byte non-zero (no leading zero). */
function randomSerialNumber(): string {
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16));
  bytes[0] = (bytes[0] & 0x7f) | 0x40;
  return Buffer.from(bytes).toString('hex');
}

/** Creates a self-signed ECDSA P-256 certificate, valid for 10 years. */
export async function generateSelfSignedCertificate(name: string, now: number): Promise<GeneratedCertificate> {
  const keys = (await globalThis.crypto.subtle.generateKey(ALGORITHM, true, ['sign', 'verify'])) as CryptoKeyPair;
  const notAfter = addYearsToSeconds(now, CERTIFICATE_VALIDITY_YEARS);
  const certificate = await X509CertificateGenerator.createSelfSigned({
    serialNumber: randomSerialNumber(),
    name,
    notBefore: new Date(now - CLOCK_SKEW_ALLOWANCE_MS),
    notAfter: new Date(notAfter),
    keys,
    signingAlgorithm: ALGORITHM,
    extensions: [new BasicConstraintsExtension(false, undefined, true)],
  });
  const keyPem = PemConverter.encode(await globalThis.crypto.subtle.exportKey('pkcs8', keys.privateKey), 'PRIVATE KEY');
  const certPem = certificate.toString('pem');
  return {
    keyPem,
    certPem,
    fingerprint: new NodeX509Certificate(certPem).fingerprint256,
    createdAt: now,
    expiresAt: notAfter,
  };
}

/** Creates the relay's TLS certificate. */
export function generateRelayCertificate(now: number): Promise<GeneratedCertificate> {
  return generateSelfSignedCertificate(RELAY_CERTIFICATE_NAME, now);
}
