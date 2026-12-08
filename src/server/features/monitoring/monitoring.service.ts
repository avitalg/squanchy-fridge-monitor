import type {
  FridgeInfo,
  FridgePage,
  FridgeSummary,
  Overview,
  Period,
  Reading,
  Report,
} from '../../../shared/types.ts';
import type { Db } from '../../db.ts';
import { type Span, analyze, compareBySeverity } from '../../domain/analyze.ts';
import { EXCURSION_LOOKAROUND_DAYS, OVERVIEW_DAYS } from '../../domain/config.ts';
import { fridgeReadings, newestReadingTs } from '../readings/readings.repository.ts';
import { getFridge, listFridges } from '../settings/fridges.repository.ts';
import { loggerHistory } from '../settings/loggers.repository.ts';

/** A stored time moved by whole days; the `Z` keeps the clock change out of it. */
const shiftDays = (ts: string, days: number): string =>
  new Date(Date.parse(`${ts}Z`) + days * 86_400_000).toISOString().slice(0, 19);

const addDays = (day: string, days: number): string =>
  shiftDays(`${day}T00:00:00`, days).slice(0, 10);

/** The last week of data: uploads are weekly, so "today" would leave everything empty. */
export function defaultPeriod(db: Db): Period | null {
  const newest = newestReadingTs(db);
  if (newest === null) {
    return null;
  }
  const to = newest.slice(0, 10);
  return { from: addDays(to, -(OVERVIEW_DAYS - 1)), to };
}

function spanOf(db: Db, period: Period | null): Span | null {
  const newest = newestReadingTs(db);
  if (period === null || newest === null) {
    return null;
  }
  const to = `${addDays(period.to, 1)}T00:00:00`;
  return { from: `${period.from}T00:00:00`, to, dataEnd: newest < to ? newest : to };
}

function analyzeFridge(db: Db, fridge: FridgeInfo, span: Span | null) {
  if (span === null) {
    return { readings: [] as Reading[], analysis: analyze([]) };
  }
  // A little past both edges, so an excursion that crosses one keeps its real start and end.
  const around = fridgeReadings(
    db,
    fridge.id,
    shiftDays(span.from, -EXCURSION_LOOKAROUND_DAYS),
    shiftDays(span.to, EXCURSION_LOOKAROUND_DAYS),
  );
  return {
    readings: around.filter((reading) => reading.ts >= span.from && reading.ts < span.to),
    analysis: analyze(around, span),
  };
}

function summarize(db: Db, fridge: FridgeInfo, span: Span | null): FridgeSummary {
  return { ...fridge, analysis: analyzeFridge(db, fridge, span).analysis };
}

function groupByBranch(summaries: FridgeSummary[]): Overview['branches'] {
  const branches = new Map<string, FridgeSummary[]>();
  summaries.forEach((summary) => {
    branches.set(summary.branch, [...(branches.get(summary.branch) ?? []), summary]);
  });
  return [...branches].map(([branch, fridges]) => ({ branch, fridges }));
}

/** Fridges grouped by branch; worst fridge first, and the branch with the worst fridge first. */
export function getOverview(db: Db, period?: Period): Overview {
  const chosen = period ?? defaultPeriod(db);
  const span = spanOf(db, chosen);
  const summaries = listFridges(db)
    .map((fridge) => summarize(db, fridge, span))
    .sort((a, b) => compareBySeverity(a.analysis, b.analysis));
  return { period: chosen, branches: groupByBranch(summaries) };
}

export function getFridgePage(db: Db, id: number, period?: Period): FridgePage | undefined {
  const fridge = getFridge(db, id);
  if (fridge === undefined) {
    return undefined;
  }
  const chosen = period ?? defaultPeriod(db);
  const { readings, analysis } = analyzeFridge(db, fridge, spanOf(db, chosen));
  return { fridge, period: chosen, readings, analysis, loggerHistory: loggerHistory(db, id) };
}

/** `tel  aviv` and `Tel Aviv` are the same branch, as on the screens. */
const branchKey = (branch: string): string => branch.trim().replace(/\s+/g, ' ').toLowerCase();

export function getReport(db: Db, period: Period, branch?: string): Report {
  const span = spanOf(db, period);
  const fridges = listFridges(db)
    .filter((fridge) => branch === undefined || branchKey(fridge.branch) === branchKey(branch))
    .map((fridge) => summarize(db, fridge, span));
  return { period, fridges };
}
