import { createPrivateKey, X509Certificate } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  CERTIFICATE_VALIDITY_YEARS,
  CLOCK_SKEW_ALLOWANCE_MS,
  generateRelayCertificate,
  type GeneratedCertificate,
} from '@/services/tls/certificateGenerator';

const NOW = Date.UTC(2026, 11, 21, 12, 30, 45, 500);
let generated: GeneratedCertificate;
let cert: X509Certificate;

beforeAll(async () => {
  generated = await generateRelayCertificate(NOW);
  cert = new X509Certificate(generated.certPem);
});

describe('generateRelayCertificate', () => {
  it('creates an ECDSA P-256 key that matches the certificate', () => {
    const key = createPrivateKey(generated.keyPem);
    expect(key.asymmetricKeyType).toBe('ec');
    expect(key.asymmetricKeyDetails?.namedCurve).toBe('prime256v1');
    expect(generated.keyPem.startsWith('-----BEGIN PRIVATE KEY-----')).toBe(true);
    expect(cert.checkPrivateKey(key)).toBe(true);
  });

  it('is self-signed with SHA-256 and is not a CA', () => {
    expect(cert.subject).toBe('CN=OpenFareScraper-Proxy');
    expect(cert.issuer).toBe(cert.subject);
    expect(cert.verify(cert.publicKey)).toBe(true);
    expect(cert.ca).toBe(false);
    expect(cert.toLegacyObject().asn1Curve).toBe('prime256v1');
  });

  it('is valid for 10 years, starting an hour early for clock differences', () => {
    const expectedEnd = new Date(NOW);
    expectedEnd.setUTCFullYear(expectedEnd.getUTCFullYear() + CERTIFICATE_VALIDITY_YEARS);
    const endSeconds = Math.floor(expectedEnd.getTime() / 1000) * 1000;
    expect(cert.validToDate.getTime()).toBe(endSeconds);
    expect(generated.expiresAt).toBe(endSeconds);
    expect(cert.validFromDate.getTime()).toBe(Math.floor((NOW - CLOCK_SKEW_ALLOWANCE_MS) / 1000) * 1000);
    expect(generated.createdAt).toBe(NOW);
  });

  it('reports the SHA-256 fingerprint in Node format', () => {
    expect(generated.fingerprint).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    expect(generated.fingerprint).toBe(cert.fingerprint256);
  });

  it('uses a new key and serial number each time', async () => {
    const other = await generateRelayCertificate(NOW);
    const otherCert = new X509Certificate(other.certPem);
    expect(other.fingerprint).not.toBe(generated.fingerprint);
    expect(otherCert.serialNumber).not.toBe(cert.serialNumber);
    expect(otherCert.publicKey.equals(cert.publicKey)).toBe(false);
  });
});
