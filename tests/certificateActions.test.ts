import { afterEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { getRelayCertificate, insertRelayCertificateIfMissing, type RelayCertificate } from '@/db/relayCertificate';
import { getStatusReport } from '@/services/status/statusReport';
import { handleCertificateAction } from '@/services/tls/certificateActions';

let db: Db | undefined;

afterEach(() => {
  vi.restoreAllMocks();
  db?.close();
  db = undefined;
});

const fake = (fingerprint: string, createdAt = Date.UTC(2026, 11, 21)): RelayCertificate => ({
  keyPem: `key-${fingerprint}`,
  certPem: `cert-${fingerprint}`,
  fingerprint,
  createdAt,
  expiresAt: Date.UTC(2036, 11, 21),
});

describe('handleCertificateAction', () => {
  it('replaces the certificate and returns the new status report', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
    db = openDatabase(':memory:');
    insertRelayCertificateIfMissing(db, fake('AA'));
    const generate = vi.fn(async (now: number) => fake('BB', now));
    const result = await handleCertificateAction(db, { action: 'replace' }, { version: '0.1.4', now: 500, generate });
    expect(result.status).toBe(200);
    expect(getRelayCertificate(db)?.fingerprint).toBe('BB');
    const report = result.body.report as ReturnType<typeof getStatusReport>;
    expect(report.certificate).toEqual({
      fingerprint: 'BB',
      createdAt: new Date(500).toISOString(),
      expiresAt: '2036-12-21T00:00:00.000Z',
    });
  });

  it.each([{}, { action: 'delete' }, { action: 'replace', extra: true }, null])('refuses %j', async (body) => {
    db = openDatabase(':memory:');
    insertRelayCertificateIfMissing(db, fake('AA'));
    const generate = vi.fn(async () => fake('BB'));
    const result = await handleCertificateAction(db, body, { version: '0.1.4', now: 500, generate });
    expect(result.status).toBe(400);
    expect(generate).not.toHaveBeenCalled();
    expect(getRelayCertificate(db)?.fingerprint).toBe('AA');
  });
});

describe('status report certificate', () => {
  it('is null before the relay creates one', () => {
    db = openDatabase(':memory:');
    expect(getStatusReport(db, '0.1.4', 0).certificate).toBeNull();
  });

  it('shows the fingerprint and dates, never the key', () => {
    db = openDatabase(':memory:');
    insertRelayCertificateIfMissing(db, fake('AA'));
    const report = getStatusReport(db, '0.1.4', 0);
    expect(report.certificate).toEqual({
      fingerprint: 'AA',
      createdAt: '2026-12-21T00:00:00.000Z',
      expiresAt: '2036-12-21T00:00:00.000Z',
    });
    expect(JSON.stringify(report)).not.toContain('key-AA');
    expect(JSON.stringify(report)).not.toContain('cert-AA');
  });
});
