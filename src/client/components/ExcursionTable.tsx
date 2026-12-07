import type { Excursion } from '../../shared/types.ts';
import { formatDateTime, formatDuration, formatTemp } from '../../shared/format.ts';
import { BRIEF_EXCURSION_MINUTES } from '../../server/domain/config.ts';

/** Why there is no "back under" time. */
function endUnknown(excursion: Excursion): string {
  return excursion.endReason === 'ongoing'
    ? 'Still above at the last reading'
    : 'Data stops: end unknown';
}

/** Says what the spike means, so the table needs no legend. */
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
            <th className="py-2 font-medium">Back under</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {excursions.map((excursion) => (
            <tr
              key={excursion.start}
              className={excursion.brief ? 'text-slate-500' : 'text-slate-900'}
            >
              {/* The tag sits under the date: on a phone the table scrolls, and the first column stays in view. */}
              <td className="py-2 align-top pr-3 whitespace-nowrap">
                {formatDateTime(excursion.start, { withYear })}
                <div className="mt-1">
                  <ExcursionTag brief={excursion.brief} />
                </div>
              </td>
              <td className="py-2 align-top pr-3 whitespace-nowrap font-medium">
                {duration(excursion)}
              </td>
              <td className="py-2 align-top pr-3 whitespace-nowrap tabular-nums">
                {formatTemp(excursion.peakC)}
              </td>
              <td className="py-2 align-top whitespace-nowrap">
                {excursion.end === null ? (
                  <span className="text-xs text-slate-600">{endUnknown(excursion)}</span>
                ) : (
                  formatDateTime(excursion.end, { withYear })
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
