import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setUpdateChecks } from '@/db/adminSettings';
import { openDatabase, type Db } from '@/db/index';
import { dismissAnnouncement, getUpdateCheck, MAX_DISMISSED_ANNOUNCEMENTS } from '@/db/updateCheck';
import { handleUpdateAction } from '@/services/updates/updateActions';
import { ANNOUNCEMENTS_URL, checkForUpdates, PACKAGE_URL, UPDATE_CHECK_INTERVAL_MS, UPDATE_CHECK_RETRY_MS } from '@/services/updates/updateCheck';
import { getUpdateStatus } from '@/services/updates/updateStatus';

const NOW = 1_800_000_000_000;
const VERSION = '0.1.13';
const NOTICES = [
  { id: 'news', active: true, title: 'News', message: 'M' },
  { id: 'fix', active: true, security: true, maxVersion: '0.1.13', title: 'Fix', message: 'M' },
];
let db: Db;
let files: Record<string, unknown>;
const readJson = vi.fn(async (url: string) => {
  const file = files[url];
  if (file instanceof Error) throw file;
  return file;
});
const act = (body: unknown, now = NOW) => handleUpdateAction(db, body, { version: VERSION, now, readJson });

beforeEach(() => {
  db = openDatabase(':memory:');
  files = { [PACKAGE_URL]: { version: '0.1.14' }, [ANNOUNCEMENTS_URL]: NOTICES };
  readJson.mockClear();
});
afterEach(() => db.close());

describe('checkForUpdates', () => {
  it('saves the version and announcements, then waits 24 hours', async () => {
    expect(getUpdateStatus(db, VERSION, NOW)).toMatchObject({ latestVersion: null, updateAvailable: false, checkedAt: null, announcements: [] });
    expect(await checkForUpdates(db, { now: NOW, readJson })).toBe('checked');
    expect(getUpdateStatus(db, VERSION, NOW)).toMatchObject({ latestVersion: '0.1.14', updateAvailable: true, showUpdateBanner: true, error: null });
    expect(await checkForUpdates(db, { now: NOW + UPDATE_CHECK_INTERVAL_MS - 1, readJson })).toBe('not_due');
    expect(await checkForUpdates(db, { now: NOW + UPDATE_CHECK_INTERVAL_MS, readJson })).toBe('checked');
  });

  it('keeps the last result when GitHub fails, and tries again after an hour', async () => {
    await checkForUpdates(db, { now: NOW, readJson });
    const later = NOW + UPDATE_CHECK_INTERVAL_MS;
    files = { [PACKAGE_URL]: new Error('offline'), [ANNOUNCEMENTS_URL]: new Error('offline') };
    expect(await checkForUpdates(db, { now: later, readJson })).toBe('failed');
    const status = getUpdateStatus(db, VERSION, later);
    expect(status).toMatchObject({ latestVersion: '0.1.14', error: 'offline', checkedAt: new Date(NOW).toISOString() });
    expect(status.announcements).toHaveLength(2);
    expect(await checkForUpdates(db, { now: later + UPDATE_CHECK_RETRY_MS - 1, readJson })).toBe('not_due');
    expect(await checkForUpdates(db, { now: later + UPDATE_CHECK_RETRY_MS, readJson })).toBe('failed');
  });

  it('saves the version when only the announcements are not valid', async () => {
    files[ANNOUNCEMENTS_URL] = [{ id: 'x' }];
    expect(await checkForUpdates(db, { now: NOW, readJson })).toBe('failed');
    expect(getUpdateStatus(db, VERSION, NOW)).toMatchObject({ latestVersion: '0.1.14', checkedAt: null, error: expect.stringContaining('announcements') });
  });

  it('treats a missing announcements file as none, and a missing or odd version as a failure', async () => {
    files[ANNOUNCEMENTS_URL] = null;
    expect(await checkForUpdates(db, { now: NOW, readJson })).toBe('checked');
    files[PACKAGE_URL] = { version: '<b>' };
    expect(await checkForUpdates(db, { now: NOW, force: true, readJson })).toBe('failed');
    files[PACKAGE_URL] = null;
    expect(await checkForUpdates(db, { now: NOW, force: true, readJson })).toBe('failed');
    expect(getUpdateCheck(db).latestVersion).toBe('0.1.14');
  });

  it('does not contact GitHub when turned off, unless forced', async () => {
    setUpdateChecks(db, false, NOW);
    expect(await checkForUpdates(db, { now: NOW, readJson })).toBe('disabled');
    expect(readJson).not.toHaveBeenCalled();
    expect((await act({ action: 'checkNow' })).body.updates).toMatchObject({ checksEnabled: false, latestVersion: '0.1.14' });
  });

  it('shares one check between callers', async () => {
    await Promise.all([checkForUpdates(db, { now: NOW, readJson }), checkForUpdates(db, { now: NOW, force: true, readJson })]);
    expect(readJson).toHaveBeenCalledTimes(2);
  });
});

describe('handleUpdateAction', () => {
  beforeEach(async () => {
    await checkForUpdates(db, { now: NOW, readJson });
  });

  it('hides the update for 24 hours', async () => {
    expect((await act({ action: 'dismissUpdate', version: '0.1.14', mode: '24h' })).body.updates).toMatchObject({ showUpdateBanner: false, updateAvailable: true });
    expect(getUpdateStatus(db, VERSION, NOW + 24 * 60 * 60 * 1000).showUpdateBanner).toBe(true);
  });

  it('hides the update for good, until a newer version', async () => {
    await act({ action: 'dismissUpdate', version: '0.1.14', mode: 'forever' });
    expect(getUpdateStatus(db, VERSION, NOW * 2).showUpdateBanner).toBe(false);
    files[PACKAGE_URL] = { version: '0.2.0' };
    expect((await act({ action: 'checkNow' })).body.updates).toMatchObject({ showUpdateBanner: true, latestVersion: '0.2.0' });
  });

  it('dismisses an announcement but refuses a security notice', async () => {
    expect((await act({ action: 'dismissAnnouncement', id: 'news' })).status).toBe(200);
    const refused = await act({ action: 'dismissAnnouncement', id: 'fix' });
    expect(refused.status).toBe(400);
    expect(refused.body.error).toContain('security notice');
    expect(getUpdateStatus(db, VERSION, NOW).announcements.map((item) => item.id)).toEqual(['fix']);
  });

  it('ignores an unknown announcement and limits the ids kept', async () => {
    await act({ action: 'dismissAnnouncement', id: 'unknown' });
    expect(getUpdateCheck(db).dismissedAnnouncements).toEqual([]);
    for (let i = 0; i <= MAX_DISMISSED_ANNOUNCEMENTS; i++) dismissAnnouncement(db, `id-${i}`);
    expect(getUpdateCheck(db).dismissedAnnouncements).toHaveLength(MAX_DISMISSED_ANNOUNCEMENTS);
    expect(getUpdateCheck(db).dismissedAnnouncements[0]).toBe('id-1');
  });

  it.each([[{ action: 'nope' }], [{ action: 'checkNow', extra: 1 }], [{ action: 'dismissUpdate', version: 'x', mode: '24h' }], [{ action: 'dismissUpdate', version: '1.0.0', mode: 'week' }], [null]])(
    'refuses %j',
    async (body) => {
      expect((await act(body)).status).toBe(400);
    }
  );
});
