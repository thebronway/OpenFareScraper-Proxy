import type { Db } from './index';

export interface RelayCertificate {
  /** PKCS#8 private key, PEM encoded. */
  keyPem: string;
  certPem: string;
  /** SHA-256 fingerprint, colon-separated uppercase hex. */
  fingerprint: string;
  /** Unix milliseconds. */
  createdAt: number;
  expiresAt: number;
}

interface RelayCertificateRow {
  key_pem: string;
  cert_pem: string;
  fingerprint: string;
  created_at: number;
  expires_at: number;
}

export function getRelayCertificate(db: Db): RelayCertificate | undefined {
  const row = db
    .prepare('SELECT key_pem, cert_pem, fingerprint, created_at, expires_at FROM relay_certificate WHERE id = 1')
    .get() as RelayCertificateRow | undefined;
  if (!row) return undefined;
  return {
    keyPem: row.key_pem,
    certPem: row.cert_pem,
    fingerprint: row.fingerprint,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
  };
}

/** Stores the certificate only if none exists, so two processes starting together keep the first one. */
export function insertRelayCertificateIfMissing(db: Db, certificate: RelayCertificate): void {
  db.prepare(
    `INSERT OR IGNORE INTO relay_certificate (id, key_pem, cert_pem, fingerprint, created_at, expires_at)
     VALUES (1, @keyPem, @certPem, @fingerprint, @createdAt, @expiresAt)`
  ).run(certificate);
}

/** Stores a new certificate in place of the current one. The relay loads it on its next heartbeat. */
export function replaceRelayCertificate(db: Db, certificate: RelayCertificate): void {
  db.prepare(
    `INSERT INTO relay_certificate (id, key_pem, cert_pem, fingerprint, created_at, expires_at)
     VALUES (1, @keyPem, @certPem, @fingerprint, @createdAt, @expiresAt)
     ON CONFLICT(id) DO UPDATE SET
       key_pem = excluded.key_pem,
       cert_pem = excluded.cert_pem,
       fingerprint = excluded.fingerprint,
       created_at = excluded.created_at,
       expires_at = excluded.expires_at`
  ).run(certificate);
}
