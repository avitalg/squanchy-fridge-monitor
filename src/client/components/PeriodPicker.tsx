import { type FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Period } from '../../shared/types.ts';
import { formatDate } from '../../shared/format.ts';
import { fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from './controls.ts';

/**
 * The dates on one line, with the inputs one tap away: Summer rarely changes them.
 * Kept in the URL (`?from=…&to=…`) so a page can be bookmarked or shared.
 */
export function PeriodPicker({ period }: { period: Period | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [isOpen, setIsOpen] = useState(false);
  const [from, setFrom] = useState(period?.from ?? '');
  const [to, setTo] = useState(period?.to ?? '');

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    next.set('from', from);
    next.set('to', to);
    setSearchParams(next);
    setIsOpen(false);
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
        <button type="button" onClick={() => setIsOpen(true)} className={secondaryButtonClass}>
          {period ? 'Change dates' : 'Choose dates'}
        </button>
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
    </form>
  );
}

export function usePeriodFromUrl(): Period | undefined {
  const [searchParams] = useSearchParams();
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  return from && to ? { from, to } : undefined;
}
