import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import type { FridgeSummary } from '../../../shared/types.ts';
import { formatDate, formatDuration } from '../../../shared/format.ts';
import {
  labelClass,
  panelClass,
  primaryButtonClass,
  selectClass,
} from '../../components/controls.ts';
import { BRIEF_EXCURSION_MINUTES } from '../../../server/domain/config.ts';
import { ExcursionList } from '../../components/ExcursionList.tsx';
import { GapList } from '../../components/GapList.tsx';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { PeriodPicker, usePeriodFromUrl } from '../../components/PeriodPicker.tsx';
import { queries } from '../../lib/queries.ts';
import { usePageTitle } from '../../lib/usePageTitle.ts';

function FridgeReport({ fridge }: { fridge: FridgeSummary }) {
  const { analysis } = fridge;
  const sustained = analysis.excursions.filter((excursion) => !excursion.brief);
  const minutesAbove = sustained.reduce((sum, excursion) => sum + excursion.durationMinutes, 0);
  let summary = `Stayed at or under ${fridge.limitC}°C the whole time.`;
  if (analysis.latest === null) {
    summary = 'No readings for these dates.';
  } else if (sustained.length > 0) {
    summary = `Above ${fridge.limitC}°C ${sustained.length} time${sustained.length === 1 ? '' : 's'}, ${formatDuration(minutesAbove)} in total.`;
  }
  const briefCount = analysis.excursions.length - sustained.length;

  return (
    <article className="break-inside-avoid border-t border-slate-200 py-3">
      <h3 className="font-semibold">
        {fridge.name}{' '}
        <span className="text-sm font-normal text-slate-600">
          · logger {fridge.loggerId ?? '—'} · limit {fridge.limitC}°C
        </span>
      </h3>
      <p className="text-sm">
        {summary}
        {briefCount > 0 &&
          ` ${briefCount === 1 ? '1 door opening' : `${briefCount} door openings`} (${BRIEF_EXCURSION_MINUTES} minutes or less), shown in grey.`}
      </p>
      {analysis.excursions.length > 0 && (
        <div className="mt-2">
          <ExcursionList
            excursions={analysis.excursions}
            label={`Times above ${fridge.limitC}°C`}
            withYear
          />
        </div>
      )}
      {analysis.gaps.length > 0 && (
        <div className="mt-2">
          <GapList gaps={analysis.gaps} withYear />
        </div>
      )}
    </article>
  );
}

/** For the Ministry of Health inspector: when did each fridge go above its limit, and for how long. */
export function ReportPage() {
  usePageTitle('Report');
  const [searchParams, setSearchParams] = useSearchParams();
  const period = usePeriodFromUrl();
  const branch = searchParams.get('branch') ?? '';
  const settings = useQuery(queries.settings());
  const { data, error } = useQuery({
    ...queries.report(period, branch),
    placeholderData: keepPreviousData,
  });

  const branches = [...new Set(settings.data?.fridges.map((fridge) => fridge.branch))];
  const chooseBranch = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set('branch', value);
    } else {
      next.delete('branch');
    }
    setSearchParams(next);
  };

  const byBranch = new Map<string, FridgeSummary[]>();
  data?.fridges.forEach((fridge) =>
    byBranch.set(fridge.branch, [...(byBranch.get(fridge.branch) ?? []), fridge]),
  );

  return (
    <div className="space-y-4">
      <header className="space-y-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Inspector report</h1>
          {data && (
            <PeriodPicker key={`${data.period.from}-${data.period.to}`} period={data.period} />
          )}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className={`${labelClass} min-w-0 flex-1 sm:max-w-56`}>
            Branch
            <select
              value={branch}
              onChange={(event) => chooseBranch(event.target.value)}
              className={`${selectClass} w-full font-medium`}
            >
              <option value="">All branches</option>
              {branches.map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <button onClick={() => window.print()} className={primaryButtonClass}>
            Print or save as PDF
          </button>
        </div>
      </header>

      {error && <ErrorMessage message={error.message} />}
      {!data && !error && <Loading />}
      {data && (
        <div
          className={`${panelClass} print:rounded-none print:border-0 print:p-0 print:shadow-none`}
        >
          <header className="mb-2">
            <h2 className="text-lg font-bold tracking-tight">
              Squanchy Bakery: fridge temperatures
            </h2>
            <p className="text-sm text-slate-600">
              {formatDate(data.period.from, { withYear: true })} to{' '}
              {formatDate(data.period.to, { withYear: true })}
              {branch && ` · ${branch}`}. Each time runs from the first reading above the limit to
              the first reading at or under it again.
            </p>
          </header>
          {[...byBranch].map(([branchName, fridges]) => (
            <section key={branchName} className="mt-4">
              <h2 className="text-xs font-semibold tracking-[0.14em] text-slate-600 uppercase">
                {branchName}
              </h2>
              {fridges.map((fridge) => (
                <FridgeReport key={fridge.id} fridge={fridge} />
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
