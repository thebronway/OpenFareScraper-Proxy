import type { Db } from '@/db/index';
import { replaceRelayConnections } from '@/db/relayConnections';

/** A comparable form of the counts, so they are written only when they change. */
function countsKey(counts: ReadonlyMap<string, number>): string {
  return [...counts]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fingerprint, open]) => `${fingerprint}=${open}`)
    .join(',');
}

/**
 * Writes the relay's open tunnel counts, as readCounts gives them, for the admin page, which runs in another process. The first call
 * always writes, clearing counts left by an earlier run. Returns a function to call on a timer, which writes
 * only when the counts have changed.
 */
export function createConnectionCountsPublisher(
  db: Db,
  readCounts: () => ReadonlyMap<string, number>,
  now: () => number = Date.now
): () => void {
  let last: string | undefined;
  return () => {
    const counts = readCounts();
    const key = countsKey(counts);
    if (key === last) return;
    replaceRelayConnections(db, counts, now());
    last = key;
  };
}
