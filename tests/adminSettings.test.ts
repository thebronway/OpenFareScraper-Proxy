import { afterEach, describe, expect, it } from 'vitest';
import { getSiteAccess, getTimeFormat, setSiteAccess, setTimeFormat } from '@/db/adminSettings';
import { openDatabase, type Db } from '@/db/index';
import { getAdminSettings, handleSettingsAction } from '@/services/settings/settingsActions';

const DEFAULT_CONTROLS = { paused: false, dailyLimits: { connections: null, dataMb: null }, updateChecks: true };
let db: Db | undefined;

afterEach(() => {
  db?.close();
  db = undefined;
});

describe('admin settings table', () => {
  it('defaults to 12-hour', () => {
    db = openDatabase(':memory:');
    expect(getTimeFormat(db)).toBe('12h');
  });

  it('saves the time format', () => {
    db = openDatabase(':memory:');
    setTimeFormat(db, '24h', 5);
    expect(getTimeFormat(db)).toBe('24h');
    setTimeFormat(db, '12h', 6);
    expect(getTimeFormat(db)).toBe('12h');
  });

  it('refuses an unknown value at the database', () => {
    db = openDatabase(':memory:');
    expect(() => db!.prepare("UPDATE admin_settings SET time_format = 'bad' WHERE id = 1").run()).toThrow();
  });

  it('falls back to the default when the row is missing', () => {
    db = openDatabase(':memory:');
    db.prepare('DELETE FROM admin_settings').run();
    expect(getTimeFormat(db)).toBe('12h');
    setTimeFormat(db, '24h', 1);
    expect(getTimeFormat(db)).toBe('24h');
  });
});

describe('allowed sites setting', () => {
  it('defaults to flight sites only, also when the row is missing', () => {
    db = openDatabase(':memory:');
    expect(getSiteAccess(db)).toBe('flight_sites');
    db.prepare('DELETE FROM admin_settings').run();
    expect(getSiteAccess(db)).toBe('flight_sites');
  });

  it('saves without changing the time format', () => {
    db = openDatabase(':memory:');
    setTimeFormat(db, '24h', 1);
    setSiteAccess(db, 'any_public', 2);
    expect(getAdminSettings(db)).toEqual({ timeFormat: '24h', siteAccess: 'any_public', ...DEFAULT_CONTROLS });
  });

  it('refuses an unknown value at the database', () => {
    db = openDatabase(':memory:');
    expect(() => db!.prepare("UPDATE admin_settings SET site_access = 'bad' WHERE id = 1").run()).toThrow();
  });
});

describe('pause and daily limits', () => {
  it('saves each without changing the others, and clears limits with null', () => {
    db = openDatabase(':memory:');
    handleSettingsAction(db, { action: 'setPaused', paused: true }, 1);
    handleSettingsAction(db, { action: 'setDailyLimits', connections: 500, dataMb: null }, 2);
    setTimeFormat(db, '24h', 3);
    expect(getAdminSettings(db)).toEqual({ timeFormat: '24h', siteAccess: 'flight_sites', paused: true, dailyLimits: { connections: 500, dataMb: null }, updateChecks: true });
    handleSettingsAction(db, { action: 'setDailyLimits', connections: null, dataMb: 250 }, 4);
    handleSettingsAction(db, { action: 'setPaused', paused: false }, 5);
    expect(getAdminSettings(db)).toMatchObject({ paused: false, dailyLimits: { connections: null, dataMb: 250 } });
  });

  it('has no pause or limits when the row is missing, and saves them again', () => {
    db = openDatabase(':memory:');
    db.prepare('DELETE FROM admin_settings').run();
    expect(getAdminSettings(db)).toMatchObject(DEFAULT_CONTROLS);
    expect(handleSettingsAction(db, { action: 'setPaused', paused: true }, 1).status).toBe(200);
    expect(getAdminSettings(db).paused).toBe(true);
  });

  it.each([
    ['zero', { connections: 0, dataMb: null }],
    ['a negative limit', { connections: null, dataMb: -1 }],
    ['a fraction', { connections: 1.5, dataMb: null }],
    ['text', { connections: '5', dataMb: null }],
    ['a limit that is too large', { connections: 1_000_001, dataMb: null }],
    ['a missing limit', { connections: 5 }],
  ])('refuses %s', (_name, limits) => {
    db = openDatabase(':memory:');
    const result = handleSettingsAction(db, { action: 'setDailyLimits', ...limits }, 1);
    expect(result.status).toBe(400);
    expect(result.body.error).toEqual(expect.any(String));
    expect(getAdminSettings(db)).toMatchObject(DEFAULT_CONTROLS);
  });

  it('refuses a pause value that is not true or false', () => {
    db = openDatabase(':memory:');
    expect(handleSettingsAction(db, { action: 'setPaused', paused: 1 }, 1).status).toBe(400);
  });
});

describe('update checks setting', () => {
  it('is on by default, also when the row is missing, and saves', () => {
    db = openDatabase(':memory:');
    expect(getAdminSettings(db).updateChecks).toBe(true);
    db.prepare('DELETE FROM admin_settings').run();
    expect(getAdminSettings(db).updateChecks).toBe(true);
    expect(handleSettingsAction(db, { action: 'setUpdateChecks', enabled: false }, 1).status).toBe(200);
    expect(getAdminSettings(db)).toMatchObject({ ...DEFAULT_CONTROLS, updateChecks: false });
    expect(handleSettingsAction(db, { action: 'setUpdateChecks', enabled: 'no' }, 2).status).toBe(400);
  });
});

describe('handleSettingsAction', () => {
  it('sets the allowed sites', () => {
    db = openDatabase(':memory:');
    const result = handleSettingsAction(db, { action: 'setSiteAccess', siteAccess: 'any_public' }, 1);
    expect(result).toEqual({ status: 200, body: { settings: { timeFormat: '12h', siteAccess: 'any_public', ...DEFAULT_CONTROLS } } });
    expect(handleSettingsAction(db, { action: 'setSiteAccess', siteAccess: 'all' }, 2).status).toBe(400);
    expect(getSiteAccess(db)).toBe('any_public');
  });

  it('sets the time format and returns the settings', () => {
    db = openDatabase(':memory:');
    const result = handleSettingsAction(db, { action: 'setTimeFormat', timeFormat: '24h' }, 1);
    expect(result).toEqual({ status: 200, body: { settings: { timeFormat: '24h', siteAccess: 'flight_sites', ...DEFAULT_CONTROLS } } });
    expect(getAdminSettings(db)).toEqual({ timeFormat: '24h', siteAccess: 'flight_sites', ...DEFAULT_CONTROLS });
  });

  it.each([
    ['an unknown action', { action: 'other' }],
    ['an unknown format', { action: 'setTimeFormat', timeFormat: '36h' }],
    ['a missing format', { action: 'setTimeFormat' }],
    ['extra fields', { action: 'setTimeFormat', timeFormat: '24h', extra: true }],
    ['a non-object', 'setTimeFormat'],
  ])('refuses %s', (_name, body) => {
    db = openDatabase(':memory:');
    const result = handleSettingsAction(db, body, 1);
    expect(result.status).toBe(400);
    expect(result.body.error).toEqual(expect.any(String));
    expect(getTimeFormat(db)).toBe('12h');
  });
});
