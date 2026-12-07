import type { Unit } from '../../shared/types.ts';
import { type Db, inTransaction } from '../db.ts';
import { insertFridge } from '../features/settings/fridges.repository.ts';
import { assignLogger, saveLogger } from '../features/settings/loggers.repository.ts';

export interface SeedFridge {
  branch: string;
  name: string;
  loggerId: string;
  unit?: Unit;
}

/** Made up, apart from the four branches, fridges and loggers in Summer's email. */
export const SEED_FRIDGES: SeedFridge[] = [
  { branch: 'Jerusalem', name: 'Dairy', loggerId: 'TL-0512' },
  { branch: 'Jerusalem', name: 'Walk-in', loggerId: 'TL-0513' },
  { branch: 'Tel Aviv', name: 'Walk-in', loggerId: 'TL-0417' },
  { branch: 'Haifa', name: 'Dairy', loggerId: 'TL-0231', unit: 'F' },
  { branch: 'Haifa', name: 'Pastry', loggerId: 'TL-0232' },
  { branch: 'Rishon LeZion', name: 'Cream cakes', loggerId: 'TL-0388' },
  { branch: 'Rishon LeZion', name: 'Dairy', loggerId: 'TL-0389' },
  { branch: 'Beersheba', name: 'Walk-in', loggerId: 'TL-0601' },
  { branch: 'Beersheba', name: 'Dairy', loggerId: 'TL-0602' },
  { branch: 'Netanya', name: 'Dairy', loggerId: 'TL-0611' },
  { branch: 'Netanya', name: 'Cream cakes', loggerId: 'TL-0612' },
  { branch: 'Ashdod', name: 'Dairy', loggerId: 'TL-0621' },
  { branch: 'Ashdod', name: 'Walk-in', loggerId: 'TL-0622' },
  { branch: 'Petah Tikva', name: 'Dairy', loggerId: 'TL-0631' },
  { branch: 'Petah Tikva', name: 'Display', loggerId: 'TL-0632' },
  { branch: 'Herzliya', name: 'Dairy', loggerId: 'TL-0641' },
  { branch: 'Herzliya', name: 'Cream cakes', loggerId: 'TL-0642' },
  { branch: "Ra'anana", name: 'Dairy', loggerId: 'TL-0651' },
  { branch: 'Holon', name: 'Dairy', loggerId: 'TL-0702' },
  { branch: 'Holon', name: 'Walk-in', loggerId: 'TL-0703' },
  { branch: 'Eilat', name: 'Dairy', loggerId: 'TL-0711' },
];

export const SEED_START = '2026-09-01T00:00:00';

/** "We moved one of the Tel Aviv loggers into the new display fridge last week." */
export const TEL_AVIV_MOVE = {
  loggerId: 'TL-0417',
  branch: 'Tel Aviv',
  name: 'Display 2',
  start: '2026-09-17T06:00:00',
};

function addSeededFridge(db: Db, fridge: SeedFridge, start: string): void {
  const id = insertFridge(db, { branch: fridge.branch, name: fridge.name, limitC: 5 });
  saveLogger(db, fridge.loggerId, fridge.unit ?? 'C');
  assignLogger(db, fridge.loggerId, id, start);
}

function seedFridges(db: Db): void {
  SEED_FRIDGES.forEach((fridge) => addSeededFridge(db, fridge, SEED_START));
  addSeededFridge(
    db,
    {
      branch: TEL_AVIV_MOVE.branch,
      name: TEL_AVIV_MOVE.name,
      loggerId: TEL_AVIV_MOVE.loggerId,
    },
    TEL_AVIV_MOVE.start,
  );
}

/** Fills an empty database with Squanchy Bakery's fridges and loggers. */
export function seedIfEmpty(db: Db): void {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM fridges').get() as { count: number };
  if (count > 0) {
    return;
  }
  inTransaction(db, () => seedFridges(db));
}
