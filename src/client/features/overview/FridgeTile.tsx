import { Link } from 'react-router';
import type { FridgeSummary } from '../../../shared/types.ts';
import { describeProblem, formatTemp } from '../../../shared/format.ts';
import { STATUS_LABEL, STATUS_STYLE } from '../../components/status.ts';

export function FridgeTile({ fridge }: { fridge: FridgeSummary }) {
  const { analysis } = fridge;
  const problem =
    fridge.loggerId === null && analysis.latest === null
      ? 'No logger in this fridge'
      : describeProblem(analysis, fridge.limitC);

  return (
    <Link
      to={`/fridges/${fridge.id}`}
      aria-label={`${fridge.name}: ${STATUS_LABEL[analysis.status]}. ${problem}`}
      className={`block rounded-lg border border-l-4 border-slate-200 p-3 shadow-sm transition active:scale-[0.99] hover:shadow ${STATUS_STYLE[analysis.status].card}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <span className="flex items-center gap-2 font-semibold">
          <span
            className={`size-2.5 shrink-0 rounded-full ${STATUS_STYLE[analysis.status].dot}`}
            aria-hidden
          />
          {fridge.name}
        </span>
        <span className="text-xl font-semibold tabular-nums">
          {formatTemp(analysis.latest?.tempC ?? null)}
        </span>
      </div>
      <p className="mt-1 text-sm text-slate-700">{problem}</p>
      <p className="mt-1 text-xs text-slate-500">
        {fridge.loggerId ?? 'No logger'} · limit {fridge.limitC}°C
      </p>
    </Link>
  );
}
