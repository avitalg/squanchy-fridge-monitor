import type { Analysis } from './types.ts';
import {
  describeProblem,
  describeTrend,
  formatDateTime,
  formatDuration,
  formatTemp,
  plural,
} from './format.ts';

describe('formatDateTime', () => {
  it('shows day name, day/month and time', () => {
    expect(formatDateTime('2026-09-14T06:15:00')).toBe('Mon 14/09 06:15');
  });

  it('adds the year when asked', () => {
    expect(formatDateTime('2026-09-14T06:15:00', { withYear: true })).toBe('Mon 14/09/2026 06:15');
  });
});

describe('plural', () => {
  it('says one reading, not one readings', () => {
    expect(plural(1, 'reading')).toBe('1 reading');
    expect(plural(0, 'reading')).toBe('0 readings');
    expect(plural(672, 'reading')).toBe('672 readings');
  });
});

describe('formatDuration', () => {
  it.each([
    [15, '15 m'],
    [60, '1 h'],
    [135, '2 h 15 m'],
    [1440, '1 d'],
    [2970, '2 d 1 h'],
  ])('formats %i minutes as %s', (minutes, expected) => {
    expect(formatDuration(minutes)).toBe(expected);
  });
});

describe('formatTemp', () => {
  it('shows one decimal and the unit', () => {
    expect(formatTemp(4)).toBe('4.0°C');
    expect(formatTemp(null)).toBe('—');
  });
});

describe('describeProblem', () => {
  const base: Analysis = {
    status: 'green',
    latest: { ts: '2026-09-14T06:00:00', tempC: 4 },
    excursions: [],
    gaps: [],
    errorReadings: 0,
    trendCPerDay: null,
    isWarming: false,
    minutesAboveLimit: 0,
  };

  it('says when a fridge is still above its limit', () => {
    const analysis: Analysis = {
      ...base,
      status: 'red',
      excursions: [
        {
          start: '2026-09-14T06:15:00',
          end: null,
          endReason: 'ongoing',
          durationMinutes: 30,
          peakC: 7.1,
          brief: false,
        },
      ],
    };
    expect(describeProblem(analysis, 5)).toBe('Above 5°C since Mon 14/09 06:15 (peak 7.1°C)');
  });

  it('describes the longest sustained excursion', () => {
    const excursion = {
      end: '2026-09-14T09:00:00',
      endReason: 'recovered' as const,
      peakC: 6,
      brief: false,
    };
    const analysis: Analysis = {
      ...base,
      status: 'red',
      excursions: [
        { ...excursion, start: '2026-09-14T08:00:00', durationMinutes: 60 },
        { ...excursion, start: '2026-09-15T08:00:00', durationMinutes: 135, peakC: 8.2 },
      ],
    };
    expect(describeProblem(analysis, 5)).toBe('Above 5°C for 2 h 15 m on Tue 15/09 (peak 8.2°C)');
  });

  it('describes a warming trend, a gap or error readings', () => {
    expect(
      describeProblem({ ...base, status: 'amber', trendCPerDay: 1.5, isWarming: true }, 5),
    ).toBe('Warming 1.5°C a day');
    const gap = { start: '2026-09-14T06:15:00', end: '2026-09-14T08:30:00', minutes: 135 };
    expect(describeProblem({ ...base, status: 'amber', gaps: [gap] }, 5)).toBe(
      'No data for 2 h 15 m from Mon 14/09 06:15',
    );
    expect(describeProblem({ ...base, status: 'amber', errorReadings: 3 }, 5)).toBe(
      '3 error readings',
    );
  });

  it('names the error readings when the logger wrote nothing else', () => {
    expect(describeProblem({ ...base, status: 'amber', latest: null, errorReadings: 96 }, 5)).toBe(
      '96 error readings',
    );
  });

  it('says how an excursion that runs into missing data ended, in plain words', () => {
    const analysis: Analysis = {
      ...base,
      status: 'red',
      excursions: [
        {
          start: '2026-09-14T06:15:00',
          end: null,
          endReason: 'no-data',
          durationMinutes: 0,
          peakC: 8,
          brief: false,
        },
      ],
    };
    expect(describeProblem(analysis, 5)).toBe(
      'Above 5°C until the data stops on Mon 14/09 (peak 8.0°C)',
    );
  });

  it('says "1 error reading", not "1 error readings"', () => {
    expect(describeProblem({ ...base, status: 'amber', errorReadings: 1 }, 5)).toBe(
      '1 error reading',
    );
  });

  it('names the gap, not a small rise, when the gap is what made the fridge amber', () => {
    const gap = { start: '2026-09-14T06:15:00', end: '2026-09-14T08:30:00', minutes: 135 };
    expect(describeProblem({ ...base, status: 'amber', gaps: [gap], trendCPerDay: 0.3 }, 5)).toBe(
      'No data for 2 h 15 m from Mon 14/09 06:15',
    );
  });

  it('describes grey and green fridges', () => {
    expect(describeProblem({ ...base, status: 'grey', latest: null }, 5)).toBe('No data');
    expect(describeProblem(base, 5)).toBe('All good');
  });
});

describe('describeTrend', () => {
  it.each([
    [null, null],
    [0, 'Steady over the last day'],
    [-0, 'Steady over the last day'],
    [0.4, 'Warming 0.4°C a day over the last day'],
    [-0.6, 'Cooling 0.6°C a day over the last day'],
  ])('words a trend of %s', (trend, expected) => {
    expect(describeTrend(trend)).toBe(expected);
  });
});
