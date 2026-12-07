import { DatabaseSync } from 'node:sqlite';

export type Db = DatabaseSync;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS fridges (
    id      INTEGER PRIMARY KEY,
    branch  TEXT NOT NULL COLLATE NOCASE,
    name    TEXT NOT NULL COLLATE NOCASE,
    limit_c REAL NOT NULL DEFAULT 5,
    UNIQUE (branch, name)
  );
  CREATE TABLE IF NOT EXISTS loggers (
    id   TEXT PRIMARY KEY,
    unit TEXT NOT NULL DEFAULT 'C' CHECK (unit IN ('C', 'F'))
  );
  -- Which logger was in which fridge, and when. end_ts NULL = still there.
  CREATE TABLE IF NOT EXISTS assignments (
    id        INTEGER PRIMARY KEY,
    logger_id TEXT NOT NULL REFERENCES loggers (id) ON DELETE CASCADE,
    fridge_id INTEGER NOT NULL REFERENCES fridges (id) ON DELETE CASCADE,
    start_ts  TEXT NOT NULL,
    end_ts    TEXT
  );
  -- Readings belong to the logger; a fridge's readings come through its assignments.
  -- temp_c NULL = the logger wrote an error (e.g. "ERR").
  CREATE TABLE IF NOT EXISTS readings (
    logger_id TEXT NOT NULL,
    ts        TEXT NOT NULL,
    temp_c    REAL,
    PRIMARY KEY (logger_id, ts)
  ) WITHOUT ROWID;
`;

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

/** Runs `work` in one transaction; inside another transaction it just joins it. */
export function inTransaction<T>(db: Db, work: () => T): T {
  if (db.isTransaction) {
    return work();
  }
  db.exec('BEGIN');
  try {
    const result = work();
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
