import type { Reading } from '../../../shared/types.ts';
import { type Db, inTransaction } from '../../db.ts';

/** Saves readings, skipping ones already stored. Returns how many were new. */
export function insertReadings(db: Db, loggerId: string, readings: Reading[]): number {
  const insert = db.prepare(
    'INSERT OR IGNORE INTO readings (logger_id, ts, temp_c) VALUES (?, ?, ?)',
  );
  return inTransaction(db, () =>
    readings.reduce(
      (saved, reading) => saved + Number(insert.run(loggerId, reading.ts, reading.tempC).changes),
      0,
    ),
  );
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

/** A fridge's readings in [from, to), from whichever logger was in it at the time. */
export function fridgeReadings(db: Db, fridgeId: number, from: string, to: string): Reading[] {
  return db
    .prepare(
      `SELECT r.ts, r.temp_c AS tempC
       FROM readings r JOIN assignments a ON a.logger_id = r.logger_id
       WHERE a.fridge_id = ?
         AND r.ts >= a.start_ts AND (a.end_ts IS NULL OR r.ts < a.end_ts)
         AND r.ts >= ? AND r.ts < ?
       ORDER BY r.ts`,
    )
    .all(fridgeId, from, to) as unknown as Reading[];
}

export function newestReadingTs(db: Db): string | null {
  const row = db.prepare('SELECT MAX(ts) AS ts FROM readings').get() as { ts: string | null };
  return row.ts;
}
