import type { Usage } from '@/config/dailyLimits';
import type { Db } from './index';

export interface InstanceActivity extends Usage {
  id: number;
  /** Its latest name. */
  name: string;
  /** Whether it is still paired. */
  paired: boolean;
}

export interface HostCount {
  host: string;
  count: number;
}

export interface Limited<T> {
  /** The highest rows, up to the limit asked for. */
  rows: T[];
  /** How many there are in all. */
  total: number;
}

/** Everything relayed from this day (YYYY-MM-DD) on, across every instance. */
export function getTotalsSince(db: Db, day: string): Usage {
  return db
    .prepare('SELECT COALESCE(SUM(connections), 0) AS connections, COALESCE(SUM(bytes), 0) AS bytes FROM daily_usage WHERE day >= ?')
    .get(day) as Usage;
}

/** Use per instance, most data first. Revoked instances keep their history. */
export function getInstancesSince(db: Db, day: string): InstanceActivity[] {
  // With MAX(), SQLite takes the other columns from the row with the latest day
  const rows = db
    .prepare(
      `SELECT u.instance_id AS id, u.name, MAX(u.day) AS lastDay, SUM(u.connections) AS connections, SUM(u.bytes) AS bytes,
              EXISTS (SELECT 1 FROM paired_instances p WHERE p.id = u.instance_id) AS paired
       FROM instance_usage u WHERE u.day >= ? GROUP BY u.instance_id ORDER BY SUM(u.bytes) DESC, u.instance_id`
    )
    .all(day) as { id: number; name: string; connections: number; bytes: number; paired: number }[];
  return rows.map(({ id, name, connections, bytes, paired }) => ({ id, name, connections, bytes, paired: paired === 1 }));
}

/** Hostnames reached, most data first. */
export function getReachedSince(db: Db, day: string, limit: number): Limited<Usage & { host: string }> {
  const rows = db
    .prepare(
      `SELECT host, SUM(connections) AS connections, SUM(bytes) AS bytes FROM reached_domains WHERE day >= ?
       GROUP BY host ORDER BY SUM(bytes) DESC, host LIMIT ?`
    )
    .all(day, limit) as (Usage & { host: string })[];
  return { rows, total: countHosts(db, 'reached_domains', day) };
}

/** Refused connections by reason, most first. */
export function getRefusalsSince(db: Db, day: string): { reason: string; count: number }[] {
  return db
    .prepare('SELECT reason, SUM(count) AS count FROM refused_connections WHERE day >= ? GROUP BY reason ORDER BY SUM(count) DESC, reason')
    .all(day) as { reason: string; count: number }[];
}

/** Hostnames refused because they are not allowed sites, most first. */
export function getBlockedSince(db: Db, day: string, limit: number): Limited<HostCount> {
  const rows = db
    .prepare('SELECT host, SUM(count) AS count FROM blocked_domains WHERE day >= ? GROUP BY host ORDER BY SUM(count) DESC, host LIMIT ?')
    .all(day, limit) as HostCount[];
  return { rows, total: countHosts(db, 'blocked_domains', day) };
}

function countHosts(db: Db, table: 'reached_domains' | 'blocked_domains', day: string): number {
  return (db.prepare(`SELECT COUNT(DISTINCT host) AS n FROM ${table} WHERE day >= ?`).get(day) as { n: number }).n;
}
