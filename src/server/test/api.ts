import request from 'supertest';
import type { Express } from 'express';
import type { UploadFileInput, UploadResult } from '../../shared/types.ts';
import { createApp } from '../app.ts';
import { openDb } from '../db.ts';

export interface TestApi {
  app: Express;
  addFridge: (branch: string, name: string, limitC?: number) => Promise<number>;
  assign: (loggerId: string, fridgeId: number, start: string) => Promise<void>;
  upload: (files: UploadFileInput[], dryRun?: boolean) => Promise<UploadResult>;
}

function addFridge(app: Express): TestApi['addFridge'] {
  return async (branch, name, limitC = 5) => {
    const response = await request(app).post('/api/fridges').send({ branch, name, limitC });
    expect(response.status).toBe(201);
    return response.body.id;
  };
}

function assign(app: Express): TestApi['assign'] {
  return async (loggerId, fridgeId, start) => {
    const response = await request(app)
      .post('/api/assignments')
      .send({ loggerId, fridgeId, start });
    expect(response.status).toBe(201);
  };
}

function upload(app: Express): TestApi['upload'] {
  return async (files, dryRun = false) => {
    const response = await request(app)
      .post(`/api/uploads${dryRun ? '?dryRun=true' : ''}`)
      .send({ files });
    expect(response.status).toBe(200);
    return response.body;
  };
}

/** A fresh app on an empty in-memory database, with shortcuts for common setup calls. */
export function createTestApi(): TestApi {
  const app = createApp(openDb(':memory:'));
  return { app, addFridge: addFridge(app), assign: assign(app), upload: upload(app) };
}

/** A logger file with a `Time,Temp` header. */
export const csv = (rows: [string, string | number][]): string =>
  ['Time,Temp', ...rows.map(([time, temp]) => `${time},${temp}`)].join('\n');
