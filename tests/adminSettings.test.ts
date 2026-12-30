import { afterEach, describe, expect, it } from 'vitest';
import { getSiteAccess, getTimeFormat, setSiteAccess, setTimeFormat } from '@/db/adminSettings';
import { openDatabase, type Db } from '@/db/index';
import { getAdminSettings, handleSettingsAction } from '@/services/settings/settingsActions';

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
    expect(getAdminSettings(db)).toEqual({ timeFormat: '24h', siteAccess: 'any_public' });
  });

  it('refuses an unknown value at the database', () => {
    db = openDatabase(':memory:');
    expect(() => db!.prepare("UPDATE admin_settings SET site_access = 'bad' WHERE id = 1").run()).toThrow();
  });
});

describe('handleSettingsAction', () => {
  it('sets the allowed sites', () => {
    db = openDatabase(':memory:');
    const result = handleSettingsAction(db, { action: 'setSiteAccess', siteAccess: 'any_public' }, 1);
    expect(result).toEqual({ status: 200, body: { settings: { timeFormat: '12h', siteAccess: 'any_public' } } });
    expect(handleSettingsAction(db, { action: 'setSiteAccess', siteAccess: 'all' }, 2).status).toBe(400);
    expect(getSiteAccess(db)).toBe('any_public');
  });

  it('sets the time format and returns the settings', () => {
    db = openDatabase(':memory:');
    const result = handleSettingsAction(db, { action: 'setTimeFormat', timeFormat: '24h' }, 1);
    expect(result).toEqual({ status: 200, body: { settings: { timeFormat: '24h', siteAccess: 'flight_sites' } } });
    expect(getAdminSettings(db)).toEqual({ timeFormat: '24h', siteAccess: 'flight_sites' });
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
