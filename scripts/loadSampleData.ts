import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_DB_PATH, openDb } from '../src/server/db.ts';
import { loadSampleWeek } from '../src/server/seed/seed.ts';

const dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH;
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const saved = loadSampleWeek(openDb(dbPath));
console.log(
  saved > 0
    ? `Loaded the sample week (${saved} readings) into ${dbPath}`
    : `The sample week is already in ${dbPath}`,
);
