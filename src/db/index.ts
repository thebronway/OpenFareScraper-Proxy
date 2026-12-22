import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { ADDED_COLUMNS, SCHEMA_STATEMENTS } from './schema';

export type Db = Database.Database;

export const DEFAULT_DATABASE_FILE = 'openfarescraper-proxy.db';

/** Resolves the database path from DATABASE_PATH, defaulting to data/ under the working directory. */
export function resolveDatabasePath(env: Record<string, string | undefined> = process.env): string {
  const configured = env.DATABASE_PATH?.trim();
  if (configured) {
    return configured;
  }
  return path.join(process.cwd(), 'data', DEFAULT_DATABASE_FILE);
}

/**
 * Opens the database in WAL mode and creates any missing tables.
 * The admin server and the relay each open their own connection to the same file.
 */
export function openDatabase(databasePath: string): Db {
  if (databasePath !== ':memory:') {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
  }
  const db = new Database(databasePath);
  db.pragma('busy_timeout = 5000');
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  for (const statement of SCHEMA_STATEMENTS) {
    db.exec(statement);
  }
  addMissingColumns(db);
  return db;
}

/** Adds columns from later versions. The write lock stops the admin server and the relay both adding one at start. */
export function addMissingColumns(db: Db): void {
  db.transaction(() => {
    for (const { table, column, definition } of ADDED_COLUMNS) {
      const columns = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
      if (!columns.some((existing) => existing.name === column)) {
        db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
      }
    }
  }).immediate();
}

let shared: Db | undefined;

/** Returns this process's connection, opening it on first use so builds never touch the database. */
export function getDb(): Db {
  if (!shared) {
    shared = openDatabase(resolveDatabasePath());
  }
  return shared;
}
