import type { UploadFileInput } from '../../shared/types.ts';

/**
 * One made-up week of logger files (14–20 Sept 2026) in five different layouts,
 * with every problem from Summer's email planted on purpose.
 */

type Point = { ts: string; tempC: number | null };
type Layout = 'standard' | 'reversed' | 'haifa' | 'european' | 'split';

const WEEK_START = Date.parse('2026-09-14T00:00:00Z');
const STEP_MINUTES = 15;
const READINGS_PER_WEEK = 7 * 24 * 4;

/** Small deterministic random numbers, so the sample files never change. */
function random(seedText: string): () => number {
  let seed = [...seedText].reduce((hash, char) => (hash * 31 + char.charCodeAt(0)) | 0, 7);
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let value = Math.imul(seed ^ (seed >>> 15), seed | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

const tsAt = (index: number): string =>
  new Date(WEEK_START + index * STEP_MINUTES * 60_000).toISOString().slice(0, 19);

const indexOf = (ts: string): number =>
  (Date.parse(`${ts}Z`) - WEEK_START) / (STEP_MINUTES * 60_000);

/** A healthy fridge: about `meanC`, with a little noise. */
function healthyWeek(loggerId: string, meanC = 3.6, noiseC = 0.25): Point[] {
  const next = random(loggerId);
  return Array.from({ length: READINGS_PER_WEEK }, (_, index) => ({
    ts: tsAt(index),
    tempC: meanC + (next() * 2 - 1) * noiseC,
  }));
}

function setValues(points: Point[], values: Record<string, number | null>): void {
  Object.entries(values).forEach(([ts, tempC]) => {
    points[indexOf(ts)].tempC = tempC;
  });
}

const without = (points: Point[], from: string, to: string): Point[] =>
  points.filter((point) => point.ts <= from || point.ts >= to);

const day = (ts: string) => ts.slice(0, 10);
const time = (ts: string) => ts.slice(11, 16);
const [isoDate, slashDate, dotDate] = [
  (ts: string) => `${day(ts)} ${time(ts)}`,
  (ts: string) => `${ts.slice(8, 10)}/${ts.slice(5, 7)}/${ts.slice(0, 4)}`,
  (ts: string) => `${ts.slice(8, 10)}.${ts.slice(5, 7)}.${ts.slice(0, 4)} ${time(ts)}`,
];

function formatTemp(tempC: number | null, unit: 'C' | 'F', decimalComma = false): string {
  if (tempC === null) {
    return 'ERR';
  }
  const text = (unit === 'F' ? (tempC * 9) / 5 + 32 : tempC).toFixed(1);
  return decimalComma ? text.replace('.', ',') : text;
}

function standardLines(points: Point[], unit: 'C' | 'F'): string[] {
  return [
    'Time,Temp',
    ...points.map((point) => `${isoDate(point.ts)},${formatTemp(point.tempC, unit)}`),
  ];
}

function reversedLines(loggerId: string, points: Point[], unit: 'C' | 'F'): string[] {
  return [
    `Serial: ${loggerId}`,
    'Temperature,Recorded at',
    ...points.map((point) => `${formatTemp(point.tempC, unit)},${isoDate(point.ts)}`),
  ];
}

function haifaLines(loggerId: string, points: Point[], unit: 'C' | 'F'): string[] {
  return [
    `Logger: ${loggerId}`,
    'Date/Time;Value',
    ...points.map(
      (point) => `${slashDate(point.ts)} ${time(point.ts)};${formatTemp(point.tempC, unit)}`,
    ),
  ];
}

function europeanLines(points: Point[], unit: 'C' | 'F'): string[] {
  return [
    'Time\tTemp °C',
    ...points.map((point) => `${dotDate(point.ts)}\t${formatTemp(point.tempC, unit, true)}`),
  ];
}

function splitLines(points: Point[], unit: 'C' | 'F'): string[] {
  return [
    'No.,Date,Time,Temp,Battery %',
    ...points.map(
      (point, index) =>
        `${index + 1},${slashDate(point.ts)},${time(point.ts)},${formatTemp(point.tempC, unit)},87`,
    ),
  ];
}

function renderLines(loggerId: string, layout: Layout, points: Point[], unit: 'C' | 'F'): string[] {
  const lines: Record<Layout, () => string[]> = {
    standard: () => standardLines(points, unit),
    reversed: () => reversedLines(loggerId, points, unit),
    haifa: () => haifaLines(loggerId, points, unit),
    european: () => europeanLines(points, unit),
    split: () => splitLines(points, unit),
  };
  return lines[layout]();
}

function renderFile(loggerId: string, layout: Layout, points: Point[], unit: 'C' | 'F'): string {
  return `${renderLines(loggerId, layout, points, unit).join('\n')}\n`;
}

interface SampleLogger {
  loggerId: string;
  fileName: string;
  layout: Layout;
  unit?: 'C' | 'F';
  points: Point[];
  /** Extra raw lines, e.g. a duplicate or an out-of-order row. */
  extraRows?: (content: string) => string;
}

function jerusalemDairy(): SampleLogger {
  // From the email: a gap between 06:15 and 08:30, and a row pasted twice.
  const points = healthyWeek('TL-0512');
  setValues(points, {
    '2026-09-14T06:00:00': 3.8,
    '2026-09-14T06:15:00': 3.9,
    '2026-09-14T08:30:00': 4.0,
  });
  return {
    loggerId: 'TL-0512',
    fileName: 'TL-0512_2026-09-14.csv',
    layout: 'standard',
    points: without(points, '2026-09-14T06:15:00', '2026-09-14T08:30:00'),
    extraRows: (content) => `${content}2026-09-14 06:15,3.9\n`,
  };
}

function telAvivLogger(): SampleLogger {
  // From the email: a delivery spike of 9.4°C, rows out of order, and the logger
  // moved to the new display fridge on the 17th.
  const points = healthyWeek('TL-0417', 3.8);
  setValues(points, {
    '2026-09-14T05:45:00': 4.0,
    '2026-09-14T06:00:00': 4.1,
    '2026-09-14T06:15:00': 9.4,
    '2026-09-14T06:30:00': 4.3,
    '2026-09-17T06:00:00': 3.7,
  });
  const early = points.splice(indexOf('2026-09-14T05:45:00'), 1);
  points.splice(indexOf('2026-09-14T06:30:00'), 0, ...early);
  return { loggerId: 'TL-0417', fileName: 'tel-aviv week 38.csv', layout: 'reversed', points };
}

function haifaDairy(): SampleLogger {
  // From the email: the old logger in °F, day-first dates, and ERR readings.
  const points = healthyWeek('TL-0231', 3.7);
  setValues(points, {
    '2026-09-14T06:00:00': 3.5,
    '2026-09-14T06:15:00': 3.9,
    '2026-09-14T06:30:00': null,
    '2026-09-16T22:00:00': null,
    '2026-09-19T03:15:00': null,
  });
  return { loggerId: 'TL-0231', fileName: 'haifa dairy.csv', layout: 'haifa', unit: 'F', points };
}

/** From the email: slowly warming past 5°C on Monday morning; fixed by 09:30. */
const RISHON_CREAM_MONDAY: Record<string, number> = {
  '2026-09-14T06:00:00': 4.6,
  '2026-09-14T06:15:00': 5.4,
  '2026-09-14T06:30:00': 6.3,
  '2026-09-14T06:45:00': 7.1,
  '2026-09-14T07:00:00': 7.4,
  '2026-09-14T07:15:00': 7.6,
  '2026-09-14T07:30:00': 7.8,
  '2026-09-14T07:45:00': 7.9,
  '2026-09-14T08:00:00': 7.9,
  '2026-09-14T08:15:00': 7.7,
  '2026-09-14T08:30:00': 7.0,
  '2026-09-14T08:45:00': 6.2,
  '2026-09-14T09:00:00': 5.6,
  '2026-09-14T09:15:00': 5.1,
  '2026-09-14T09:30:00': 4.6,
};

function rishonCreamCakes(): SampleLogger {
  const points = healthyWeek('TL-0388', 3.9);
  setValues(points, RISHON_CREAM_MONDAY);
  return {
    loggerId: 'TL-0388',
    fileName: 'TL-0388_2026-09-14.csv',
    layout: 'standard',
    points,
  };
}

function rishonDairy(): SampleLogger {
  // "Slowly dying for two days": warming 1.3°C a day, still under 5°C.
  const points = healthyWeek('TL-0389', 2.0, 0.1);
  const rampStart = indexOf('2026-09-19T00:00:00');
  points.forEach((point, index) => {
    if (index >= rampStart) {
      point.tempC = (point.tempC ?? 2) + (1.3 * (index - rampStart)) / 96;
    }
  });
  return { loggerId: 'TL-0389', fileName: 'TL-0389 week 38.txt', layout: 'european', points };
}

function beershebaWalkIn(): SampleLogger {
  // Compressor failure overnight: 4 hours between 7 and 9°C.
  const points = healthyWeek('TL-0601', 3.4);
  points.forEach((point) => {
    if (point.ts >= '2026-09-16T01:00:00' && point.ts < '2026-09-16T05:00:00') {
      point.tempC = 7 + ((point.tempC ?? 0) % 1) * 2;
    }
  });
  return { loggerId: 'TL-0601', fileName: 'TL-0601.csv', layout: 'split', points };
}

function netanyaDairy(): SampleLogger {
  // The battery ran out for 5 hours.
  const points = without(healthyWeek('TL-0611'), '2026-09-18T10:00:00', '2026-09-18T15:00:00');
  return { loggerId: 'TL-0611', fileName: 'TL-0611 week 38.txt', layout: 'european', points };
}

function holonDairy(): SampleLogger {
  // A file that does not say which logger it came from.
  return {
    loggerId: 'TL-0702',
    fileName: 'export (3).csv',
    layout: 'standard',
    points: healthyWeek('TL-0702'),
  };
}

const HEALTHY: [string, Layout][] = [
  ['TL-0513', 'standard'],
  ['TL-0232', 'standard'],
  ['TL-0602', 'split'],
  ['TL-0612', 'european'],
  ['TL-0621', 'standard'],
  ['TL-0622', 'reversed'],
  ['TL-0631', 'split'],
  ['TL-0632', 'standard'],
  ['TL-0641', 'european'],
  ['TL-0642', 'standard'],
  ['TL-0651', 'reversed'],
  ['TL-0703', 'standard'],
];

function healthyLogger([loggerId, layout]: [string, Layout]): SampleLogger {
  const points = healthyWeek(loggerId);
  // A delivery on Tuesday morning: one warm reading, which is fine.
  setValues(points, { '2026-09-15T07:00:00': 6.8 });
  const fileName = layout === 'reversed' ? `${loggerId.toLowerCase()}.csv` : `${loggerId}.csv`;
  return { loggerId, fileName, layout, points };
}

function plantedLoggers(): SampleLogger[] {
  return [
    jerusalemDairy(),
    telAvivLogger(),
    haifaDairy(),
    rishonCreamCakes(),
    rishonDairy(),
    beershebaWalkIn(),
    netanyaDairy(),
    holonDairy(),
    ...HEALTHY.map(healthyLogger),
  ];
}

function toUploadFile(logger: SampleLogger): UploadFileInput {
  const content = renderFile(logger.loggerId, logger.layout, logger.points, logger.unit ?? 'C');
  return { name: logger.fileName, content: logger.extraRows?.(content) ?? content };
}

/** Eilat sends no file this week, so its fridge stays grey. */
export function generateSampleFiles(): UploadFileInput[] {
  return plantedLoggers().map(toUploadFile);
}
