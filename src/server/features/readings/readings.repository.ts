import type { Reading } from '../../../shared/types.ts';
import { type Db, inTransaction } from '../../db.ts';

const INSERT_BATCH = 100;

const insertSql = (rowCount: number): string =>
  `INSERT OR IGNORE INTO readings (logger_id, ts, temp_c) VALUES ${Array.from(
    { length: rowCount },
    () => '(?, ?, ?)',
  ).join(', ')}`;

const bindReadings = (loggerId: string, readings: Reading[], start: number, count: number) =>
  readings.slice(start, start + count).flatMap((reading) => [loggerId, reading.ts, reading.tempC]);

function runInsert(db: Db, loggerId: string, readings: Reading[], start: number, count: number) {
  const inserted = db
    .prepare(insertSql(count))
    .run(...bindReadings(loggerId, readings, start, count));
  return Number(inserted.changes);
}

function insertAll(db: Db, loggerId: string, readings: Reading[]): number {
  let saved = 0;
  let start = 0;
  while (start + INSERT_BATCH <= readings.length) {
    saved += runInsert(db, loggerId, readings, start, INSERT_BATCH);
    start += INSERT_BATCH;
  }
  if (start < readings.length) {
    saved += runInsert(db, loggerId, readings, start, readings.length - start);
  }
  return saved;
}

/** Saves readings, skipping ones already stored. Returns how many were new. */
export function insertReadings(db: Db, loggerId: string, readings: Reading[]): number {
  return inTransaction(db, () => insertAll(db, loggerId, readings));
}

export function storedTimestamps(
  db: Db,
  loggerId: string,
  first: string,
  last: string,
): Set<string> {
  const rows = db
    .prepare('SELECT ts FROM readings WHERE logger_id = ? AND ts BETWEEN ? AND ?')
    .all(loggerId, first, last) as { ts: string }[];
  return new Set(rows.map((row) => row.ts));
}

interface AssignmentWindow {
  loggerId: string;
  start: string;
  end: string | null;
}

function assignmentWindows(db: Db, fridgeId: number, from: string, to: string): AssignmentWindow[] {
  return db
    .prepare(
      `SELECT logger_id AS loggerId, start_ts AS start, end_ts AS "end"
       FROM assignments
       WHERE fridge_id = ? AND start_ts < ? AND (end_ts IS NULL OR end_ts > ?)
       ORDER BY start_ts`,
    )
    .all(fridgeId, to, from) as unknown as AssignmentWindow[];
}

function clipped(
  span: AssignmentWindow,
  from: string,
  to: string,
): { start: string; end: string } | null {
  const start = span.start > from ? span.start : from;
  const end = span.end !== null && span.end < to ? span.end : to;
  return start >= end ? null : { start, end };
}

/**
 * A fridge's readings in [from, to), from whichever logger was in it at the time.
 * Each assignment is a primary-key range on (logger_id, ts), then the pieces are sorted.
 */
export function fridgeReadings(db: Db, fridgeId: number, from: string, to: string): Reading[] {
  const select = db.prepare(
    `SELECT ts, temp_c AS tempC FROM readings
     WHERE logger_id = ? AND ts >= ? AND ts < ?
     ORDER BY ts`,
  );
  // Assignments of one fridge never overlap and come in time order, so the pieces are in order.
  return assignmentWindows(db, fridgeId, from, to).flatMap((span) => {
    const range = clipped(span, from, to);
    if (range === null) {
      return [];
    }
    return select.all(span.loggerId, range.start, range.end) as unknown as Reading[];
  });
}

export function newestReadingTs(db: Db): string | null {
  const row = db
    .prepare(
      // One index lookup per logger: MAX(ts) over the whole table would read every row.
      'SELECT MAX((SELECT MAX(r.ts) FROM readings r WHERE r.logger_id = l.id)) AS ts FROM loggers l',
    )
    .get() as { ts: string | null };
  return row.ts;
}
