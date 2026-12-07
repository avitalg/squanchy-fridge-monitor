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
import { analyze, compareBySeverity } from '../../domain/analyze.ts';
import { OVERVIEW_DAYS } from '../../domain/config.ts';
import { fridgeReadings, newestReadingTs } from '../readings/readings.repository.ts';
import { getFridge, listFridges } from '../settings/fridges.repository.ts';
import { loggerHistory } from '../settings/loggers.repository.ts';

const addDays = (day: string, days: number): string =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

/** The last week of data: uploads are weekly, so "today" would leave everything empty. */
export function defaultPeriod(db: Db): Period | null {
  const newest = newestReadingTs(db);
  if (newest === null) {
    return null;
  }
  const to = newest.slice(0, 10);
  return { from: addDays(to, -(OVERVIEW_DAYS - 1)), to };
}

function readingsIn(db: Db, fridgeId: number, period: Period | null): Reading[] {
  if (period === null) {
    return [];
  }
  return fridgeReadings(
    db,
    fridgeId,
    `${period.from}T00:00:00`,
    `${addDays(period.to, 1)}T00:00:00`,
  );
}

function summarize(db: Db, fridge: FridgeInfo, period: Period | null): FridgeSummary {
  return { ...fridge, analysis: analyze(readingsIn(db, fridge.id, period), fridge.limitC) };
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
  const summaries = listFridges(db)
    .map((fridge) => summarize(db, fridge, chosen))
    .sort((a, b) => compareBySeverity(a.analysis, b.analysis));
  return { period: chosen, branches: groupByBranch(summaries) };
}

function pageFor(db: Db, fridge: FridgeInfo, period: Period | null): FridgePage {
  const readings = readingsIn(db, fridge.id, period);
  return {
    fridge,
    period,
    readings,
    analysis: analyze(readings, fridge.limitC),
    loggerHistory: loggerHistory(db, fridge.id),
  };
}

export function getFridgePage(db: Db, id: number, period?: Period): FridgePage | undefined {
  const fridge = getFridge(db, id);
  if (fridge === undefined) {
    return undefined;
  }
  return pageFor(db, fridge, period ?? defaultPeriod(db));
}

export function getReport(db: Db, period: Period, branch?: string): Report {
  const fridges = listFridges(db)
    .filter(
      (fridge) => branch === undefined || fridge.branch.toLowerCase() === branch.toLowerCase(),
    )
    .map((fridge) => summarize(db, fridge, period));
  return { period, fridges };
}
