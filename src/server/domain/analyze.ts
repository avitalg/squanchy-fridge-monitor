import type { Analysis, Excursion, Gap, Reading, Status } from '../../shared/types.ts';
import {
  BRIEF_EXCURSION_MINUTES,
  GAP_MINUTES,
  TREND_MIN_C_PER_DAY,
  TREND_MIN_HOURS,
  TREND_WINDOW_HOURS,
} from './config.ts';

interface ValidReading {
  ts: string;
  tempC: number;
}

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

function findExcursions(readings: ValidReading[], limitC: number): Excursion[] {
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
    if (reading.tempC <= limitC) {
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
  const points = readings
    .map((reading) => ({ x: toMinutes(reading.ts), y: reading.tempC }))
    .filter((point) => point.x >= windowStart);
  if (points[points.length - 1].x - points[0].x < TREND_MIN_HOURS * 60) {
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
  if (analysis.latest === null) {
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

/**
 * Everything wrong with one fridge in one period. `readings` must be sorted by time.
 * `periodEnd` is where the data should reach; without it, silence after the last reading is ignored.
 */
export function analyze(readings: Reading[], limitC: number, periodEnd?: string): Analysis {
  const valid = readings.filter((reading): reading is ValidReading => reading.tempC !== null);
  const excursions = findExcursions(valid, limitC);
  const trendCPerDay = findTrend(valid);
  const result = {
    latest: valid.at(-1) ?? null,
    excursions,
    gaps: valid.length === 0 ? [] : findGaps(valid, periodEnd),
    errorReadings: readings.length - valid.length,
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
