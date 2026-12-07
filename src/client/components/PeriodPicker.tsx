import { type FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Period } from '../../shared/types.ts';

/** From/to days, kept in the URL (`?from=…&to=…`) so a page can be bookmarked or shared. */
export function PeriodPicker({ period }: { period: Period | null }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [from, setFrom] = useState(period?.from ?? '');
  const [to, setTo] = useState(period?.to ?? '');

  const apply = (event: FormEvent) => {
    event.preventDefault();
    const next = new URLSearchParams(searchParams);
    next.set('from', from);
    next.set('to', to);
    setSearchParams(next);
  };

  return (
    <form onSubmit={apply} className="flex flex-wrap items-end gap-2 print:hidden">
      <label className="flex flex-col text-xs font-medium text-slate-600">
        From
        <input
          type="date"
          value={from}
          max={to || undefined}
          onChange={(event) => setFrom(event.target.value)}
          className="mt-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900"
          required
        />
      </label>
      <label className="flex flex-col text-xs font-medium text-slate-600">
        To
        <input
          type="date"
          value={to}
          min={from || undefined}
          onChange={(event) => setTo(event.target.value)}
          className="mt-1 rounded-md border border-slate-300 bg-white px-2 py-1.5 text-sm text-slate-900"
          required
        />
      </label>
      <button className="rounded-md bg-slate-900 px-3 py-1.5 text-sm font-medium text-white">
        Show
      </button>
    </form>
  );
}

/** The period from the URL, if both days are there. */
export function usePeriodFromUrl(): Period | undefined {
  const [searchParams] = useSearchParams();
  const from = searchParams.get('from');
  const to = searchParams.get('to');
  return from && to ? { from, to } : undefined;
}
