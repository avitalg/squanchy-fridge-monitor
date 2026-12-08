import request from 'supertest';
import type { FridgePage } from '../../../shared/types.ts';
import { type TestApi, createTestApi, csv } from '../../test/api.ts';

let api: TestApi;

beforeEach(() => {
  api = createTestApi();
});

describe('uploads', () => {
  it('previews a file without saving it', async () => {
    const fridgeId = await api.addFridge('Jerusalem', 'Dairy');
    await api.assign('TL-0512', fridgeId, '2026-09-01T00:00');
    const file = {
      name: 'TL-0512.csv',
      content: csv([
        ['2026-09-14 06:00', 3.8],
        ['2026-09-14 06:15', 3.9],
        ['2026-09-14 06:15', 3.9],
        ['2026-09-14 08:30', 4.0],
      ]),
    };

    const result = await api.upload([file], true);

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
    const page: FridgePage = (await request(api.app).get(`/api/fridges/${fridgeId}/readings`)).body;
    expect(page.readings).toEqual([]);
  });

  it('saves readings once, even when the same file is uploaded again', async () => {
    const fridgeId = await api.addFridge('Jerusalem', 'Dairy');
    await api.assign('TL-0512', fridgeId, '2026-09-01T00:00');
    const file = { name: 'TL-0512.csv', content: csv([['2026-09-14 06:00', 3.8]]) };

    expect((await api.upload([file])).files[0].savedCount).toBe(1);
    const again = (await api.upload([file])).files[0];

    expect(again.savedCount).toBe(0);
    expect(again.newReadingCount).toBe(0);
    expect(again.differentCount).toBe(0);
  });

  // Picking the wrong logger for a file: same times, other values. Not "already saved".
  it('flags readings that clash with saved ones and keeps the saved ones', async () => {
    const fridgeId = await api.addFridge('Jerusalem', 'Dairy');
    await api.assign('TL-0512', fridgeId, '2026-09-01T00:00');
    const saved = csv([
      ['2026-09-14 06:00', 3.8],
      ['2026-09-14 06:15', 3.9],
    ]);
    await api.upload([{ name: 'TL-0512.csv', content: saved }]);

    const other = csv([
      ['2026-09-14 06:00', 9.1],
      ['2026-09-14 06:15', 3.9],
    ]);
    const clash = (await api.upload([{ name: 'TL-0512.csv', content: other }])).files[0];

    expect(clash.newReadingCount).toBe(0);
    expect(clash.differentCount).toBe(1);
    expect(clash.problems).toContain(
      '1 reading differs from the one already saved for TL-0512 at that time: is this the right logger?',
    );
    const page: FridgePage = (await request(api.app).get(`/api/fridges/${fridgeId}/readings`)).body;
    expect(page.readings.map((reading) => reading.tempC)).toEqual([3.8, 3.9]);
  });

  it('stores °F loggers in °C', async () => {
    const fridgeId = await api.addFridge('Haifa', 'Dairy');
    await request(api.app).put('/api/loggers/TL-0231').send({ unit: 'F' });
    await api.assign('TL-0231', fridgeId, '2026-09-01T00:00');
    const content = ['14/09/2026 06:00;38.3', '14/09/2026 06:15;39.0', '14/09/2026 06:30;ERR'].join(
      '\n',
    );

    const preview = (await api.upload([{ name: 'TL-0231.csv', content }])).files[0];

    expect(preview.unit).toBe('F');
    expect(preview.problems).toEqual(['1 error reading (ERR)']);
    const page: FridgePage = (await request(api.app).get(`/api/fridges/${fridgeId}/readings`)).body;
    expect(page.readings).toEqual([
      { ts: '2026-09-14T06:00:00', tempC: 3.5 },
      { ts: '2026-09-14T06:15:00', tempC: 3.9 },
      { ts: '2026-09-14T06:30:00', tempC: null },
    ]);
  });

  it('lets the file header unit win over the logger setting', async () => {
    const content = 'Time,Temp (°F)\n2026-09-14 06:00,41\n';
    const preview = (await api.upload([{ name: 'TL-0700.csv', content }], true)).files[0];
    expect(preview.unit).toBe('F');
    expect(preview.unitSource).toBe('file');
  });

  it('warns when the values look like the wrong unit', async () => {
    const content = csv([['2026-09-14 06:00', 38.3]]);
    const preview = (await api.upload([{ name: 'TL-0231.csv', content }], true)).files[0];
    expect(preview.problems).toContain('Values look like °F, but this logger is set to °C');
    expect(preview.suggestedUnit).toBe('F');
  });

  describe('guessing the unit when nothing says it', () => {
    /** A day of readings every 15 minutes, starting at `first`. */
    const day = (first: number, last: number, count = 96): [string, number][] =>
      Array.from({ length: count }, (_, index) => {
        const minutes = index * 15;
        const time = `2026-09-14 ${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
        return [time, first + ((last - first) * index) / (count - 1)];
      });

    it('reads a logger new to the app as °F when every value is 36-42', async () => {
      const content = csv(day(36, 42));
      const preview = (await api.upload([{ name: 'TL-0231.csv', content }])).files[0];

      expect(preview.unit).toBe('F');
      expect(preview.unitSource).toBe('guessed');
      expect(preview.suggestedUnit).toBe('C');
      expect(preview.problems).toContain(
        'Read as °F, because 36–42 is too warm for a fridge in °C',
      );
      const logger = (await request(api.app).get('/api/loggers/TL-0231')).body;
      expect(logger.unit).toBe('F');
    });

    it('does not guess from a handful of readings', async () => {
      const content = csv(day(38, 40, 5));
      const preview = (await api.upload([{ name: 'TL-0231.csv', content }])).files[0];

      expect(preview.unit).toBe('C');
      expect(preview.unitSource).toBe('default');
      expect(preview.suggestedUnit).toBe('F');
    });

    it('does not guess when some readings are cold enough for a fridge in °C', async () => {
      const rows = day(38, 40);
      for (let index = 0; index < 20; index++) {
        rows[index] = [rows[index][0], 4];
      }
      const preview = (await api.upload([{ name: 'TL-0231.csv', content: csv(rows) }])).files[0];

      expect(preview.unit).toBe('C');
      expect(preview.unitSource).toBe('default');
    });

    it('does not read a warm room as °F: values above the fridge range stay °C', async () => {
      const preview = (await api.upload([{ name: 'TL-0231.csv', content: csv(day(60, 70)) }]))
        .files[0];

      expect(preview.unit).toBe('C');
      expect(preview.unitSource).toBe('default');
    });

    it('lets the logger setting win over the guess', async () => {
      await request(api.app).put('/api/loggers/TL-0231').send({ unit: 'C' });
      const preview = (await api.upload([{ name: 'TL-0231.csv', content: csv(day(36, 42)) }]))
        .files[0];

      expect(preview.unit).toBe('C');
      expect(preview.unitSource).toBe('settings');
      expect(preview.problems).toContain('Values look like °F, but this logger is set to °C');
    });

    it('lets the file header win over the guess', async () => {
      const content = ['Time,Temp (°C)', ...day(36, 42).map(([time, temp]) => `${time},${temp}`)];
      const preview = (await api.upload([{ name: 'TL-0231.csv', content: content.join('\n') }]))
        .files[0];

      expect(preview.unit).toBe('C');
      expect(preview.unitSource).toBe('file');
    });
  });

  it('suggests no unit when the values fit the one in use', async () => {
    const content = csv([['2026-09-14 06:00', 3.8]]);
    const preview = (await api.upload([{ name: 'TL-0512.csv', content }], true)).files[0];
    expect(preview.suggestedUnit).toBeNull();
  });

  it('asks for the logger when the file does not say, and uses the one picked', async () => {
    const content = csv([['2026-09-14 06:00', 3.8]]);
    const unknown = (await api.upload([{ name: 'export.csv', content }])).files[0];
    expect(unknown.loggerId).toBeNull();
    expect(unknown.savedCount).toBe(0);
    expect(unknown.problems).toContain('Logger not found in the file: choose one');

    const picked = (await api.upload([{ name: 'export.csv', content, loggerId: 'tl-0512' }]))
      .files[0];
    expect(picked.loggerId).toBe('TL-0512');
    expect(picked.savedCount).toBe(1);
  });

  it('keeps readings of a logger that is not in a fridge yet, and says so', async () => {
    const content = csv([['2026-09-14 06:00', 3.8]]);
    const preview = (await api.upload([{ name: 'TL-0999.csv', content }])).files[0];
    expect(preview.savedCount).toBe(1);
    expect(preview.fridges).toEqual([]);
    expect(preview.problems).toContain(
      'Logger TL-0999 is not in a fridge for these dates: put it in one',
    );
  });

  it('warns about readings from before the logger was put in a fridge: no fridge shows them', async () => {
    const fridgeId = await api.addFridge('Holon', 'Display');
    await api.assign('TL-0998', fridgeId, '2026-09-14T06:30');
    const content = csv([
      ['2026-09-14 06:00', 3.8],
      ['2026-09-14 06:15', 3.9],
      ['2026-09-14 06:30', 4.0],
      ['2026-09-14 06:45', 4.1],
    ]);

    const preview = (await api.upload([{ name: 'TL-0998.csv', content }], true)).files[0];

    expect(preview.problems).toEqual([
      'No fridge shows 2 of the 4 readings: TL-0998 was in no fridge at those times',
    ]);
  });

  it('has no such warning when the logger was in a fridge for the whole file', async () => {
    const fridgeId = await api.addFridge('Holon', 'Display');
    await api.assign('TL-0998', fridgeId, '2026-09-14T06:00');
    const content = csv([
      ['2026-09-14 06:00', 3.8],
      ['2026-09-14 06:15', 3.9],
    ]);

    const preview = (await api.upload([{ name: 'TL-0998.csv', content }], true)).files[0];

    expect(preview.problems).toEqual([]);
  });

  it('counts a reading once when two files in the same upload both have it', async () => {
    await api.assign('TL-0512', await api.addFridge('Jerusalem', 'Dairy'), '2026-09-01T00:00');
    const files = [
      {
        name: 'TL-0512 part 1.csv',
        content: csv([
          ['2026-09-14 06:00', 3.8],
          ['2026-09-14 06:15', 3.9],
          ['2026-09-14 06:30', 4.0],
        ]),
      },
      {
        name: 'TL-0512 part 2.csv',
        content: csv([
          ['2026-09-14 06:15', 3.9],
          ['2026-09-14 06:30', 4.0],
          ['2026-09-14 06:45', 4.1],
        ]),
      },
    ];

    const preview = await api.upload(files, true);
    expect(preview.files.map((file) => file.newReadingCount)).toEqual([3, 1]);

    const saved = await api.upload(files);
    expect(saved.files.map((file) => file.savedCount)).toEqual([3, 1]);
  });

  it('does not ask for a logger when the file has no readings to save under it', async () => {
    const preview = (await api.upload([{ name: 'Dim_Os.csv', content: 'hello there' }], true))
      .files[0];
    expect(preview.loggerId).toBeNull();
    expect(preview.problems).toEqual(['No readings found in this file']);
  });

  it('reports a file with no readings', async () => {
    const preview = (await api.upload([{ name: 'TL-0512.csv', content: 'hello' }], true)).files[0];
    expect(preview.readingCount).toBe(0);
    expect(preview.problems).toContain('No readings found in this file');
  });

  it('saves every reading when a file is longer than one insert batch', async () => {
    const fridgeId = await api.addFridge('Jerusalem', 'Dairy');
    await api.assign('TL-0512', fridgeId, '2026-09-01T00:00');
    const rows = Array.from({ length: 101 }, (_, index) => {
      const hour = String(Math.floor(index / 60)).padStart(2, '0');
      const minute = String(index % 60).padStart(2, '0');
      return [`2026-09-14 ${hour}:${minute}`, 3.5] as [string, number];
    });

    const saved = (await api.upload([{ name: 'TL-0512.csv', content: csv(rows) }])).files[0];

    expect(saved.savedCount).toBe(101);
    expect(saved.newReadingCount).toBe(101);
    const page: FridgePage = (await request(api.app).get(`/api/fridges/${fridgeId}/readings`)).body;
    expect(page.readings).toHaveLength(101);
    expect(page.readings[0]).toEqual({ ts: '2026-09-14T00:00:00', tempC: 3.5 });
    expect(page.readings[100]).toEqual({ ts: '2026-09-14T01:40:00', tempC: 3.5 });
  });
});

describe('uploads, at the edges', () => {
  it('sees the same readings in another date format as already saved', async () => {
    const fridgeId = await api.addFridge('Haifa', 'Dairy');
    await api.assign('TL-0231', fridgeId, '2026-09-01T00:00');
    await api.upload([{ name: 'TL-0231.csv', content: csv([['2026-09-14 06:00', 3.5]]) }]);

    const again = await api.upload([
      { name: 'TL-0231.csv', content: csv([['14/09/2026 06:00', 3.5]]) },
    ]);
    expect(again.files[0]).toMatchObject({ newReadingCount: 0, savedCount: 0, differentCount: 0 });
  });

  it('refuses an empty list of files and a body over 20 MB, as problem details', async () => {
    const empty = await request(api.app).post('/api/uploads').send({ files: [] });
    expect(empty.status).toBe(400);

    const huge = await request(api.app)
      .post('/api/uploads')
      .send({ files: [{ name: 'x.csv', content: 'x'.repeat(21 * 1024 * 1024) }] });
    expect(huge.status).toBe(413);
    expect(huge.headers['content-type']).toMatch(/application\/problem\+json/);
  });
});
