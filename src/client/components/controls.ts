/** Shared look for fields, menus and buttons. One place, so the screens stay consistent. */

/**
 * A thumb needs about 40px. Fields are 16px on a phone because an iPhone zooms into anything
 * smaller when it is tapped; on a laptop they go back to 14px.
 */
export const tapTargetClass = 'min-h-10 md:min-h-0';

export const fieldClass =
  'rounded-xl border border-slate-300 bg-white px-3 py-2 text-base text-slate-900 shadow-sm outline-none transition placeholder:text-slate-400 focus:border-slate-900 focus:ring-2 focus:ring-slate-900/10 md:text-sm';

export const selectClass = `${fieldClass} field-select pr-9`;

export const primaryButtonClass =
  'min-h-10 rounded-xl bg-slate-900 px-3.5 py-2 text-sm font-semibold text-white shadow-sm transition hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 md:min-h-0';

export const secondaryButtonClass =
  'min-h-10 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-800 shadow-sm transition hover:bg-slate-50 md:min-h-0';

export const textLinkClass =
  'font-medium text-slate-900 underline decoration-slate-300 underline-offset-4 hover:decoration-slate-900';

export const panelClass = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm';

export const labelClass = 'flex flex-col gap-1 text-xs font-medium text-slate-600';
