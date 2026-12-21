import { X509Certificate } from 'node:crypto';

export type ClientCertificateResult =
  | { ok: true; certPem: string; fingerprint: string; expiresAt: number }
  | { ok: false; error: string };

/**
 * Checks a client certificate offered for pairing: it must be a self-signed ECDSA P-256 certificate
 * that is valid now. The TLS handshake has already proved the client holds its private key.
 */
export function inspectClientCertificate(der: Buffer | string, now: number): ClientCertificateResult {
  let certificate: X509Certificate;
  try {
    certificate = new X509Certificate(der);
  } catch {
    return { ok: false, error: 'The client certificate could not be read.' };
  }
  const key = certificate.publicKey;
  if (key.asymmetricKeyType !== 'ec' || key.asymmetricKeyDetails?.namedCurve !== 'prime256v1') {
    return { ok: false, error: 'The client certificate must use an ECDSA P-256 key.' };
  }
  if (!certificate.checkIssued(certificate) || !certificate.verify(key)) {
    return { ok: false, error: 'The client certificate must be self-signed.' };
  }
  const notBefore = Date.parse(certificate.validFrom);
  const notAfter = Date.parse(certificate.validTo);
  if (!(notBefore <= now && now < notAfter)) {
    return { ok: false, error: 'The client certificate is not valid at this time.' };
  }
  return { ok: true, certPem: certificate.toString(), fingerprint: certificate.fingerprint256, expiresAt: notAfter };
}
