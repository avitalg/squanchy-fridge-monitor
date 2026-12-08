import type { Unit } from '../../shared/types.ts';
import { type Db, inTransaction } from '../db.ts';
import { insertFridge } from '../features/settings/fridges.repository.ts';
import { processUploads } from '../features/uploads/uploads.service.ts';
import { assignLogger, saveLogger } from '../features/settings/loggers.repository.ts';
import { sampleUploads } from './sampleFiles.ts';

interface SeedFridge {
  branch: string;
  name: string;
  loggerId: string;
  unit?: Unit;
}

/** Everything the email names: four loggers, in four branches. TL-0417 moves, below. */
const SEED_FRIDGES: SeedFridge[] = [
  { branch: 'Jerusalem', name: 'Dairy', loggerId: 'TL-0512' },
  { branch: 'Tel Aviv', name: 'Walk-in', loggerId: 'TL-0417' },
  { branch: 'Haifa', name: 'Dairy', loggerId: 'TL-0231', unit: 'F' },
  { branch: 'Rishon LeZion', name: 'Cream cakes', loggerId: 'TL-0388' },
];

/** The email doesn't say since when a logger is in its fridge; this is the first day of its rows. */
const SEED_START = '2026-09-14T00:00:00';

/** "We moved one of the Tel Aviv loggers into the new display fridge last week." */
const TEL_AVIV_MOVE = {
  loggerId: 'TL-0417',
  branch: 'Tel Aviv',
  name: 'Display 2',
  /** The time of its first Display 2 row: the latest the move can have been. */
  start: '2026-09-17T06:00:00',
};

/** Fills an empty database with the fridges and loggers named in the email, and nothing else. */
export function seedIfEmpty(db: Db): void {
  const { count } = db.prepare('SELECT COUNT(*) AS count FROM fridges').get() as { count: number };
  if (count > 0) {
    return;
  }
  inTransaction(db, () => {
    SEED_FRIDGES.forEach((fridge) => {
      const id = insertFridge(db, { branch: fridge.branch, name: fridge.name, limitC: 5 });
      saveLogger(db, fridge.loggerId, fridge.unit ?? 'C');
      assignLogger(db, fridge.loggerId, id, SEED_START);
    });
    const displayId = insertFridge(db, {
      branch: TEL_AVIV_MOVE.branch,
      name: TEL_AVIV_MOVE.name,
      limitC: 5,
    });
    assignLogger(db, TEL_AVIV_MOVE.loggerId, displayId, TEL_AVIV_MOVE.start);
  });
}

/** Uploads the rows of the email like Summer would. Returns how many readings were new. */
export function loadSampleData(db: Db): number {
  seedIfEmpty(db);
  return processUploads(db, sampleUploads(), true).files.reduce(
    (total, file) => total + file.savedCount,
    0,
  );
}
