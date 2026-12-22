import type { Db } from './index';

export interface PairedInstance {
  id: number;
  name: string;
  certPem: string;
  /** SHA-256 fingerprint of the client certificate, colon-separated uppercase hex. */
  fingerprint: string;
  /** Unix milliseconds. */
  pairedAt: number;
  /** The client certificate's notAfter, in Unix milliseconds. */
  expiresAt: number;
  /** When it last opened a connection with its paired certificate, in Unix milliseconds, or null if it never has. */
  lastConnectedAt: number | null;
}

interface PairedInstanceRow {
  id: number;
  name: string;
  cert_pem: string;
  fingerprint: string;
  paired_at: number;
  expires_at: number;
  last_connected_at: number | null;
}

const COLUMNS = 'id, name, cert_pem, fingerprint, paired_at, expires_at, last_connected_at';

function fromRow(row: PairedInstanceRow): PairedInstance {
  return {
    id: row.id,
    name: row.name,
    certPem: row.cert_pem,
    fingerprint: row.fingerprint,
    pairedAt: row.paired_at,
    expiresAt: row.expires_at,
    lastConnectedAt: row.last_connected_at,
  };
}

/** Every paired instance, oldest first. */
export function listPairedInstances(db: Db): PairedInstance[] {
  const rows = db.prepare(`SELECT ${COLUMNS} FROM paired_instances ORDER BY paired_at, id`).all() as PairedInstanceRow[];
  return rows.map(fromRow);
}

export function countPairedInstances(db: Db): number {
  return (db.prepare('SELECT COUNT(*) AS n FROM paired_instances').get() as { n: number }).n;
}

export function getPairedInstanceById(db: Db, id: number): PairedInstance | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM paired_instances WHERE id = ?`).get(id) as PairedInstanceRow | undefined;
  return row ? fromRow(row) : undefined;
}

export function getPairedInstanceByFingerprint(db: Db, fingerprint: string): PairedInstance | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM paired_instances WHERE fingerprint = ?`).get(fingerprint) as PairedInstanceRow | undefined;
  return row ? fromRow(row) : undefined;
}

/** Names compare without regard to case, as the column does. */
export function pairedInstanceNameExists(db: Db, name: string): boolean {
  return db.prepare('SELECT 1 FROM paired_instances WHERE name = ? COLLATE NOCASE').get(name) !== undefined;
}

export function insertPairedInstance(db: Db, instance: Omit<PairedInstance, 'id' | 'lastConnectedAt'>): PairedInstance {
  const result = db
    .prepare(
      `INSERT INTO paired_instances (name, cert_pem, fingerprint, paired_at, expires_at)
       VALUES (@name, @certPem, @fingerprint, @pairedAt, @expiresAt)`
    )
    .run(instance);
  return { id: Number(result.lastInsertRowid), ...instance, lastConnectedAt: null };
}

export type PairedCertificate = Pick<PairedInstance, 'certPem' | 'fingerprint' | 'pairedAt' | 'expiresAt'>;

/** Gives a paired instance a new certificate, for a re-pair. Its name and last connection are kept. */
export function replacePairedCertificate(db: Db, id: number, certificate: PairedCertificate): PairedInstance | undefined {
  const row = db
    .prepare(
      `UPDATE paired_instances
       SET cert_pem = @certPem, fingerprint = @fingerprint, paired_at = @pairedAt, expires_at = @expiresAt
       WHERE id = @id RETURNING ${COLUMNS}`
    )
    .get({ id, ...certificate }) as PairedInstanceRow | undefined;
  return row ? fromRow(row) : undefined;
}

/** Removes one paired instance and returns it, or undefined if it was already gone. */
export function deletePairedInstance(db: Db, id: number): PairedInstance | undefined {
  const row = db.prepare(`DELETE FROM paired_instances WHERE id = ? RETURNING ${COLUMNS}`).get(id) as PairedInstanceRow | undefined;
  return row ? fromRow(row) : undefined;
}

/** Records a connection from a paired certificate. Returns false if no instance has that fingerprint. */
export function recordPairedConnection(db: Db, fingerprint: string, at: number): boolean {
  return db.prepare('UPDATE paired_instances SET last_connected_at = ? WHERE fingerprint = ?').run(at, fingerprint).changes === 1;
}

/** Removes every paired instance. Used when the relay certificate is replaced. */
export function deleteAllPairedInstances(db: Db): void {
  db.prepare('DELETE FROM paired_instances').run();
}
