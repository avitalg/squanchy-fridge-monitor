import { STATUS_CODES } from 'node:http';
import type { ErrorRequestHandler, RequestHandler, Response } from 'express';
import { findLoggerId } from './domain/parseLoggerFile.ts';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

/** An error response as RFC 9457 problem details: `{ type, title, status, detail }`. */
function sendProblem(response: Response, status: number, detail: string): void {
  response
    .status(status)
    .type('application/problem+json')
    .json({ type: 'about:blank', title: STATUS_CODES[status] ?? 'Error', status, detail });
}

export function requireText(value: unknown, field: string, maxLength?: number): string {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (text === '') {
    throw new HttpError(400, `${field} is required`);
  }
  if (maxLength !== undefined && text.length > maxLength) {
    throw new HttpError(400, `${field} must be at most ${maxLength} characters`);
  }
  return text;
}

export function requireId(value: unknown): number {
  const id = Number(value);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'Invalid id');
  }
  return id;
}

export function requireLoggerId(value: unknown): string {
  const id = findLoggerId(typeof value === 'string' ? value : '');
  if (id === null) {
    throw new HttpError(400, 'Logger IDs look like TL-0512');
  }
  return id;
}

/**
 * The last handler of a route, `router.route(path).get(…).all(onlyAllow('GET'))`:
 * OPTIONS lists the methods the path supports, any other method gets 405.
 */
export function onlyAllow(...methods: string[]): RequestHandler {
  const allow = methods.flatMap((method) => (method === 'GET' ? ['GET', 'HEAD'] : [method]));
  return (request, response) => {
    response.set('Allow', allow.join(', '));
    if (request.method === 'OPTIONS') {
      response.status(204).end();
      return;
    }
    throw new HttpError(405, `${request.method} is not allowed here`);
  };
}

export const requireJsonBody: RequestHandler = (request, _response, next) => {
  if (request.is('application/json') === false) {
    throw new HttpError(415, 'Send the body as JSON (Content-Type: application/json)');
  }
  next();
};

export const notFound: RequestHandler = (request) => {
  throw new HttpError(404, `Nothing at ${request.originalUrl}`);
};

function bodyProblem(error: unknown): { status: number; detail: string } | null {
  const { status, type } = error as { status?: unknown; type?: unknown };
  if (type === 'entity.parse.failed') {
    return { status: 400, detail: 'The body is not valid JSON' };
  }
  if (type === 'entity.too.large') {
    return { status: 413, detail: 'Too much to upload at once: send fewer files' };
  }
  if (typeof status === 'number' && status >= 400 && status < 500) {
    return { status, detail: STATUS_CODES[status] ?? 'Bad request' };
  }
  return null;
}

function knownProblem(error: unknown): { status: number; detail: string } | null {
  if (error instanceof HttpError) {
    return { status: error.status, detail: error.message };
  }
  if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
    return { status: 409, detail: 'That already exists' };
  }
  return bodyProblem(error);
}

/** One place that turns any error into a problem-details response. */
export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  const problem = knownProblem(error);
  if (problem === null) {
    console.error(error);
    sendProblem(response, 500, 'Something went wrong');
    return;
  }
  sendProblem(response, problem.status, problem.detail);
};
