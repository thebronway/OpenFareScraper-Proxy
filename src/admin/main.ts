import {
  DEFAULT_ADMIN_INTERNAL_PORT,
  DEFAULT_ADMIN_PORT,
  parsePort,
  parseTrustProxy,
} from '@/config/env';
import { APP_VERSION } from '@/version';
import { createAdminGate } from './gate';

const port = parsePort(process.env.ADMIN_PORT, DEFAULT_ADMIN_PORT, 'ADMIN_PORT');
const upstreamPort = parsePort(
  process.env.ADMIN_INTERNAL_PORT,
  DEFAULT_ADMIN_INTERNAL_PORT,
  'ADMIN_INTERNAL_PORT'
);
const host = process.env.ADMIN_HOST?.trim() || '0.0.0.0';
const trustProxy = parseTrustProxy(process.env.TRUST_PROXY);

const server = createAdminGate({ upstreamHost: '127.0.0.1', upstreamPort, trustProxy });

server.listen(port, host, () => {
  console.log(
    `[AdminGate] OpenFareScraper-Proxy v${APP_VERSION} admin gate listening on ${host}:${port}` +
      ` (local network only${trustProxy ? ', trusting a local reverse proxy' : ''})`
  );
});

server.on('error', (error) => {
  console.error('[AdminGate] Server error:', error);
  process.exit(1);
});

function shutdown(signal: string): void {
  console.log(`[AdminGate] ${signal} received. Shutting down...`);
  server.close(() => process.exit(0));
  server.closeAllConnections();
  setTimeout(() => process.exit(0), 5_000).unref();
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
