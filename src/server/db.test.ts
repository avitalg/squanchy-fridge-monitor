import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { openDb } from './db.ts';

const tempDir = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'fridges-'));

function withDb(file: string, check: (db: ReturnType<typeof openDb>) => void): void {
  const db = openDb(file);
  try {
    check(db);
  } finally {
    db.close();
  }
}

describe('openDb', () => {
  it('uses WAL, indexes assignments, and rejects a reading with no logger', () => {
    const dir = tempDir();
    try {
      withDb(path.join(dir, 'fridges.db'), (db) => {
        expect(db.prepare('PRAGMA journal_mode').get()).toEqual({ journal_mode: 'wal' });
        expect(db.prepare('PRAGMA busy_timeout').get()).toEqual({ timeout: 5000 });
        expect(db.prepare('PRAGMA synchronous').get()).toEqual({ synchronous: 1 });
        const indexes = db
          .prepare(
            `SELECT name FROM sqlite_master
             WHERE type = 'index' AND tbl_name = 'assignments'
             ORDER BY name`,
          )
          .all() as { name: string }[];
        expect(indexes.map((index) => index.name)).toEqual([
          'assignments_by_fridge',
          'assignments_by_logger',
        ]);
        expect(() =>
          db
            .prepare('INSERT INTO readings (logger_id, ts, temp_c) VALUES (?, ?, ?)')
            .run('TL-MISSING', '2026-09-14T06:00:00', 4),
        ).toThrow(/FOREIGN KEY/i);
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('keeps readings when adding the logger foreign key to an older database', () => {
    const dir = tempDir();
    const file = path.join(dir, 'old.db');
    const legacy = new DatabaseSync(file);
    legacy.exec(`
      CREATE TABLE loggers (
        id   TEXT PRIMARY KEY,
        unit TEXT NOT NULL DEFAULT 'C' CHECK (unit IN ('C', 'F'))
      );
      CREATE TABLE readings (
        logger_id TEXT NOT NULL,
        ts        TEXT NOT NULL,
        temp_c    REAL,
        PRIMARY KEY (logger_id, ts)
      ) WITHOUT ROWID;
      INSERT INTO loggers (id) VALUES ('TL-0001');
      INSERT INTO readings (logger_id, ts, temp_c) VALUES ('TL-0001', '2026-09-14T06:00:00', 3.8);
    `);
    legacy.close();

    try {
      withDb(file, (db) => {
        expect(db.prepare('SELECT temp_c AS tempC FROM readings').get()).toEqual({ tempC: 3.8 });
        const links = db.prepare('PRAGMA foreign_key_list(readings)').all() as { table: string }[];
        expect(links.some((link) => link.table === 'loggers')).toBe(true);
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
