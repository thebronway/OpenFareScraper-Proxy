import { afterEach, describe, expect, it } from 'vitest';
import { getTimeFormat, setTimeFormat } from '@/db/adminSettings';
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

describe('handleSettingsAction', () => {
  it('sets the time format and returns the settings', () => {
    db = openDatabase(':memory:');
    const result = handleSettingsAction(db, { action: 'setTimeFormat', timeFormat: '24h' }, 1);
    expect(result).toEqual({ status: 200, body: { settings: { timeFormat: '24h' } } });
    expect(getAdminSettings(db)).toEqual({ timeFormat: '24h' });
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
