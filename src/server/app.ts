import path from 'node:path';
import express, { type Express } from 'express';
import type { Db } from './db.ts';
import { monitoringRouter } from './features/monitoring/monitoring.routes.ts';
import { settingsRouter } from './features/settings/settings.routes.ts';
import { uploadsRouter } from './features/uploads/uploads.routes.ts';
import { errorHandler } from './http.ts';

/** Builds the app without starting it, so tests can call it directly. */
export function createApp(db: Db, { clientDir }: { clientDir?: string } = {}): Express {
  const app = express();
  app.use(express.json({ limit: '20mb' }));

  app.use('/api', settingsRouter(db), uploadsRouter(db), monitoringRouter(db));
  app.use('/api', (_request, response) => {
    response.status(404).json({ error: 'Not found' });
  });

  if (clientDir !== undefined) {
    app.use(express.static(clientDir));
    app.get('/{*page}', (_request, response) => {
      response.sendFile(path.join(clientDir, 'index.html'));
    });
  }

  app.use(errorHandler);
  return app;
}
