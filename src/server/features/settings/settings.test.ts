import request from 'supertest';
import type { FridgeInfo, FridgePage, LoggerInfo } from '../../../shared/types.ts';
import { type TestApi, createTestApi, csv } from '../../test/api.ts';

let api: TestApi;

beforeEach(() => {
  api = createTestApi();
});

describe('settings', () => {
  it('creates fridges and reuses the spelling of an existing branch', async () => {
    await api.addFridge('Tel Aviv', 'Walk-in');
    await api.addFridge('  tel aviv ', 'Display 2');
    const fridges: FridgeInfo[] = (await request(api.app).get('/api/fridges')).body;
    expect(fridges.map((fridge) => fridge.branch)).toEqual(['Tel Aviv', 'Tel Aviv']);
  });

  it('refuses the same fridge twice', async () => {
    await api.addFridge('Haifa', 'Dairy');
    const response = await request(api.app)
      .post('/api/fridges')
      .send({ branch: 'Haifa', name: 'dairy', limitC: 5 });
    expect(response.status).toBe(409);
  });

  it('rejects a fridge without a name', async () => {
    const response = await request(api.app)
      .post('/api/fridges')
      .send({ branch: 'Haifa', name: '' });
    expect(response.status).toBe(400);
  });

  // A name with no spaces and hundreds of characters stretches every list it is shown in.
  it.each([
    ['Branch', { branch: 'x'.repeat(61), name: 'Dairy' }],
    ['Fridge name', { branch: 'Haifa', name: 'x'.repeat(61) }],
  ])('refuses a %s of more than 60 characters, and accepts exactly 60', async (field, body) => {
    const tooLong = await request(api.app)
      .post('/api/fridges')
      .send({ ...body, limitC: 5 });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.detail).toBe(`${field} must be at most 60 characters`);

    const longest = { ...body, branch: body.branch.slice(0, 60), name: body.name.slice(0, 60) };
    expect((await request(api.app).post('/api/fridges').send(longest)).status).toBe(201);
  });

  // We do not know that fridges differ, so there is one limit for all of them, in config.ts.
  it('has no limit of its own: a limit sent by an older client is ignored', async () => {
    const created = await request(api.app)
      .post('/api/fridges')
      .send({ branch: 'Haifa', name: 'Dairy', limitC: 8 });
    expect(created.status).toBe(201);
    expect(created.body).not.toHaveProperty('limitC');
    const id = created.body.id;
    await api.assign('TL-0231', id, '2026-09-01T00:00');
    await api.upload([
      {
        name: 'TL-0231.csv',
        content: csv([
          ['2026-09-14 06:00', 6.5],
          ['2026-09-14 08:00', 6.5],
        ]),
      },
    ]);

    const overview = (await request(api.app).get('/api/overview')).body;
    expect(overview.branches[0].fridges[0].analysis.status).toBe('red');
    const listed: FridgeInfo[] = (await request(api.app).get('/api/fridges')).body;
    expect(listed[0]).not.toHaveProperty('limitC');
  });

  it('updates a fridge name and a logger unit', async () => {
    const id = await api.addFridge('Haifa', 'Dairy');
    await request(api.app).put(`/api/fridges/${id}`).send({ branch: 'Haifa', name: 'Pastry' });
    await request(api.app).put('/api/loggers/TL-0231').send({ unit: 'F' });
    const fridge: FridgeInfo = (await request(api.app).get(`/api/fridges/${id}`)).body;
    const loggers: LoggerInfo[] = (await request(api.app).get('/api/loggers')).body;
    expect(fridge.name).toBe('Pastry');
    expect(loggers).toEqual([{ id: 'TL-0231', unit: 'F', fridgeId: null }]);
  });

  it('returns a new fridge with where to find it', async () => {
    const response = await request(api.app)
      .post('/api/fridges')
      .send({ branch: 'Haifa', name: 'Dairy' });
    expect(response.status).toBe(201);
    const fridge: FridgeInfo = response.body;
    expect(fridge).toEqual({ id: fridge.id, branch: 'Haifa', name: 'Dairy', loggerId: null });
    expect(response.headers.location).toBe(`/api/fridges/${fridge.id}`);
    expect((await request(api.app).get(`/api/fridges/${fridge.id}`)).body).toEqual(fridge);
  });

  it('answers 404 for a fridge that does not exist', async () => {
    expect((await request(api.app).get('/api/fridges/999')).status).toBe(404);
  });

  it('says whether a PUT created the logger or changed it', async () => {
    const created = await request(api.app).put('/api/loggers/TL-0231').send({ unit: 'F' });
    expect(created.status).toBe(201);
    expect(created.body).toEqual({ id: 'TL-0231', unit: 'F', fridgeId: null });

    const changed = await request(api.app).put('/api/loggers/TL-0231').send({ unit: 'C' });
    expect(changed.status).toBe(204);
  });
});

describe('assignments', () => {
  it('returns the new assignment with where to find it', async () => {
    const fridgeId = await api.addFridge('Haifa', 'Dairy');
    const response = await request(api.app)
      .post('/api/assignments')
      .send({ loggerId: 'tl-0231', fridgeId, start: '2026-09-01T00:00' });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({
      id: response.body.id,
      loggerId: 'TL-0231',
      fridgeId,
      start: '2026-09-01T00:00:00',
      end: null,
    });
    expect(response.headers.location).toBe(`/api/assignments/${response.body.id}`);
    expect((await request(api.app).get(response.headers.location)).body).toEqual(response.body);
  });

  it('refuses a move dated before the last one, so history never overlaps', async () => {
    const fridgeId = await api.addFridge('Haifa', 'Dairy');
    await api.assign('TL-0001', fridgeId, '2026-09-01T00:00');
    await api.assign('TL-0002', fridgeId, '2026-09-10T00:00');

    const response = await request(api.app)
      .post('/api/assignments')
      .send({ loggerId: 'TL-0003', fridgeId, start: '2026-09-05T00:00' });

    expect(response.status).toBe(409);
    expect(response.body.detail).toBe('This move must come after Thu 10/09/2026 00:00');
    const page: FridgePage = (await request(api.app).get(`/api/fridges/${fridgeId}/readings`)).body;
    expect(page.loggerHistory.map((entry) => entry.loggerId)).toEqual(['TL-0001', 'TL-0002']);
  });

  it('corrects the date a logger was put in a fridge when the new date is earlier', async () => {
    const fridgeId = await api.addFridge('Holon', 'Freezer');
    // The form starts at "now", so a logger put in today can't yet see last week's file.
    await api.assign('TL-0999', fridgeId, '2026-12-08T11:58');

    const response = await request(api.app)
      .post('/api/assignments')
      .send({ loggerId: 'TL-0999', fridgeId, start: '2026-09-21T00:00' });

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({
      loggerId: 'TL-0999',
      fridgeId,
      start: '2026-09-21T00:00:00',
      end: null,
    });
    const page: FridgePage = (await request(api.app).get(`/api/fridges/${fridgeId}/readings`)).body;
    expect(page.loggerHistory).toEqual([
      { loggerId: 'TL-0999', start: '2026-09-21T00:00:00', end: null },
    ]);
  });

  it('does not let a corrected date reach back into the fridge the logger was in before', async () => {
    const walkIn = await api.addFridge('Tel Aviv', 'Walk-in');
    const display = await api.addFridge('Tel Aviv', 'Display 2');
    await api.assign('TL-0417', walkIn, '2026-09-01T00:00');
    await api.assign('TL-0417', display, '2026-09-17T06:00');

    const response = await request(api.app)
      .post('/api/assignments')
      .send({ loggerId: 'TL-0417', fridgeId: display, start: '2026-09-16T00:00' });

    expect(response.status).toBe(409);
    expect(response.body.detail).toBe('This move must come after Thu 17/09/2026 06:00');
  });

  // A mistyped year (2099, 2062) would make every later move of the logger and the fridge
  // "before the last one", and there is no way to undo a move. The clock is not used, so
  // the rule can't depend on what day the tests run.
  describe('a move far after the newest reading', () => {
    let fridgeId: number;

    beforeEach(async () => {
      fridgeId = await api.addFridge('Haifa', 'Dairy');
      await api.upload([{ name: 'TL-0231.csv', content: csv([['2026-09-20 23:45', 3.9]]) }]);
    });

    const move = (start: string) =>
      request(api.app).post('/api/assignments').send({ loggerId: 'TL-0231', fridgeId, start });

    it('is refused, and the logger can still be moved to the right date', async () => {
      const typo = await move('2099-09-21T00:00');

      expect(typo.status).toBe(400);
      expect(typo.body.detail).toBe(
        'That is more than 31 days after the newest reading (Sun 20/09/2026 23:45): check the date',
      );
      expect((await move('2026-09-21T00:00')).status).toBe(201);
    });

    it('is allowed up to 31 days after it, since the file can come later than the move', async () => {
      expect((await move('2026-10-21T23:45')).status).toBe(201);
    });

    it('is refused a minute past the 31 days', async () => {
      expect((await move('2026-10-21T23:46')).status).toBe(400);
    });

    it('is measured from the newest reading up to today, not from a typo dated years ahead', async () => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2026-09-25T12:00:00'));
      try {
        await api.upload([{ name: 'TL-0231.csv', content: csv([['14/09/2062 06:00', 38]]) }]);
        expect((await move('2062-09-14T06:00')).status).toBe(400);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  it('answers 422 when the fridge in the body does not exist', async () => {
    const response = await request(api.app)
      .post('/api/assignments')
      .send({ loggerId: 'TL-0231', fridgeId: 999, start: '2026-09-01T00:00' });
    expect(response.status).toBe(422);
    expect(response.body.detail).toBe('Fridge 999 does not exist');
  });
});

describe('a logger moved to another fridge (TL-0417, Tel Aviv)', () => {
  it('splits its readings between the two fridges at the move', async () => {
    const walkIn = await api.addFridge('Tel Aviv', 'Walk-in');
    const display = await api.addFridge('Tel Aviv', 'Display 2');
    await api.assign('TL-0417', walkIn, '2026-09-01T00:00');
    await api.assign('TL-0417', display, '2026-09-17T06:00');

    const preview = (
      await api.upload([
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
    const walkInPage: FridgePage = (await request(api.app).get(`/api/fridges/${walkIn}/readings`))
      .body;
    const displayPage: FridgePage = (await request(api.app).get(`/api/fridges/${display}/readings`))
      .body;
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

describe('renaming and deleting a fridge', () => {
  it('refuses a rename onto a fridge that already exists', async () => {
    const dairy = await api.addFridge('Haifa', 'Dairy');
    await api.addFridge('Haifa', 'Pastry');
    const response = await request(api.app)
      .put(`/api/fridges/${dairy}`)
      .send({ branch: 'haifa', name: 'pastry' });
    expect(response.status).toBe(409);
  });

  it('frees the logger of a deleted fridge, and its next file says it is in no fridge', async () => {
    const dairy = await api.addFridge('Haifa', 'Dairy');
    await api.assign('TL-0231', dairy, '2026-09-01T00:00');
    expect((await request(api.app).delete(`/api/fridges/${dairy}`)).status).toBe(204);

    const logger: LoggerInfo = (await request(api.app).get('/api/loggers/TL-0231')).body;
    expect(logger.fridgeId).toBeNull();
    const preview = await api.upload(
      [{ name: 'TL-0231.csv', content: csv([['2026-09-14 06:00', 3.5]]) }],
      true,
    );
    expect(preview.files[0].problems).toContain(
      'Logger TL-0231 is not in a fridge for these dates: put it in one',
    );
  });
});
