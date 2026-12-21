import { X509Certificate } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { inspectClientCertificate } from '@/services/pairing/clientCertificate';
import { makeClientCertificate, makeP384Certificate } from './helpers/clientCertificates';

describe('inspectClientCertificate', () => {
  it('accepts a self-signed P-256 certificate, as PEM or DER', async () => {
    const now = Date.now();
    const client = await makeClientCertificate(now);
    const expected = { ok: true, certPem: new X509Certificate(client.certPem).toString(), fingerprint: client.fingerprint, expiresAt: client.expiresAt };
    expect(inspectClientCertificate(client.certPem, now)).toEqual(expected);
    expect(inspectClientCertificate(new X509Certificate(client.certPem).raw, now)).toEqual(expected);
  });

  it('refuses another curve', async () => {
    const result = inspectClientCertificate(await makeP384Certificate(), Date.now());
    expect(result).toEqual({ ok: false, error: 'The client certificate must use an ECDSA P-256 key.' });
  });

  it('refuses a certificate that is not yet valid or has expired', async () => {
    const now = Date.now();
    const client = await makeClientCertificate(now);
    expect(inspectClientCertificate(client.certPem, now - 2 * 60 * 60 * 1000)).toMatchObject({ ok: false });
    expect(inspectClientCertificate(client.certPem, client.expiresAt)).toMatchObject({ ok: false });
  });

  it('refuses something that is not a certificate', () => {
    expect(inspectClientCertificate('not a certificate', Date.now())).toEqual({
      ok: false,
      error: 'The client certificate could not be read.',
    });
  });
});
