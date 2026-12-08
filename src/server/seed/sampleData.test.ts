import request from 'supertest';
import type { FridgeInfo, FridgePage, LoggerInfo, Overview } from '../../shared/types.ts';
import { createApp } from '../app.ts';
import { openDb } from '../db.ts';
import { sampleUploads } from './sampleFiles.ts';
import { loadSampleData, seedIfEmpty } from './seed.ts';

describe('seed', () => {
  it('sets up only what the email names, once, with TL-0417 moved to Display 2', async () => {
    const db = openDb(':memory:');
    seedIfEmpty(db);
    seedIfEmpty(db);
    const app = createApp(db);
    const settings = {
      fridges: (await request(app).get('/api/fridges')).body as FridgeInfo[],
      loggers: (await request(app).get('/api/loggers')).body as LoggerInfo[],
    };

    expect(settings.fridges.map((fridge) => `${fridge.branch} / ${fridge.name}`).sort()).toEqual([
      'Haifa / Dairy',
      'Jerusalem / Dairy',
      'Rishon LeZion / Cream cakes',
      'Tel Aviv / Display 2',
      'Tel Aviv / Walk-in',
    ]);
    expect(settings.loggers.map((logger) => logger.id).sort()).toEqual([
      'TL-0231',
      'TL-0388',
      'TL-0417',
      'TL-0512',
    ]);
    const byName = (branch: string, name: string) =>
      settings.fridges.find((fridge) => fridge.branch === branch && fridge.name === name);
    expect(byName('Tel Aviv', 'Display 2')?.loggerId).toBe('TL-0417');
    expect(byName('Tel Aviv', 'Walk-in')?.loggerId).toBeNull();
    expect(settings.loggers.find((logger) => logger.id === 'TL-0231')?.unit).toBe('F');
  });
});

describe("the rows of Summer's email, uploaded", () => {
  it('is four logger files, one per logger in the email', () => {
    expect(sampleUploads().map((file) => file.name)).toEqual([
      'TL-0512.csv',
      'TL-0417.csv',
      'TL-0231.csv',
      'TL-0388.csv',
    ]);
  });

  it('shows every case in the email with the right colour', async () => {
    const db = openDb(':memory:');
    seedIfEmpty(db);
    const app = createApp(db);

    const upload = await request(app).post('/api/uploads').send({ files: sampleUploads() });
    expect(upload.status).toBe(200);

    const overview: Overview = (await request(app).get('/api/overview')).body;
    const fridges = overview.branches.flatMap((branch) => branch.fridges);
    const status = Object.fromEntries(
      fridges.map((fridge) => [`${fridge.branch} / ${fridge.name}`, fridge.analysis.status]),
    );
    expect(overview.period).toEqual({ from: '2026-09-11', to: '2026-09-17' });
    expect(status).toEqual({
      'Rishon LeZion / Cream cakes': 'red', // 4.6 → 5.4 → 6.3 → 7.1, still above at the last reading
      'Jerusalem / Dairy': 'amber', // no reading from 06:15 to 08:30
      'Haifa / Dairy': 'amber', // ERR, and 38.3 °F read as 3.5 °C
      'Tel Aviv / Walk-in': 'amber', // the 9.4 spike is a door opening, but TL-0417 moved out
      'Tel Aviv / Display 2': 'green', // TL-0417 on the 17th
    });
    expect(overview.branches[0].fridges[0].name).toBe('Cream cakes');

    const haifa = fridges.find((fridge) => fridge.branch === 'Haifa');
    const page: FridgePage = (await request(app).get(`/api/fridges/${haifa?.id}/readings`)).body;
    expect(page.readings.map((reading) => reading.tempC)).toEqual([3.5, 3.9, null]);
  });
});

describe('loadSampleData', () => {
  it('loads the rows of the email into an empty database, and again without adding anything', () => {
    const db = openDb(':memory:');

    // 16 rows in the email, minus the repeated TL-0512 06:15 row.
    expect(loadSampleData(db)).toBe(15);
    expect(loadSampleData(db)).toBe(0);
  });
});
