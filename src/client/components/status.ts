import type { Status } from '../../shared/types.ts';

export const STATUS_LABEL: Record<Status, string> = {
  red: 'Problem',
  amber: 'Check',
  green: 'OK',
  grey: 'No data',
};

/** Full class names, so Tailwind can find them. */
export const STATUS_STYLE: Record<Status, { card: string; dot: string; badge: string }> = {
  red: {
    card: 'border-l-red-600 bg-red-50',
    dot: 'bg-red-600',
    badge: 'bg-red-100 text-red-800',
  },
  amber: {
    card: 'border-l-amber-500 bg-amber-50',
    dot: 'bg-amber-500',
    badge: 'bg-amber-100 text-amber-900',
  },
  green: {
    card: 'border-l-emerald-600 bg-white',
    dot: 'bg-emerald-600',
    badge: 'bg-emerald-100 text-emerald-800',
  },
  grey: {
    card: 'border-l-slate-400 bg-slate-100',
    dot: 'bg-slate-400',
    badge: 'bg-slate-200 text-slate-700',
  },
};
