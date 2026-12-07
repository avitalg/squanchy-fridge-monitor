import type { Excursion } from '../../../shared/types.ts';
import { excursionEndMs } from './TempChart.tsx';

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
