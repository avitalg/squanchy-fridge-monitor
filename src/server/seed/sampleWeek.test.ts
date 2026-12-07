import request from 'supertest';
import type { FridgeInfo, LoggerInfo, Overview } from '../../shared/types.ts';
import { createApp } from '../app.ts';
import { openDb } from '../db.ts';
import { generateSampleFiles } from './sampleFiles.ts';
import { seedIfEmpty } from './seed.ts';

describe('seed', () => {
  it('sets up 12 branches once, with TL-0417 moved to Display 2', async () => {
    const db = openDb(':memory:');
    seedIfEmpty(db);
    seedIfEmpty(db);
    const app = createApp(db);
    const settings = {
      fridges: (await request(app).get('/api/fridges')).body as FridgeInfo[],
      loggers: (await request(app).get('/api/loggers')).body as LoggerInfo[],
    };

    expect(new Set(settings.fridges.map((fridge) => fridge.branch)).size).toBe(12);
    const byName = (branch: string, name: string) =>
      settings.fridges.find((fridge) => fridge.branch === branch && fridge.name === name);
    expect(byName('Tel Aviv', 'Display 2')?.loggerId).toBe('TL-0417');
    expect(byName('Tel Aviv', 'Walk-in')?.loggerId).toBeNull();
    expect(settings.loggers.find((logger) => logger.id === 'TL-0231')?.unit).toBe('F');
  });
});

describe('the sample week, uploaded', () => {
  it('shows every case from the email with the right colour', async () => {
    const db = openDb(':memory:');
    seedIfEmpty(db);
    const app = createApp(db);
    const files = generateSampleFiles().map((file) =>
      file.name === 'export (3).csv' ? { ...file, loggerId: 'TL-0702' } : file,
    );

    const upload = await request(app).post('/api/uploads').send({ files });
    expect(upload.status).toBe(200);

    const overview: Overview = (await request(app).get('/api/overview')).body;
    const status = Object.fromEntries(
      overview.branches.flatMap((branch) =>
        branch.fridges.map((fridge) => [
          `${branch.branch} / ${fridge.name}`,
          fridge.analysis.status,
        ]),
      ),
    );
    expect(overview.period).toEqual({ from: '2026-09-14', to: '2026-09-20' });
    expect(status).toMatchObject({
      'Rishon LeZion / Cream cakes': 'red', // slowly warmed past 5°C for hours
      'Beersheba / Walk-in': 'red', // compressor failure overnight
      'Rishon LeZion / Dairy': 'amber', // warming, not over the limit yet
      'Jerusalem / Dairy': 'amber', // the 2 h 15 m gap
      'Netanya / Dairy': 'amber', // battery died for 5 hours
      'Haifa / Dairy': 'amber', // ERR readings, stored in °C
      'Tel Aviv / Walk-in': 'amber', // spike only, but no logger since TL-0417 moved out
      'Tel Aviv / Display 2': 'green', // logger moved in on the 17th
      'Holon / Dairy': 'green', // file with no logger in it, picked by hand
      'Eilat / Dairy': 'grey', // no file this week
    });
    expect(overview.branches[0].fridges[0].analysis.status).toBe('red');
  });
});
