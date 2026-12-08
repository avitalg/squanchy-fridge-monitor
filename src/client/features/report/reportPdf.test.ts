import type { Analysis, Excursion, FridgeSummary, Period } from '../../../shared/types.ts';
import { reportFilename, reportPdf, summaryFor } from './reportPdf.ts';

const period: Period = { from: '2026-09-14', to: '2026-09-20' };

const door: Excursion = {
  start: '2026-09-14T08:00:00',
  end: '2026-09-14T08:15:00',
  endReason: 'recovered',
  durationMinutes: 15,
  peakC: 9.4,
  brief: true,
};

const long: Excursion = {
  start: '2026-09-14T12:00:00',
  end: '2026-09-14T16:00:00',
  endReason: 'recovered',
  durationMinutes: 240,
  peakC: 8.1,
  brief: false,
};

function fridge(name: string, excursions: Excursion[] = []): FridgeSummary {
  const analysis: Analysis = {
    status: 'green',
    latest: { ts: '2026-09-14T18:00:00', tempC: 4.2 },
    excursions,
    gaps: [{ start: '2026-09-14T06:15:00', end: '2026-09-14T08:30:00', minutes: 135 }],
    errorReadings: 0,
    trendCPerDay: null,
    isWarming: false,
    minutesAboveLimit: 0,
  };
  return { id: 1, branch: "Ra'anana", name, loggerId: 'TL-0417', analysis };
}

function textOf(bytes: Uint8Array): string {
  let text = '';
  bytes.forEach((byte) => {
    text += String.fromCharCode(byte);
  });
  return text;
}

/** The cross-reference table has to point at each object, or a phone will not open the file. */
function expectValidPdf(bytes: Uint8Array) {
  const text = textOf(bytes);
  expect(text.startsWith('%PDF-1.4\n')).toBe(true);
  expect(text.endsWith('%%EOF\n')).toBe(true);
  const startxref = Number(text.match(/startxref\n(\d+)\n/)?.[1]);
  expect(text.slice(startxref, startxref + 5)).toBe('xref\n');
  const offsets = [...text.matchAll(/^(\d{10}) 00000 n $/gm)].map((match) => Number(match[1]));
  expect(offsets.length).toBeGreaterThan(0);
  offsets.forEach((offset) => {
    expect(text.slice(offset, offset + 12)).toMatch(/^\d+ 0 obj\n/);
  });
}

describe('reportPdf', () => {
  it('saves the same times the page lists, and stays a valid file with a degree sign', () => {
    const bytes = reportPdf({
      period,
      branch: '',
      times: 'all',
      fridges: [fridge('Display (2)', [door, long])],
    });

    expectValidPdf(bytes);
    const text = textOf(bytes);
    expect(text).toContain('Display \\(2\\)');
    expect(text).toContain('Door opening');
    expect(text).toContain('Over 30 min');
    expect(text).toContain('9.4\\260C');
    expect(text).toContain('No data for 2 h 15 m');
    expect(text).toContain("RA'ANANA");
  });

  it('leaves door openings out of an over-30-minutes file, and the other way round', () => {
    const fridges = [fridge('Walk-in', [door, long])];
    const over = textOf(reportPdf({ period, branch: 'Tel Aviv', times: 'over', fridges }));
    expect(over).toContain('Only times over 30 minutes');
    expect(over).toContain('8.1\\260C');
    expect(over).not.toContain('Door opening');
    expect(over).not.toContain('9.4');

    const doors = textOf(reportPdf({ period, branch: '', times: 'door', fridges }));
    expect(doors).toContain('Only door openings');
    expect(doors).toContain('Door opening');
    expect(doors).not.toContain('Over 30 min');
  });

  it('starts a new page before the text runs off the bottom', () => {
    const fridges = Array.from({ length: 40 }, (_, index) => ({
      ...fridge(`Fridge ${index}`, [long]),
      id: index,
    }));
    const text = textOf(reportPdf({ period, branch: '', times: 'all', fridges }));
    const count = Number(text.match(/\/Count (\d+)/)?.[1]);
    expect(count).toBeGreaterThan(1);
    expect(text).toContain(`Page ${count} of ${count}`);
  });
});

describe('summaryFor', () => {
  it('says the logger wrote only errors, not that there were no readings', () => {
    const onlyErrors = fridge('Dairy');
    onlyErrors.analysis = {
      ...onlyErrors.analysis,
      status: 'amber',
      latest: null,
      gaps: [],
      errorReadings: 96,
    };
    expect(summaryFor(onlyErrors, 'all')).toBe(
      'No temperatures: the logger wrote 96 error readings.',
    );
  });
});

describe('reportFilename', () => {
  it('names the file from the dates, the branch and which times', () => {
    expect(reportFilename(period, '', 'all')).toBe(
      'fridge-temperatures-2026-09-14-to-2026-09-20.pdf',
    );
    expect(reportFilename(period, "Ra'anana", 'over')).toBe(
      'fridge-temperatures-ra-anana-2026-09-14-to-2026-09-20-over-30-minutes.pdf',
    );
    expect(reportFilename(period, 'Tel Aviv', 'door')).toBe(
      'fridge-temperatures-tel-aviv-2026-09-14-to-2026-09-20-door-openings.pdf',
    );
  });
});
