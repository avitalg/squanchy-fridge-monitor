import type { Analysis } from './types.ts';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** `2026-09-14T06:15:00` → `Mon 14/09 06:15` (Israeli day/month order). */
export function formatDateTime(ts: string, { withYear = false } = {}): string {
  return `${formatDate(ts, { withYear })} ${ts.slice(11, 16)}`;
}

/** `2026-09-14…` → `Mon 14/09`. */
export function formatDate(ts: string, { withYear = false } = {}): string {
  const [year, month, day] = ts.slice(0, 10).split('-');
  const dayName = DAY_NAMES[new Date(`${ts.slice(0, 10)}T00:00:00Z`).getUTCDay()];
  return `${dayName} ${day}/${month}${withYear ? `/${year}` : ''}`;
}

export function formatDuration(totalMinutes: number): string {
  const days = Math.floor(totalMinutes / 1440);
  const hours = Math.floor((totalMinutes % 1440) / 60);
  const minutes = Math.round(totalMinutes % 60);
  const parts =
    days > 0
      ? [
          [days, 'd'],
          [hours, 'h'],
        ]
      : [
          [hours, 'h'],
          [minutes, 'm'],
        ];
  const text = parts
    .filter(([value]) => value !== 0)
    .map(([value, unit]) => `${value} ${unit}`)
    .join(' ');
  return text === '' ? '0 m' : text;
}

export function formatTemp(tempC: number | null): string {
  return tempC === null ? '—' : `${tempC.toFixed(1)}°C`;
}

/** The main problem of one fridge, in one line Summer can read on her phone. */
export function describeProblem(analysis: Analysis, limitC: number): string {
  const sustained = analysis.excursions.filter((excursion) => !excursion.brief);
  const ongoing = sustained.find((excursion) => excursion.endReason === 'ongoing');
  if (ongoing !== undefined) {
    return `Above ${limitC}°C since ${formatDateTime(ongoing.start)} (peak ${formatTemp(ongoing.peakC)})`;
  }
  if (sustained.length > 0) {
    const longest = sustained.reduce((a, b) => (b.durationMinutes > a.durationMinutes ? b : a));
    const length =
      longest.endReason === 'no-data'
        ? 'until the data stops'
        : formatDuration(longest.durationMinutes);
    return `Above ${limitC}°C for ${length} on ${formatDate(longest.start)} (peak ${formatTemp(longest.peakC)})`;
  }
  if (analysis.latest === null) {
    return 'No data';
  }
  if (analysis.status === 'amber') {
    if (analysis.trendCPerDay !== null && analysis.trendCPerDay > 0) {
      return `Warming ${analysis.trendCPerDay}°C a day`;
    }
    const longestGap = analysis.gaps.reduce<(typeof analysis.gaps)[number] | null>(
      (a, b) => (a === null || b.minutes > a.minutes ? b : a),
      null,
    );
    if (longestGap !== null) {
      return `No data for ${formatDuration(longestGap.minutes)} from ${formatDateTime(longestGap.start)}`;
    }
    return `${analysis.errorReadings} error readings`;
  }
  return 'All good';
}
