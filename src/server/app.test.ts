import request from 'supertest';
import type { Express } from 'express';
import type { FridgePage, Overview, Report, SettingsData, UploadResult } from '../shared/types.ts';
import { createApp } from './app.ts';
import { openDb } from './db.ts';

let app: Express;

async function addFridge(branch: string, name: string, limitC = 5): Promise<number> {
  const response = await request(app).post('/api/fridges').send({ branch, name, limitC });
  expect(response.status).toBe(201);
  return response.body.id;
}

async function assign(loggerId: string, fridgeId: number, start: string): Promise<void> {
  const response = await request(app).post('/api/assignments').send({ loggerId, fridgeId, start });
  expect(response.status).toBe(201);
}

async function upload(
  files: { name: string; content: string; loggerId?: string }[],
  dryRun = false,
): Promise<UploadResult> {
  const response = await request(app)
    .post(`/api/uploads${dryRun ? '?dryRun=true' : ''}`)
    .send({ files });
  expect(response.status).toBe(200);
  return response.body;
}

const csv = (rows: [string, string | number][]): string =>
  ['Time,Temp', ...rows.map(([time, temp]) => `${time},${temp}`)].join('\n');

beforeEach(() => {
  app = createApp(openDb(':memory:'));
});

describe('settings', () => {
  it('creates fridges and reuses the spelling of an existing branch', async () => {
    await addFridge('Tel Aviv', 'Walk-in');
    await addFridge('  tel aviv ', 'Display 2');
    const settings: SettingsData = (await request(app).get('/api/settings')).body;
    expect(settings.fridges.map((fridge) => fridge.branch)).toEqual(['Tel Aviv', 'Tel Aviv']);
  });

  it('refuses the same fridge twice', async () => {
    await addFridge('Haifa', 'Dairy');
    const response = await request(app)
      .post('/api/fridges')
      .send({ branch: 'Haifa', name: 'dairy', limitC: 5 });
    expect(response.status).toBe(409);
  });

  it('rejects a fridge without a name', async () => {
    const response = await request(app).post('/api/fridges').send({ branch: 'Haifa', name: '' });
    expect(response.status).toBe(400);
  });

  it('updates a fridge limit and a logger unit', async () => {
    const id = await addFridge('Haifa', 'Dairy');
    await request(app)
      .put(`/api/fridges/${id}`)
      .send({ branch: 'Haifa', name: 'Dairy', limitC: 4 });
    await request(app).put('/api/loggers/TL-0231').send({ unit: 'F' });
    const settings: SettingsData = (await request(app).get('/api/settings')).body;
    expect(settings.fridges[0].limitC).toBe(4);
    expect(settings.loggers).toEqual([{ id: 'TL-0231', unit: 'F', fridgeId: null }]);
  });
});

describe('uploads', () => {
  it('previews a file without saving it', async () => {
    const fridgeId = await addFridge('Jerusalem', 'Dairy');
    await assign('TL-0512', fridgeId, '2026-09-01T00:00');
    const file = {
      name: 'TL-0512.csv',
      content: csv([
        ['2026-09-14 06:00', 3.8],
        ['2026-09-14 06:15', 3.9],
        ['2026-09-14 06:15', 3.9],
        ['2026-09-14 08:30', 4.0],
      ]),
    };

    const result = await upload([file], true);

    expect(result.files[0]).toMatchObject({
      fileName: 'TL-0512.csv',
      loggerId: 'TL-0512',
      unit: 'C',
      fridges: [{ id: fridgeId, branch: 'Jerusalem', name: 'Dairy' }],
      readingCount: 3,
      newReadingCount: 3,
      savedCount: 0,
      first: '2026-09-14T06:00:00',
      last: '2026-09-14T08:30:00',
    });
    expect(result.files[0].problems).toEqual([
      '1 duplicate row skipped',
      'No data for 2 h 15 m from Mon 14/09 06:15',
    ]);
    const page: FridgePage = (await request(app).get(`/api/fridges/${fridgeId}`)).body;
    expect(page.readings).toEqual([]);
  });

  it('saves readings once, even when the same file is uploaded again', async () => {
    const fridgeId = await addFridge('Jerusalem', 'Dairy');
    await assign('TL-0512', fridgeId, '2026-09-01T00:00');
    const file = { name: 'TL-0512.csv', content: csv([['2026-09-14 06:00', 3.8]]) };

    expect((await upload([file])).files[0].savedCount).toBe(1);
    const again = (await upload([file])).files[0];

    expect(again.savedCount).toBe(0);
    expect(again.newReadingCount).toBe(0);
  });

  it('stores °F loggers in °C', async () => {
    const fridgeId = await addFridge('Haifa', 'Dairy');
    await request(app).put('/api/loggers/TL-0231').send({ unit: 'F' });
    await assign('TL-0231', fridgeId, '2026-09-01T00:00');
    const content = ['14/09/2026 06:00;38.3', '14/09/2026 06:15;39.0', '14/09/2026 06:30;ERR'].join(
      '\n',
    );

    const preview = (await upload([{ name: 'TL-0231.csv', content }])).files[0];

    expect(preview.unit).toBe('F');
    expect(preview.problems).toEqual(['1 error reading (ERR)']);
    const page: FridgePage = (await request(app).get(`/api/fridges/${fridgeId}`)).body;
    expect(page.readings).toEqual([
      { ts: '2026-09-14T06:00:00', tempC: 3.5 },
      { ts: '2026-09-14T06:15:00', tempC: 3.9 },
      { ts: '2026-09-14T06:30:00', tempC: null },
    ]);
  });

  it('lets the file header unit win over the logger setting', async () => {
    const content = 'Time,Temp (°F)\n2026-09-14 06:00,41\n';
    const preview = (await upload([{ name: 'TL-0700.csv', content }], true)).files[0];
    expect(preview.unit).toBe('F');
    expect(preview.unitSource).toBe('file');
  });

  it('warns when the values look like the wrong unit', async () => {
    const content = csv([['2026-09-14 06:00', 38.3]]);
    const preview = (await upload([{ name: 'TL-0231.csv', content }], true)).files[0];
    expect(preview.problems).toContain(
      'Values look like °F but the logger is set to °C: check its unit in Settings',
    );
  });

  it('asks for the logger when the file does not say, and uses the one picked', async () => {
    const content = csv([['2026-09-14 06:00', 3.8]]);
    const unknown = (await upload([{ name: 'export.csv', content }])).files[0];
    expect(unknown.loggerId).toBeNull();
    expect(unknown.savedCount).toBe(0);
    expect(unknown.problems).toContain('Logger not found in the file: choose one');

    const picked = (await upload([{ name: 'export.csv', content, loggerId: 'tl-0512' }])).files[0];
    expect(picked.loggerId).toBe('TL-0512');
    expect(picked.savedCount).toBe(1);
  });

  it('keeps readings of a logger that is not in a fridge yet, and says so', async () => {
    const content = csv([['2026-09-14 06:00', 3.8]]);
    const preview = (await upload([{ name: 'TL-0999.csv', content }])).files[0];
    expect(preview.savedCount).toBe(1);
    expect(preview.fridges).toEqual([]);
    expect(preview.problems).toContain(
      'Logger TL-0999 is not in a fridge for these dates: assign it in Settings',
    );
  });

  it('reports a file with no readings', async () => {
    const preview = (await upload([{ name: 'TL-0512.csv', content: 'hello' }], true)).files[0];
    expect(preview.readingCount).toBe(0);
    expect(preview.problems).toContain('No readings found in this file');
  });
});

describe('a logger moved to another fridge (TL-0417, Tel Aviv)', () => {
  it('splits its readings between the two fridges at the move', async () => {
    const walkIn = await addFridge('Tel Aviv', 'Walk-in');
    const display = await addFridge('Tel Aviv', 'Display 2');
    await assign('TL-0417', walkIn, '2026-09-01T00:00');
    await assign('TL-0417', display, '2026-09-17T06:00');

    const preview = (
      await upload([
        {
          name: 'TL-0417.csv',
          content: csv([
            ['2026-09-14 06:00', 4.1],
            ['2026-09-17 06:00', 3.7],
          ]),
        },
      ])
    ).files[0];

    expect(preview.fridges.map((fridge) => fridge.name)).toEqual(['Walk-in', 'Display 2']);
    const walkInPage: FridgePage = (await request(app).get(`/api/fridges/${walkIn}`)).body;
    const displayPage: FridgePage = (await request(app).get(`/api/fridges/${display}`)).body;
    expect(walkInPage.readings.map((reading) => reading.tempC)).toEqual([4.1]);
    expect(displayPage.readings.map((reading) => reading.tempC)).toEqual([3.7]);
    expect(walkInPage.loggerHistory).toEqual([
      { loggerId: 'TL-0417', start: '2026-09-01T00:00:00', end: '2026-09-17T06:00:00' },
    ]);
    expect(displayPage.loggerHistory).toEqual([
      { loggerId: 'TL-0417', start: '2026-09-17T06:00:00', end: null },
    ]);
  });
});

describe('overview and report', () => {
  beforeEach(async () => {
    const jerusalem = await addFridge('Jerusalem', 'Dairy');
    const rishon = await addFridge('Rishon LeZion', 'Cream cakes');
    await addFridge('Rishon LeZion', 'Drinks');
    await assign('TL-0512', jerusalem, '2026-09-01T00:00');
    await assign('TL-0388', rishon, '2026-09-01T00:00');
    await upload([
      {
        name: 'TL-0512.csv',
        content: csv([
          ['2026-09-14 06:00', 3.8],
          ['2026-09-14 06:15', 3.9],
        ]),
      },
      {
        name: 'TL-0388.csv',
        content: csv([
          ['2026-09-14 06:00', 4.6],
          ['2026-09-14 06:15', 5.4],
          ['2026-09-14 06:30', 6.3],
          ['2026-09-14 06:45', 7.1],
        ]),
      },
    ]);
  });

  it('groups fridges by branch, worst first, over the last 7 days of data', async () => {
    const overview: Overview = (await request(app).get('/api/overview')).body;
    expect(overview.period).toEqual({ from: '2026-09-08', to: '2026-09-14' });
    expect(
      overview.branches.map((branch) => [
        branch.branch,
        branch.fridges.map((fridge) => `${fridge.name}:${fridge.analysis.status}`),
      ]),
    ).toEqual([
      ['Rishon LeZion', ['Cream cakes:red', 'Drinks:grey']],
      ['Jerusalem', ['Dairy:green']],
    ]);
  });

  it('lists excursions per fridge for the inspector, filtered by branch and dates', async () => {
    const report: Report = (
      await request(app).get('/api/report?from=2026-09-14&to=2026-09-14&branch=Rishon LeZion')
    ).body;
    expect(report.period).toEqual({ from: '2026-09-14', to: '2026-09-14' });
    expect(report.fridges.map((fridge) => fridge.name)).toEqual(['Cream cakes', 'Drinks']);
    expect(report.fridges[0].analysis.excursions[0]).toMatchObject({
      start: '2026-09-14T06:15:00',
      peakC: 7.1,
    });

    const empty: Report = (await request(app).get('/api/report?from=2026-09-15&to=2026-09-20'))
      .body;
    expect(empty.fridges.every((fridge) => fridge.analysis.status === 'grey')).toBe(true);
  });

  it('rejects a bad date range', async () => {
    const response = await request(app).get('/api/report?from=yesterday&to=2026-09-14');
    expect(response.status).toBe(400);
  });

  it('returns 404 for an unknown fridge', async () => {
    expect((await request(app).get('/api/fridges/999')).status).toBe(404);
  });
});
