import type { Db } from '@/db/index';
import { recordPairedConnection } from '@/db/pairedInstances';

/** Each instance's last connection is written at most this often, so busy relaying does not write on every connection. */
export const CONNECTION_RECORD_INTERVAL_MS = 60_000;

/** Records when each paired instance last connected, at most once a minute per certificate. */
export class ConnectionRecorder {
  private readonly lastWritten = new Map<string, number>();

  constructor(
    private readonly db: Db,
    private readonly intervalMs = CONNECTION_RECORD_INTERVAL_MS
  ) {}

  record(fingerprint: string, now: number): void {
    const last = this.lastWritten.get(fingerprint);
    if (last !== undefined && now - last < this.intervalMs) return;
    if (recordPairedConnection(this.db, fingerprint, now)) this.lastWritten.set(fingerprint, now);
    else this.lastWritten.delete(fingerprint);
  }
}
