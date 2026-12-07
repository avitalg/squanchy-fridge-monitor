import type {
  Analysis,
  FilePreview,
  Reading,
  UploadFileInput,
  UploadResult,
  Unit,
} from '../../../shared/types.ts';
import { formatDateTime, formatDuration } from '../../../shared/format.ts';
import { type Db, inTransaction } from '../../db.ts';
import { analyze } from '../../domain/analyze.ts';
import { DEFAULT_LIMIT_C } from '../../domain/config.ts';
import {
  type ParsedLoggerFile,
  findLoggerId,
  parseLoggerFile,
  toCelsius,
} from '../../domain/parseLoggerFile.ts';
import { insertReadings, storedTimestamps } from '../readings/readings.repository.ts';
import { ensureLogger, fridgesOfLogger, getLogger } from '../settings/loggers.repository.ts';

const MAX_GAPS_LISTED = 3;
/** A fridge in °C never reads this warm, and one in °F never reads this cold. */
const UNIT_SANITY_LINE = 20;

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? '' : 's'}`;

const when = (condition: boolean, message: string): string[] => (condition ? [message] : []);

function median(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

function toReadings(parsed: ParsedLoggerFile, unit: Unit): Reading[] {
  return parsed.readings.map((reading) => ({
    ts: reading.ts,
    tempC: toCelsius(reading.value, unit),
  }));
}

function chosenUnit(
  parsed: ParsedLoggerFile,
  logger: { unit: Unit } | undefined,
): { unit: Unit; unitSource: FilePreview['unitSource'] } {
  if (parsed.headerUnit !== null) {
    return { unit: parsed.headerUnit, unitSource: 'file' };
  }
  if (logger !== undefined) {
    return { unit: logger.unit, unitSource: 'settings' };
  }
  return { unit: 'C', unitSource: 'default' };
}

function fridgesFor(db: Db, loggerId: string | null, readings: Reading[]): FilePreview['fridges'] {
  const first = readings[0]?.ts;
  const last = readings.at(-1)?.ts;
  if (loggerId === null || first === undefined || last === undefined) {
    return [];
  }
  return fridgesOfLogger(db, loggerId, first, last);
}

function unsavedCount(db: Db, loggerId: string | null, readings: Reading[]): number {
  const first = readings[0]?.ts;
  const last = readings.at(-1)?.ts;
  if (loggerId === null || first === undefined || last === undefined) {
    return readings.length;
  }
  const stored = storedTimestamps(db, loggerId, first, last);
  return readings.filter((reading) => !stored.has(reading.ts)).length;
}

function countsFor(
  db: Db,
  loggerId: string | null,
  readings: Reading[],
  save: boolean,
  unit: Unit,
): { savedCount: number; newReadingCount: number } {
  if (save && loggerId !== null && readings.length > 0) {
    ensureLogger(db, loggerId, unit);
    const savedCount = insertReadings(db, loggerId, readings);
    return { savedCount, newReadingCount: savedCount };
  }
  return { savedCount: 0, newReadingCount: unsavedCount(db, loggerId, readings) };
}

function gapProblems(gaps: Analysis['gaps']): string[] {
  const shown = gaps
    .slice(0, MAX_GAPS_LISTED)
    .map((gap) => `No data for ${formatDuration(gap.minutes)} from ${formatDateTime(gap.start)}`);
  const extra = gaps.length - shown.length;
  return extra > 0 ? [...shown, `…and ${plural(extra, 'more gap')}`] : shown;
}

function readingProblems(
  parsed: ParsedLoggerFile,
  readings: Reading[],
  analysis: Analysis,
): string[] {
  return [
    ...when(readings.length === 0, 'No readings found in this file'),
    ...when(parsed.duplicates > 0, `${plural(parsed.duplicates, 'duplicate row')} skipped`),
    ...when(parsed.badRows > 0, `${plural(parsed.badRows, 'row')} could not be read`),
    ...when(analysis.errorReadings > 0, `${plural(analysis.errorReadings, 'error reading')} (ERR)`),
    ...gapProblems(analysis.gaps),
  ];
}

const LOOKS_LIKE_FAHRENHEIT =
  'Values look like °F but the logger is set to °C: check its unit in Settings';
const LOOKS_LIKE_CELSIUS =
  'Values look like °C but the logger is set to °F: check its unit in Settings';

function typicalValue(parsed: ParsedLoggerFile): number | null {
  const values = parsed.readings.flatMap((reading) =>
    reading.value === null ? [] : [reading.value],
  );
  return median(values);
}

function unitProblems(
  parsed: ParsedLoggerFile,
  unit: Unit,
  unitSource: FilePreview['unitSource'],
): string[] {
  if (unitSource === 'file') {
    return [];
  }
  const typical = typicalValue(parsed);
  const looksHot = unit === 'C' && typical !== null && typical > UNIT_SANITY_LINE;
  const looksCold = unit === 'F' && typical !== null && typical < UNIT_SANITY_LINE;
  return [...when(looksHot, LOOKS_LIKE_FAHRENHEIT), ...when(looksCold, LOOKS_LIKE_CELSIUS)];
}

function loggerProblems(
  loggerId: string | null,
  readings: Reading[],
  fridges: FilePreview['fridges'],
): string[] {
  return [
    ...when(loggerId === null, 'Logger not found in the file: choose one'),
    ...when(
      loggerId !== null && readings.length > 0 && fridges.length === 0,
      `Logger ${loggerId} is not in a fridge for these dates: assign it in Settings`,
    ),
  ];
}

interface PreparedFile {
  file: UploadFileInput;
  parsed: ParsedLoggerFile;
  loggerId: string | null;
  unit: Unit;
  unitSource: FilePreview['unitSource'];
  readings: Reading[];
}

function fileProblems(prepared: PreparedFile, fridges: FilePreview['fridges']): string[] {
  const { parsed, readings, loggerId, unit, unitSource } = prepared;
  const analysis = analyze(readings, DEFAULT_LIMIT_C);
  return [
    ...readingProblems(parsed, readings, analysis),
    ...unitProblems(parsed, unit, unitSource),
    ...loggerProblems(loggerId, readings, fridges),
  ];
}

function buildPreview(db: Db, prepared: PreparedFile, save: boolean): FilePreview {
  const { file, loggerId, unit, unitSource, readings } = prepared;
  const fridges = fridgesFor(db, loggerId, readings);
  return {
    fileName: file.name,
    loggerId,
    unit,
    unitSource,
    fridges,
    readingCount: readings.length,
    first: readings[0]?.ts ?? null,
    last: readings.at(-1)?.ts ?? null,
    ...countsFor(db, loggerId, readings, save, unit),
    problems: fileProblems(prepared, fridges),
  };
}

function prepareFile(db: Db, file: UploadFileInput): PreparedFile {
  const parsed = parseLoggerFile(file.name, file.content);
  const loggerId = findLoggerId(file.loggerId ?? '') ?? parsed.loggerId;
  const logger = loggerId === null ? undefined : getLogger(db, loggerId);
  const { unit, unitSource } = chosenUnit(parsed, logger);
  return { file, parsed, loggerId, unit, unitSource, readings: toReadings(parsed, unit) };
}

function processFile(db: Db, file: UploadFileInput, save: boolean): FilePreview {
  return buildPreview(db, prepareFile(db, file), save);
}

/** Parses every file; saves the readings only when `save` is true, in one transaction. */
export function processUploads(db: Db, files: UploadFileInput[], save: boolean): UploadResult {
  const build = (): UploadResult => ({
    saved: save,
    files: files.map((file) => processFile(db, file, save)),
  });
  return save ? inTransaction(db, build) : build();
}
