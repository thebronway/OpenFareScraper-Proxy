import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ACTIVITY_RANGES, activityRange } from '@/config/activityRanges';
import { addActivity, type ActivityCounts } from '@/db/activity';
import { addBlockedDomains } from '@/db/blockedDomains';
import { saveDailyUsage } from '@/db/dailyUsage';
import { openDatabase, type Db } from '@/db/index';
import { insertPairedInstance } from '@/db/pairedInstances';
import { getActivityReport, MAX_LISTED_HOSTS, refusalLabel } from '@/services/activity/activityReport';

const [TODAY, WEEK, MONTH] = ACTIVITY_RANGES;
const NOW = new Date(2026, 11, 30, 12).getTime();
let db: Db;

const counts = (values: Partial<ActivityCounts>): ActivityCounts => ({ instances: new Map(), hosts: new Map(), refusals: new Map(), ...values });

beforeEach(() => {
  db = openDatabase(':memory:');
});
afterEach(() => {
  db.close();
});

describe('getActivityReport', () => {
  it('is empty with no history', () => {
    expect(getActivityReport(db, MONTH, NOW)).toEqual({
      totals: { connections: 0, bytes: 0 },
      instances: [],
      reached: { rows: [], total: 0 },
      refusals: [],
      blocked: { rows: [], total: 0 },
    });
  });

  it('adds up only the days in the range', () => {
    const { id } = insertPairedInstance(db, { name: 'New name', certPem: 'c', fingerprint: 'A', pairedAt: 1, expiresAt: 2 });
    const day = (name: string, bytes: number) =>
      counts({
        instances: new Map([[id, { name, connections: 1, bytes }], [99, { name: 'Gone', connections: 1, bytes: 1 }]]),
        hosts: new Map([['www.google.com', { connections: 1, bytes }]]),
        refusals: new Map([['paused', 1]]),
      });
    // The first day of the 7-day range, the day before it, and today
    addActivity(db, new Map([['2026-12-30', day('New name', 100)], ['2026-12-24', day('Old name', 20)], ['2026-12-23', day('Old name', 3)]]));
    for (const [date, bytes] of [['2026-12-30', 100], ['2026-12-24', 20], ['2026-12-23', 3]] as const) saveDailyUsage(db, date, { connections: 2, bytes });
    addBlockedDomains(db, new Map([['ads.example', 4]]), NOW);

    expect(getActivityReport(db, TODAY, NOW).totals).toEqual({ connections: 2, bytes: 100 });
    expect(getActivityReport(db, MONTH, NOW).totals).toEqual({ connections: 6, bytes: 123 });
    expect(getActivityReport(db, WEEK, NOW)).toEqual({
      totals: { connections: 4, bytes: 120 },
      instances: [
        { id, name: 'New name', connections: 2, bytes: 120, paired: true },
        { id: 99, name: 'Gone', connections: 2, bytes: 2, paired: false },
      ],
      reached: { rows: [{ host: 'www.google.com', connections: 2, bytes: 120 }], total: 1 },
      refusals: [{ reason: 'paused', count: 2 }],
      blocked: { rows: [{ host: 'ads.example', count: 4 }], total: 1 },
    });
  });

  it('lists the hostnames with the most data and counts the rest', () => {
    const hosts = new Map(Array.from({ length: MAX_LISTED_HOSTS + 3 }, (_, i) => [`h${i}.example`, { connections: 1, bytes: i }]));
    addActivity(db, new Map([['2026-12-30', counts({ hosts })]]));
    const { reached } = getActivityReport(db, TODAY, NOW);
    expect(reached.rows).toHaveLength(MAX_LISTED_HOSTS);
    expect(reached.rows[0].host).toBe(`h${MAX_LISTED_HOSTS + 2}.example`);
    expect(reached.total).toBe(MAX_LISTED_HOSTS + 3);
  });
});

describe('labels and ranges', () => {
  it('names known reasons and shows the kind of address for the rest', () => {
    expect(refusalLabel('paused')).toBe('Relay paused');
    expect(refusalLabel('private network')).toBe('Address not allowed (private network)');
  });

  it('uses Today for a range it does not know', () => {
    expect(activityRange('7d').days).toBe(7);
    for (const value of [undefined, 'x', ['7d']]) expect(activityRange(value).id).toBe('today');
  });
});
