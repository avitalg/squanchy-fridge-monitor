import { Link } from 'react-router';
import { LIMIT_C } from '../../../server/domain/config.ts';
import type { FridgeSummary } from '../../../shared/types.ts';
import { describeProblem, formatTemp } from '../../../shared/format.ts';
import { STATUS_LABEL, STATUS_STYLE } from '../../components/status.ts';

/** A fridge that needs attention: what is wrong, big enough to read at a glance. */
export function FridgeTile({ fridge, to }: { fridge: FridgeSummary; to?: string }) {
  const { analysis } = fridge;
  const problem =
    fridge.loggerId === null && analysis.latest === null
      ? 'No logger in this fridge'
      : describeProblem(analysis, LIMIT_C);

  return (
    <Link
      to={to ?? `/fridges/${fridge.id}`}
      className={`block rounded-2xl border border-l-4 border-slate-200 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 ${STATUS_STYLE[analysis.status].card}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 break-words">
          {/* The colour alone says nothing to a screen reader. */}
          <span className="sr-only">{STATUS_LABEL[analysis.status]}:</span>{' '}
          <p className="text-xs font-medium text-slate-600">{fridge.branch}</p>
          <p className="flex items-center gap-2 font-semibold tracking-tight">
            <span
              className={`size-2.5 shrink-0 rounded-full ${STATUS_STYLE[analysis.status].dot}`}
              aria-hidden
            />
            {fridge.name}
          </p>
        </div>
        <span className="text-xl leading-none font-semibold tracking-tight tabular-nums">
          {formatTemp(analysis.latest?.tempC ?? null)}
        </span>
      </div>
      <p className="mt-2 text-sm leading-snug text-slate-800">{problem}</p>
    </Link>
  );
}

/** One quiet row, so the problems stand out. */
export function FridgeRow({ fridge, to }: { fridge: FridgeSummary; to?: string }) {
  return (
    <Link
      to={to ?? `/fridges/${fridge.id}`}
      className="flex items-center justify-between gap-3 px-4 py-3 text-sm transition hover:bg-slate-50"
    >
      <span className="flex items-center gap-2">
        <span className="sr-only">{STATUS_LABEL[fridge.analysis.status]}:</span>{' '}
        <span
          className={`size-2 shrink-0 rounded-full ${STATUS_STYLE[fridge.analysis.status].dot}`}
          aria-hidden
        />
        <span className="text-slate-600">{fridge.branch}</span>{' '}
        <span className="font-medium text-slate-900">{fridge.name}</span>
      </span>{' '}
      <span className="flex items-center gap-2 tabular-nums text-slate-700">
        {formatTemp(fridge.analysis.latest?.tempC ?? null)}
        <span aria-hidden className="text-slate-400">
          ›
        </span>
      </span>
    </Link>
  );
}
