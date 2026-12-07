import { Link } from 'react-router';
import type { FridgeSummary } from '../../../shared/types.ts';
import { describeProblem, formatTemp } from '../../../shared/format.ts';
import { STATUS_LABEL, STATUS_STYLE } from '../../components/status.ts';

export function FridgeTile({ fridge, to }: { fridge: FridgeSummary; to?: string }) {
  const { analysis } = fridge;
  const problem =
    fridge.loggerId === null && analysis.latest === null
      ? 'No logger in this fridge'
      : describeProblem(analysis, fridge.limitC);

  return (
    <Link
      to={to ?? `/fridges/${fridge.id}`}
      aria-label={`${fridge.name}: ${STATUS_LABEL[analysis.status]}. ${problem}`}
      className={`block rounded-2xl border border-l-4 border-slate-200 p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md active:translate-y-0 ${STATUS_STYLE[analysis.status].card}`}
    >
      <div className="flex items-start justify-between gap-3">
        <span className="flex items-center gap-2 font-semibold tracking-tight">
          <span
            className={`size-2.5 shrink-0 rounded-full ${STATUS_STYLE[analysis.status].dot}`}
            aria-hidden
          />
          {fridge.name}
        </span>
        <span className="text-2xl leading-none font-semibold tracking-tight tabular-nums">
          {formatTemp(analysis.latest?.tempC ?? null)}
        </span>
      </div>
      <p className="mt-3 text-sm leading-snug text-slate-700">{problem}</p>
      <p className="mt-2 text-xs text-slate-500">
        {fridge.loggerId ?? 'No logger'} · limit {fridge.limitC}°C
      </p>
    </Link>
  );
}
