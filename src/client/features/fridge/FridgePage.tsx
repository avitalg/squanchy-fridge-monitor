import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import {
  describeProblem,
  describeTrend,
  formatDateTime,
  formatTemp,
} from '../../../shared/format.ts';
import { BRIEF_EXCURSION_MINUTES, GAP_MINUTES, LIMIT_C } from '../../../server/domain/config.ts';
import { panelClass, tapTargetClass } from '../../components/controls.ts';
import { ExcursionList, ExcursionTag } from '../../components/ExcursionList.tsx';
import { GapList } from '../../components/GapList.tsx';
import { InfoButton } from '../../components/InfoButton.tsx';
import { ErrorMessage, Loading, UrlNotes } from '../../components/PageState.tsx';
import { PeriodPicker } from '../../components/PeriodPicker.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { useUrlFilters } from '../../components/urlFilters.ts';
import { queries } from '../../lib/queries.ts';
import { usePageTitle } from '../../lib/usePageTitle.ts';
import { MoveLoggerForm } from './MoveLoggerForm.tsx';
import { TempChart } from './TempChart.tsx';

function Section({
  title,
  info,
  action,
  children,
}: {
  title: string;
  /** The rules behind this section, one tap away instead of on every fridge. */
  info?: React.ReactNode;
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={panelClass}>
      <div className="mb-3 flex items-center gap-1">
        <h2 className="font-semibold tracking-tight">{title}</h2>
        {info && (
          <InfoButton label={`About ${title[0].toLowerCase()}${title.slice(1)}`}>{info}</InfoButton>
        )}
        {action && <span className="ml-auto">{action}</span>}
      </div>
      {children}
    </section>
  );
}

/** One quiet line for a section with nothing to report. */
function AllClear({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex items-center gap-2 text-sm text-slate-600">
      <span aria-hidden className="font-semibold text-green-600">
        ✓
      </span>
      <span>{children}</span>
    </p>
  );
}

/** Term and meaning, for the ⓘ explanations. */
function Rules({ rules }: { rules: [term: React.ReactNode, meaning: string][] }) {
  return (
    <dl className="space-y-2">
      {rules.map(([term, meaning], index) => (
        <div key={index}>
          <dt className="font-medium text-slate-900">{term}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

export function FridgePage() {
  const id = Number(useParams().id);
  // Only the dates are used here; the overview's branch and colour ride along for the way back.
  const { period, notes } = useUrlFilters();
  const [searchParams] = useSearchParams();
  const [isMovingLogger, setIsMovingLogger] = useState(false);
  const { data, error } = useQuery({
    ...queries.fridge(id, period),
    // A new period of this fridge keeps the chart up while it loads. Another fridge does not.
    placeholderData: (previous) => (previous?.fridge.id === id ? previous : undefined),
  });
  usePageTitle(data ? data.fridge.name : 'Fridge');
  if (error) {
    return <ErrorMessage message={error.message} />;
  }
  if (!data) {
    return <Loading />;
  }

  const { fridge, analysis, readings } = data;
  const trend = describeTrend(analysis.trendCPerDay);
  return (
    <div className="space-y-4">
      {/* The overview's dates and filters came in the URL: hand them back. */}
      <Link
        to={searchParams.size === 0 ? '/' : `/?${searchParams}`}
        className={`${tapTargetClass} -ml-1 inline-flex items-center rounded-lg px-1 text-sm font-medium text-slate-700 hover:text-slate-900 md:min-h-0`}
      >
        ← All fridges
      </Link>
      <header className={panelClass}>
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-semibold tracking-[0.14em] text-slate-600 uppercase">
              {fridge.branch}
            </p>
            <h1 className="mt-1 text-2xl font-bold tracking-tight">{fridge.name}</h1>
          </div>
          <div className="shrink-0 text-right">
            <p className="text-3xl leading-none font-semibold tracking-tight tabular-nums">
              {formatTemp(analysis.latest?.tempC ?? null)}
            </p>
            {analysis.latest && (
              <p className="mt-1.5 text-xs text-slate-600">{formatDateTime(analysis.latest.ts)}</p>
            )}
          </div>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">
          <StatusBadge status={analysis.status} />
          {describeProblem(analysis, LIMIT_C)}
        </p>
      </header>

      <UrlNotes notes={notes} />
      <PeriodPicker key={`${data.period?.from}-${data.period?.to}`} period={data.period} />

      <Section title="Temperature">
        {readings.length === 0 ? (
          <p className="text-sm text-slate-600">No readings for these dates.</p>
        ) : (
          <>
            <TempChart readings={readings} analysis={analysis} />
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                <span className="mr-1 inline-block h-0.5 w-4 bg-red-600 align-middle" />
                Limit {LIMIT_C}°C
              </span>
              <span>
                <span className="mr-1 inline-block size-3 bg-red-600/20 align-middle" />
                Above the limit
              </span>
              <span>
                <span className="mr-1 inline-block size-3 bg-amber-500/20 align-middle" />
                Door opening
              </span>
              <span>
                <span className="mr-1 inline-block size-3 bg-slate-400/30 align-middle" />
                No data
              </span>
              {analysis.errorReadings > 0 && (
                <span>
                  <span className="mr-1 inline-block size-2 rounded-full bg-amber-700 align-middle" />
                  Error (ERR)
                </span>
              )}
            </p>
            {trend !== null && <p className="mt-3 text-sm text-slate-700">{trend}.</p>}
          </>
        )}
      </Section>

      <Section
        title={`Times above ${LIMIT_C}°C`}
        info={
          <Rules
            rules={[
              [
                <ExcursionTag brief={false} />,
                `Above ${LIMIT_C}°C for more than ${BRIEF_EXCURSION_MINUTES} minutes. Turns the fridge red.`,
              ],
              [
                <ExcursionTag brief />,
                `${BRIEF_EXCURSION_MINUTES} minutes or less, then back under. Listed, but not a problem.`,
              ],
            ]}
          />
        }
      >
        {analysis.excursions.length === 0 ? (
          <AllClear>Never above {LIMIT_C}°C in these dates</AllClear>
        ) : (
          <ExcursionList excursions={analysis.excursions} label={`Times above ${LIMIT_C}°C`} />
        )}
      </Section>

      <Section
        title="Missing readings"
        info={
          <>
            <Rules
              rules={[
                ['Gap', `No data for more than ${GAP_MINUTES} minutes.`],
                ['Error', 'The logger wrote ERR instead of a temperature.'],
              ]}
            />
            <p className="mt-2">Either one turns the fridge amber.</p>
          </>
        }
      >
        {analysis.gaps.length === 0 && analysis.errorReadings === 0 ? (
          <AllClear>Nothing missing in these dates</AllClear>
        ) : (
          <>
            <GapList gaps={analysis.gaps} />
            {analysis.errorReadings > 0 && (
              <p className="mt-1 text-sm">
                The logger wrote an error instead of a temperature{' '}
                {analysis.errorReadings === 1 ? 'once' : `${analysis.errorReadings} times`}.
              </p>
            )}
          </>
        )}
      </Section>

      <Section
        title="Logger"
        action={
          !isMovingLogger && (
            <button
              type="button"
              onClick={() => setIsMovingLogger(true)}
              aria-label="Change logger"
              className="rounded-lg px-2 py-0.5 text-sm font-medium text-sky-700 hover:bg-sky-50"
            >
              Change
            </button>
          )
        }
      >
        {isMovingLogger && (
          <div className="mb-4 rounded-xl bg-slate-50 p-3">
            <MoveLoggerForm fridgeId={fridge.id} onDone={() => setIsMovingLogger(false)} />
          </div>
        )}
        {data.loggerHistory.length === 0 ? (
          <p className="text-sm text-slate-600">No logger yet</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {data.loggerHistory.map((entry) => (
              <li
                key={`${entry.loggerId}-${entry.start}`}
                className={entry.end ? 'text-slate-600' : ''}
              >
                <span className="font-medium">{entry.loggerId}</span>{' '}
                <span>
                  {entry.end
                    ? `${formatDateTime(entry.start, { withYear: true })} to ${formatDateTime(entry.end, { withYear: true })}`
                    : `since ${formatDateTime(entry.start, { withYear: true })}`}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
