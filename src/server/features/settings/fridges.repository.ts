import type { FridgeInfo } from '../../../shared/types.ts';
import type { Db } from '../../db.ts';

export interface FridgeInput {
  branch: string;
  name: string;
  limitC: number;
}

const FRIDGE_SELECT = `
  SELECT f.id, f.branch, f.name, f.limit_c AS limitC,
    (SELECT a.logger_id FROM assignments a WHERE a.fridge_id = f.id AND a.end_ts IS NULL) AS loggerId
  FROM fridges f`;

export function listFridges(db: Db): FridgeInfo[] {
  return db.prepare(`${FRIDGE_SELECT} ORDER BY f.branch, f.name`).all() as unknown as FridgeInfo[];
}

export function getFridge(db: Db, id: number): FridgeInfo | undefined {
  return db.prepare(`${FRIDGE_SELECT} WHERE f.id = ?`).get(id) as unknown as FridgeInfo | undefined;
}

/** "tel aviv" becomes "Tel Aviv" when that branch already exists. */
function existingBranchSpelling(db: Db, branch: string): string {
  const row = db.prepare('SELECT branch FROM fridges WHERE branch = ? LIMIT 1').get(branch) as
    { branch: string } | undefined;
  return row?.branch ?? branch;
}

export function insertFridge(db: Db, input: FridgeInput): number {
  const result = db
    .prepare('INSERT INTO fridges (branch, name, limit_c) VALUES (?, ?, ?)')
    .run(existingBranchSpelling(db, input.branch), input.name, input.limitC);
  return Number(result.lastInsertRowid);
}

export function updateFridge(db: Db, id: number, input: FridgeInput): boolean {
  const result = db
    .prepare('UPDATE fridges SET branch = ?, name = ?, limit_c = ? WHERE id = ?')
    .run(existingBranchSpelling(db, input.branch), input.name, input.limitC, id);
  return result.changes > 0;
}

export function deleteFridge(db: Db, id: number): boolean {
  return db.prepare('DELETE FROM fridges WHERE id = ?').run(id).changes > 0;
}
