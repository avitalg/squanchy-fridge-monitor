import { Link } from 'react-router';
import type { Status } from '../../../shared/types.ts';
import { formatDate } from '../../../shared/format.ts';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { api } from '../../lib/api.ts';
import { useApi } from '../../lib/useApi.ts';
import { FridgeTile } from './FridgeTile.tsx';

const STATUSES: Status[] = ['red', 'amber', 'grey', 'green'];

export function OverviewPage() {
  const { data, error } = useApi('overview', api.overview);
  if (error) {
    return <ErrorMessage message={error} />;
  }
  if (!data) {
    return <Loading />;
  }

  const fridges = data.branches.flatMap((branch) => branch.fridges);
  const countOf = (status: Status) =>
    fridges.filter((fridge) => fridge.analysis.status === status).length;

  return (
    <div className="space-y-6">
      <header className="space-y-2">
        <h1 className="text-2xl font-bold">All fridges</h1>
        <p className="text-sm text-slate-600">
          {data.period
            ? `Last 7 days of data: ${formatDate(data.period.from)} – ${formatDate(data.period.to)}`
            : 'No readings yet.'}
        </p>
        <div className="flex flex-wrap gap-2">
          {STATUSES.filter((status) => countOf(status) > 0).map((status) => (
            <span key={status} className="flex items-center gap-1 text-sm">
              <StatusBadge status={status} />
              <span className="tabular-nums">{countOf(status)}</span>
            </span>
          ))}
        </div>
      </header>

      {data.period === null && (
        <p className="rounded-lg border border-slate-200 bg-white p-4">
          Start by{' '}
          <Link to="/upload" className="font-medium text-blue-700 underline">
            uploading this week&apos;s logger files
          </Link>
          .
        </p>
      )}

      {data.branches.map((branch) => (
        <section key={branch.branch} aria-labelledby={`branch-${branch.branch}`}>
          <h2
            id={`branch-${branch.branch}`}
            className="mb-2 text-sm font-semibold uppercase tracking-wide text-slate-500"
          >
            {branch.branch}
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {branch.fridges.map((fridge) => (
              <FridgeTile key={fridge.id} fridge={fridge} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
