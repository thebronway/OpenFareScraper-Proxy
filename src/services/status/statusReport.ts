import { nextLocalMidnight, reachedLimit, type DailyLimits, type ReachedLimit, type Usage } from '@/config/dailyLimits';
import { localDay } from '@/db/blockedDomains';
import { getDailyUsage } from '@/db/dailyUsage';
import type { Db } from '@/db/index';
import { getHeartbeat } from '@/db/heartbeats';
import { getPublicIpStatus } from '@/db/publicIpStatus';
import { getRelayControls } from '@/db/relayControls';
import { getRelayConnections } from '@/db/relayConnections';
import { getRelayCertificate } from '@/db/relayCertificate';
import { HEARTBEAT_STALE_MS, RELAY_PROCESS_NAME, type RelayState } from '@/services/health';
import { configuredRelayPort, getPairingStatus, type PairingStatus } from '@/services/pairing/pairingStatus';
import { getLookupSettings, type PublicIpLookupSettings } from './publicIpSettings';

export interface StatusReport {
  version: string;
  relay: {
    status: RelayState;
    startedAt: string | null;
    /** Whole seconds since the relay started, while it is running. */
    uptimeSeconds: number | null;
    lastSeenAt: string | null;
    /** Tunnels open now across every instance, or null when the relay is not running. */
    openConnections: number | null;
  };
  /** The host's pause switch and daily limits, and what has been used today across every instance. */
  usage: {
    paused: boolean;
    limits: DailyLimits;
    today: Usage;
    limitReached: ReachedLimit | null;
    resetsAt: string;
  };
  publicIp: {
    ip: string | null;
    serviceUrl: string | null;
    checkedAt: string | null;
    lastAttemptAt: string;
    error: string | null;
  } | null;
  lookup: PublicIpLookupSettings;
  /** The relay port's TLS certificate, or null until the relay has created one. Never includes the private key. */
  certificate: {
    fingerprint: string;
    createdAt: string;
    expiresAt: string;
  } | null;
  /** Paired instances, the latest pairing code without its secret, and the relay address. */
  pairing: PairingStatus;
}

const iso = (ms: number | null): string | null => (ms === null ? null : new Date(ms).toISOString());

/** Builds the admin page's status: version, relay state and uptime, public IP, lookup settings, certificate and pairing. */
export function getStatusReport(db: Db, version: string, now: number, settings: PublicIpLookupSettings = getLookupSettings()): StatusReport {
  const heartbeat = getHeartbeat(db, RELAY_PROCESS_NAME);
  const status: RelayState = !heartbeat
    ? 'missing'
    : now - heartbeat.lastSeenAt > HEARTBEAT_STALE_MS
      ? 'stale'
      : 'running';
  const ip = getPublicIpStatus(db);
  const certificate = getRelayCertificate(db);
  // Counts left by a relay that has stopped are not current, so they are shown only while it is running
  const openTunnels = status === 'running' ? getRelayConnections(db) : null;
  const { paused, limits } = getRelayControls(db);
  const today = getDailyUsage(db, localDay(now));
  return {
    version,
    relay: {
      status,
      startedAt: iso(heartbeat?.startedAt ?? null),
      uptimeSeconds:
        heartbeat && status === 'running'
          ? Math.max(0, Math.floor((now - heartbeat.startedAt) / 1000))
          : null,
      lastSeenAt: iso(heartbeat?.lastSeenAt ?? null),
      openConnections: openTunnels ? [...openTunnels.values()].reduce((sum, open) => sum + open, 0) : null,
    },
    usage: { paused, limits, today, limitReached: reachedLimit(today, limits), resetsAt: new Date(nextLocalMidnight(now)).toISOString() },
    publicIp: ip
      ? {
          ip: ip.ip,
          serviceUrl: ip.serviceUrl,
          checkedAt: iso(ip.checkedAt),
          lastAttemptAt: new Date(ip.lastAttemptAt).toISOString(),
          error: ip.error,
        }
      : null,
    lookup: settings,
    certificate: certificate
      ? {
          fingerprint: certificate.fingerprint,
          createdAt: new Date(certificate.createdAt).toISOString(),
          expiresAt: new Date(certificate.expiresAt).toISOString(),
        }
      : null,
    pairing: getPairingStatus(db, now, configuredRelayPort(), openTunnels),
  };
}
