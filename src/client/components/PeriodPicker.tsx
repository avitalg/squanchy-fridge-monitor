import { type FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Period } from '../../shared/types.ts';
import { formatDate } from '../../shared/format.ts';
import {
  fieldClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
  tapTargetClass,
} from './controls.ts';
import { periodProblem } from './urlFilters.ts';

/**
 * The dates on one line, with the inputs one tap away: Summer rarely changes them.
 * Kept in the URL (`?from=…&to=…`) so a page can be bookmarked or shared.
 */
export function PeriodPicker({ period }: { period: Period | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  const [from, setFrom] = useState(period?.from ?? '');
  const [to, setTo] = useState(period?.to ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const hasChosenDates = searchParams.has('from') || searchParams.has('to');

  const apply = (event: FormEvent) => {
    event.preventDefault();
    // Checked here, so a phone that ignores min and max can't send dates the server refuses.
    const found = periodProblem(from, to);
    if (found !== null) {
      setProblem(`${found[0].toUpperCase()}${found.slice(1)}.`);
      return;
    }
    const next = new URLSearchParams(searchParams);
    next.set('from', from);
    next.set('to', to);
    setSearchParams(next);
    setIsOpen(false);
  };

  const showLastWeek = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('from');
    next.delete('to');
    setSearchParams(next);
  };

  if (!isOpen) {
    return (
      <div className="flex items-center justify-between gap-3 print:hidden">
        {period && (
          <p className="min-w-0">
            <span className="block text-xs font-medium text-slate-600">Showing</span>
            <span className="font-semibold tabular-nums">
              {formatDate(period.from)} – {formatDate(period.to)}
            </span>
          </p>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          {hasChosenDates && (
            <button
              type="button"
              onClick={showLastWeek}
              className={`${tapTargetClass} rounded-lg px-2 text-sm font-medium text-sky-700 hover:bg-sky-50`}
            >
              Back to last 7 days
            </button>
          )}
          <button type="button" onClick={() => setIsOpen(true)} className={secondaryButtonClass}>
            {period ? 'Change dates' : 'Choose dates'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={apply} className="flex flex-wrap items-end gap-3 print:hidden">
      <label className={labelClass}>
        From
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(event) => setFrom(event.target.value)}
          className={fieldClass}
          required
        />
      </label>
      <label className={labelClass}>
        To
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => setTo(event.target.value)}
          className={fieldClass}
          required
        />
      </label>
      <button className={primaryButtonClass}>Show</button>
      <button type="button" onClick={() => setIsOpen(false)} className={secondaryButtonClass}>
        Cancel
      </button>
      {problem && (
        <p role="alert" className="w-full text-sm text-red-700">
          {problem}
        </p>
      )}
    </form>
  );
}
