import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import {
  describeProblem,
  describeTrend,
  formatDateTime,
  formatTemp,
} from '../../../shared/format.ts';
import { BRIEF_EXCURSION_MINUTES, GAP_MINUTES } from '../../../server/domain/config.ts';
import { panelClass, textLinkClass } from '../../components/controls.ts';
import { ExcursionTable } from '../../components/ExcursionTable.tsx';
import { GapList } from '../../components/GapList.tsx';
import { ErrorMessage, Loading } from '../../components/PageState.tsx';
import { PeriodPicker, usePeriodFromUrl } from '../../components/PeriodPicker.tsx';
import { StatusBadge } from '../../components/StatusBadge.tsx';
import { queries } from '../../lib/queries.ts';
import { TempChart } from './TempChart.tsx';

function Section({
  title,
  explanation,
  children,
}: {
  title: string;
  /** What the section means, for someone who wasn't there when the rules were set. */
  explanation?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className={panelClass}>
      <h2 className="font-semibold tracking-tight">{title}</h2>
      {explanation && <div className="mt-1 text-sm text-slate-600">{explanation}</div>}
      <div className="mt-3">{children}</div>
    </section>
  );
}

export function FridgePage() {
  const id = Number(useParams().id);
  const period = usePeriodFromUrl();
  const { data, error } = useQuery({
    ...queries.fridge(id, period),
    // A new period of this fridge keeps the chart up while it loads. Another fridge does not.
    placeholderData: (previous) => (previous?.fridge.id === id ? previous : undefined),
  });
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
      <Link to="/" className={`text-sm ${textLinkClass}`}>
        ← All fridges
      </Link>
      <header className={`${panelClass} flex flex-wrap items-start justify-between gap-4`}>
        <div>
          <p className="text-xs font-semibold tracking-[0.14em] text-slate-500 uppercase">
            {fridge.branch}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight">{fridge.name}</h1>
          <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">
            <StatusBadge status={analysis.status} />
            {describeProblem(analysis, fridge.limitC)}
          </p>
        </div>
        <div className="rounded-2xl bg-slate-50 px-4 py-3 text-right">
          <p className="text-3xl font-semibold tracking-tight tabular-nums">
            {formatTemp(analysis.latest?.tempC ?? null)}
          </p>
          {analysis.latest && (
            <p className="mt-1 text-xs text-slate-500">{formatDateTime(analysis.latest.ts)}</p>
          )}
        </div>
      </header>

      <PeriodPicker key={`${data.period?.from}-${data.period?.to}`} period={data.period} />

      <Section title="Temperature">
        {readings.length === 0 ? (
          <p className="text-sm text-slate-500">No readings for these dates.</p>
        ) : (
          <>
            <TempChart readings={readings} analysis={analysis} limitC={fridge.limitC} />
            <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              <span>
                <span className="mr-1 inline-block h-0.5 w-4 bg-red-600 align-middle" />
                Limit {fridge.limitC}°C
              </span>
              <span>
                <span className="mr-1 inline-block size-3 bg-red-600/20 align-middle" />
                Above the limit
              </span>
              <span>
                <span className="mr-1 inline-block size-3 bg-amber-500/20 align-middle" />
                Short spike
              </span>
              <span>
                <span className="mr-1 inline-block size-3 bg-slate-400/30 align-middle" />
                No data
              </span>
            </p>
            {trend !== null && <p className="mt-3 text-sm text-slate-700">{trend}.</p>}
          </>
        )}
      </Section>

      <Section
        title={`Times above ${fridge.limitC}°C`}
        explanation={
          <ul className="space-y-0.5">
            <li>
              <span className="font-medium text-red-800">Long:</span> over {BRIEF_EXCURSION_MINUTES}{' '}
              minutes. Turns the fridge red.
            </li>
            <li>
              <span className="font-medium text-slate-700">Short:</span> {BRIEF_EXCURSION_MINUTES}{' '}
              minutes or less, like a door opening. Listed, but not a problem.
            </li>
          </ul>
        }
      >
        {analysis.excursions.length === 0 ? (
          <p className="text-sm text-slate-500">Never above {fridge.limitC}°C in these dates.</p>
        ) : (
          <ExcursionTable excursions={analysis.excursions} />
        )}
      </Section>

      <Section
        title="Missing readings"
        explanation={`A gap is more than ${GAP_MINUTES} minutes without a reading. An error is a reading the logger wrote as ERR. Either one turns the fridge amber.`}
      >
        {analysis.gaps.length === 0 && analysis.errorReadings === 0 ? (
          <p className="text-sm text-slate-500">
            Nothing missing: a reading at least every {GAP_MINUTES} minutes, and no errors.
          </p>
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
        title="Loggers in this fridge"
        explanation="Which logger measured this fridge, and when. Readings follow the logger."
      >
        {data.loggerHistory.length === 0 ? (
          <p className="text-sm text-slate-500">No logger has been in this fridge.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {data.loggerHistory.map((entry) => (
              <li key={`${entry.loggerId}-${entry.start}`}>
                <span className="font-medium">{entry.loggerId}</span>: from{' '}
                {formatDateTime(entry.start, { withYear: true })}
                {entry.end
                  ? ` to ${formatDateTime(entry.end, { withYear: true })}`
                  : ', still here'}
              </li>
            ))}
          </ul>
        )}
        <Link to="/settings" className={`mt-3 inline-block text-sm ${textLinkClass}`}>
          Change in Settings
        </Link>
      </Section>
    </div>
  );
}
