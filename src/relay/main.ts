import type https from 'node:https';
import { DEFAULT_RELAY_PORT, parsePort } from '@/config/env';
import { getDb } from '@/db/index';
import { recordHeartbeat } from '@/db/heartbeats';
import { HEARTBEAT_INTERVAL_MS, RELAY_PROCESS_NAME } from '@/services/health';
import { PUBLIC_IP_REFRESH_INTERVAL_MS, refreshPublicIp } from '@/services/status/publicIpRefresh';
import { ensureRelayCertificate } from '@/services/tls/relayCertificate';
import { checkForUpdates, UPDATE_CHECK_POLL_MS } from '@/services/updates/updateCheck';
import { APP_VERSION } from '@/version';
import { ActivityRecorder } from './activityRecorder';
import {
  currentSecureContextState,
  reloadSecureContextIfChanged,
  TRUST_RELOAD_INTERVAL_MS,
  type SecureContextState,
} from './certificateReload';
import { createConnectionCountsPublisher } from './connectionCounts';
import { createRelayAccess } from './relayAccess';
import { closeConnectionsNotPaired, createRelayServer, openTunnelCounts } from './server';
import { SiteRules } from './siteRules';
import { UsageGuard } from './usageGuard';

const port = parsePort(process.env.RELAY_PORT, DEFAULT_RELAY_PORT, 'RELAY_PORT');
const host = process.env.RELAY_HOST?.trim() || '0.0.0.0';
const startedAt = Date.now();
const db = getDb();
const siteRules = new SiteRules(db);
const usageGuard = new UsageGuard(db, siteRules.open);
const activity = new ActivityRecorder(db);

function beat(): void {
  try {
    recordHeartbeat(db, {
      name: RELAY_PROCESS_NAME,
      pid: process.pid,
      version: APP_VERSION,
      startedAt,
      lastSeenAt: Date.now(),
    });
  } catch (error) {
    console.error('[Relay] Failed to record heartbeat:', error);
  }
}

function flushBlockedDomains(): void {
  try {
    siteRules.flush();
  } catch (error) {
    console.error('[Relay] Failed to record blocked domains:', error);
  }
}

function flushActivity(): void {
  try {
    activity.flush();
  } catch (error) {
    console.error('[Relay] Failed to record activity:', error);
  }
}

function refreshIp(): void {
  refreshPublicIp(db, { now: Date.now() })
    .then((outcome) => {
      if (outcome === 'failed') console.warn('[Relay] Public IP lookup failed. See the admin page.');
    })
    .catch((error) => console.error('[Relay] Public IP refresh error:', error));
}

function checkUpdates(): void {
  checkForUpdates(db, { now: Date.now() })
    .then((outcome) => {
      if (outcome === 'failed') console.warn('[Relay] Update check failed. It is tried again in an hour.');
    })
    .catch((error) => console.error('[Relay] Update check error:', error));
}

let server: https.Server | undefined;
let heartbeatTimer: NodeJS.Timeout | undefined;
let trustTimer: NodeJS.Timeout | undefined;
let publicIpTimer: NodeJS.Timeout | undefined;
let updateTimer: NodeJS.Timeout | undefined;

async function start(): Promise<void> {
  const { certificate, created } = await ensureRelayCertificate(db, Date.now());
  console.log(
    `[Relay] ${created ? 'Created a TLS certificate' : 'Loaded the TLS certificate'} (SHA-256 ${certificate.fingerprint})`
  );
  let secureContext: SecureContextState = currentSecureContextState(db, certificate.fingerprint);
  const reload = (): void => {
    try {
      secureContext = reloadSecureContextIfChanged(db, relay, secureContext);
    } catch (error) {
      console.error('[Relay] Failed to load the TLS certificate or paired instances:', error);
    }
  };
  const access = createRelayAccess(db, { onPaired: reload });
  const relay = createRelayServer(certificate, access, { openDestination: usageGuard.open, activity });
  server = relay;
  const publishCounts = createConnectionCountsPublisher(db, () => openTunnelCounts(relay));
  const publish = (): void => {
    try {
      publishCounts();
    } catch (error) {
      console.error('[Relay] Failed to record open connections:', error);
    }
  };

  const applySiteRules = (): void => {
    if (siteRules.mustCloseTunnels()) {
      const closed = closeConnectionsNotPaired(relay, () => false);
      console.log(`[Relay] Allowed sites set to Google and KAYAK only. Closed ${closed} open connection(s).`);
    }
    flushBlockedDomains();
  };

  const applyUsage = (): void => {
    try {
      usageGuard.check();
    } catch (error) {
      console.error('[Relay] Failed to apply the pause switch and daily limits, or save usage:', error);
    }
  };

  relay.on('error', (error) => {
    console.error('[Relay] Server error:', error);
    process.exit(1);
  });

  relay.listen(port, host, () => {
    console.log(`[Relay] OpenFareScraper-Proxy v${APP_VERSION} relay listening on ${host}:${port} (TLS)`);
    beat();
    publish();
    heartbeatTimer = setInterval(beat, HEARTBEAT_INTERVAL_MS);
    // Picks up a certificate replaced, an instance revoked or re-paired, or the relay paused, from the admin page, and records usage
    trustTimer = setInterval(() => {
      reload();
      applySiteRules();
      applyUsage();
      flushActivity();
      publish();
    }, TRUST_RELOAD_INTERVAL_MS);
    refreshIp();
    publicIpTimer = setInterval(refreshIp, PUBLIC_IP_REFRESH_INTERVAL_MS);
    checkUpdates();
    updateTimer = setInterval(checkUpdates, UPDATE_CHECK_POLL_MS);
  });
}

start().catch((error) => {
  console.error('[Relay] Failed to start:', error);
  process.exit(1);
});

function shutdown(signal: string): void {
  console.log(`[Relay] ${signal} received. Shutting down...`);
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
  }
  if (trustTimer) {
    clearInterval(trustTimer);
  }
  if (publicIpTimer) {
    clearInterval(publicIpTimer);
  }
  if (updateTimer) {
    clearInterval(updateTimer);
  }
  flushBlockedDomains();
  flushActivity();
  try {
    usageGuard.save();
  } catch (error) {
    console.error('[Relay] Failed to save daily usage:', error);
  }
  if (!server) {
    db.close();
    process.exit(0);
  }
  server.close(() => {
    db.close();
    process.exit(0);
  });
  // Tunnels are no longer HTTP connections, so closeAllConnections() does not reach them
  closeConnectionsNotPaired(server, () => false);
  server.closeAllConnections();
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
