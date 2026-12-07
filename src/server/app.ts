import express, { type Express } from 'express';

export function createApp(_db: unknown): Express {
  return express();
}
