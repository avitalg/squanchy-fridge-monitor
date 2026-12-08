import type { Assignment, LoggerHistoryEntry, LoggerInfo, Unit } from '../../../shared/types.ts';
import { type Db, inTransaction } from '../../db.ts';

const LOGGER_SELECT = `
  SELECT l.id, l.unit,
    (SELECT a.fridge_id FROM assignments a WHERE a.logger_id = l.id AND a.end_ts IS NULL) AS fridgeId
  FROM loggers l`;

export function listLoggers(db: Db): LoggerInfo[] {
  return db.prepare(`${LOGGER_SELECT} ORDER BY l.id`).all() as unknown as LoggerInfo[];
}

export function getLogger(db: Db, id: string): LoggerInfo | undefined {
  return db.prepare(`${LOGGER_SELECT} WHERE l.id = ?`).get(id) as unknown as LoggerInfo | undefined;
}

export function saveLogger(db: Db, id: string, unit: Unit): void {
  db.prepare(
    'INSERT INTO loggers (id, unit) VALUES (?, ?) ON CONFLICT (id) DO UPDATE SET unit = excluded.unit',
  ).run(id, unit);
}

/** Adds the logger if it is new; never changes an existing one. */
export function ensureLogger(db: Db, id: string, unit: Unit = 'C'): void {
  db.prepare('INSERT OR IGNORE INTO loggers (id, unit) VALUES (?, ?)').run(id, unit);
}

/**
 * Puts a logger in a fridge from `start`. Whatever this logger or this fridge had open
 * ends at `start`; an assignment left with no time at all is removed.
 */
function endOpenAssignments(db: Db, loggerId: string, fridgeId: number, start: string): void {
  db.prepare(
    'UPDATE assignments SET end_ts = ? WHERE end_ts IS NULL AND (logger_id = ? OR fridge_id = ?)',
  ).run(start, loggerId, fridgeId);
  db.prepare('DELETE FROM assignments WHERE end_ts IS NOT NULL AND end_ts <= start_ts').run();
}

/** The newest move of this logger or into this fridge. A new move must come after it. */
export function latestAssignmentStart(db: Db, loggerId: string, fridgeId: number): string | null {
  const row = db
    .prepare('SELECT MAX(start_ts) AS ts FROM assignments WHERE logger_id = ? OR fridge_id = ?')
    .get(loggerId, fridgeId) as { ts: string | null };
  return row.ts;
}

export function assignLogger(db: Db, loggerId: string, fridgeId: number, start: string): number {
  return inTransaction(db, () => {
    ensureLogger(db, loggerId);
    endOpenAssignments(db, loggerId, fridgeId, start);
    const inserted = db
      .prepare('INSERT INTO assignments (logger_id, fridge_id, start_ts) VALUES (?, ?, ?)')
      .run(loggerId, fridgeId, start);
    return Number(inserted.lastInsertRowid);
  });
}

/** Where this logger is now, if it is in this fridge. */
export function getOpenAssignment(
  db: Db,
  loggerId: string,
  fridgeId: number,
): Assignment | undefined {
  return db
    .prepare(
      `SELECT id, logger_id AS loggerId, fridge_id AS fridgeId, start_ts AS start, end_ts AS "end"
       FROM assignments WHERE logger_id = ? AND fridge_id = ? AND end_ts IS NULL`,
    )
    .get(loggerId, fridgeId) as unknown as Assignment | undefined;
}

/** When the logger or the fridge last had something end, apart from this assignment. */
export function latestEndBefore(db: Db, assignment: Assignment): string | null {
  const row = db
    .prepare(
      'SELECT MAX(end_ts) AS ts FROM assignments WHERE id != ? AND (logger_id = ? OR fridge_id = ?)',
    )
    .get(assignment.id, assignment.loggerId, assignment.fridgeId) as { ts: string | null };
  return row.ts;
}

export function setAssignmentStart(db: Db, id: number, start: string): void {
  db.prepare('UPDATE assignments SET start_ts = ? WHERE id = ?').run(start, id);
}

/** Every time span the logger was in a fridge. `end` is null while it is still there. */
export function loggerTimes(db: Db, loggerId: string): { start: string; end: string | null }[] {
  return db
    .prepare('SELECT start_ts AS start, end_ts AS "end" FROM assignments WHERE logger_id = ?')
    .all(loggerId) as unknown as { start: string; end: string | null }[];
}

export function getAssignment(db: Db, id: number): Assignment | undefined {
  return db
    .prepare(
      `SELECT id, logger_id AS loggerId, fridge_id AS fridgeId, start_ts AS start, end_ts AS "end"
       FROM assignments WHERE id = ?`,
    )
    .get(id) as unknown as Assignment | undefined;
}

export function loggerHistory(db: Db, fridgeId: number): LoggerHistoryEntry[] {
  return db
    .prepare(
      `SELECT logger_id AS loggerId, start_ts AS start, end_ts AS "end"
       FROM assignments WHERE fridge_id = ? ORDER BY start_ts`,
    )
    .all(fridgeId) as unknown as LoggerHistoryEntry[];
}

/** Fridges the logger was in at any time between `first` and `last`. */
export function fridgesOfLogger(
  db: Db,
  loggerId: string,
  first: string,
  last: string,
): { id: number; branch: string; name: string }[] {
  return db
    .prepare(
      `SELECT f.id, f.branch, f.name FROM assignments a JOIN fridges f ON f.id = a.fridge_id
       WHERE a.logger_id = ? AND a.start_ts <= ? AND (a.end_ts IS NULL OR a.end_ts > ?)
       ORDER BY a.start_ts`,
    )
    .all(loggerId, last, first) as unknown as { id: number; branch: string; name: string }[];
}
