import path from 'node:path';
import express, { type Express } from 'express';
import type { Db } from './db.ts';
import { monitoringRouter } from './features/monitoring/monitoring.routes.ts';
import { settingsRouter } from './features/settings/settings.routes.ts';
import { uploadsRouter } from './features/uploads/uploads.routes.ts';
import { errorHandler, notFound, requireJsonBody } from './http.ts';

/** Uploads are sent as JSON text: a week of 15-minute readings is ~25 KB per logger file. */
const MAX_BODY = '20mb';

/**
 * The page loads only its own files, so the browser is told to refuse anything else. Styles may be
 * inline because React and Recharts set style attributes; scripts may not.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "object-src 'none'",
  "base-uri 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
].join('; ');

/** Builds the app without starting it, so tests can call it directly. */
export function createApp(db: Db, { clientDir }: { clientDir?: string } = {}): Express {
  const app = express();
  app.disable('x-powered-by');
  app.use((_request, response, next) => {
    response.set({
      'Content-Security-Policy': CONTENT_SECURITY_POLICY,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Frame-Options': 'DENY',
    });
    next();
  });
  app.use(express.json({ limit: MAX_BODY }));
  app.use('/api', requireJsonBody);
  app.use('/api', settingsRouter(db), uploadsRouter(db), monitoringRouter(db));
  app.use('/api', notFound);
  if (clientDir !== undefined) {
    app.use(express.static(clientDir));
    app.get('/{*page}', (_request, response) => {
      response.sendFile(path.join(clientDir, 'index.html'));
    });
  }
  app.use(errorHandler);
  return app;
}
