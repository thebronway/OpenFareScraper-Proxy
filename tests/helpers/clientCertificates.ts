import 'reflect-metadata';
import { BasicConstraintsExtension, X509CertificateGenerator } from '@peculiar/x509';
import { generateSelfSignedCertificate, type GeneratedCertificate } from '@/services/tls/certificateGenerator';

/** A client certificate as OpenFareScraper will make one: self-signed ECDSA P-256. */
export function makeClientCertificate(now = Date.now(), name = 'CN=OpenFareScraper'): Promise<GeneratedCertificate> {
  return generateSelfSignedCertificate(name, now);
}

/** A self-signed certificate with another curve, for refusal tests. Returns PEM. */
export async function makeP384Certificate(now = Date.now()): Promise<string> {
  const algorithm = { name: 'ECDSA', namedCurve: 'P-384', hash: 'SHA-384' } as const;
  const keys = (await globalThis.crypto.subtle.generateKey(algorithm, true, ['sign', 'verify'])) as CryptoKeyPair;
  const certificate = await X509CertificateGenerator.createSelfSigned({
    serialNumber: '01',
    name: 'CN=Other',
    notBefore: new Date(now - 60_000),
    notAfter: new Date(now + 86_400_000),
    keys,
    signingAlgorithm: algorithm,
    extensions: [new BasicConstraintsExtension(false, undefined, true)],
  });
  return certificate.toString('pem');
}
