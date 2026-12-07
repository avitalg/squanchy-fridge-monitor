import type { Excursion } from '../../shared/types.ts';
import { formatDateTime, formatDuration, formatTemp } from '../../shared/format.ts';

function note(excursion: Excursion): string {
  if (excursion.endReason === 'ongoing') {
    return 'Still above at the last reading';
  }
  return excursion.endReason === 'no-data' ? 'Data stops: end unknown' : '';
}

function TypeTag({ brief }: { brief: boolean }) {
  return (
    <span
      className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${
        brief ? 'bg-slate-100 text-slate-600' : 'bg-red-100 text-red-800'
      }`}
    >
      {brief ? 'Short' : 'Long'}
    </span>
  );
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
            <th className="py-2 font-medium">Type</th>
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
              <td className="py-2">
                <TypeTag brief={excursion.brief} />
                {note(excursion) && (
                  <span className="ml-2 text-xs text-slate-600">{note(excursion)}</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
