import fs from 'node:fs';
import path from 'node:path';
import { DEFAULT_DB_PATH, openDb } from '../src/server/db.ts';
import { loadSampleData } from '../src/server/seed/seed.ts';

const dbPath = process.env.DB_PATH ?? DEFAULT_DB_PATH;
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
const saved = loadSampleData(openDb(dbPath));
console.log(
  saved > 0
    ? `Loaded the rows of the email (${saved} readings) into ${dbPath}`
    : `The rows of the email are already in ${dbPath}`,
);
