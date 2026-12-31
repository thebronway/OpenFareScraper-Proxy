import type net from 'node:net';
import { addActivity, deleteOldActivity, MAX_REACHED_HOSTS_PER_DAY, type ActivityCounts } from '@/db/activity';
import { localDay } from '@/db/blockedDomains';
import type { Db } from '@/db/index';
import { getPairedInstanceByFingerprint } from '@/db/pairedInstances';
import type { TunnelActivity } from './tunnel';

interface TrackedTunnel {
  instance: { id: number; name: string } | undefined;
  host: string;
  /** Bytes already counted. */
  counted: number;
}

/**
 * Counts each day's connections and data per paired instance and per hostname, and refusals by reason, for the
 * host. Counts are kept in memory until flush(), which the relay calls on a timer. Never throws into a tunnel.
 */
export class ActivityRecorder implements TunnelActivity {
  private readonly tunnels = new Map<net.Socket, TrackedTunnel>();
  /** Counts not yet written, by day. */
  private pending = new Map<string, ActivityCounts>();
  private lastCleanup: string | undefined;

  constructor(
    private readonly db: Db,
    private readonly now: () => number = Date.now
  ) {}

  opened(fingerprint: string, host: string, socket: net.Socket): void {
    const tunnel: TrackedTunnel = { instance: this.findInstance(fingerprint), host, counted: 0 };
    this.add(tunnel, 1, 0);
    this.tunnels.set(socket, tunnel);
    socket.once('close', () => {
      this.measure(socket, tunnel);
      this.tunnels.delete(socket);
    });
  }

  refused(reason: string): void {
    const { refusals } = this.today();
    refusals.set(reason, (refusals.get(reason) ?? 0) + 1);
  }

  /** Writes the counts since the last call, keeping them for the next one if that fails. Deletes old days once a day. */
  flush(): void {
    for (const [socket, tunnel] of this.tunnels) this.measure(socket, tunnel);
    if (this.pending.size > 0) {
      addActivity(this.db, this.pending);
      this.pending = new Map();
    }
    const now = this.now();
    const day = localDay(now);
    if (day === this.lastCleanup) return;
    deleteOldActivity(this.db, now);
    this.lastCleanup = day;
  }

  private findInstance(fingerprint: string): TrackedTunnel['instance'] {
    try {
      const instance = getPairedInstanceByFingerprint(this.db, fingerprint);
      return instance && { id: instance.id, name: instance.name };
    } catch (error) {
      console.error('[Relay] Could not find the instance to record activity for:', error);
      return undefined;
    }
  }

  private measure(socket: net.Socket, tunnel: TrackedTunnel): void {
    const total = socket.bytesRead + socket.bytesWritten;
    if (total === tunnel.counted) return;
    // The same bytes also pass between the relay and OpenFareScraper, as in the daily totals
    this.add(tunnel, 0, (total - tunnel.counted) * 2);
    tunnel.counted = total;
  }

  private add({ instance, host }: TrackedTunnel, connections: number, bytes: number): void {
    const { instances, hosts } = this.today();
    if (instance) {
      const usage = instances.get(instance.id) ?? { name: instance.name, connections: 0, bytes: 0 };
      instances.set(instance.id, { name: instance.name, connections: usage.connections + connections, bytes: usage.bytes + bytes });
    }
    const usage = hosts.get(host);
    if (!usage && hosts.size >= MAX_REACHED_HOSTS_PER_DAY) return;
    hosts.set(host, { connections: (usage?.connections ?? 0) + connections, bytes: (usage?.bytes ?? 0) + bytes });
  }

  private today(): ActivityCounts {
    const day = localDay(this.now());
    let counts = this.pending.get(day);
    if (!counts) {
      counts = { instances: new Map(), hosts: new Map(), refusals: new Map() };
      this.pending.set(day, counts);
    }
    return counts;
  }
}
