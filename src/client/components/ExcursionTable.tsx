import type { Excursion } from '../../shared/types.ts';
import { formatDateTime, formatDuration, formatTemp } from '../../shared/format.ts';

function note(excursion: Excursion): string {
  if (excursion.endReason === 'ongoing') {
    return 'Still above at the last reading';
  }
  if (excursion.endReason === 'no-data') {
    return 'Data stops: end unknown';
  }
  return excursion.brief ? 'Short: door opened?' : '';
}

function duration(excursion: Excursion): string {
  const text = formatDuration(excursion.durationMinutes);
  if (excursion.endReason === 'ongoing') {
    return `${text} so far`;
  }
  return excursion.endReason === 'no-data' ? `at least ${text}` : text;
}

/** Every time a fridge went above its limit: the inspector's question. */
export function ExcursionTable({
  excursions,
  withYear = false,
}: {
  excursions: Excursion[];
  withYear?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        <thead className="text-xs tracking-wide text-slate-500 uppercase">
          <tr>
            <th className="py-2 pr-3 font-medium">Went above</th>
            <th className="py-2 pr-3 font-medium">For</th>
            <th className="py-2 pr-3 font-medium">Peak</th>
            <th className="py-2 pr-3 font-medium">Back under</th>
            <th className="py-2 font-medium">Note</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {excursions.map((excursion) => (
            <tr
              key={excursion.start}
              className={excursion.brief ? 'text-slate-500' : 'text-slate-900'}
            >
              <td className="py-2 pr-3 whitespace-nowrap">
                {formatDateTime(excursion.start, { withYear })}
              </td>
              <td className="py-2 pr-3 whitespace-nowrap font-medium">{duration(excursion)}</td>
              <td className="py-2 pr-3 whitespace-nowrap tabular-nums">
                {formatTemp(excursion.peakC)}
              </td>
              <td className="py-2 pr-3 whitespace-nowrap">
                {excursion.end === null ? '—' : formatDateTime(excursion.end, { withYear })}
              </td>
              <td className="py-2 text-xs">{note(excursion)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
