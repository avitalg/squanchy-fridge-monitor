import type { Analysis, Reading } from '../../shared/types.ts';
import { type Span, analyze, compareBySeverity } from './analyze.ts';

const LIMIT = 5;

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
      LIMIT,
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
    const result = analyze(
      [at('05:45', 4.0), at('06:00', 4.1), at('06:15', 9.4), at('06:30', 4.3)],
      LIMIT,
    );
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
    const result = analyze(
      [at('06:00', 4.6), at('06:15', 5.4), at('06:30', 6.3), at('06:45', 7.1)],
      LIMIT,
    );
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
    const result = analyze(series('2026-09-14T06:00:00', [4, 6, 6, 6, 6, 6, 6, 6, 6, 4]), LIMIT);
    expect(result.excursions[0]).toMatchObject({ durationMinutes: 120, brief: false });
    expect(result.status).toBe('red');
  });

  it('counts a reading exactly at the limit as fine', () => {
    expect(analyze([at('06:00', 5), at('06:15', 5)], LIMIT).excursions).toEqual([]);
  });

  it('finds a gap of more than an hour and makes the fridge amber (Jerusalem dairy)', () => {
    const result = analyze([at('06:00', 3.8), at('06:15', 3.9), at('08:30', 4.0)], LIMIT);
    expect(result.gaps).toEqual([
      { start: '2026-09-14T06:15:00', end: '2026-09-14T08:30:00', minutes: 135 },
    ]);
    expect(result.status).toBe('amber');
  });

  it('counts silence at the end of the period as a gap: the logger may have died', () => {
    const result = analyze(
      [at('06:00', 3.8), at('06:15', 3.9)],
      LIMIT,
      spanUntil('2026-09-17T05:45:00'),
    );
    expect(result.gaps).toEqual([
      { start: '2026-09-14T06:15:00', end: '2026-09-17T05:45:00', minutes: 4290 },
    ]);
    expect(result.status).toBe('amber');
  });

  it('does not count the end of the period as silence when the last reading is recent', () => {
    expect(
      analyze([at('06:00', 3.8), at('06:15', 3.9)], LIMIT, spanUntil('2026-09-14T07:00:00')).gaps,
    ).toEqual([]);
  });

  it('only calls a fridge warming from 1°C a day', () => {
    const slow = series(
      '2026-09-14T00:00:00',
      Array.from({ length: 97 }, (_, i) => 3 + i * 0.002),
    );
    expect(analyze(slow, LIMIT)).toMatchObject({ isWarming: false, status: 'green' });
  });

  it('does not call exactly one hour a gap', () => {
    expect(analyze([at('06:00', 3.8), at('07:00', 3.9)], LIMIT).gaps).toEqual([]);
  });

  it('counts error readings, treats them as missing, and makes the fridge amber (Haifa)', () => {
    const result = analyze([at('06:00', 3.5), at('06:15', 3.9), at('06:30', null)], LIMIT);
    expect(result.errorReadings).toBe(1);
    expect(result.latest).toEqual(at('06:15', 3.9));
    expect(result.status).toBe('amber');
  });

  it('treats error readings in a row as a gap', () => {
    const result = analyze(
      [at('06:00', 3.5), at('06:15', null), at('06:30', null), at('06:45', null), at('07:30', 3.6)],
      LIMIT,
    );
    expect(result.gaps).toEqual([
      { start: '2026-09-14T06:00:00', end: '2026-09-14T07:30:00', minutes: 90 },
    ]);
  });

  it('ends an excursion that runs into a gap as unknown and keeps it red', () => {
    const result = analyze([at('06:00', 4), at('06:15', 6), at('09:00', 4)], LIMIT);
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
    const result = analyze(series('2026-09-14T00:00:00', values), LIMIT);
    expect(result.excursions).toEqual([]);
    expect(result.trendCPerDay).toBeCloseTo(1.5, 1);
    expect(result.status).toBe('amber');
  });

  describe('a slow drift that one day of data cannot show', () => {
    /** Readings every 15 minutes from 3.6°C, rising `perDay` °C a day. */
    const drift = (hours: number, perDay: number) =>
      series(
        '2026-09-14T00:00:00',
        Array.from({ length: hours * 4 + 1 }, (_, index) => 3.6 + (perDay * index) / 96),
      );

    it('calls 0.6°C a day over two days warming, though it never crosses the limit', () => {
      const result = analyze(drift(48, 0.6), LIMIT);
      expect(result.excursions).toEqual([]);
      expect(result.isWarming).toBe(true);
      expect(result.trendCPerDay).toBeCloseTo(0.6, 1);
      expect(result.status).toBe('amber');
    });

    it('does not call 0.3°C a day warming: that is a normal wobble', () => {
      expect(analyze(drift(48, 0.3), LIMIT)).toMatchObject({ isWarming: false, status: 'green' });
    });

    it('needs a day and a half of data for the two-day check', () => {
      expect(analyze(drift(30, 0.6), LIMIT)).toMatchObject({ isWarming: false, status: 'green' });
    });
  });

  it('is not fooled into a warming trend by one spike', () => {
    const values = Array.from({ length: 97 }, (_, index) => (index === 48 ? 9.4 : 4));
    const result = analyze(series('2026-09-14T00:00:00', values), LIMIT);
    expect(Math.abs(result.trendCPerDay ?? 0)).toBeLessThan(1);
    expect(result.status).toBe('green');
  });

  it('does not report a trend from less than 12 hours of data', () => {
    expect(analyze(series('2026-09-14T00:00:00', [3, 4, 5]), LIMIT).trendCPerDay).toBeNull();
  });

  it('is grey with no valid readings', () => {
    expect(analyze([], LIMIT).status).toBe('grey');
    expect(analyze([at('06:00', null)], LIMIT).status).toBe('grey');
  });

  it('is green when everything is fine', () => {
    const result = analyze(series('2026-09-14T00:00:00', [3.8, 3.9, 4.0, 3.9]), LIMIT);
    expect(result).toMatchObject({ status: 'green', excursions: [], gaps: [], errorReadings: 0 });
  });

  it('uses the fridge limit it is given', () => {
    expect(analyze([at('06:00', 7), at('06:15', 7)], 8).status).toBe('green');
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
