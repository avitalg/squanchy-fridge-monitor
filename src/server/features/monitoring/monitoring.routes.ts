import { type RequestHandler, Router } from 'express';
import type { Period } from '../../../shared/types.ts';
import type { Db } from '../../db.ts';
import { parseTimestamp } from '../../domain/parseTimestamp.ts';
import { MAX_PERIOD_DAYS } from '../../domain/config.ts';
import { HttpError, onlyAllow, requireId } from '../../http.ts';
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
  // SQLite calls block the server, so one request can't ask for years of readings.
  const days = (Date.parse(query.to) - Date.parse(query.from)) / 86_400_000 + 1;
  if (days > MAX_PERIOD_DAYS) {
    throw new HttpError(400, `Choose at most ${MAX_PERIOD_DAYS} days`);
  }
  return { from: query.from, to: query.to };
}

function overviewHandler(db: Db): RequestHandler {
  return (request, response) => {
    response.json(getOverview(db, parsePeriod(request.query)));
  };
}

function fridgePageHandler(db: Db): RequestHandler {
  return (request, response) => {
    const page = getFridgePage(db, requireId(request.params.id), parsePeriod(request.query));
    if (page === undefined) {
      throw new HttpError(404, 'Fridge not found');
    }
    response.json(page);
  };
}

function reportBranch(value: unknown): string | undefined {
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function reportHandler(db: Db): RequestHandler {
  return (request, response) => {
    const period = parsePeriod(request.query) ?? defaultPeriod(db);
    if (period === null) {
      throw new HttpError(400, 'Choose dates for the report');
    }
    response.json(getReport(db, period, reportBranch(request.query.branch)));
  };
}

export function monitoringRouter(db: Db): Router {
  const router = Router();
  router.route('/overview').get(overviewHandler(db)).all(onlyAllow('GET'));
  router.route('/fridges/:id/readings').get(fridgePageHandler(db)).all(onlyAllow('GET'));
  router.route('/report').get(reportHandler(db)).all(onlyAllow('GET'));
  return router;
}
