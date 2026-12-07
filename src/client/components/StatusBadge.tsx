import type { Status } from '../../shared/types.ts';
import { STATUS_LABEL, STATUS_STYLE } from './status.ts';

export function StatusBadge({ status }: { status: Status }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status].badge}`}
    >
      <span className={`size-2 rounded-full ${STATUS_STYLE[status].dot}`} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}
