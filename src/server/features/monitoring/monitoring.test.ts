import request from 'supertest';
import type { FridgePage, Overview, Report } from '../../../shared/types.ts';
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

  // Decided in the QA review (F2, option A; SPEC §5, "At the end"): silence is measured to the newest reading
  // from any branch, so a branch that downloads earlier in the week shows amber. A false "Check" is
  // a phone call; a dead logger that looks fine is a missed excursion.
  it('shows a branch whose files were downloaded days earlier as amber, up to the newest data from any branch', async () => {
    const eilat = await api.addFridge('Eilat', 'Dairy');
    await api.assign('TL-0700', eilat, '2026-09-01T00:00');
    await api.upload([
      {
        name: 'TL-0700.csv',
        content: csv([
          ['2026-09-11 06:00', 3.8],
          ['2026-09-11 06:15', 3.9],
        ]),
      },
    ]);
    const overview: Overview = (await request(api.app).get('/api/overview')).body;
    const early = overview.branches
      .flatMap((branch) => branch.fridges)
      .find((fridge) => fridge.id === eilat);
    expect(early?.analysis.status).toBe('amber');
    expect(early?.analysis.gaps.at(-1)).toEqual({
      start: '2026-09-11T06:15:00',
      end: '2026-09-14T06:45:00',
      minutes: 3 * 24 * 60 + 30,
    });
  });

  describe('an excursion that crosses the edge of the chosen dates', () => {
    let haifa: number;

    beforeEach(async () => {
      haifa = await api.addFridge('Haifa', 'Dairy');
      await api.assign('TL-0231', haifa, '2026-09-01T00:00');
      // Above 5°C from 23:00 on the 14th until 00:15 on the 15th: 75 minutes, not a door opening.
      await api.upload([
        {
          name: 'TL-0231.csv',
          content: csv([
            ['2026-09-14 22:45', 4.0],
            ['2026-09-14 23:00', 6.0],
            ['2026-09-14 23:15', 6.5],
            ['2026-09-14 23:30', 6.8],
            ['2026-09-14 23:45', 6.6],
            ['2026-09-15 00:00', 6.2],
            ['2026-09-15 00:15', 4.5],
            ['2026-09-15 00:30', 4.0],
          ]),
        },
      ]);
    });

    const haifaIn = (report: Report) => report.fridges.find((fridge) => fridge.id === haifa);

    it('keeps its real start, so it is not mistaken for a door opening', async () => {
      const report: Report = (
        await request(api.app).get('/api/report?from=2026-09-15&to=2026-09-15&branch=Haifa')
      ).body;
      expect(haifaIn(report)?.analysis.excursions).toEqual([
        {
          start: '2026-09-14T23:00:00',
          end: '2026-09-15T00:15:00',
          endReason: 'recovered',
          durationMinutes: 75,
          peakC: 6.8,
          brief: false,
        },
      ]);
      expect(haifaIn(report)?.analysis.status).toBe('red');
    });

    it('keeps its real end, so it is not called still above', async () => {
      const report: Report = (
        await request(api.app).get('/api/report?from=2026-09-14&to=2026-09-14&branch=Haifa')
      ).body;
      expect(haifaIn(report)?.analysis.excursions).toMatchObject([
        { start: '2026-09-14T23:00:00', end: '2026-09-15T00:15:00', endReason: 'recovered' },
      ]);
    });

    it('still charts only the chosen dates', async () => {
      const page = await request(api.app).get(
        `/api/fridges/${haifa}/readings?from=2026-09-15&to=2026-09-15`,
      );
      expect(page.body.readings.map((reading: { ts: string }) => reading.ts)).toEqual([
        '2026-09-15T00:00:00',
        '2026-09-15T00:15:00',
        '2026-09-15T00:30:00',
      ]);
    });

    // SPEC §5: readings are looked at up to 2 days outside the dates, no further.
    it('starts one longer than the look-around at its edge, 2 days before the dates', async () => {
      const fridgeId = await api.addFridge('Beersheba', 'Walk-in');
      await api.assign('TL-0601', fridgeId, '2026-09-01T00:00');
      const rows = Array.from({ length: 5 * 96 }, (_, index): [string, number] => {
        const ts = new Date(Date.parse('2026-09-10T12:00:00Z') + index * 15 * 60_000);
        return [
          ts.toISOString().slice(0, 16).replace('T', ' '),
          ts < new Date('2026-09-14T12:00:00Z') ? 6 : 4,
        ];
      });
      await api.upload([{ name: 'TL-0601.csv', content: csv(rows) }]);

      const page: FridgePage = (
        await request(api.app).get(
          `/api/fridges/${fridgeId}/readings?from=2026-09-14&to=2026-09-14`,
        )
      ).body;
      expect(page.analysis.excursions).toMatchObject([
        { start: '2026-09-12T00:00:00', end: '2026-09-14T12:00:00', brief: false },
      ]);
    });

    it('leaves out one that ended before the chosen dates', async () => {
      const report: Report = (
        await request(api.app).get('/api/report?from=2026-09-16&to=2026-09-16&branch=Haifa')
      ).body;
      expect(haifaIn(report)?.analysis.excursions).toEqual([]);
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

describe('one set of rules for dates and branch (SPEC §3, "Filters in the URL")', () => {
  let fridgeId: number;

  beforeEach(async () => {
    fridgeId = await api.addFridge('Tel Aviv', 'Walk-in');
    await api.assign('TL-0417', fridgeId, '2026-09-01T00:00');
    await api.upload([{ name: 'TL-0417.csv', content: csv([['2026-09-14 06:00', 4.1]]) }]);
  });

  it.each([
    ['only from', '?from=2026-09-14'],
    ['only to', '?to=2026-09-14'],
    ['from after to', '?from=2026-09-15&to=2026-09-14'],
    ['a day that does not exist', '?from=2026-02-30&to=2026-03-01'],
    ['no leading zero', '?from=2026-9-14&to=2026-09-15'],
    ['367 days', '?from=2025-09-19&to=2026-09-20'],
    ['the same date twice', '?from=2026-09-14&from=2026-09-15&to=2026-09-20'],
  ])('answers %s with the same 400 on the overview, a fridge and the report', async (_, query) => {
    const answers = await Promise.all(
      ['/api/overview', `/api/fridges/${fridgeId}/readings`, '/api/report'].map((path) =>
        request(api.app).get(`${path}${query}`),
      ),
    );
    expect(answers.map((answer) => answer.status)).toEqual([400, 400, 400]);
    expect(new Set(answers.map((answer) => answer.body.detail)).size).toBe(1);
  });

  it('accepts 366 days on all three', async () => {
    const query = '?from=2025-09-20&to=2026-09-20';
    for (const path of ['/api/overview', `/api/fridges/${fridgeId}/readings`, '/api/report']) {
      expect((await request(api.app).get(`${path}${query}`)).status).toBe(200);
    }
  });

  it('matches the report branch in any case and spacing, like the screens', async () => {
    for (const branch of ['tel aviv', ' Tel Aviv ', 'tel%20%20aviv']) {
      const report: Report = (await request(api.app).get(`/api/report?branch=${branch}`)).body;
      expect(report.fridges.map((fridge) => fridge.name)).toEqual(['Walk-in']);
    }
  });
});

describe('a reading dated after today (a typo in the file)', () => {
  /** Two days of readings every 15 minutes from 14/09, at 3°C. */
  const twoDays = Array.from({ length: 192 }, (_, index): [string, number] => {
    const ts = new Date(Date.parse('2026-09-14T00:00:00Z') + index * 15 * 60_000);
    return [ts.toISOString().slice(0, 16).replace('T', ' '), 3];
  });

  beforeEach(async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-09-16T12:00:00'));
    const haifa = await api.addFridge('Haifa', 'Dairy');
    await api.assign('TL-0231', haifa, '2026-09-01T00:00');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('is saved, but does not move the default dates past today', async () => {
    const result = await api.upload([
      { name: 'TL-0231.csv', content: csv([...twoDays, ['14/09/2062 06:00', 3.1]]) },
    ]);
    expect(result.files[0].savedCount).toBe(193);

    const overview: Overview = (await request(api.app).get('/api/overview')).body;
    expect(overview.period).toEqual({ from: '2026-09-09', to: '2026-09-15' });
    // The silence until 2062 is not a gap: data can only end at today.
    expect(overview.branches[0].fridges[0].analysis.status).toBe('green');
  });

  it('falls back to the newest reading when every reading is after today (a wrong clock)', async () => {
    vi.setSystemTime(new Date('2026-09-01T12:00:00'));
    await api.upload([{ name: 'TL-0231.csv', content: csv(twoDays) }]);

    const overview: Overview = (await request(api.app).get('/api/overview')).body;
    expect(overview.period).toEqual({ from: '2026-09-09', to: '2026-09-15' });
  });
});
