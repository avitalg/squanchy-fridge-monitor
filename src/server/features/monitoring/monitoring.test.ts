import request from 'supertest';
import type { Overview, Report } from '../../../shared/types.ts';
import { type TestApi, createTestApi, csv } from '../../test/api.ts';

let api: TestApi;

beforeEach(() => {
  api = createTestApi();
});

describe('overview and report', () => {
  beforeEach(async () => {
    const jerusalem = await api.addFridge('Jerusalem', 'Dairy');
    const rishon = await api.addFridge('Rishon LeZion', 'Cream cakes');
    await api.addFridge('Rishon LeZion', 'Drinks');
    await api.assign('TL-0512', jerusalem, '2026-09-01T00:00');
    await api.assign('TL-0388', rishon, '2026-09-01T00:00');
    await api.upload([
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
    const overview: Overview = (await request(api.app).get('/api/overview')).body;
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
      await request(api.app).get('/api/report?from=2026-09-14&to=2026-09-14&branch=Rishon LeZion')
    ).body;
    expect(report.period).toEqual({ from: '2026-09-14', to: '2026-09-14' });
    expect(report.fridges.map((fridge) => fridge.name)).toEqual(['Cream cakes', 'Drinks']);
    expect(report.fridges[0].analysis.excursions[0]).toMatchObject({
      start: '2026-09-14T06:15:00',
      peakC: 7.1,
    });

    const empty: Report = (await request(api.app).get('/api/report?from=2026-09-15&to=2026-09-20'))
      .body;
    expect(empty.fridges.every((fridge) => fridge.analysis.status === 'grey')).toBe(true);
  });

  it('uses the dates on the overview, and the last 7 days when none are chosen', async () => {
    const chosen: Overview = (
      await request(api.app).get('/api/overview?from=2026-09-01&to=2026-09-07')
    ).body;
    expect(chosen.period).toEqual({ from: '2026-09-01', to: '2026-09-07' });
    expect(
      chosen.branches
        .flatMap((branch) => branch.fridges)
        .every((fridge) => fridge.analysis.status === 'grey'),
    ).toBe(true);
  });

  it('refuses a range longer than a year', async () => {
    const response = await request(api.app).get('/api/report?from=2025-01-01&to=2026-09-20');
    expect(response.status).toBe(400);
    expect(response.body.detail).toBe('Choose at most 366 days');
  });

  it('shows a whole year of one fridge without running out of stack', async () => {
    const fridgeId = await api.addFridge('Haifa', 'Dairy');
    await api.assign('TL-0231', fridgeId, '2025-09-01T00:00');
    const start = Date.parse('2025-09-21T00:00:00Z');
    const rows: [string, number][] = Array.from({ length: 365 * 24 * 20 }, (_, index) => [
      new Date(start + index * 3 * 60_000).toISOString().slice(0, 16).replace('T', ' '),
      3.5,
    ]);
    await api.upload([{ name: 'TL-0231.csv', content: csv(rows) }]);

    const response = await request(api.app).get(
      `/api/fridges/${fridgeId}/readings?from=2025-09-21&to=2026-09-20`,
    );
    expect(response.status).toBe(200);
    expect(response.body.readings).toHaveLength(rows.length);
  });

  it('flags a fridge whose logger went quiet before the newest data', async () => {
    const haifa = await api.addFridge('Haifa', 'Dairy');
    await api.assign('TL-0231', haifa, '2026-09-01T00:00');
    await api.upload([
      {
        name: 'TL-0231.csv',
        content: csv([
          ['2026-09-13 06:00', 3.8],
          ['2026-09-13 06:15', 3.9],
        ]),
      },
    ]);
    const overview: Overview = (await request(api.app).get('/api/overview')).body;
    const quiet = overview.branches
      .flatMap((branch) => branch.fridges)
      .find((fridge) => fridge.id === haifa);
    expect(quiet?.analysis.status).toBe('amber');
    expect(quiet?.analysis.gaps.at(-1)).toMatchObject({
      start: '2026-09-13T06:15:00',
      end: '2026-09-14T06:45:00',
    });
  });

  it('rejects a bad date range', async () => {
    const report = await request(api.app).get('/api/report?from=yesterday&to=2026-09-14');
    const overview = await request(api.app).get('/api/overview?from=yesterday&to=2026-09-14');
    expect(report.status).toBe(400);
    expect(overview.status).toBe(400);
  });

  it('returns 404 for an unknown fridge', async () => {
    expect((await request(api.app).get('/api/fridges/999/readings')).status).toBe(404);
  });
});
