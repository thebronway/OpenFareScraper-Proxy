import type { Db } from './index';

export interface StoredPairingCode {
  /** SHA-256 of the one-time secret, as hex. */
  secretHash: string;
  instanceName: string;
  address: string;
  /** The relay certificate fingerprint the code was created with. */
  relayFingerprint: string;
  /** Unix milliseconds. */
  createdAt: number;
  expiresAt: number;
  failedAttempts: number;
  usedAt: number | null;
  /** The paired instance a re-pair code gives a new certificate, or null for a new instance. */
  replacesInstanceId: number | null;
}

interface PairingCodeRow {
  secret_hash: string;
  instance_name: string;
  address: string;
  relay_fingerprint: string;
  created_at: number;
  expires_at: number;
  failed_attempts: number;
  used_at: number | null;
  replaces_instance_id: number | null;
}

export function getPairingCode(db: Db): StoredPairingCode | undefined {
  const row = db
    .prepare(
      `SELECT secret_hash, instance_name, address, relay_fingerprint, created_at, expires_at, failed_attempts, used_at, replaces_instance_id
       FROM pairing_code WHERE id = 1`
    )
    .get() as PairingCodeRow | undefined;
  if (!row) return undefined;
  return {
    secretHash: row.secret_hash,
    instanceName: row.instance_name,
    address: row.address,
    relayFingerprint: row.relay_fingerprint,
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    failedAttempts: row.failed_attempts,
    usedAt: row.used_at,
    replacesInstanceId: row.replaces_instance_id,
  };
}

/** Stores a new code in place of any earlier one, so only one code is ever active. */
export function replacePairingCode(
  db: Db,
  code: Omit<StoredPairingCode, 'failedAttempts' | 'usedAt' | 'replacesInstanceId'> & { replacesInstanceId?: number | null }
): void {
  db.prepare(
    `INSERT INTO pairing_code (id, secret_hash, instance_name, address, relay_fingerprint, created_at, expires_at, failed_attempts, used_at, replaces_instance_id)
     VALUES (1, @secretHash, @instanceName, @address, @relayFingerprint, @createdAt, @expiresAt, 0, NULL, @replacesInstanceId)
     ON CONFLICT(id) DO UPDATE SET
       secret_hash = excluded.secret_hash,
       instance_name = excluded.instance_name,
       address = excluded.address,
       relay_fingerprint = excluded.relay_fingerprint,
       created_at = excluded.created_at,
       expires_at = excluded.expires_at,
       failed_attempts = 0,
       used_at = NULL,
       replaces_instance_id = excluded.replaces_instance_id`
  ).run({ ...code, replacesInstanceId: code.replacesInstanceId ?? null });
}

export function deletePairingCode(db: Db): void {
  db.prepare('DELETE FROM pairing_code WHERE id = 1').run();
}

/** Removes the code if it re-pairs the given instance, as when that instance is revoked. */
export function deletePairingCodeForInstance(db: Db, instanceId: number): void {
  db.prepare('DELETE FROM pairing_code WHERE id = 1 AND replaces_instance_id = ?').run(instanceId);
}

/** Adds one failed attempt and returns the new count. */
export function recordPairingCodeFailure(db: Db): number {
  const row = db
    .prepare('UPDATE pairing_code SET failed_attempts = failed_attempts + 1 WHERE id = 1 RETURNING failed_attempts')
    .get() as { failed_attempts: number } | undefined;
  return row?.failed_attempts ?? 0;
}

/** Marks the code used. Returns false if it was already used, so two requests cannot both pair with it. */
export function markPairingCodeUsed(db: Db, now: number): boolean {
  return db.prepare('UPDATE pairing_code SET used_at = ? WHERE id = 1 AND used_at IS NULL').run(now).changes === 1;
}
