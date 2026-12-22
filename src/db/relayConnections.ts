import type { Db } from './index';

/** Replaces the stored open tunnel counts with these, by client certificate fingerprint. An empty map clears them. */
export function replaceRelayConnections(db: Db, counts: ReadonlyMap<string, number>, now: number): void {
  const insert = db.prepare('INSERT INTO relay_connections (fingerprint, open_tunnels, updated_at) VALUES (?, ?, ?)');
  db.transaction(() => {
    db.prepare('DELETE FROM relay_connections').run();
    for (const [fingerprint, open] of counts) if (open > 0) insert.run(fingerprint, open, now);
  })();
}

/** Open tunnels by client certificate fingerprint, as the relay last wrote them. */
export function getRelayConnections(db: Db): Map<string, number> {
  const rows = db.prepare('SELECT fingerprint, open_tunnels FROM relay_connections').all() as { fingerprint: string; open_tunnels: number }[];
  return new Map(rows.map((row) => [row.fingerprint, row.open_tunnels]));
}
