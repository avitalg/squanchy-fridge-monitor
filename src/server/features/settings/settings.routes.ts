import { type RequestHandler, Router } from 'express';
import { formatDateTime } from '../../../shared/format.ts';
import type { Unit } from '../../../shared/types.ts';
import type { Db } from '../../db.ts';
import { DEFAULT_LIMIT_C } from '../../domain/config.ts';
import { parseTimestamp } from '../../domain/parseTimestamp.ts';
import { HttpError, onlyAllow, requireId, requireLoggerId, requireText } from '../../http.ts';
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
  latestAssignmentStart,
  listLoggers,
  saveLogger,
} from './loggers.repository.ts';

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

function findFridge(db: Db, id: number) {
  const fridge = getFridge(db, id);
  if (fridge === undefined) {
    throw new HttpError(404, 'Fridge not found');
  }
  return fridge;
}

function listFridgesHandler(db: Db): RequestHandler {
  return (_request, response) => {
    response.json(listFridges(db));
  };
}

function readFridgeHandler(db: Db): RequestHandler {
  return (request, response) => {
    response.json(findFridge(db, requireId(request.params.id)));
  };
}

function createFridgeHandler(db: Db): RequestHandler {
  return (request, response) => {
    const id = insertFridge(db, parseFridgeInput(request.body ?? {}));
    response.status(201).location(`${request.baseUrl}/fridges/${id}`).json(findFridge(db, id));
  };
}

function updateFridgeHandler(db: Db): RequestHandler {
  return (request, response) => {
    const id = requireId(request.params.id);
    if (!updateFridge(db, id, parseFridgeInput(request.body ?? {}))) {
      throw new HttpError(404, 'Fridge not found');
    }
    response.status(204).end();
  };
}

function deleteFridgeHandler(db: Db): RequestHandler {
  return (request, response) => {
    if (!deleteFridge(db, requireId(request.params.id))) {
      throw new HttpError(404, 'Fridge not found');
    }
    response.status(204).end();
  };
}

function readLoggerHandler(db: Db): RequestHandler {
  return (request, response) => {
    const logger = getLogger(db, requireLoggerId(request.params.id));
    if (logger === undefined) {
      throw new HttpError(404, 'Logger not found');
    }
    response.json(logger);
  };
}

function requireUnit(value: unknown): Unit {
  if (value !== 'C' && value !== 'F') {
    throw new HttpError(400, 'Unit must be C or F');
  }
  return value;
}

/** Creates the logger when it is new (201) or changes its unit (204). */
function saveLoggerHandler(db: Db): RequestHandler {
  return (request, response) => {
    const id = requireLoggerId(request.params.id);
    const isNew = getLogger(db, id) === undefined;
    saveLogger(db, id, requireUnit(request.body?.unit));
    if (isNew) {
      response.status(201).json(getLogger(db, id));
      return;
    }
    response.status(204).end();
  };
}

function assignmentStart(value: unknown): string {
  const start = parseTimestamp(String(value ?? ''));
  if (start === null) {
    throw new HttpError(400, 'Start must be a date and time');
  }
  return start;
}

/** The path exists; it's the fridge named in the body that doesn't, so 422 rather than 404. */
function requireFridge(db: Db, fridgeId: number): void {
  if (getFridge(db, fridgeId) === undefined) {
    throw new HttpError(422, `Fridge ${fridgeId} does not exist`);
  }
}

function newAssignmentId(db: Db, body: Record<string, unknown>): number {
  const fridgeId = requireId(body.fridgeId);
  requireFridge(db, fridgeId);
  const loggerId = requireLoggerId(body.loggerId);
  const start = assignmentStart(body.start);
  // Moving into the past would end or overlap assignments that already have readings.
  const latest = latestAssignmentStart(db, loggerId, fridgeId);
  if (latest !== null && start <= latest) {
    throw new HttpError(
      409,
      `This move must come after ${formatDateTime(latest, { withYear: true })}`,
    );
  }
  return assignLogger(db, loggerId, fridgeId, start);
}

function createAssignmentHandler(db: Db): RequestHandler {
  return (request, response) => {
    const id = newAssignmentId(db, request.body ?? {});
    const assignment = getAssignment(db, id);
    response.status(201).location(`${request.baseUrl}/assignments/${id}`).json(assignment);
  };
}

function readAssignmentHandler(db: Db): RequestHandler {
  return (request, response) => {
    const assignment = getAssignment(db, requireId(request.params.id));
    if (assignment === undefined) {
      throw new HttpError(404, 'Assignment not found');
    }
    response.json(assignment);
  };
}

function listLoggersHandler(db: Db): RequestHandler {
  return (_request, response) => {
    response.json(listLoggers(db));
  };
}

function mountFridges(router: Router, db: Db): void {
  router
    .route('/fridges')
    .get(listFridgesHandler(db))
    .post(createFridgeHandler(db))
    .all(onlyAllow('GET', 'POST'));
  router
    .route('/fridges/:id')
    .get(readFridgeHandler(db))
    .put(updateFridgeHandler(db))
    .delete(deleteFridgeHandler(db))
    .all(onlyAllow('GET', 'PUT', 'DELETE'));
}

function mountLoggers(router: Router, db: Db): void {
  router.route('/loggers').get(listLoggersHandler(db)).all(onlyAllow('GET'));
  router
    .route('/loggers/:id')
    .get(readLoggerHandler(db))
    .put(saveLoggerHandler(db))
    .all(onlyAllow('GET', 'PUT'));
}

function mountAssignments(router: Router, db: Db): void {
  router.route('/assignments').post(createAssignmentHandler(db)).all(onlyAllow('POST'));
  router.route('/assignments/:id').get(readAssignmentHandler(db)).all(onlyAllow('GET'));
}

export function settingsRouter(db: Db): Router {
  const router = Router();
  mountFridges(router, db);
  mountLoggers(router, db);
  mountAssignments(router, db);
  return router;
}
