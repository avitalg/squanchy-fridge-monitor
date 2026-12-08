import type { Excursion } from '../../shared/types.ts';
import { formatDateTime, formatDuration, formatTemp } from '../../shared/format.ts';
import { BRIEF_EXCURSION_MINUTES } from '../../server/domain/config.ts';

/** Says what the spike means, so the list needs no legend. */
export function ExcursionTag({ brief }: { brief: boolean }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold whitespace-nowrap ${
        brief ? 'bg-slate-100 text-slate-600' : 'bg-red-100 text-red-800'
      }`}
    >
      {brief ? 'Door opening' : `Over ${BRIEF_EXCURSION_MINUTES} min`}
    </span>
  );
}

/** `Wed 16/09 01:00 → 05:00`, with the end's date only when it is another day. */
function when(excursion: Excursion, withYear: boolean): string {
  const start = formatDateTime(excursion.start, { withYear });
  if (excursion.end === null) {
    return excursion.endReason === 'ongoing'
      ? `${start} → still above`
      : `${start} → data stops, end unknown`;
  }
  const sameDay = excursion.end.slice(0, 10) === excursion.start.slice(0, 10);
  return `${start} → ${sameDay ? excursion.end.slice(11, 16) : formatDateTime(excursion.end, { withYear })}`;
}

function duration(excursion: Excursion): string {
  const text = formatDuration(excursion.durationMinutes);
  if (excursion.endReason === 'ongoing') {
    return `${text} so far`;
  }
  return excursion.endReason === 'no-data' ? `at least ${text}` : text;
}

/**
 * Every time a fridge went above its limit: the inspector's question.
 * Two lines per time, not a table, so it fits a phone and prints cleanly.
 */
export function ExcursionList({
  excursions,
  label,
  withYear = false,
}: {
  excursions: Excursion[];
  label: string;
  withYear?: boolean;
}) {
  return (
    <ul aria-label={label} className="divide-y divide-slate-100 text-sm">
      {excursions.map((excursion) => (
        <li
          key={excursion.start}
          className={`flex flex-wrap items-start justify-between gap-x-3 gap-y-1 py-2.5 break-inside-avoid ${
            excursion.brief ? 'text-slate-600' : 'text-slate-900'
          }`}
        >
          <div className="min-w-0">
            <p className="font-medium tabular-nums">{when(excursion, withYear)}</p>
            <p className="mt-0.5 tabular-nums">
              {duration(excursion)} above · peak {formatTemp(excursion.peakC)}
            </p>
          </div>
          <ExcursionTag brief={excursion.brief} />
        </li>
      ))}
    </ul>
  );
}
