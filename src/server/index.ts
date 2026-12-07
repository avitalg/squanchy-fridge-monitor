import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createApp } from './app.ts';
import { openDb } from './db.ts';
import { seedIfEmpty } from './seed/seed.ts';

const ROOT = path.join(import.meta.dirname, '..', '..');
const PORT = Number(process.env.PORT ?? 3000);
const DB_PATH = process.env.DB_PATH ?? path.join(ROOT, 'data', 'fridges.db');
const CLIENT_DIR = path.join(ROOT, 'dist');

fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
const db = openDb(DB_PATH);
seedIfEmpty(db);

const app = createApp(db, { clientDir: fs.existsSync(CLIENT_DIR) ? CLIENT_DIR : undefined });

app.listen(PORT, '0.0.0.0', () => {
  const wifiAddresses = Object.values(os.networkInterfaces())
    .flat()
    .filter((address) => address?.family === 'IPv4' && !address.internal)
    .map((address) => `http://${address?.address}:${PORT}`);
  console.log(`Fridge Monitor is running on http://localhost:${PORT}`);
  wifiAddresses.forEach((url) => console.log(`On a phone on the same Wi-Fi: ${url}`));
});
