import type { Db } from './index';

export interface Heartbeat {
  name: string;
  pid: number;
  version: string;
  startedAt: number;
  lastSeenAt: number;
}

interface HeartbeatRow {
  name: string;
  pid: number;
  version: string;
  started_at: number;
  last_seen_at: number;
}

/** Inserts or refreshes a process's heartbeat. Times are Unix milliseconds. */
export function recordHeartbeat(db: Db, heartbeat: Heartbeat): void {
  db.prepare(
    `INSERT INTO process_heartbeats (name, pid, version, started_at, last_seen_at)
     VALUES (@name, @pid, @version, @startedAt, @lastSeenAt)
     ON CONFLICT(name) DO UPDATE SET
       pid = excluded.pid,
       version = excluded.version,
       started_at = excluded.started_at,
       last_seen_at = excluded.last_seen_at`
  ).run(heartbeat);
}

export function getHeartbeat(db: Db, name: string): Heartbeat | undefined {
  const row = db
    .prepare(
      'SELECT name, pid, version, started_at, last_seen_at FROM process_heartbeats WHERE name = ?'
    )
    .get(name) as HeartbeatRow | undefined;
  if (!row) {
    return undefined;
  }
  return {
    name: row.name,
    pid: row.pid,
    version: row.version,
    startedAt: row.started_at,
    lastSeenAt: row.last_seen_at,
  };
}
