// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import type { Analysis, Excursion, Reading } from '../../../shared/types.ts';
import { TempChart, chartPoints, excursionEndMs } from './TempChart.tsx';

const excursion: Excursion = {
  start: '2026-09-14T06:00:00',
  end: null,
  endReason: 'no-data',
  durationMinutes: 45,
  peakC: 7,
  brief: false,
};

describe('excursionEndMs', () => {
  it('shades an excursion that runs into a gap only until the data stops', () => {
    expect(excursionEndMs(excursion)).toBe(Date.parse('2026-09-14T06:45:00Z'));
  });

  it('shades a recovered excursion until it was back under', () => {
    expect(
      excursionEndMs({ ...excursion, end: '2026-09-14T07:00:00', endReason: 'recovered' }),
    ).toBe(Date.parse('2026-09-14T07:00:00Z'));
  });

  it('gives a one-reading spike some width so it can be seen', () => {
    expect(excursionEndMs({ ...excursion, durationMinutes: 0 })).toBe(
      Date.parse('2026-09-14T06:15:00Z'),
    );
  });
});

describe('error readings on the chart', () => {
  const readings: Reading[] = [
    { ts: '2026-09-14T06:00:00', tempC: 3.5 },
    { ts: '2026-09-14T06:15:00', tempC: null },
    { ts: '2026-09-14T06:30:00', tempC: null },
    { ts: '2026-09-14T06:45:00', tempC: 3.9 },
  ];
  const analysis: Analysis = {
    status: 'amber',
    latest: readings[3],
    excursions: [],
    gaps: [],
    errorReadings: 2,
    trendCPerDay: null,
    isWarming: false,
    minutesAboveLimit: 0,
  };

  it('marks each one on the 0°C line and breaks the temperature line there', () => {
    expect(chartPoints(readings, []).map(({ tempC, errorMark }) => [tempC, errorMark])).toEqual([
      [3.5, null],
      [null, 0],
      [null, 0],
      [3.9, null],
    ]);
  });

  it('says how many are marked, for a screen reader', () => {
    render(<TempChart readings={readings} analysis={analysis} />);
    expect(
      screen.getByRole('img', {
        name: 'Temperature chart with the 5°C limit, 2 error readings marked',
      }),
    ).toBeInTheDocument();
  });
});
