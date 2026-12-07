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
    logger_id TEXT NOT NULL REFERENCES loggers (id),
    ts        TEXT NOT NULL,
    temp_c    REAL,
    PRIMARY KEY (logger_id, ts)
  ) WITHOUT ROWID;
  CREATE INDEX IF NOT EXISTS assignments_by_fridge ON assignments (fridge_id, start_ts);
  CREATE INDEX IF NOT EXISTS assignments_by_logger ON assignments (logger_id, start_ts);
`;

function readingsLinkLoggers(db: Db): boolean {
  const links = db.prepare('PRAGMA foreign_key_list(readings)').all() as { table: string }[];
  return links.some((link) => link.table === 'loggers');
}

function rebuildReadingsTable(db: Db): void {
  db.exec(`
    CREATE TABLE readings_next (
      logger_id TEXT NOT NULL REFERENCES loggers (id),
      ts        TEXT NOT NULL,
      temp_c    REAL,
      PRIMARY KEY (logger_id, ts)
    ) WITHOUT ROWID;
    INSERT INTO readings_next (logger_id, ts, temp_c)
      SELECT logger_id, ts, temp_c FROM readings;
    DROP TABLE readings;
    ALTER TABLE readings_next RENAME TO readings;
  `);
}

/** Databases created before readings referenced loggers keep their rows and gain the key. */
function ensureReadingsForeignKey(db: Db): void {
  if (readingsLinkLoggers(db)) {
    return;
  }
  // foreign_keys cannot change inside a transaction, so this stays outside inTransaction.
  db.exec('PRAGMA foreign_keys = OFF;');
  try {
    inTransaction(db, () => rebuildReadingsTable(db));
  } finally {
    db.exec('PRAGMA foreign_keys = ON;');
  }
}

function configure(db: Db): void {
  db.exec('PRAGMA foreign_keys = ON;');
  // These pragmas return a row, so they cannot go through exec().
  db.prepare('PRAGMA journal_mode = WAL').get();
  db.prepare('PRAGMA busy_timeout = 5000').get();
  db.prepare('PRAGMA synchronous = NORMAL').get();
}

export function openDb(path: string): Db {
  const db = new DatabaseSync(path);
  configure(db);
  db.exec(SCHEMA);
  ensureReadingsForeignKey(db);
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
