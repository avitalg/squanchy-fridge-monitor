import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router';
import type { FridgeSummary, Status } from '../../../shared/types.ts';
import {
  panelClass,
  selectClass,
  tapTargetClass,
  textLinkClass,
} from '../../components/controls.ts';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { PeriodPicker, usePeriodFromUrl } from '../../components/PeriodPicker.tsx';
import { STATUS_LABEL, STATUS_STYLE } from '../../components/status.ts';
import { queries } from '../../lib/queries.ts';
import { usePageTitle } from '../../lib/usePageTitle.ts';
import { FridgeRow, FridgeTile } from './FridgeTile.tsx';

const STATUSES: Status[] = ['red', 'amber', 'grey', 'green'];

const isStatus = (value: string | null): value is Status =>
  STATUSES.some((status) => status === value);

// Nothing to rank among fridges that are fine or waiting: alphabetical is easiest to scan.
const byName = (a: FridgeSummary, b: FridgeSummary) =>
  `${a.branch} ${a.name}`.localeCompare(`${b.branch} ${b.name}`);

/** A titled list of one-line fridge rows, for the fridges that don't need a card. */
function FridgeRows({
  title,
  fridges,
  linkTo,
  description,
  action,
}: {
  title: string;
  fridges: FridgeSummary[];
  linkTo: (id: number) => string | undefined;
  description?: string;
  action?: React.ReactNode;
}) {
  if (fridges.length === 0) {
    return null;
  }
  return (
    <section aria-label={title} className="space-y-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold tracking-tight">
          {title} <span className="font-normal text-slate-600">· {fridges.length}</span>
        </h2>
        {action}
      </div>
      {description && <p className="-mt-2 text-sm text-slate-600">{description}</p>}
      <div className="divide-y divide-slate-100 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm sm:grid sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-3">
        {fridges.map((fridge) => (
          <FridgeRow key={fridge.id} fridge={fridge} to={linkTo(fridge.id)} />
        ))}
      </div>
    </section>
  );
}

export function OverviewPage() {
  usePageTitle('Fridges');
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
  // No readings but a logger: its file hasn't been uploaded yet. Mid-week that is most fridges,
  // so they get a short list. A fridge with no logger needs Summer to act, so it stays a card.
  const isWaiting = (fridge: FridgeSummary) =>
    fridge.analysis.status === 'grey' && fridge.loggerId !== null;
  const attention = visible
    .filter((fridge) => fridge.analysis.status !== 'green' && !isWaiting(fridge))
    .sort((a, b) => STATUSES.indexOf(a.analysis.status) - STATUSES.indexOf(b.analysis.status));
  const waiting = visible.filter(isWaiting).sort(byName);
  const allGood = visible.filter((fridge) => fridge.analysis.status === 'green').sort(byName);
  // The whole query string goes along (dates, branch, colour), so "All fridges" can bring it back.
  const query = searchParams.toString();
  const linkTo = (id: number) => `/fridges/${id}${query === '' ? '' : `?${query}`}`;

  return (
    <div className="space-y-6">
      <header className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight">Fridges</h1>
          <select
            aria-label="Branch"
            value={branch}
            onChange={(event) => setFilter('branch', event.target.value)}
            className={`${selectClass} min-w-0 max-w-[60%] py-1.5 font-medium`}
          >
            <option value="">All branches</option>
            {data.branches.map((group) => (
              <option key={group.branch} value={group.branch}>
                {group.branch}
              </option>
            ))}
          </select>
        </div>
        {data.period ? (
          <div className={`${panelClass} space-y-2 px-4 py-3`}>
            <PeriodPicker key={`${data.period.from}-${data.period.to}`} period={data.period} />
            {period && (
              <button
                type="button"
                onClick={showLastWeek}
                className={`${tapTargetClass} -ml-2 rounded-lg px-2 text-sm font-medium text-sky-700 hover:bg-sky-50`}
              >
                Back to last 7 days
              </button>
            )}
          </div>
        ) : (
          <p className="text-sm text-slate-600">No readings yet.</p>
        )}
        <div className="grid grid-cols-[repeat(auto-fit,minmax(4.5rem,1fr))] gap-2">
          {STATUSES.filter((item) => countOf(item) > 0 || item === status).map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={item === status}
              onClick={() => setFilter('status', item === status ? '' : item)}
              className={`${tapTargetClass} rounded-2xl bg-white px-3 py-2 text-left shadow-sm transition ${
                item === status
                  ? 'ring-2 ring-slate-900'
                  : 'ring-1 ring-slate-200 hover:bg-slate-50'
              }`}
            >
              <span className="flex items-center gap-1.5 text-xs font-medium text-slate-700">
                <span
                  className={`size-2 shrink-0 rounded-full ${STATUS_STYLE[item].dot}`}
                  aria-hidden
                />
                {STATUS_LABEL[item]}
              </span>{' '}
              <span className="block text-2xl leading-tight font-bold tabular-nums">
                {countOf(item)}
              </span>
            </button>
          ))}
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
          <div className="flex items-baseline gap-2">
            <h2 id="needs-attention" className="font-semibold tracking-tight">
              Needs attention
            </h2>
            <span className="text-sm text-slate-600">· {attention.length}</span>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {attention.map((fridge) => (
              <FridgeTile key={fridge.id} fridge={fridge} to={linkTo(fridge.id)} />
            ))}
          </div>
        </section>
      )}

      <FridgeRows
        title="Waiting for files"
        fridges={waiting}
        linkTo={linkTo}
        description="No readings for these dates"
        action={
          <Link to="/upload" className="text-sm font-medium text-sky-700 hover:underline">
            Upload files
          </Link>
        }
      />
      <FridgeRows title="All good" fridges={allGood} linkTo={linkTo} />
    </div>
  );
}
