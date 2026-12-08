import { Router } from 'express';
import { formatDateTime } from '../../../shared/format.ts';
import type { Db } from '../../db.ts';
import {
  DEFAULT_LIMIT_C,
  MAX_LIMIT_C,
  MAX_MOVE_DAYS_AFTER_NEWEST_READING,
  MAX_NAME_LENGTH,
  MIN_LIMIT_C,
} from '../../domain/config.ts';
import { parseTimestamp } from '../../domain/parseTimestamp.ts';
import { HttpError, onlyAllow, requireId, requireLoggerId, requireText } from '../../http.ts';
import { newestReadingTs } from '../readings/readings.repository.ts';
import {
  type FridgeInput,
  deleteFridge,
  getFridge,
  insertFridge,
  listFridges,
  updateFridge,
} from './fridges.repository.ts';
import {
  assignLogger,
  getAssignment,
  getLogger,
  getOpenAssignment,
  latestAssignmentStart,
  latestEndBefore,
  listLoggers,
  saveLogger,
  setAssignmentStart,
} from './loggers.repository.ts';

function parseFridgeInput(body: Record<string, unknown>): FridgeInput {
  const limitC = body.limitC === undefined ? DEFAULT_LIMIT_C : body.limitC;
  // Only a real number is a limit: Number(null), Number('') and Number(false) are 0.
  if (
    typeof limitC !== 'number' ||
    !Number.isFinite(limitC) ||
    limitC < MIN_LIMIT_C ||
    limitC > MAX_LIMIT_C
  ) {
    throw new HttpError(400, `Limit must be between ${MIN_LIMIT_C} and ${MAX_LIMIT_C}°C`);
  }
  return {
    branch: requireText(body.branch, 'Branch', MAX_NAME_LENGTH),
    name: requireText(body.name, 'Fridge name', MAX_NAME_LENGTH),
    limitC,
  };
}

export function settingsRouter(db: Db): Router {
  const router = Router();

  const findFridge = (id: number) => {
    const fridge = getFridge(db, id);
    if (fridge === undefined) {
      throw new HttpError(404, 'Fridge not found');
    }
    return fridge;
  };

  router
    .route('/fridges')
    .get((_request, response) => {
      response.json(listFridges(db));
    })
    .post((request, response) => {
      const id = insertFridge(db, parseFridgeInput(request.body ?? {}));
      response.status(201).location(`${request.baseUrl}/fridges/${id}`).json(findFridge(id));
    })
    .all(onlyAllow('GET', 'POST'));

  router
    .route('/fridges/:id')
    .get((request, response) => {
      response.json(findFridge(requireId(request.params.id)));
    })
    .put((request, response) => {
      if (!updateFridge(db, requireId(request.params.id), parseFridgeInput(request.body ?? {}))) {
        throw new HttpError(404, 'Fridge not found');
      }
      response.status(204).end();
    })
    .delete((request, response) => {
      if (!deleteFridge(db, requireId(request.params.id))) {
        throw new HttpError(404, 'Fridge not found');
      }
      response.status(204).end();
    })
    .all(onlyAllow('GET', 'PUT', 'DELETE'));

  router
    .route('/loggers')
    .get((_request, response) => {
      response.json(listLoggers(db));
    })
    .all(onlyAllow('GET'));

  router
    .route('/loggers/:id')
    .get((request, response) => {
      const logger = getLogger(db, requireLoggerId(request.params.id));
      if (logger === undefined) {
        throw new HttpError(404, 'Logger not found');
      }
      response.json(logger);
    })
    // PUT creates the logger when it is new (201) or changes its unit (204).
    .put((request, response) => {
      const unit = request.body?.unit;
      if (unit !== 'C' && unit !== 'F') {
        throw new HttpError(400, 'Unit must be C or F');
      }
      const id = requireLoggerId(request.params.id);
      const isNew = getLogger(db, id) === undefined;
      saveLogger(db, id, unit);
      if (isNew) {
        response.status(201).json(getLogger(db, id));
        return;
      }
      response.status(204).end();
    })
    .all(onlyAllow('GET', 'PUT'));

  router
    .route('/assignments')
    .post((request, response) => {
      const body = request.body ?? {};
      const fridgeId = requireId(body.fridgeId);
      // The URL exists; it's the fridge named in the body that doesn't, so 422 rather than 404.
      if (getFridge(db, fridgeId) === undefined) {
        throw new HttpError(422, `Fridge ${fridgeId} does not exist`);
      }
      const loggerId = requireLoggerId(body.loggerId);
      const start = parseTimestamp(String(body.start ?? ''));
      if (start === null) {
        throw new HttpError(400, 'Start must be a date and time');
      }
      // There is no way to undo a move, and one dated years ahead would block every later one.
      const newest = newestReadingTs(db);
      if (
        newest !== null &&
        Date.parse(`${start}Z`) - Date.parse(`${newest}Z`) >
          MAX_MOVE_DAYS_AFTER_NEWEST_READING * 24 * 60 * 60 * 1000
      ) {
        throw new HttpError(
          400,
          `That is more than ${MAX_MOVE_DAYS_AFTER_NEWEST_READING} days after the newest reading (${formatDateTime(newest, { withYear: true })}): check the date`,
        );
      }
      // Putting the logger in the fridge it is already in, from an earlier time, corrects the
      // date it was put in. The form starts at "now", so this is how a late upload gets fixed.
      const open = getOpenAssignment(db, loggerId, fridgeId);
      if (open !== undefined && start < open.start) {
        const endedAt = latestEndBefore(db, open);
        if (endedAt !== null && start < endedAt) {
          throw new HttpError(
            409,
            `This move must come after ${formatDateTime(endedAt, { withYear: true })}`,
          );
        }
        setAssignmentStart(db, open.id, start);
        response.json(getAssignment(db, open.id));
        return;
      }
      // A move into the past would end or overlap assignments that already have readings.
      const latest = latestAssignmentStart(db, loggerId, fridgeId);
      if (latest !== null && start <= latest) {
        throw new HttpError(
          409,
          `This move must come after ${formatDateTime(latest, { withYear: true })}`,
        );
      }
      const id = assignLogger(db, loggerId, fridgeId, start);
      response
        .status(201)
        .location(`${request.baseUrl}/assignments/${id}`)
        .json(getAssignment(db, id));
    })
    .all(onlyAllow('POST'));

  router
    .route('/assignments/:id')
    .get((request, response) => {
      const assignment = getAssignment(db, requireId(request.params.id));
      if (assignment === undefined) {
        throw new HttpError(404, 'Assignment not found');
      }
      response.json(assignment);
    })
    .all(onlyAllow('GET'));

  return router;
}
