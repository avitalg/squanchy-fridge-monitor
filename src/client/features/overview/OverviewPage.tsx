import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import type { Status } from '../../../shared/types.ts';
import { panelClass, selectClass, textLinkClass } from '../../components/controls.ts';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { PeriodPicker, usePeriodFromUrl } from '../../components/PeriodPicker.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { queries } from '../../lib/queries.ts';
import { FridgeRow, FridgeTile } from './FridgeTile.tsx';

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
    .flatMap((group) => group.fridges)
    .filter((fridge) => status === null || fridge.analysis.status === status);
  // The server already puts the worst branch first; this keeps that order within each colour.
  const attention = visible
    .filter((fridge) => fridge.analysis.status !== 'green')
    .sort((a, b) => STATUSES.indexOf(a.analysis.status) - STATUSES.indexOf(b.analysis.status));
  // Nothing to rank among fridges that are fine: alphabetical is easiest to scan.
  const allGood = visible
    .filter((fridge) => fridge.analysis.status === 'green')
    .sort((a, b) => `${a.branch} ${a.name}`.localeCompare(`${b.branch} ${b.name}`));
  const linkTo = (id: number) =>
    period ? `/fridges/${id}?from=${period.from}&to=${period.to}` : undefined;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Fridges</h1>
          {data.period ? (
            <div className="flex flex-wrap items-center gap-x-2">
              <PeriodPicker key={`${data.period.from}-${data.period.to}`} period={data.period} />
              {period && (
                <button
                  type="button"
                  onClick={showLastWeek}
                  className="rounded-lg px-1.5 py-0.5 text-sm font-medium text-sky-700 hover:bg-sky-50"
                >
                  Back to last 7 days
                </button>
              )}
            </div>
          ) : (
            <p className="mt-1 text-sm text-slate-600">No readings yet.</p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {STATUSES.filter((item) => countOf(item) > 0 || item === status).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === status}
              onClick={() => setFilter('status', item === status ? '' : item)}
              className={`flex items-center gap-1 rounded-full py-0.5 pr-2 pl-0.5 text-sm transition ${
                item === status
                  ? 'bg-white ring-2 ring-slate-900'
                  : 'bg-white/60 ring-1 ring-slate-200 hover:bg-white'
              }`}
            >
              <StatusBadge status={item} />
              <span className="font-semibold tabular-nums text-slate-800">{countOf(item)}</span>
            </button>
          ))}
          <select
            aria-label="Branch"
            value={branch}
            onChange={(event) => setFilter('branch', event.target.value)}
            className={`${selectClass} ml-auto py-1.5 pr-9 font-medium`}
          >
            <option value="">All branches</option>
            {data.branches.map((group) => (
              <option key={group.branch} value={group.branch}>
                {group.branch}
              </option>
            ))}
          </select>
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

      {attention.length > 0 && (
        <section aria-labelledby="needs-attention" className="space-y-3">
          <h2 id="needs-attention" className="font-semibold tracking-tight">
            Needs attention
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {attention.map((fridge) => (
              <FridgeTile key={fridge.id} fridge={fridge} to={linkTo(fridge.id)} />
            ))}
          </div>
        </section>
      )}

      {allGood.length > 0 && (
        <section aria-label="All good" className="space-y-3">
          <h2 className="font-semibold tracking-tight">
            All good <span className="font-normal text-slate-500">· {allGood.length}</span>
          </h2>
          <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:grid sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
            {allGood.map((fridge) => (
              <FridgeRow key={fridge.id} fridge={fridge} to={linkTo(fridge.id)} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
