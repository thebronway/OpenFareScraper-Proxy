import type net from 'node:net';
import { nextLocalMidnight, reachedLimit, type Usage } from '@/config/dailyLimits';
import { localDay } from '@/db/blockedDomains';
import { getDailyUsage, saveDailyUsage } from '@/db/dailyUsage';
import type { Db } from '@/db/index';
import { getRelayControls, type RelayControls } from '@/db/relayControls';
import type { HostRefusal, OpenDestination } from './tunnel';

/**
 * Applies the host's pause switch and daily limits to each CONNECT, and counts the day's connections and data.
 * Usage is kept in memory and saved by check(), which the relay calls on a timer.
 */
export class UsageGuard {
  private day: string;
  private usage: Usage;
  private unsaved = false;
  /** Open destination sockets, with the bytes already counted for each. */
  private readonly tunnels = new Map<net.Socket, number>();
  /** The last settings read, used if a later read fails. */
  private controls: RelayControls | undefined;
  private lastStop: HostRefusal['reason'] | undefined;

  constructor(
    private readonly db: Db,
    private readonly openAllowed: OpenDestination,
    private readonly now: () => number = Date.now
  ) {
    this.day = localDay(now());
    this.usage = getDailyUsage(db, this.day);
  }

  readonly open: OpenDestination = async (authority) => {
    const refusal = this.refusal();
    if (refusal) return refusal;
    // Counted before connecting, so requests that arrive together cannot pass the limit
    const { usage } = this;
    usage.connections += 1;
    this.unsaved = true;
    let opened = false;
    try {
      const outcome = await this.openAllowed(authority);
      if (!outcome.ok) return outcome;
      // The host may have paused the relay, or the data limit been reached, while this was connecting
      const stopped = this.stopRefusal();
      if (stopped) {
        outcome.socket.destroy();
        return stopped;
      }
      opened = true;
      this.track(outcome.socket);
      return outcome;
    } finally {
      if (!opened) {
        usage.connections -= 1;
        this.unsaved = true;
      }
    }
  };

  /** Closes open tunnels while paused or over the data limit, then saves usage. Called on a timer. */
  check(): void {
    const stop = this.stopRefusal();
    if (stop) {
      const closed = this.tunnels.size;
      for (const socket of [...this.tunnels.keys()]) socket.destroy();
      if (stop.reason !== this.lastStop || closed > 0) console.log(`[Relay] Not relaying: ${stop.reason}. Closed ${closed} open connection(s).`);
    } else if (this.lastStop) {
      console.log('[Relay] Relaying again.');
    }
    this.lastStop = stop?.reason;
    this.save();
  }

  /** Counts traffic so far and writes the day's usage. Keeps it for the next call if writing fails. */
  save(): void {
    this.measure();
    if (!this.unsaved) return;
    saveDailyUsage(this.db, this.day, this.usage);
    this.unsaved = false;
  }

  /** Why a new connection is refused now, or undefined. */
  private refusal(): HostRefusal | undefined {
    const stopped = this.stopRefusal();
    if (stopped) return stopped;
    const { connections } = this.controls!.limits;
    if (reachedLimit(this.usage, this.controls!.limits) !== 'connections') return undefined;
    return this.limitRefusal('connection limit reached', `${connections} connections`);
  }

  /** Why no traffic may pass now, including on open tunnels, or undefined. */
  private stopRefusal(): HostRefusal | undefined {
    this.readControls();
    this.measure();
    if (!this.controls) {
      return { ok: false, reason: 'settings unavailable', message: 'The relay could not read its settings.' };
    }
    if (this.controls.paused) return { ok: false, reason: 'paused', message: 'The host has paused this relay.' };
    const { limits } = this.controls;
    if (reachedLimit(this.usage, limits) !== 'data') return undefined;
    return this.limitRefusal('data limit reached', `${limits.dataMb} MB`);
  }

  private limitRefusal(reason: HostRefusal['reason'], limit: string): HostRefusal {
    const now = this.now();
    return {
      ok: false,
      reason,
      message: `The relay has reached the host's daily limit of ${limit}. It resets at midnight, relay time.`,
      retryAfterSeconds: Math.max(1, Math.ceil((nextLocalMidnight(now) - now) / 1000)),
    };
  }

  private readControls(): void {
    try {
      this.controls = getRelayControls(this.db);
    } catch (error) {
      console.error('[Relay] Could not read the pause switch and daily limits:', error);
    }
  }

  private track(socket: net.Socket): void {
    this.tunnels.set(socket, 0);
    socket.once('close', () => {
      this.measure();
      this.tunnels.delete(socket);
    });
  }

  /** Starts a new day after midnight, then adds each tunnel's traffic since the last call. */
  private measure(): void {
    const today = localDay(this.now());
    if (today !== this.day) this.startDay(today);
    for (const [socket, counted] of this.tunnels) {
      const total = socket.bytesRead + socket.bytesWritten;
      if (total === counted) continue;
      // The same bytes also pass between the relay and OpenFareScraper
      this.usage.bytes += (total - counted) * 2;
      this.tunnels.set(socket, total);
      this.unsaved = true;
    }
  }

  private startDay(today: string): void {
    try {
      if (this.unsaved) saveDailyUsage(this.db, this.day, this.usage);
      this.usage = getDailyUsage(this.db, today);
    } catch (error) {
      console.error('[Relay] Could not save or load daily usage:', error);
      this.usage = { connections: 0, bytes: 0 };
    }
    this.day = today;
    this.unsaved = false;
  }
}
