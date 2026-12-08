import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'react-router';
import type { FridgeSummary } from '../../../shared/types.ts';
import {
  labelClass,
  panelClass,
  primaryButtonClass,
  selectClass,
} from '../../components/controls.ts';
import { BRIEF_EXCURSION_MINUTES, LIMIT_C } from '../../../server/domain/config.ts';
import { ExcursionList } from '../../components/ExcursionList.tsx';
import { GapList } from '../../components/GapList.tsx';
import { ErrorMessage, Loading, UrlNotes } from '../../components/PageState.tsx';
import { PeriodPicker } from '../../components/PeriodPicker.tsx';
import { useUrlFilters } from '../../components/urlFilters.ts';
import { queries } from '../../lib/queries.ts';
import { usePageTitle } from '../../lib/usePageTitle.ts';
import {
  matching,
  reportFilename,
  reportIntro,
  reportPdf,
  savePdf,
  summaryFor,
  timesFrom,
  type Times,
} from './reportPdf.ts';

function FridgeReport({ fridge, times }: { fridge: FridgeSummary; times: Times }) {
  const shown = matching(fridge.analysis.excursions, times);

  return (
    <article className="break-inside-avoid border-t border-slate-200 py-3">
      <h3 className="font-semibold">
        {fridge.name}{' '}
        <span className="text-sm font-normal text-slate-600">
          · logger {fridge.loggerId ?? '—'}
        </span>
      </h3>
      <p className="text-sm">{summaryFor(fridge, times)}</p>
      {shown.length > 0 && (
        <div className="mt-2">
          <ExcursionList excursions={shown} label={`Times above ${LIMIT_C}°C`} withYear />
        </div>
      )}
      {fridge.analysis.gaps.length > 0 && (
        <div className="mt-2">
          <GapList gaps={fridge.analysis.gaps} withYear />
        </div>
      )}
    </article>
  );
}

/** For the Ministry of Health inspector: when did each fridge go above its limit, and for how long. */
export function ReportPage() {
  usePageTitle('Report');
  const [searchParams, setSearchParams] = useSearchParams();
  const times = timesFrom(searchParams.get('times'));
  const settings = useQuery(queries.settings());
  const branches = settings.data && [
    ...new Set(settings.data.fridges.map((fridge) => fridge.branch)),
  ];
  const { period, branch, notes } = useUrlFilters({
    branches,
    choices: { times: ['over', 'door'] },
  });
  const { data, error } = useQuery({
    ...queries.report(period, branch),
    placeholderData: keepPreviousData,
    // A branch typed into the link is checked against the real ones before the report is made.
    enabled: branch === '' || branches !== undefined,
  });

  const chooseBranch = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set('branch', value);
    } else {
      next.delete('branch');
    }
    setSearchParams(next);
  };
  const chooseTimes = (value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value === 'all') {
      next.delete('times');
    } else {
      next.set('times', value);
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
        <div className="space-y-2">
          <h1 className="text-2xl font-bold tracking-tight">Inspector report</h1>
          {/* Shown even when the report can't load: before the first upload, it's how to pick dates. */}
          <PeriodPicker
            key={`${data?.period.from}-${data?.period.to}`}
            period={data?.period ?? null}
          />
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className={`${labelClass} w-full sm:w-56`}>
            Branch
            <select
              value={branch}
              onChange={(event) => chooseBranch(event.target.value)}
              className={`${selectClass} w-full font-medium`}
            >
              <option value="">All branches</option>
              {(branches ?? []).map((name) => (
                <option key={name} value={name}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className={`${labelClass} w-full sm:w-56`}>
            Times above the limit
            <select
              value={times}
              onChange={(event) => chooseTimes(event.target.value)}
              className={`${selectClass} w-full font-medium`}
            >
              <option value="all">All</option>
              <option value="over">Over {BRIEF_EXCURSION_MINUTES} minutes</option>
              <option value="door">Door openings</option>
            </select>
          </label>
          <button
            type="button"
            onClick={() => {
              if (!data) {
                return;
              }
              savePdf(
                reportPdf({ period: data.period, branch, times, fridges: data.fridges }),
                reportFilename(data.period, branch, times),
              );
            }}
            disabled={!data}
            className={`${primaryButtonClass} w-full sm:w-auto`}
          >
            Download PDF
          </button>
        </div>
        <UrlNotes notes={notes} />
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
            <p className="text-sm text-slate-600">{reportIntro(data.period, branch, times)}</p>
          </header>
          {[...byBranch].map(([branchName, fridges]) => (
            <section key={branchName} className="mt-4">
              <h2 className="text-xs font-semibold tracking-[0.14em] text-slate-600 uppercase">
                {branchName}
              </h2>
              {fridges.map((fridge) => (
                <FridgeReport key={fridge.id} fridge={fridge} times={times} />
              ))}
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
