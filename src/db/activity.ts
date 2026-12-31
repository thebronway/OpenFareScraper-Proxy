import type { Usage } from '@/config/dailyLimits';
import { oldestKeptDay } from './blockedDomains';
import type { Db } from './index';

/** Different hostnames kept per day. Later ones that day are not recorded, so the table cannot grow without limit. */
export const MAX_REACHED_HOSTS_PER_DAY = 500;

export interface InstanceUsage extends Usage {
  /** The instance's name at the time, kept after it is revoked. */
  name: string;
}

/** What to add to one day's activity. */
export interface ActivityCounts {
  /** By paired instance id, which a re-pair keeps and a later instance never reuses. */
  instances: Map<number, InstanceUsage>;
  /** By hostname, never a full URL. */
  hosts: Map<string, Usage>;
  /** Refused connections by reason. */
  refusals: Map<string, number>;
}

/** Adds these counts to each day (YYYY-MM-DD in the container's TZ), all or none. */
export function addActivity(db: Db, days: ReadonlyMap<string, ActivityCounts>): void {
  const addInstance = db.prepare(
    `INSERT INTO instance_usage (day, instance_id, name, connections, bytes) VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(day, instance_id) DO UPDATE SET
       name = excluded.name, connections = connections + excluded.connections, bytes = bytes + excluded.bytes`
  );
  const updateHost = db.prepare('UPDATE reached_domains SET connections = connections + ?, bytes = bytes + ? WHERE day = ? AND host = ?');
  const insertHost = db.prepare(
    `INSERT INTO reached_domains (day, host, connections, bytes)
     SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM reached_domains WHERE day = ?) < ?`
  );
  const addRefusal = db.prepare(
    `INSERT INTO refused_connections (day, reason, count) VALUES (?, ?, ?)
     ON CONFLICT(day, reason) DO UPDATE SET count = count + excluded.count`
  );
  db.transaction(() => {
    for (const [day, counts] of days) {
      for (const [id, { name, connections, bytes }] of counts.instances) addInstance.run(day, id, name, connections, bytes);
      for (const [host, { connections, bytes }] of counts.hosts) {
        if (updateHost.run(connections, bytes, day, host).changes === 0) {
          insertHost.run(day, host, connections, bytes, day, MAX_REACHED_HOSTS_PER_DAY);
        }
      }
      for (const [reason, count] of counts.refusals) addRefusal.run(day, reason, count);
    }
  }).immediate();
}

/** Deletes activity older than 30 days, including daily totals and blocked domains, whether or not the relay has been used since. */
export function deleteOldActivity(db: Db, now: number): void {
  const oldest = oldestKeptDay(now);
  db.transaction(() => {
    for (const table of ['instance_usage', 'reached_domains', 'refused_connections', 'blocked_domains', 'daily_usage']) {
      db.prepare(`DELETE FROM ${table} WHERE day < ?`).run(oldest);
    }
  }).immediate();
}
