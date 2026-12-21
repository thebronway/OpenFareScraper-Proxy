import type { Db } from './index';

/** The saved address OpenFareScraper uses to reach the relay, or undefined until the host saves one. */
export function getRelayAddress(db: Db): string | undefined {
  const row = db.prepare('SELECT address FROM relay_endpoint WHERE id = 1').get() as { address: string } | undefined;
  return row?.address;
}

export function setRelayAddress(db: Db, address: string, now: number): void {
  db.prepare(
    `INSERT INTO relay_endpoint (id, address, updated_at) VALUES (1, ?, ?)
     ON CONFLICT(id) DO UPDATE SET address = excluded.address, updated_at = excluded.updated_at`
  ).run(address, now);
}
