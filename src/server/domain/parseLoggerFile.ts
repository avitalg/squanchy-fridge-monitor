import Papa from 'papaparse';
import type { Unit } from '../../shared/types.ts';
import { detectDateOrder, parseTimestamp, type DateOrder } from './parseTimestamp.ts';

export interface RawReading {
  ts: string;
  /** As written in the file, in the file's unit. `null` = error reading (e.g. "ERR"). */
  value: number | null;
}

export interface ParsedLoggerFile {
  loggerId: string | null;
  headerUnit: Unit | null;
  readings: RawReading[];
  badRows: number;
  duplicates: number;
}

const DELIMITERS = ['\t', ';', ','];
const LOGGER_ID = /(?:^|[^a-z])TL[-_ ]?(\d{3,})/i;
const TEMP_HEADER = /temp|°|celsius|fahrenheit|deg/i;
const CLOCK_ONLY = /^\d{1,2}:\d{2}(:\d{2})?(\s*[ap]\.?m\.?)?$/i;
const FAHRENHEIT = /°\s*F\b|\(\s*F\s*\)|fahrenheit|\bdeg\s*F\b/i;
const CELSIUS = /°\s*C\b|\(\s*C\s*\)|celsius|\bdeg\s*C\b/i;

const isDateLike = (cell: string): boolean =>
  parseTimestamp(cell, 'dmy') !== null || parseTimestamp(cell, 'mdy') !== null;

/** `3.8`, `3,8`, `+3.8`, `3.8 °C`, `3.8C`. The unit in a cell is ignored: the header or Settings decide it. */
const TEMP_CELL = /^([+-]?\d+(?:[.,]\d+)?)\s*(?:°\s*)?[CF]?$/i;

function parseNumber(cell: string): number | null {
  const match = cell.trim().match(TEMP_CELL);
  return match ? Number(match[1].replace(',', '.')) : null;
}

/** The separator found on the most lines wins; ties go to tab, then semicolon. */
function guessDelimiter(lines: string[]): string {
  const linesWith = (delimiter: string): number =>
    lines.filter((line) => line.includes(delimiter)).length;
  return DELIMITERS.reduce((best, delimiter) =>
    linesWith(delimiter) > linesWith(best) ? delimiter : best,
  );
}

const indexOfMax = (scores: number[]): number => scores.indexOf(Math.max(...scores));

export function findLoggerId(...texts: string[]): string | null {
  for (const text of texts) {
    const match = text.match(LOGGER_ID);
    if (match) {
      return `TL-${match[1]}`;
    }
  }
  return null;
}

function findUnit(text: string): Unit | null {
  if (FAHRENHEIT.test(text)) {
    return 'F';
  }
  return CELSIUS.test(text) ? 'C' : null;
}

function parseRows(content: string): string[][] {
  const lines = content.split(/\r?\n/).filter((line) => line.trim() !== '');
  return Papa.parse<string[]>(lines.join('\n'), {
    delimiter: guessDelimiter(lines),
    skipEmptyLines: 'greedy',
  }).data.map((row) => row.map((cell) => cell.trim()));
}

// Not Math.max(...lengths): spreading a long file's rows overflows the call stack.
const columnCount = (rows: string[][]): number =>
  rows.reduce((widest, row) => Math.max(widest, row.length), 0);

const cells = (rows: string[][], column: number, from = 0): string[] =>
  rows.slice(from).map((row) => row[column] ?? '');

function mostDateColumn(rows: string[][]): number {
  const scores = Array.from(
    { length: columnCount(rows) },
    (_, column) => cells(rows, column).filter(isDateLike).length,
  );
  return indexOfMax(scores);
}

function otherColumns(rows: string[][], skip: number[]): number[] {
  return Array.from({ length: columnCount(rows) }, (_, column) => column).filter(
    (column) => !skip.includes(column),
  );
}

function clockColumn(rows: string[][], time: number, from: number): number | undefined {
  const dataRows = rows.length - from;
  return otherColumns(rows, [time]).find(
    (column) =>
      cells(rows, column, from).filter((cell) => CLOCK_ONLY.test(cell)).length > dataRows / 2,
  );
}

function numericCount(rows: string[][], column: number, from: number): number {
  return cells(rows, column, from).filter((cell) => parseNumber(cell) !== null).length;
}

function tempColumn(
  rows: string[][],
  time: number,
  clock: number | undefined,
  from: number,
): number | undefined {
  const header = rows[from - 1] ?? [];
  const candidates = otherColumns(rows, clock === undefined ? [time] : [time, clock]);
  const named = candidates.find(
    (column) => TEMP_HEADER.test(header[column] ?? '') && numericCount(rows, column, from) > 0,
  );
  const counts = candidates.map((column) => numericCount(rows, column, from));
  return named ?? candidates[indexOfMax(counts)];
}

interface LocatedFile {
  from: number;
  time: number;
  clock?: number;
  temp?: number;
  preamble: string;
}

function locateColumns(rows: string[][]): LocatedFile | null {
  const time = mostDateColumn(rows);
  const from = rows.findIndex((row) => isDateLike(row[time] ?? ''));
  if (from === -1) {
    return null;
  }
  const clock = clockColumn(rows, time, from);
  return {
    from,
    time,
    clock,
    temp: tempColumn(rows, time, clock, from),
    preamble: rows.slice(0, from).flat().join(' '),
  };
}

const joinedTime = (row: string[], time: number, clock: number | undefined): string =>
  [row[time], clock === undefined ? '' : row[clock]].join(' ');

const tempCell = (row: string[] | undefined, column: number | undefined): string =>
  column === undefined || row === undefined ? '' : (row[column] ?? '');

function rememberReading(
  byTime: Map<string, RawReading>,
  text: string,
  order: DateOrder,
  cell: string,
): 'bad' | 'duplicate' | 'kept' {
  const ts = parseTimestamp(text, order);
  if (ts === null) {
    return 'bad';
  }
  if (byTime.has(ts)) {
    return 'duplicate';
  }
  byTime.set(ts, { ts, value: parseNumber(cell) });
  return 'kept';
}

function readingsFrom(
  rows: string[][],
  located: LocatedFile,
): Pick<ParsedLoggerFile, 'readings' | 'badRows' | 'duplicates'> {
  const texts = rows.slice(located.from).map((row) => joinedTime(row, located.time, located.clock));
  const order = detectDateOrder(texts);
  const byTime = new Map<string, RawReading>();
  const outcomes = texts.map((text, index) =>
    rememberReading(byTime, text, order, tempCell(rows[located.from + index], located.temp)),
  );
  return {
    readings: [...byTime.values()].sort((a, b) => a.ts.localeCompare(b.ts)),
    badRows: outcomes.filter((outcome) => outcome === 'bad').length,
    duplicates: outcomes.filter((outcome) => outcome === 'duplicate').length,
  };
}

function emptyFile(loggerId: string | null): ParsedLoggerFile {
  return { loggerId, headerUnit: null, readings: [], badRows: 0, duplicates: 0 };
}

/**
 * Reads one logger export. Columns are found by what is in them, not where they are:
 * the column with the most dates is the time, the temperature column is the numeric
 * one (preferring a header that says "temp" or "°").
 */
export function parseLoggerFile(fileName: string, content: string): ParsedLoggerFile {
  const rows = parseRows(content);
  const located = locateColumns(rows);
  const loggerId = findLoggerId(fileName, located?.preamble ?? content);
  if (located === null) {
    return emptyFile(loggerId);
  }
  return { loggerId, headerUnit: findUnit(located.preamble), ...readingsFrom(rows, located) };
}

export function toCelsius(value: number | null, unit: Unit): number | null {
  if (value === null) {
    return null;
  }
  const celsius = unit === 'F' ? ((value - 32) * 5) / 9 : value;
  return Math.round(celsius * 10) / 10;
}
