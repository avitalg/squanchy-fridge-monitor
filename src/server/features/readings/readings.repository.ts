import type { Reading } from '../../../shared/types.ts';
import { type Db, inTransaction } from '../../db.ts';

const BATCH_SIZE = 100;

const insertSql = (rows: number): string =>
  `INSERT OR IGNORE INTO readings (logger_id, ts, temp_c) VALUES ${Array(rows).fill('(?, ?, ?)').join(', ')}`;

/** Saves readings, skipping ones already stored. Returns how many were new. */
export function insertReadings(db: Db, loggerId: string, readings: Reading[]): number {
  return inTransaction(db, () => {
    let saved = 0;
    for (let start = 0; start < readings.length; start += BATCH_SIZE) {
      const batch = readings.slice(start, start + BATCH_SIZE);
      const values = batch.flatMap((reading) => [loggerId, reading.ts, reading.tempC]);
      saved += Number(db.prepare(insertSql(batch.length)).run(...values).changes);
    }
    return saved;
  });
}

/** The logger's saved temperatures by time, between `first` and `last`. */
export function storedReadings(
  db: Db,
  loggerId: string,
  first: string,
  last: string,
): Map<string, number | null> {
  const rows = db
    .prepare('SELECT ts, temp_c AS tempC FROM readings WHERE logger_id = ? AND ts BETWEEN ? AND ?')
    .all(loggerId, first, last) as unknown as Reading[];
  return new Map(rows.map((row) => [row.ts, row.tempC]));
}

/** A fridge's readings in [from, to), from whichever logger was in it at the time. */
export function fridgeReadings(db: Db, fridgeId: number, from: string, to: string): Reading[] {
  const assignments = db
    .prepare(
      `SELECT logger_id AS loggerId, start_ts AS start, end_ts AS "end"
       FROM assignments
       WHERE fridge_id = ? AND start_ts < ? AND (end_ts IS NULL OR end_ts > ?)
       ORDER BY start_ts`,
    )
    .all(fridgeId, to, from) as unknown as {
    loggerId: string;
    start: string;
    end: string | null;
  }[];
  const select = db.prepare(
    'SELECT ts, temp_c AS tempC FROM readings WHERE logger_id = ? AND ts >= ? AND ts < ? ORDER BY ts',
  );
  // A fridge's assignments never overlap and come in time order, so the pieces join in order.
  return assignments.flatMap((assignment) => {
    const start = assignment.start > from ? assignment.start : from;
    const end = assignment.end !== null && assignment.end < to ? assignment.end : to;
    return select.all(assignment.loggerId, start, end) as unknown as Reading[];
  });
}

function newestReadingUpTo(db: Db, last: string): string | null {
  const row = db
    .prepare(
      // One index lookup per logger: MAX(ts) over the whole table would read every row.
      'SELECT MAX((SELECT MAX(r.ts) FROM readings r WHERE r.logger_id = l.id AND r.ts <= ?)) AS ts FROM loggers l',
    )
    .get(last) as { ts: string | null };
  return row.ts;
}

const pad = (value: number): string => String(value).padStart(2, '0');

/**
 * The newest reading dated no later than today on this laptop. A typo like 14/09/2062 is saved
 * with the rest, but must not move every screen's dates into 2062. If every reading is after
 * today, the laptop's clock is wrong, not the files: then the newest reading.
 */
export function newestReadingTs(db: Db): string | null {
  const now = new Date();
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return newestReadingUpTo(db, `${today}T23:59:59`) ?? newestReadingUpTo(db, '9999-12-31T23:59:59');
}
