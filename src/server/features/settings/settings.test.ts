import request from 'supertest';
import type { FridgePage, SettingsData } from '../../../shared/types.ts';
import { type TestApi, createTestApi, csv } from '../../test/api.ts';

let api: TestApi;

beforeEach(() => {
  api = createTestApi();
});

describe('settings', () => {
  it('creates fridges and reuses the spelling of an existing branch', async () => {
    await api.addFridge('Tel Aviv', 'Walk-in');
    await api.addFridge('  tel aviv ', 'Display 2');
    const settings: SettingsData = (await request(api.app).get('/api/settings')).body;
    expect(settings.fridges.map((fridge) => fridge.branch)).toEqual(['Tel Aviv', 'Tel Aviv']);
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

  it('updates a fridge limit and a logger unit', async () => {
    const id = await api.addFridge('Haifa', 'Dairy');
    await request(api.app)
      .put(`/api/fridges/${id}`)
      .send({ branch: 'Haifa', name: 'Dairy', limitC: 4 });
    await request(api.app).put('/api/loggers/TL-0231').send({ unit: 'F' });
    const settings: SettingsData = (await request(api.app).get('/api/settings')).body;
    expect(settings.fridges[0].limitC).toBe(4);
    expect(settings.loggers).toEqual([{ id: 'TL-0231', unit: 'F', fridgeId: null }]);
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
    const walkInPage: FridgePage = (await request(api.app).get(`/api/fridges/${walkIn}`)).body;
    const displayPage: FridgePage = (await request(api.app).get(`/api/fridges/${display}`)).body;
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
