import { Router } from 'express';
import type { Period } from '../../../shared/types.ts';
import type { Db } from '../../db.ts';
import { parseTimestamp } from '../../domain/parseTimestamp.ts';
import { HttpError, requireId } from '../../http.ts';
import { defaultPeriod, getFridgePage, getOverview, getReport } from './monitoring.service.ts';

const DAY = /^\d{4}-\d{2}-\d{2}$/;

const isDay = (value: unknown): value is string =>
  typeof value === 'string' && DAY.test(value) && parseTimestamp(value) !== null;

/** `?from=YYYY-MM-DD&to=YYYY-MM-DD` (both days included), or `undefined` when not given. */
function parsePeriod(query: Record<string, unknown>): Period | undefined {
  if (query.from === undefined && query.to === undefined) {
    return undefined;
  }
  if (!isDay(query.from) || !isDay(query.to) || query.from > query.to) {
    throw new HttpError(400, 'from and to must be days (YYYY-MM-DD), from not after to');
  }
  return { from: query.from, to: query.to };
}

export function monitoringRouter(db: Db): Router {
  const router = Router();

  router.get('/overview', (_request, response) => {
    response.json(getOverview(db));
  });

  router.get('/fridges/:id', (request, response) => {
    const page = getFridgePage(db, requireId(request.params.id), parsePeriod(request.query));
    if (page === undefined) {
      throw new HttpError(404, 'Fridge not found');
    }
    response.json(page);
  });

  router.get('/report', (request, response) => {
    const period = parsePeriod(request.query) ?? defaultPeriod(db);
    if (period === null) {
      throw new HttpError(400, 'Choose dates for the report');
    }
    const branch = typeof request.query.branch === 'string' ? request.query.branch : undefined;
    response.json(getReport(db, period, branch || undefined));
  });

  return router;
}
