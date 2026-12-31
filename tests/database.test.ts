import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { afterEach, describe, expect, it } from 'vitest';
import { openDatabase, resolveDatabasePath, type Db } from '@/db/index';
import { getHeartbeat, recordHeartbeat } from '@/db/heartbeats';

let db: Db | undefined;

afterEach(() => {
  db?.close();
  db = undefined;
});

describe('resolveDatabasePath', () => {
  it('uses DATABASE_PATH when set', () => {
    expect(resolveDatabasePath({ DATABASE_PATH: '/tmp/x.db' })).toBe('/tmp/x.db');
  });

  it('defaults to data/openfarescraper-proxy.db', () => {
    expect(resolveDatabasePath({})).toMatch(/data[\\/]openfarescraper-proxy\.db$/);
  });
});

describe('heartbeats', () => {
  it('returns undefined before any heartbeat', () => {
    db = openDatabase(':memory:');
    expect(getHeartbeat(db, 'relay')).toBeUndefined();
  });

  it('records and refreshes a heartbeat', () => {
    db = openDatabase(':memory:');
    recordHeartbeat(db, { name: 'relay', pid: 10, version: '0.1.0', startedAt: 1, lastSeenAt: 2 });
    recordHeartbeat(db, { name: 'relay', pid: 11, version: '0.1.0', startedAt: 3, lastSeenAt: 4 });
    expect(getHeartbeat(db, 'relay')).toEqual({
      name: 'relay',
      pid: 11,
      version: '0.1.0',
      startedAt: 3,
      lastSeenAt: 4,
    });
  });

  it('can open the schema twice on the same connection without error', () => {
    db = openDatabase(':memory:');
    expect(() => openDatabase(':memory:').close()).not.toThrow();
  });
});

describe('columns added after release', () => {
  const columnsOf = (database: Db, table: string) => (database.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]).map((c) => c.name);

  it('adds missing columns to a database made by v0.1.5, keeping its rows', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ofsp-db-'));
    const file = path.join(dir, 'old.db');
    try {
      const old = new Database(file);
      old.exec(`CREATE TABLE paired_instances (
        id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL UNIQUE COLLATE NOCASE, cert_pem TEXT NOT NULL,
        fingerprint TEXT NOT NULL UNIQUE, paired_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)`);
      old.exec(`CREATE TABLE pairing_code (
        id INTEGER PRIMARY KEY CHECK (id = 1), secret_hash TEXT NOT NULL, instance_name TEXT NOT NULL, address TEXT NOT NULL,
        relay_fingerprint TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL,
        failed_attempts INTEGER NOT NULL DEFAULT 0, used_at INTEGER)`);
      old.exec(`INSERT INTO paired_instances (name, cert_pem, fingerprint, paired_at, expires_at) VALUES ('Prod', 'c', 'F', 1, 2)`);
      old.exec(`CREATE TABLE admin_settings (
        id INTEGER PRIMARY KEY CHECK (id = 1), time_format TEXT NOT NULL DEFAULT '12h', updated_at INTEGER NOT NULL)`);
      old.exec(`INSERT INTO admin_settings (id, time_format, updated_at) VALUES (1, '24h', 1)`);
      old.close();

      db = openDatabase(file);
      expect(columnsOf(db, 'paired_instances')).toContain('last_connected_at');
      expect(columnsOf(db, 'pairing_code')).toContain('replaces_instance_id');
      expect(db.prepare('SELECT name, last_connected_at FROM paired_instances').all()).toEqual([{ name: 'Prod', last_connected_at: null }]);
      expect(db.prepare('SELECT time_format, site_access FROM admin_settings').all()).toEqual([{ time_format: '24h', site_access: 'flight_sites' }]);
      expect(db.prepare('SELECT paused, daily_connection_limit, daily_data_limit_mb FROM admin_settings').all()).toEqual([
        { paused: 0, daily_connection_limit: null, daily_data_limit_mb: null },
      ]);
      expect(db.prepare('SELECT update_checks FROM admin_settings').all()).toEqual([{ update_checks: 1 }]);
      // A second process opening the same file finds nothing to add
      expect(() => openDatabase(file).close()).not.toThrow();
    } finally {
      db?.close();
      db = undefined;
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
