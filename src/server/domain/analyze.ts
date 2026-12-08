import type { Analysis, Excursion, Gap, Reading, Status } from '../../shared/types.ts';
import {
  BRIEF_EXCURSION_MINUTES,
  GAP_MINUTES,
  LIMIT_C,
  TREND_MIN_C_PER_DAY,
  TREND_MIN_HOURS,
  TREND_WINDOW_HOURS,
} from './config.ts';

interface ValidReading {
  ts: string;
  tempC: number;
}

/** The times being looked at: from `from` up to, not including, `to`. */
export interface Span {
  from: string;
  to: string;
  /** No logger can have data after the newest reading, so silence only counts until then. */
  dataEnd: string;
}

const isValid = (reading: Reading): reading is ValidReading => reading.tempC !== null;

/** Local times are compared as if they were UTC, so no time zone can shift them. */
const toMinutes = (ts: string): number => Date.parse(`${ts}Z`) / 60_000;

const minutesBetween = (from: string, to: string): number => toMinutes(to) - toMinutes(from);

/** Silence after the last reading counts too, up to `periodEnd`: the logger may have died. */
function findGaps(readings: ValidReading[], periodEnd?: string): Gap[] {
  const nextTimes = readings.slice(1).map((reading) => reading.ts);
  if (periodEnd !== undefined) {
    nextTimes.push(periodEnd);
  }
  return nextTimes.flatMap((end, index) => {
    const start = readings[index].ts;
    const minutes = minutesBetween(start, end);
    return minutes > GAP_MINUTES ? [{ start, end, minutes }] : [];
  });
}

function findExcursions(readings: ValidReading[]): Excursion[] {
  const excursions: Excursion[] = [];
  let open: { start: string; lastAbove: string; peakC: number } | null = null;

  const close = (end: string | null, endReason: Excursion['endReason']): void => {
    if (open === null) {
      return;
    }
    const durationMinutes = minutesBetween(open.start, end ?? open.lastAbove);
    const brief = endReason === 'recovered' && durationMinutes <= BRIEF_EXCURSION_MINUTES;
    excursions.push({
      start: open.start,
      end,
      endReason,
      durationMinutes,
      peakC: open.peakC,
      brief,
    });
    open = null;
  };

  readings.forEach((reading, index) => {
    const previous = readings[index - 1];
    if (previous !== undefined && minutesBetween(previous.ts, reading.ts) > GAP_MINUTES) {
      close(null, 'no-data');
    }
    if (reading.tempC <= LIMIT_C) {
      close(reading.ts, 'recovered');
      return;
    }
    if (open === null) {
      open = { start: reading.ts, lastAbove: reading.ts, peakC: reading.tempC };
    } else {
      open.lastAbove = reading.ts;
      open.peakC = Math.max(open.peakC, reading.tempC);
    }
  });
  close(null, 'ongoing');

  return excursions;
}

/** Slope of the line of best fit over the last day of readings, in °C per day. */
function findTrend(readings: ValidReading[]): number | null {
  const last = readings.at(-1);
  if (last === undefined) {
    return null;
  }
  const windowStart = toMinutes(last.ts) - TREND_WINDOW_HOURS * 60;
  // Walk back from the newest reading: a year of readings must not be read for one day of them.
  const points: { x: number; y: number }[] = [];
  for (let index = readings.length - 1; index >= 0; index--) {
    const x = toMinutes(readings[index].ts);
    if (x < windowStart) {
      break;
    }
    points.push({ x, y: readings[index].tempC });
  }
  if (points[0].x - points[points.length - 1].x < TREND_MIN_HOURS * 60) {
    return null;
  }

  const meanX = points.reduce((sum, point) => sum + point.x, 0) / points.length;
  const meanY = points.reduce((sum, point) => sum + point.y, 0) / points.length;
  const covariance = points.reduce((sum, point) => sum + (point.x - meanX) * (point.y - meanY), 0);
  const variance = points.reduce((sum, point) => sum + (point.x - meanX) ** 2, 0);
  const perDay = (covariance / variance) * 24 * 60;
  return Math.round(perDay * 10) / 10;
}

function statusOf(analysis: Omit<Analysis, 'status'>): Status {
  // Error readings mean the logger sent a file: that is not the same as no data.
  if (analysis.latest === null && analysis.errorReadings === 0) {
    return 'grey';
  }
  if (analysis.excursions.some((excursion) => !excursion.brief)) {
    return 'red';
  }
  if (analysis.isWarming || analysis.gaps.length > 0 || analysis.errorReadings > 0) {
    return 'amber';
  }
  return 'green';
}

/** Whether the fridge was above its limit at some time inside the span. */
function overlaps(excursion: Excursion, span: Span): boolean {
  if (excursion.start >= span.to) {
    return false;
  }
  if (excursion.end !== null) {
    return excursion.end > span.from;
  }
  // With no end, the last reading above the limit is `durationMinutes` after the start.
  return toMinutes(excursion.start) + excursion.durationMinutes >= toMinutes(span.from);
}

/**
 * Everything wrong with one fridge in one span. `readings` must be sorted by time.
 * They may reach outside the span: that is how an excursion crossing its edge keeps its real
 * start and end. Everything else counts only the readings inside the span.
 * Without a span, every reading counts and silence after the last one is ignored.
 */
export function analyze(readings: Reading[], span?: Span): Analysis {
  const inSpan =
    span === undefined
      ? readings
      : readings.filter((reading) => reading.ts >= span.from && reading.ts < span.to);
  const valid = inSpan.filter(isValid);
  const allValid = readings.filter(isValid);
  // Silence that started before the span runs from the last reading before it, like an excursion.
  let lastBefore: ValidReading | undefined;
  for (const reading of allValid) {
    if (span === undefined || reading.ts >= span.from) {
      break;
    }
    lastBefore = reading;
  }
  const excursions = findExcursions(allValid).filter(
    (excursion) => span === undefined || overlaps(excursion, span),
  );
  const trendCPerDay = findTrend(valid);
  const result = {
    latest: valid.at(-1) ?? null,
    excursions,
    gaps:
      valid.length === 0
        ? []
        : findGaps(lastBefore === undefined ? valid : [lastBefore, ...valid], span?.dataEnd),
    errorReadings: inSpan.length - valid.length,
    trendCPerDay,
    isWarming: (trendCPerDay ?? 0) >= TREND_MIN_C_PER_DAY,
    minutesAboveLimit: excursions.reduce((sum, excursion) => sum + excursion.durationMinutes, 0),
  };
  return { status: statusOf(result), ...result };
}

const STATUS_ORDER: Status[] = ['red', 'amber', 'grey', 'green'];

/** Worst first: by colour, then by time spent above the limit. */
export function compareBySeverity(a: Analysis, b: Analysis): number {
  return (
    STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status) ||
    b.minutesAboveLimit - a.minutesAboveLimit
  );
}
