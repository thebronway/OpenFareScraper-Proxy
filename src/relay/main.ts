import { DEFAULT_RELAY_PORT, parsePort } from '@/config/env';
import { getDb } from '@/db/index';
import { recordHeartbeat } from '@/db/heartbeats';
import { HEARTBEAT_INTERVAL_MS, RELAY_PROCESS_NAME } from '@/services/health';
import { PUBLIC_IP_REFRESH_INTERVAL_MS, refreshPublicIp } from '@/services/status/publicIpRefresh';
import { APP_VERSION } from '@/version';
import { createRelayServer } from './server';

const port = parsePort(process.env.RELAY_PORT, DEFAULT_RELAY_PORT, 'RELAY_PORT');
const host = process.env.RELAY_HOST?.trim() || '0.0.0.0';
const startedAt = Date.now();
const db = getDb();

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

function refreshIp(): void {
  refreshPublicIp(db, { now: Date.now() })
    .then((outcome) => {
      if (outcome === 'failed') console.warn('[Relay] Public IP lookup failed. See the admin page.');
    })
    .catch((error) => console.error('[Relay] Public IP refresh error:', error));
}

const server = createRelayServer();
let heartbeatTimer: NodeJS.Timeout | undefined;
let publicIpTimer: NodeJS.Timeout | undefined;

server.listen(port, host, () => {
  console.log(`[Relay] OpenFareScraper-Proxy v${APP_VERSION} relay listening on ${host}:${port}`);
  beat();
  heartbeatTimer = setInterval(beat, HEARTBEAT_INTERVAL_MS);
  refreshIp();
  publicIpTimer = setInterval(refreshIp, PUBLIC_IP_REFRESH_INTERVAL_MS);
});

server.on('error', (error) => {
  console.error('[Relay] Server error:', error);
  process.exit(1);
});

function shutdown(signal: string): void {
  console.log(`[Relay] ${signal} received. Shutting down...`);
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
  }
  if (publicIpTimer) {
    clearInterval(publicIpTimer);
  }
  server.close(() => {
    db.close();
    process.exit(0);
  });
  server.closeAllConnections();
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
