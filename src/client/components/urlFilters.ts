import { useEffect } from 'react';
import { useLocation, useSearchParams } from 'react-router';
import { MAX_PERIOD_DAYS } from '../../server/domain/config.ts';
import type { Period } from '../../shared/types.ts';

/**
 * The URL rules every screen follows (SPEC §3, "Filters in the URL"): a missing filter means its
 * default; a value that can't be used is taken out of the URL, and a person is told why when they
 * typed it (dates, branch). So a link or a bookmark can never leave a screen stuck on an error.
 */

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const DAY_MS = 86_400_000;

function isRealDay(value: string): boolean {
  if (!DAY.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** Why these dates can't be shown, or `null` when they can (or are both left out). Same rules as the API. */
export function periodProblem(from: string | null, to: string | null): string | null {
  if (!from && !to) {
    return null;
  }
  if (!from || !to) {
    return 'choose both dates';
  }
  if (!isRealDay(from) || !isRealDay(to)) {
    return 'those are not real dates';
  }
  if (from > to) {
    return 'the first date is after the last';
  }
  const days = (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS + 1;
  return days > MAX_PERIOD_DAYS ? `choose at most ${MAX_PERIOD_DAYS} days` : null;
}

/** The dates in the URL when they can be shown; otherwise the default, the last 7 days. */
export function periodFrom(params: URLSearchParams): Period | undefined {
  const from = params.get('from');
  const to = params.get('to');
  return from && to && periodProblem(from, to) === null ? { from, to } : undefined;
}

const sameName = (a: string, b: string): boolean =>
  a.trim().replace(/\s+/g, ' ').toLowerCase() === b.trim().replace(/\s+/g, ' ').toLowerCase();

export interface UrlRules {
  /** The branches `branch` must name. Until they are known, `branch` is left as it is. */
  branches?: string[];
  /** Other filters this screen reads, and the values it offers (its default is never written). */
  choices?: Record<string, readonly string[]>;
}

/** The URL with what can't be used taken out, and a note for each thing a person typed. */
export function fixUrl(
  search: URLSearchParams,
  { branches, choices = {} }: UrlRules = {},
): { params: URLSearchParams; notes: string[] } {
  const params = new URLSearchParams(search);
  const notes: string[] = [];

  const problem = periodProblem(params.get('from'), params.get('to'));
  if (problem !== null) {
    notes.push(`Those dates can't be shown: ${problem}. Showing the last 7 days.`);
  }
  if (problem !== null || (!params.get('from') && !params.get('to'))) {
    params.delete('from');
    params.delete('to');
  }

  const branch = params.get('branch');
  if (branch !== null && branches !== undefined) {
    const stored = branches.find((name) => sameName(name, branch));
    if (stored === undefined) {
      params.delete('branch');
      if (branch.trim() !== '') {
        notes.push(`There is no branch called "${branch.trim()}". Showing all branches.`);
      }
    } else {
      params.set('branch', stored);
    }
  }

  for (const [key, offered] of Object.entries(choices)) {
    const value = params.get(key);
    if (value !== null && !offered.includes(value)) {
      params.delete(key);
    }
  }
  return { params, notes };
}

/** The overview, a fridge page and the report share these, so a link between them keeps them. */
const SHARED_FILTERS = ['from', 'to', 'branch'];

/** The shared filters of `search`, as a query string for a link to another screen. */
export function carry(search: string): string {
  const all = new URLSearchParams(search);
  const shared = new URLSearchParams();
  for (const key of SHARED_FILTERS) {
    const value = all.get(key);
    if (value !== null) {
      shared.set(key, value);
    }
  }
  const query = shared.toString();
  return query === '' ? '' : `?${query}`;
}

interface NotesState {
  urlNotes?: string[];
}

/**
 * The screen's filters, already fixed. When the URL needed fixing it is rewritten in place (no new
 * history entry), and the notes saying why come back until the next filter is chosen.
 */
export function useUrlFilters(rules: UrlRules = {}): {
  period: Period | undefined;
  branch: string;
  notes: string[];
} {
  const [searchParams, setSearchParams] = useSearchParams();
  const state = useLocation().state as NotesState | null;
  const query = searchParams.toString();
  const { params, notes } = fixUrl(searchParams, rules);
  const fixedQuery = params.toString();
  // Text, not arrays, so the effect runs only when something really changed.
  const newNotes = notes.join('\n');
  const earlierNotes = (state?.urlNotes ?? []).join('\n');

  useEffect(() => {
    if (fixedQuery === query) {
      return;
    }
    const urlNotes = [earlierNotes, newNotes].filter((text) => text !== '').join('\n');
    setSearchParams(new URLSearchParams(fixedQuery), {
      replace: true,
      state: { urlNotes: urlNotes === '' ? [] : urlNotes.split('\n') },
    });
  }, [query, fixedQuery, newNotes, earlierNotes, setSearchParams]);

  return {
    period: periodFrom(params),
    branch: params.get('branch') ?? '',
    notes: state?.urlNotes ?? [],
  };
}
