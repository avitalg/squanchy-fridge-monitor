import Papa from 'papaparse';
import type { Unit } from '../../shared/types.ts';
import { detectDateOrder, parseTimestamp } from './parseTimestamp.ts';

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

/** `3.8`, `3,8`, `+3.8`, `3.8 °C`, `3.8C`. A unit in the cell is ignored: the header or Settings decide. */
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

const indexOfMax = (scores: number[]): number =>
  scores.reduce((best, score, index) => (score > scores[best] ? index : best), 0);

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

/**
 * Reads one logger export. Columns are found by what is in them, not where they are:
 * the column with the most dates is the time, the temperature column is the numeric
 * one (preferring a header that says "temp" or "°").
 */
export function parseLoggerFile(fileName: string, content: string): ParsedLoggerFile {
  const lines = content.split(/\r?\n/).filter((line) => line.trim() !== '');
  const rows = Papa.parse<string[]>(lines.join('\n'), {
    delimiter: guessDelimiter(lines),
    skipEmptyLines: 'greedy',
  }).data.map((row) => row.map((cell) => cell.trim()));

  // Not Math.max(...lengths): spreading a long file's rows overflows the call stack.
  const columnCount = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  const columns = Array.from({ length: columnCount }, (_, index) => index);
  const cellsOf = (column: number, from = 0): string[] =>
    rows.slice(from).map((row) => row[column] ?? '');

  const timeColumn = indexOfMax(columns.map((c) => cellsOf(c).filter(isDateLike).length));
  const firstDataRow = rows.findIndex((row) => isDateLike(row[timeColumn] ?? ''));
  const preamble = rows.slice(0, Math.max(firstDataRow, 0)).flat().join(' ');
  const loggerId = findLoggerId(fileName, firstDataRow === -1 ? content : preamble);

  if (firstDataRow === -1) {
    return { loggerId, headerUnit: null, readings: [], badRows: 0, duplicates: 0 };
  }

  const dataRowCount = rows.length - firstDataRow;
  const otherColumns = columns.filter((column) => column !== timeColumn);
  const clockColumn = otherColumns.find(
    (column) =>
      cellsOf(column, firstDataRow).filter((cell) => CLOCK_ONLY.test(cell)).length >
      dataRowCount / 2,
  );
  const header = rows[firstDataRow - 1] ?? [];
  const valueColumns = otherColumns.filter((column) => column !== clockColumn);
  const numericCounts = valueColumns.map(
    (column) => cellsOf(column, firstDataRow).filter((cell) => parseNumber(cell) !== null).length,
  );
  const tempColumn =
    valueColumns.find(
      (column, index) => TEMP_HEADER.test(header[column] ?? '') && numericCounts[index] > 0,
    ) ?? valueColumns[indexOfMax(numericCounts)];

  const timeTexts = rows
    .slice(firstDataRow)
    .map((row) => [row[timeColumn], clockColumn === undefined ? '' : row[clockColumn]].join(' '));
  const order = detectDateOrder(timeTexts);

  let badRows = 0;
  const byTime = new Map<string, RawReading>();
  let duplicates = 0;
  timeTexts.forEach((timeText, index) => {
    const ts = parseTimestamp(timeText, order);
    if (ts === null) {
      badRows += 1;
      return;
    }
    if (byTime.has(ts)) {
      duplicates += 1;
      return;
    }
    const cell = tempColumn === undefined ? '' : (rows[firstDataRow + index][tempColumn] ?? '');
    byTime.set(ts, { ts, value: parseNumber(cell) });
  });

  const readings = [...byTime.values()].sort((a, b) => a.ts.localeCompare(b.ts));
  return { loggerId, headerUnit: findUnit(preamble), readings, badRows, duplicates };
}

export function toCelsius(value: number | null, unit: Unit): number | null {
  if (value === null) {
    return null;
  }
  const celsius = unit === 'F' ? ((value - 32) * 5) / 9 : value;
  return Math.round(celsius * 10) / 10;
}
