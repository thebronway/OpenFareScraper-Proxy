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
}

interface PairedInstanceRow {
  id: number;
  name: string;
  cert_pem: string;
  fingerprint: string;
  paired_at: number;
  expires_at: number;
}

const COLUMNS = 'id, name, cert_pem, fingerprint, paired_at, expires_at';

function fromRow(row: PairedInstanceRow): PairedInstance {
  return {
    id: row.id,
    name: row.name,
    certPem: row.cert_pem,
    fingerprint: row.fingerprint,
    pairedAt: row.paired_at,
    expiresAt: row.expires_at,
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

export function getPairedInstanceByFingerprint(db: Db, fingerprint: string): PairedInstance | undefined {
  const row = db.prepare(`SELECT ${COLUMNS} FROM paired_instances WHERE fingerprint = ?`).get(fingerprint) as PairedInstanceRow | undefined;
  return row ? fromRow(row) : undefined;
}

/** Names compare without regard to case, as the column does. */
export function pairedInstanceNameExists(db: Db, name: string): boolean {
  return db.prepare('SELECT 1 FROM paired_instances WHERE name = ? COLLATE NOCASE').get(name) !== undefined;
}

export function insertPairedInstance(db: Db, instance: Omit<PairedInstance, 'id'>): PairedInstance {
  const result = db
    .prepare(
      `INSERT INTO paired_instances (name, cert_pem, fingerprint, paired_at, expires_at)
       VALUES (@name, @certPem, @fingerprint, @pairedAt, @expiresAt)`
    )
    .run(instance);
  return { id: Number(result.lastInsertRowid), ...instance };
}

/** Removes every paired instance. Used when the relay certificate is replaced. */
export function deleteAllPairedInstances(db: Db): void {
  db.prepare('DELETE FROM paired_instances').run();
}
