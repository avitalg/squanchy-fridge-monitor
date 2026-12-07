import type { ErrorRequestHandler } from 'express';
import { findLoggerId } from './domain/parseLoggerFile.ts';

export class HttpError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export function requireText(value: unknown, field: string): string {
  const text = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (text === '') {
    throw new HttpError(400, `${field} is required`);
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

/** One place that turns any error into a JSON response. */
export const errorHandler: ErrorRequestHandler = (error, _request, response, _next) => {
  if (error instanceof HttpError) {
    response.status(error.status).json({ error: error.message });
    return;
  }
  if (error instanceof Error && error.message.includes('UNIQUE constraint failed')) {
    response.status(409).json({ error: 'That already exists' });
    return;
  }
  const status = (error as { status?: unknown }).status;
  if (typeof status === 'number' && status >= 400 && status < 500) {
    response.status(status).json({ error: 'Bad request' });
    return;
  }
  console.error(error);
  response.status(500).json({ error: 'Something went wrong' });
};
