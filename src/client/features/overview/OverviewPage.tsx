import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import type { Status } from '../../../shared/types.ts';
import { formatDate } from '../../../shared/format.ts';
import {
  labelClass,
  panelClass,
  secondaryButtonClass,
  selectClass,
  textLinkClass,
} from '../../components/controls.ts';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { PeriodPicker, usePeriodFromUrl } from '../../components/PeriodPicker.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { queries } from '../../lib/queries.ts';
import { FridgeTile } from './FridgeTile.tsx';

const STATUSES: Status[] = ['red', 'amber', 'grey', 'green'];

const isStatus = (value: string | null): value is Status =>
  STATUSES.some((status) => status === value);

export function OverviewPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const period = usePeriodFromUrl();
  const { data, error } = useQuery({
    ...queries.overview(period),
    placeholderData: keepPreviousData,
  });
  const statusParam = searchParams.get('status');
  const status = isStatus(statusParam) ? statusParam : null;

  const setFilter = (key: 'status' | 'branch', value: string) => {
    const next = new URLSearchParams(searchParams);
    if (value) {
      next.set(key, value);
    } else {
      next.delete(key);
    }
    setSearchParams(next);
  };

  const showLastWeek = () => {
    const next = new URLSearchParams(searchParams);
    next.delete('from');
    next.delete('to');
    setSearchParams(next);
  };

  if (error) {
    return <ErrorMessage message={error.message} />;
  }
  if (!data) {
    return <Loading />;
  }

  const branchParam = searchParams.get('branch') ?? '';
  const branch = data.branches.some((group) => group.branch === branchParam) ? branchParam : '';
  const inBranch =
    branch === ''
      ? data.branches.flatMap((group) => group.fridges)
      : (data.branches.find((group) => group.branch === branch)?.fridges ?? []);
  const countOf = (item: Status) =>
    inBranch.filter((fridge) => fridge.analysis.status === item).length;
  const visible = data.branches
    .filter((group) => branch === '' || group.branch === branch)
    .map((group) => ({
      ...group,
      fridges: group.fridges.filter(
        (fridge) => status === null || fridge.analysis.status === status,
      ),
    }))
    .filter((group) => group.fridges.length > 0);

  return (
    <div className="space-y-6">
      <header className="space-y-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">All fridges</h1>
          <p className="mt-1 text-sm text-slate-600">
            {data.period
              ? `${period ? '' : 'Last 7 days of data: '}${formatDate(data.period.from)} – ${formatDate(data.period.to)}`
              : 'No readings yet.'}
          </p>
        </div>
        <div className={`${panelClass} space-y-4`}>
          <div className="flex flex-wrap items-end gap-3">
            <PeriodPicker key={`${data.period?.from}-${data.period?.to}`} period={data.period} />
            {period && (
              <button type="button" onClick={showLastWeek} className={secondaryButtonClass}>
                Last 7 days
              </button>
            )}
          </div>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-wrap gap-2">
              {STATUSES.filter((item) => countOf(item) > 0 || item === status).map((item) => (
                <button
                  key={item}
                  type="button"
                  aria-pressed={item === status}
                  onClick={() => setFilter('status', item === status ? '' : item)}
                  className={`flex items-center gap-1.5 rounded-full py-1 pr-1 pl-1 text-sm transition ${
                    item === status
                      ? 'bg-slate-900/5 ring-2 ring-slate-900 ring-offset-2 ring-offset-white'
                      : 'hover:bg-slate-100'
                  }`}
                >
                  <StatusBadge status={item} />
                  <span className="min-w-5 pr-1.5 text-center font-semibold tabular-nums text-slate-800">
                    {countOf(item)}
                  </span>
                </button>
              ))}
            </div>
            <label className={`${labelClass} sm:w-56`}>
              Branch
              <select
                value={branch}
                onChange={(event) => setFilter('branch', event.target.value)}
                className={`${selectClass} w-full font-medium`}
              >
                <option value="">All branches</option>
                {data.branches.map((group) => (
                  <option key={group.branch} value={group.branch}>
                    {group.branch}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </header>

      {data.period === null && (
        <p className={panelClass}>
          Start by{' '}
          <Link to="/upload" className={textLinkClass}>
            uploading this week&apos;s logger files
          </Link>
          .
        </p>
      )}

      {visible.length === 0 && (status !== null || branch !== '') && (
        <p className={`${panelClass} text-sm text-slate-600`}>No fridges match these filters.</p>
      )}

      {visible.map((group) => (
        <section key={group.branch} aria-labelledby={`branch-${group.branch}`}>
          <h2
            id={`branch-${group.branch}`}
            className="mb-3 text-xs font-semibold tracking-[0.14em] text-slate-500 uppercase"
          >
            {group.branch}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {group.fridges.map((fridge) => (
              <FridgeTile
                key={fridge.id}
                fridge={fridge}
                to={
                  period ? `/fridges/${fridge.id}?from=${period.from}&to=${period.to}` : undefined
                }
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
