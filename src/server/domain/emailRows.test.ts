import type { Reading, Unit } from '../../shared/types.ts';
import { analyze } from './analyze.ts';
import { parseLoggerFile, toCelsius } from './parseLoggerFile.ts';

/**
 * Summer's 16 rows from the email, as each logger's own file would hold them (time and temperature
 * only), in the order she pasted them. A golden test: every mess she names, end to end.
 */
const EMAIL_FILES: { name: string; unit: Unit; rows: string[] }[] = [
  {
    name: 'TL-0512.csv',
    unit: 'C',
    rows: [
      '2026-09-14 06:00,3.8',
      '2026-09-14 06:15,3.9',
      '2026-09-14 06:15,3.9',
      '2026-09-14 08:30,4.0',
    ],
  },
  {
    name: 'TL-0417.csv',
    unit: 'C',
    rows: [
      '2026-09-14 06:00,4.1',
      '2026-09-14 06:15,9.4',
      '2026-09-14 06:30,4.3',
      '2026-09-14 05:45,4.0',
    ],
  },
  {
    name: 'TL-0231.csv',
    unit: 'F',
    rows: ['14/09/2026 06:00,38.3', '14/09/2026 06:15,39.0', '14/09/2026 06:30,ERR'],
  },
  {
    name: 'TL-0388.csv',
    unit: 'C',
    rows: [
      '2026-09-14 06:00,4.6',
      '2026-09-14 06:15,5.4',
      '2026-09-14 06:30,6.3',
      '2026-09-14 06:45,7.1',
    ],
  },
];

function read(name: string) {
  const file = EMAIL_FILES.find((candidate) => candidate.name === name);
  if (file === undefined) {
    throw new Error(name);
  }
  const parsed = parseLoggerFile(file.name, ['Time,Temp', ...file.rows].join('\n'));
  const readings: Reading[] = parsed.readings.map((reading) => ({
    ts: reading.ts,
    tempC: toCelsius(reading.value, file.unit),
  }));
  return { parsed, readings, analysis: analyze(readings) };
}

describe("Summer's rows from the email", () => {
  it('Jerusalem: drops the duplicate 06:15 and finds the gap to 08:30 (amber)', () => {
    const { parsed, analysis } = read('TL-0512.csv');
    expect(parsed).toMatchObject({ loggerId: 'TL-0512', duplicates: 1, badRows: 0 });
    expect(analysis.gaps).toEqual([
      { start: '2026-09-14T06:15:00', end: '2026-09-14T08:30:00', minutes: 135 },
    ]);
    expect(analysis.status).toBe('amber');
  });

  it('Tel Aviv: puts 05:45 first and calls the 9.4 a door opening (green)', () => {
    const { readings, analysis } = read('TL-0417.csv');
    expect(readings.map((reading) => reading.ts.slice(11, 16))).toEqual([
      '05:45',
      '06:00',
      '06:15',
      '06:30',
    ]);
    expect(analysis.excursions).toMatchObject([{ start: '2026-09-14T06:15:00', brief: true }]);
    expect(analysis.status).toBe('green');
  });

  it('Haifa: reads day-first dates, converts °F to °C and keeps ERR as missing (amber)', () => {
    const { readings, analysis } = read('TL-0231.csv');
    expect(readings).toEqual([
      { ts: '2026-09-14T06:00:00', tempC: 3.5 },
      { ts: '2026-09-14T06:15:00', tempC: 3.9 },
      { ts: '2026-09-14T06:30:00', tempC: null },
    ]);
    expect(analysis).toMatchObject({ errorReadings: 1, status: 'amber' });
  });

  it('Rishon: 4.6 → 7.1 is still above 5°C at the last reading (red)', () => {
    const { analysis } = read('TL-0388.csv');
    expect(analysis.excursions).toMatchObject([
      { start: '2026-09-14T06:15:00', endReason: 'ongoing', peakC: 7.1, brief: false },
    ]);
    expect(analysis.status).toBe('red');
  });
});
