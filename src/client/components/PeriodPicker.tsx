import { type FormEvent, useState } from 'react';
import { useSearchParams } from 'react-router';
import type { Period } from '../../shared/types.ts';
import { fieldClass, labelClass, primaryButtonClass } from './controls.ts';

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
