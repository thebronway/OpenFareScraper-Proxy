import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openDatabase, type Db } from '@/db/index';
import { recordHeartbeat } from '@/db/heartbeats';
import { insertPairedInstance } from '@/db/pairedInstances';
import { getRelayConnections, replaceRelayConnections } from '@/db/relayConnections';
import { createConnectionCountsPublisher } from '@/relay/connectionCounts';
import { getStatusReport } from '@/services/status/statusReport';

const NOW = 1_800_000_000_000;
let db: Db;

beforeEach(() => {
  db = openDatabase(':memory:');
});
afterEach(() => {
  vi.restoreAllMocks();
  db.close();
});

describe('relay_connections', () => {
  it('replaces the stored counts and skips fingerprints with none open', () => {
    replaceRelayConnections(db, new Map([['A', 2], ['B', 1]]), NOW);
    expect(getRelayConnections(db)).toEqual(new Map([['A', 2], ['B', 1]]));
    replaceRelayConnections(db, new Map([['B', 3], ['C', 0]]), NOW + 1);
    expect(getRelayConnections(db)).toEqual(new Map([['B', 3]]));
    replaceRelayConnections(db, new Map(), NOW + 2);
    expect(getRelayConnections(db).size).toBe(0);
  });
});

describe('createConnectionCountsPublisher', () => {
  it('clears counts left by an earlier run on the first call', () => {
    replaceRelayConnections(db, new Map([['OLD', 4]]), NOW - 60_000);
    createConnectionCountsPublisher(db, () => new Map(), () => NOW)();
    expect(getRelayConnections(db).size).toBe(0);
  });

  it('writes only when the counts change', () => {
    let counts = new Map([['A', 1]]);
    const publish = createConnectionCountsPublisher(db, () => counts, () => NOW);
    const spy = vi.spyOn(db, 'transaction');
    publish();
    publish();
    expect(spy).toHaveBeenCalledTimes(1);
    counts = new Map([['A', 2]]);
    publish();
    expect(spy).toHaveBeenCalledTimes(2);
    expect(getRelayConnections(db)).toEqual(new Map([['A', 2]]));
  });
});

describe('open connections in the status report', () => {
  function pair(name: string, fingerprint: string) {
    insertPairedInstance(db, { name, certPem: 'PEM', fingerprint, pairedAt: NOW, expiresAt: NOW + 86_400_000 });
  }

  it('reports the total and each instance while the relay is running', () => {
    pair('One', 'AA');
    pair('Two', 'BB');
    recordHeartbeat(db, { name: 'relay', pid: 1, version: '0.1.9', startedAt: NOW - 60_000, lastSeenAt: NOW - 1_000 });
    replaceRelayConnections(db, new Map([['AA', 3], ['GONE', 1]]), NOW);
    const report = getStatusReport(db, '0.1.9', NOW);
    // A revoked instance's tunnels count until the relay closes them
    expect(report.relay.openConnections).toBe(4);
    expect(report.pairing.instances.map((i) => [i.name, i.openConnections])).toEqual([
      ['One', 3],
      ['Two', 0],
    ]);
  });

  it('reports no counts when the relay is stale or has not started', () => {
    pair('One', 'AA');
    replaceRelayConnections(db, new Map([['AA', 3]]), NOW);
    expect(getStatusReport(db, '0.1.9', NOW).relay.openConnections).toBeNull();
    recordHeartbeat(db, { name: 'relay', pid: 1, version: '0.1.9', startedAt: NOW - 600_000, lastSeenAt: NOW - 300_000 });
    const report = getStatusReport(db, '0.1.9', NOW);
    expect(report.relay.openConnections).toBeNull();
    expect(report.pairing.instances[0].openConnections).toBeNull();
  });
});
