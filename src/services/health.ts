import type { Db } from '@/db/index';
import { getHeartbeat } from '@/db/heartbeats';

export const RELAY_PROCESS_NAME = 'relay';
export const HEARTBEAT_INTERVAL_MS = 10_000;
/** Three missed heartbeats. Longer than the entrypoint's 5-second restart delay. */
export const HEARTBEAT_STALE_MS = 30_000;

export type RelayState = 'running' | 'stale' | 'missing';

export interface HealthReport {
  status: 'ok' | 'error';
  version: string;
  relay: {
    status: RelayState | 'unknown';
    lastSeenAt: string | null;
  };
}

export interface HealthResult {
  httpStatus: 200 | 503;
  body: HealthReport;
}

/** Builds the health report. Returns 503 when the database fails or the relay has stopped reporting. */
export function getHealth(db: Db, version: string, now: number = Date.now()): HealthResult {
  try {
    db.prepare('SELECT 1 AS ok').get();
    const heartbeat = getHeartbeat(db, RELAY_PROCESS_NAME);
    const relayStatus: RelayState = !heartbeat
      ? 'missing'
      : now - heartbeat.lastSeenAt > HEARTBEAT_STALE_MS
        ? 'stale'
        : 'running';
    const ok = relayStatus === 'running';
    return {
      httpStatus: ok ? 200 : 503,
      body: {
        status: ok ? 'ok' : 'error',
        version,
        relay: {
          status: relayStatus,
          lastSeenAt: heartbeat ? new Date(heartbeat.lastSeenAt).toISOString() : null,
        },
      },
    };
  } catch {
    return {
      httpStatus: 503,
      body: { status: 'error', version, relay: { status: 'unknown', lastSeenAt: null } },
    };
  }
}
