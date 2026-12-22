import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { recordHeartbeat } from '@/db/heartbeats';
import { handleStatusAction } from '@/services/status/statusActions';
import { getStatusReport } from '@/services/status/statusReport';
import { PUBLIC_IP_MIN_INTERVAL_MS } from '@/services/status/publicIpRefresh';
import { getLookupSettings } from '@/services/status/publicIpSettings';

let db: Db;
const NOW = 1_800_000_000_000;

beforeEach(() => {
  db = openDatabase(':memory:');
});
afterEach(() => db.close());

describe('getStatusReport', () => {
  it('reports a missing relay and no lookup yet', () => {
    const report = getStatusReport(db, '0.1.2', NOW);
    expect(report.version).toBe('0.1.2');
    expect(report.relay).toEqual({ status: 'missing', startedAt: null, uptimeSeconds: null, lastSeenAt: null, openConnections: null });
    expect(report.publicIp).toBeNull();
    expect(report.lookup.enabled).toBe(true);
  });

  it('reports uptime while the relay is running, and none once stale', () => {
    recordHeartbeat(db, { name: 'relay', pid: 1, version: '0.1.2', startedAt: NOW - 90_500, lastSeenAt: NOW - 5_000 });
    expect(getStatusReport(db, '0.1.2', NOW).relay).toMatchObject({ status: 'running', uptimeSeconds: 90 });
    expect(getStatusReport(db, '0.1.2', NOW + 60_000).relay).toMatchObject({ status: 'stale', uptimeSeconds: null });
  });
});

describe('handleStatusAction', () => {
  const lookup = vi.fn();
  beforeEach(() => lookup.mockReset().mockResolvedValue('203.0.113.7'));

  it('refreshes the public IP', async () => {
    const result = await handleStatusAction(db, { action: 'refreshPublicIp' }, { version: '0.1.2', now: NOW, settings: getLookupSettings({}), lookup });
    expect(result.status).toBe(200);
    expect(result.body.outcome).toBe('updated');
    expect(result.body.report).toMatchObject({ publicIp: { ip: '203.0.113.7', error: null } });
  });

  it('respects the minimum interval when refreshing', async () => {
    await handleStatusAction(db, { action: 'refreshPublicIp' }, { version: '0.1.2', now: NOW, settings: getLookupSettings({}), lookup });
    const again = await handleStatusAction(
      db,
      { action: 'refreshPublicIp' },
      { version: '0.1.2', now: NOW + PUBLIC_IP_MIN_INTERVAL_MS - 1, settings: getLookupSettings({}), lookup }
    );
    expect(again.body.outcome).toBe('too_soon');
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it('reports the lookup as off', async () => {
    const settings = getLookupSettings({ PUBLIC_IP_LOOKUP: 'off' });
    const result = await handleStatusAction(db, { action: 'refreshPublicIp' }, { version: '0.1.2', now: NOW, settings, lookup });
    expect(result.body.outcome).toBe('disabled');
    expect(result.body.report).toMatchObject({ lookup: { enabled: false }, publicIp: null });
    expect(lookup).not.toHaveBeenCalled();
  });

  it.each([
    [{ action: 'nope' }],
    [{ action: 'updateLookupSettings', enabled: false, url: null }],
    [{ action: 'refreshPublicIp', extra: 1 }],
    [null],
  ])('refuses %j', async (body) => {
    const result = await handleStatusAction(db, body, { version: '0.1.2', now: NOW, settings: getLookupSettings({}), lookup });
    expect(result.status).toBe(400);
    expect(typeof result.body.error).toBe('string');
    expect(lookup).not.toHaveBeenCalled();
  });
});
