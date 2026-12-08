import type {
  FilePreview,
  Reading,
  Unit,
  UploadFileInput,
  UploadResult,
} from '../../../shared/types.ts';
import { formatDateTime, formatDuration, plural } from '../../../shared/format.ts';
import type { Db } from '../../db.ts';
import { analyze } from '../../domain/analyze.ts';
import {
  DEFAULT_LIMIT_C,
  FRIDGE_F_MAX,
  FRIDGE_F_MIN,
  UNIT_GUESS_MIN_READINGS,
  UNIT_GUESS_MIN_SHARE,
  UNIT_SANITY_LINE,
} from '../../domain/config.ts';
import { findLoggerId, parseLoggerFile, toCelsius } from '../../domain/parseLoggerFile.ts';
import { insertReadings, storedReadings } from '../readings/readings.repository.ts';
import {
  ensureLogger,
  fridgesOfLogger,
  getLogger,
  loggerTimes,
} from '../settings/loggers.repository.ts';

const MAX_GAPS_LISTED = 3;

/** A fridge near 3°C reads about 38 in °F, so the two are far apart. `null` when `unit` fits. */
function betterUnit(typicalValue: number | null, unit: Unit): Unit | null {
  if (typicalValue === null) {
    return null;
  }
  const looksLike = typicalValue > UNIT_SANITY_LINE ? 'F' : 'C';
  return looksLike === unit ? null : looksLike;
}

/**
 * The values when they can only be °F: enough of them, nearly all in the range of a fridge in °F.
 * Few readings, or a mix, prove nothing, so those fall back to the warning below.
 */
function fahrenheitRange(values: number[]): { low: number; high: number } | null {
  if (values.length < UNIT_GUESS_MIN_READINGS) {
    return null;
  }
  let inRange = 0;
  let low = Infinity;
  let high = -Infinity;
  for (const value of values) {
    if (value >= FRIDGE_F_MIN && value <= FRIDGE_F_MAX) {
      inRange++;
    }
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return inRange / values.length >= UNIT_GUESS_MIN_SHARE ? { low, high } : null;
}

function median(values: number[]): number | null {
  if (values.length === 0) {
    return null;
  }
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)];
}

/** The times of readings already seen in this upload, by logger. */
type SeenInUpload = Map<string, Set<string>>;

function processFile(
  db: Db,
  file: UploadFileInput,
  save: boolean,
  seen: SeenInUpload,
): FilePreview {
  const parsed = parseLoggerFile(file.name, file.content);
  const loggerId = findLoggerId(file.loggerId ?? '') ?? parsed.loggerId;
  const logger = loggerId === null ? undefined : getLogger(db, loggerId);
  const values = parsed.readings.flatMap((reading) =>
    reading.value === null ? [] : [reading.value],
  );
  // The file's header and the logger's saved setting both come from a person: they win over a guess.
  const guess = parsed.headerUnit === null && !logger ? fahrenheitRange(values) : null;
  const unit = parsed.headerUnit ?? logger?.unit ?? (guess ? 'F' : 'C');
  const unitSource =
    parsed.headerUnit !== null ? 'file' : logger ? 'settings' : guess ? 'guessed' : 'default';

  const readings: Reading[] = parsed.readings.map((reading) => ({
    ts: reading.ts,
    tempC: toCelsius(reading.value, unit),
  }));
  const first = readings[0]?.ts ?? null;
  const last = readings.at(-1)?.ts ?? null;
  const hasRange = loggerId !== null && first !== null && last !== null;
  const fridges = hasRange ? fridgesOfLogger(db, loggerId, first, last) : [];
  const stored = hasRange
    ? storedReadings(db, loggerId, first, last)
    : new Map<string, number | null>();
  // A fridge shows a logger's readings only from the times it was in that fridge.
  const times = hasRange ? loggerTimes(db, loggerId) : [];
  const hiddenCount = readings.filter(
    (reading) =>
      !times.some((t) => t.start <= reading.ts && (t.end === null || reading.ts < t.end)),
  ).length;
  // Two files of one logger can overlap; a preview saves nothing, so count the overlap once here.
  const seenTimes = seen.get(loggerId ?? '') ?? new Set<string>();
  const newReadingCount = readings.filter(
    (reading) => !stored.has(reading.ts) && !seenTimes.has(reading.ts),
  ).length;
  if (loggerId !== null) {
    readings.forEach((reading) => seenTimes.add(reading.ts));
    seen.set(loggerId, seenTimes);
  }
  // Same time, another value: most likely the wrong logger. Saved readings are never replaced.
  const differentCount = readings.filter(
    (reading) => stored.has(reading.ts) && stored.get(reading.ts) !== reading.tempC,
  ).length;

  let savedCount = 0;
  if (save && loggerId !== null && readings.length > 0) {
    ensureLogger(db, loggerId, unit);
    savedCount = insertReadings(db, loggerId, readings);
  }

  const analysis = analyze(readings, DEFAULT_LIMIT_C);
  const typicalValue = median(values);
  const problems: string[] = [];
  if (readings.length === 0) {
    problems.push('No readings found in this file');
  }
  if (parsed.duplicates > 0) {
    problems.push(`${plural(parsed.duplicates, 'duplicate row')} skipped`);
  }
  if (parsed.badRows > 0) {
    problems.push(`${plural(parsed.badRows, 'row')} could not be read`);
  }
  if (analysis.errorReadings > 0) {
    problems.push(`${plural(analysis.errorReadings, 'error reading')} (ERR)`);
  }
  analysis.gaps.slice(0, MAX_GAPS_LISTED).forEach((gap) => {
    problems.push(`No data for ${formatDuration(gap.minutes)} from ${formatDateTime(gap.start)}`);
  });
  if (analysis.gaps.length > MAX_GAPS_LISTED) {
    problems.push(`…and ${plural(analysis.gaps.length - MAX_GAPS_LISTED, 'more gap')}`);
  }
  let suggestedUnit = unitSource === 'file' ? null : betterUnit(typicalValue, unit);
  if (guess) {
    // Say what the guess rests on, and let one tap undo it.
    problems.push(
      `Read as °F, because ${Number(guess.low.toFixed(1))}–${Number(guess.high.toFixed(1))} is too warm for a fridge in °C`,
    );
    suggestedUnit = 'C';
  } else if (suggestedUnit !== null) {
    problems.push(`Values look like °${suggestedUnit}, but this logger is set to °${unit}`);
  }
  if (differentCount === 1) {
    problems.push(
      `1 reading differs from the one already saved for ${loggerId} at that time: is this the right logger?`,
    );
  } else if (differentCount > 1) {
    problems.push(
      `${differentCount} readings differ from the ones already saved for ${loggerId} at the same times: is this the right logger?`,
    );
  }
  // With no readings there is nothing to put under a logger, so don't ask for one.
  if (readings.length > 0) {
    if (loggerId === null) {
      problems.push('Logger not found in the file: choose one');
    } else if (fridges.length === 0) {
      problems.push(
        `Logger ${loggerId} is not in a fridge for these dates: put it in one from the fridge page`,
      );
    } else if (hiddenCount > 0) {
      problems.push(
        `No fridge shows ${hiddenCount} of the ${readings.length} readings: ${loggerId} was in no fridge at those times`,
      );
    }
  }

  return {
    fileName: file.name,
    loggerId,
    unit,
    unitSource,
    fridges,
    readingCount: readings.length,
    newReadingCount,
    savedCount,
    first,
    last,
    problems,
    suggestedUnit,
    differentCount,
  };
}

/** Parses every file; saves the readings only when `save` is true. */
export function processUploads(db: Db, files: UploadFileInput[], save: boolean): UploadResult {
  const seen: SeenInUpload = new Map();
  return { saved: save, files: files.map((file) => processFile(db, file, save, seen)) };
}
