import type { Analysis, Reading } from '../../shared/types.ts';
import { type Span, analyze, compareBySeverity } from './analyze.ts';

const at = (time: string, tempC: number | null, day = '2026-09-14'): Reading => ({
  ts: `${day}T${time}:00`,
  tempC,
});

/** Readings every 15 minutes from `start`, one per value. */
function series(start: string, values: number[]): Reading[] {
  const startMs = Date.parse(`${start}Z`);
  return values.map((tempC, index) => ({
    ts: new Date(startMs + index * 15 * 60_000).toISOString().slice(0, 19),
    tempC,
  }));
}

/** The week of 14/09, with data expected until `dataEnd`. */
const spanUntil = (dataEnd: string): Span => ({
  from: '2026-09-14T00:00:00',
  to: '2026-09-21T00:00:00',
  dataEnd,
});

describe('analyze', () => {
  it('uses readings outside the span only to finish an excursion that crosses its edge', () => {
    const span = {
      from: '2026-09-15T00:00:00',
      to: '2026-09-16T00:00:00',
      dataEnd: '2026-09-16T00:00:00',
    };
    const result = analyze(
      [
        at('22:00', 7), // an excursion that ended before the span: left out
        at('22:15', 4),
        at('23:00', null), // an error reading before the span: not counted
        at('23:30', 6),
        at('23:45', 6),
        at('00:00', 6, '2026-09-15'),
        at('00:15', 4, '2026-09-15'),
      ],
      span,
    );
    expect(result.excursions).toMatchObject([
      {
        start: '2026-09-14T23:30:00',
        end: '2026-09-15T00:15:00',
        durationMinutes: 45,
        brief: false,
      },
    ]);
    expect(result).toMatchObject({ errorReadings: 0, status: 'red' });
  });

  it('treats a single door-opening spike as brief and the fridge as green (Tel Aviv walk-in)', () => {
    const result = analyze([
      at('05:45', 4.0),
      at('06:00', 4.1),
      at('06:15', 9.4),
      at('06:30', 4.3),
    ]);
    expect(result.excursions).toEqual([
      {
        start: '2026-09-14T06:15:00',
        end: '2026-09-14T06:30:00',
        endReason: 'recovered',
        durationMinutes: 15,
        peakC: 9.4,
        brief: true,
      },
    ]);
    expect(result.minutesAboveLimit).toBe(15);
    expect(result.status).toBe('green');
  });

  it('marks a fridge still above the limit at the last reading as red (Rishon cream cakes)', () => {
    const result = analyze([
      at('06:00', 4.6),
      at('06:15', 5.4),
      at('06:30', 6.3),
      at('06:45', 7.1),
    ]);
    expect(result.excursions).toEqual([
      {
        start: '2026-09-14T06:15:00',
        end: null,
        endReason: 'ongoing',
        durationMinutes: 30,
        peakC: 7.1,
        brief: false,
      },
    ]);
    expect(result.status).toBe('red');
    expect(result.latest).toEqual(at('06:45', 7.1));
  });

  it('marks a long excursion that recovered as red', () => {
    const result = analyze(series('2026-09-14T06:00:00', [4, 6, 6, 6, 6, 6, 6, 6, 6, 4]));
    expect(result.excursions[0]).toMatchObject({ durationMinutes: 120, brief: false });
    expect(result.status).toBe('red');
  });

  it('counts a reading exactly at the limit as fine', () => {
    expect(analyze([at('06:00', 5), at('06:15', 5)]).excursions).toEqual([]);
  });

  it('finds a gap of more than an hour and makes the fridge amber (Jerusalem dairy)', () => {
    const result = analyze([at('06:00', 3.8), at('06:15', 3.9), at('08:30', 4.0)]);
    expect(result.gaps).toEqual([
      { start: '2026-09-14T06:15:00', end: '2026-09-14T08:30:00', minutes: 135 },
    ]);
    expect(result.status).toBe('amber');
  });

  it('counts silence at the end of the period as a gap: the logger may have died', () => {
    const result = analyze([at('06:00', 3.8), at('06:15', 3.9)], spanUntil('2026-09-17T05:45:00'));
    expect(result.gaps).toEqual([
      { start: '2026-09-14T06:15:00', end: '2026-09-17T05:45:00', minutes: 4290 },
    ]);
    expect(result.status).toBe('amber');
  });

  it('does not count the end of the period as silence when the last reading is recent', () => {
    expect(
      analyze([at('06:00', 3.8), at('06:15', 3.9)], spanUntil('2026-09-14T07:00:00')).gaps,
    ).toEqual([]);
  });

  it('only calls a fridge warming from 1°C a day', () => {
    const slow = series(
      '2026-09-14T00:00:00',
      Array.from({ length: 97 }, (_, i) => 3 + i * 0.002),
    );
    expect(analyze(slow)).toMatchObject({ isWarming: false, status: 'green' });
  });

  it('does not call exactly one hour a gap', () => {
    expect(analyze([at('06:00', 3.8), at('07:00', 3.9)]).gaps).toEqual([]);
  });

  it('counts error readings, treats them as missing, and makes the fridge amber (Haifa)', () => {
    const result = analyze([at('06:00', 3.5), at('06:15', 3.9), at('06:30', null)]);
    expect(result.errorReadings).toBe(1);
    expect(result.latest).toEqual(at('06:15', 3.9));
    expect(result.status).toBe('amber');
  });

  it('treats error readings in a row as a gap', () => {
    const result = analyze([
      at('06:00', 3.5),
      at('06:15', null),
      at('06:30', null),
      at('06:45', null),
      at('07:30', 3.6),
    ]);
    expect(result.gaps).toEqual([
      { start: '2026-09-14T06:00:00', end: '2026-09-14T07:30:00', minutes: 90 },
    ]);
  });

  it('ends an excursion that runs into a gap as unknown and keeps it red', () => {
    const result = analyze([at('06:00', 4), at('06:15', 6), at('09:00', 4)]);
    expect(result.excursions).toEqual([
      {
        start: '2026-09-14T06:15:00',
        end: null,
        endReason: 'no-data',
        durationMinutes: 0,
        peakC: 6,
        brief: false,
      },
    ]);
    expect(result.status).toBe('red');
  });

  it('spots a fridge slowly warming before it crosses the limit', () => {
    // 2 days, every 15 minutes, from 1.8°C rising 1.5°C a day: never above 5°C.
    const values = Array.from({ length: 193 }, (_, index) => 1.8 + (1.5 * index) / 96);
    const result = analyze(series('2026-09-14T00:00:00', values));
    expect(result.excursions).toEqual([]);
    expect(result.trendCPerDay).toBeCloseTo(1.5, 1);
    expect(result.status).toBe('amber');
  });

  // The email asks when a fridge went above 5°C; a slower drift is judged only once it does.
  it('does not call a drift of 0.6°C a day over two days warming', () => {
    const values = Array.from({ length: 193 }, (_, index) => 3.6 + (0.6 * index) / 96);
    const result = analyze(series('2026-09-14T00:00:00', values));
    expect(result.excursions).toEqual([]);
    expect(result).toMatchObject({ isWarming: false, status: 'green' });
  });

  it('is not fooled into a warming trend by one spike', () => {
    const values = Array.from({ length: 97 }, (_, index) => (index === 48 ? 9.4 : 4));
    const result = analyze(series('2026-09-14T00:00:00', values));
    expect(Math.abs(result.trendCPerDay ?? 0)).toBeLessThan(1);
    expect(result.status).toBe('green');
  });

  it('does not report a trend from less than 12 hours of data', () => {
    expect(analyze(series('2026-09-14T00:00:00', [3, 4, 5])).trendCPerDay).toBeNull();
  });

  it('is grey with no readings at all', () => {
    expect(analyze([]).status).toBe('grey');
  });

  // A logger that only wrote ERR did send a file: "no data" would read as "file not uploaded".
  it('makes a fridge whose logger wrote only errors amber, not grey', () => {
    const result = analyze([at('06:00', null), at('06:15', null)]);
    expect(result).toMatchObject({ status: 'amber', errorReadings: 2, latest: null });
  });

  it('counts silence that runs into the chosen dates from the last reading before them', () => {
    const span = {
      from: '2026-09-15T00:00:00',
      to: '2026-09-16T00:00:00',
      dataEnd: '2026-09-16T00:00:00',
    };
    const readings = [
      at('20:00', 3.1), // before the dates: the logger's last reading for 14 hours
      ...series('2026-09-15T10:00:00', Array(56).fill(3.2)),
    ];
    const result = analyze(readings, span);
    expect(result.gaps).toEqual([
      { start: '2026-09-14T20:00:00', end: '2026-09-15T10:00:00', minutes: 840 },
    ]);
    expect(result.status).toBe('amber');
  });

  it('has no gap at the start when the reading before the dates is recent', () => {
    const span = spanUntil('2026-09-14T00:30:00');
    expect(
      analyze([at('23:45', 3, '2026-09-13'), at('00:00', 3), at('00:15', 3)], span).gaps,
    ).toEqual([]);
  });

  // The trend is shown rounded ("Warming 1°C a day"), so it is judged rounded too.
  it('judges the trend as it is shown, rounded to 0.1°C a day', () => {
    const rising = (perDay: number) =>
      series(
        '2026-09-14T00:00:00',
        Array.from({ length: 97 }, (_, i) => 2 + (perDay * i) / 96),
      );
    expect(analyze(rising(0.94))).toMatchObject({ trendCPerDay: 0.9, isWarming: false });
    expect(analyze(rising(0.95))).toMatchObject({ trendCPerDay: 1, isWarming: true });
  });

  it('is green when everything is fine', () => {
    const result = analyze(series('2026-09-14T00:00:00', [3.8, 3.9, 4.0, 3.9]));
    expect(result).toMatchObject({ status: 'green', excursions: [], gaps: [], errorReadings: 0 });
  });

  it('judges every fridge by the one limit, 5°C', () => {
    expect(analyze([at('06:00', 5.1), at('06:15', 5.1)]).status).toBe('red');
    expect(analyze([at('06:00', 5), at('06:15', 5)]).status).toBe('green');
  });
});

describe('compareBySeverity', () => {
  const make = (status: Analysis['status'], minutesAboveLimit = 0) =>
    ({ status, minutesAboveLimit }) as Analysis;

  it('puts red, then amber, then grey, then green, most time above the limit first', () => {
    const sorted = [make('green'), make('red', 30), make('grey'), make('amber'), make('red', 90)]
      .sort(compareBySeverity)
      .map((analysis) => `${analysis.status}${analysis.minutesAboveLimit}`);
    expect(sorted).toEqual(['red90', 'red30', 'amber0', 'grey0', 'green0']);
  });
});

describe('analyze, at the edges', () => {
  // With a reading every 15 minutes, "30 minutes or less" means one or two readings above.
  it('calls two readings above a door opening, and three a problem', () => {
    const two = analyze(series('2026-09-14T06:00:00', [4, 6, 6, 4]));
    expect(two.excursions).toMatchObject([{ durationMinutes: 30, brief: true }]);
    expect(two.status).toBe('green');
    const three = analyze(series('2026-09-14T06:00:00', [4, 6, 6, 6, 4]));
    expect(three.excursions).toMatchObject([{ durationMinutes: 45, brief: false }]);
    expect(three.status).toBe('red');
  });

  it('does not split an excursion at error readings shorter than a gap', () => {
    const result = analyze([
      at('06:00', 4),
      at('06:15', 6),
      at('06:30', null),
      at('06:45', null),
      at('07:00', 6),
      at('07:15', 4),
    ]);
    expect(result.excursions).toMatchObject([
      { start: '2026-09-14T06:15:00', end: '2026-09-14T07:15:00', durationMinutes: 60 },
    ]);
    expect(result.errorReadings).toBe(2);
  });

  it('finds no gap when the newest data in the system is older than the last reading here', () => {
    expect(
      analyze([at('06:00', 3.8), at('06:15', 3.9)], spanUntil('2026-09-14T06:00:00')).gaps,
    ).toEqual([]);
  });

  // Times are local and have no zone (SPEC §2): these are the known effects, once a year each.
  it('sees the spring clock change as a 75-minute gap', () => {
    const result = analyze([at('01:30', 3), at('01:45', 3), at('03:00', 3)]);
    expect(result.gaps).toEqual([
      { start: '2026-09-14T01:45:00', end: '2026-09-14T03:00:00', minutes: 75 },
    ]);
  });
});
