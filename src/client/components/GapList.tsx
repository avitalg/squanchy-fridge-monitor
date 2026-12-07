import type { Gap } from '../../shared/types.ts';
import { formatDateTime, formatDuration } from '../../shared/format.ts';

export function GapList({ gaps, withYear = false }: { gaps: Gap[]; withYear?: boolean }) {
  return (
    <ul className="space-y-1 text-sm">
      {gaps.map((gap) => (
        <li key={gap.start}>
          No data for <span className="font-medium">{formatDuration(gap.minutes)}</span>: from{' '}
          {formatDateTime(gap.start, { withYear })} to {formatDateTime(gap.end, { withYear })}
        </li>
      ))}
    </ul>
  );
}
