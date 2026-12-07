import { Router } from 'express';
import type { SettingsData } from '../../../shared/types.ts';
import type { Db } from '../../db.ts';
import { DEFAULT_LIMIT_C } from '../../domain/config.ts';
import { parseTimestamp } from '../../domain/parseTimestamp.ts';
import { HttpError, requireId, requireLoggerId, requireText } from '../../http.ts';
import {
  type FridgeInput,
  deleteFridge,
  getFridge,
  insertFridge,
  listFridges,
  updateFridge,
} from './fridges.repository.ts';
import { assignLogger, listLoggers, saveLogger } from './loggers.repository.ts';

function parseFridgeInput(body: Record<string, unknown>): FridgeInput {
  const limitC = body.limitC === undefined ? DEFAULT_LIMIT_C : Number(body.limitC);
  if (!Number.isFinite(limitC) || limitC < -30 || limitC > 30) {
    throw new HttpError(400, 'Limit must be a temperature between -30 and 30°C');
  }
  return {
    branch: requireText(body.branch, 'Branch'),
    name: requireText(body.name, 'Fridge name'),
    limitC,
  };
}

export function settingsRouter(db: Db): Router {
  const router = Router();

  router.get('/settings', (_request, response) => {
    const settings: SettingsData = { fridges: listFridges(db), loggers: listLoggers(db) };
    response.json(settings);
  });

  router.post('/fridges', (request, response) => {
    const id = insertFridge(db, parseFridgeInput(request.body ?? {}));
    response.status(201).json({ id });
  });

  router.put('/fridges/:id', (request, response) => {
    if (!updateFridge(db, requireId(request.params.id), parseFridgeInput(request.body ?? {}))) {
      throw new HttpError(404, 'Fridge not found');
    }
    response.status(204).end();
  });

  router.delete('/fridges/:id', (request, response) => {
    if (!deleteFridge(db, requireId(request.params.id))) {
      throw new HttpError(404, 'Fridge not found');
    }
    response.status(204).end();
  });

  router.put('/loggers/:id', (request, response) => {
    const unit = request.body?.unit;
    if (unit !== 'C' && unit !== 'F') {
      throw new HttpError(400, 'Unit must be C or F');
    }
    saveLogger(db, requireLoggerId(request.params.id), unit);
    response.status(204).end();
  });

  router.post('/assignments', (request, response) => {
    const body = request.body ?? {};
    const fridgeId = requireId(body.fridgeId);
    if (getFridge(db, fridgeId) === undefined) {
      throw new HttpError(404, 'Fridge not found');
    }
    const start = parseTimestamp(String(body.start ?? ''));
    if (start === null) {
      throw new HttpError(400, 'Start must be a date and time');
    }
    assignLogger(db, requireLoggerId(body.loggerId), fridgeId, start);
    response.status(201).end();
  });

  return router;
}
