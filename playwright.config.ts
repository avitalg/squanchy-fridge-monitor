import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

/** Its own port and a fresh database each run: never Summer's data, never a dev server on :3000. */
const PORT = 3210;
const DB_PATH = path.join(os.tmpdir(), `fridge-monitor-e2e-${Date.now()}.db`);

export default defineConfig({
  testDir: 'e2e',
  // One journey in order, on one database: first run, upload, then everything that needs data.
  workers: 1,
  fullyParallel: false,
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: 'off',
    // Summer mostly uses her phone; Pixel 7 is a phone Chromium can emulate.
    ...devices['Pixel 7'],
  },
  webServer: {
    command: 'npm run build && npm run serve',
    url: `http://localhost:${PORT}/api/fridges`,
    env: { PORT: String(PORT), DB_PATH },
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
