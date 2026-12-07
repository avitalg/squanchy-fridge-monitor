export type DateOrder = 'dmy' | 'mdy';

const pad = (value: number): string => String(value).padStart(2, '0');

const digitGroups = (text: string): string[] => text.match(/\d+/g) ?? [];

interface DateParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  second: number;
}

function calendarParts(
  groups: string[],
  order: DateOrder,
): Pick<DateParts, 'year' | 'month' | 'day'> {
  const [a, b, c] = groups;
  if (a.length === 4) {
    return { year: Number(a), month: Number(b), day: Number(c) };
  }
  const [day, month] = order === 'dmy' ? [Number(a), Number(b)] : [Number(b), Number(a)];
  const year = c.length === 2 ? 2000 + Number(c) : Number(c);
  return { year, month, day };
}

function clockParts(text: string, groups: string[]): Pick<DateParts, 'hour' | 'minute' | 'second'> {
  let hour = Number(groups[3] ?? 0);
  const meridiem = text.match(/\b([ap])\.?m\.?\b/i)?.[1]?.toLowerCase();
  if (meridiem !== undefined && hour <= 12) {
    hour = (hour % 12) + (meridiem === 'p' ? 12 : 0);
  }
  return { hour, minute: Number(groups[4] ?? 0), second: Number(groups[5] ?? 0) };
}

function isRealDate(parts: DateParts): boolean {
  const { year, month, day, hour, minute, second } = parts;
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  return (
    year >= 1000 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    hour < 24 &&
    minute < 60 &&
    second < 60
  );
}

function formatTimestamp(parts: DateParts): string {
  const { year, month, day, hour, minute, second } = parts;
  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}`;
}

/**
 * Turns any date-time text into `YYYY-MM-DDTHH:mm:ss` (local time), or `null`.
 * One rule for every format: take the digit groups; a 4-digit first group means
 * year-month-day, otherwise day-month-year (or month-day-year when `order` is 'mdy').
 */
export function parseTimestamp(text: string, order: DateOrder = 'dmy'): string | null {
  const groups = digitGroups(text);
  if (groups.length < 3) {
    return null;
  }
  const parts = { ...calendarParts(groups, order), ...clockParts(text, groups) };
  return isRealDate(parts) ? formatTimestamp(parts) : null;
}

/** Day-first (Israel) unless some date in the file has a middle value above 12. */
export function detectDateOrder(texts: string[]): DateOrder {
  const isMonthFirst = texts.some((text) => {
    const [first, second] = digitGroups(text);
    return first !== undefined && first.length !== 4 && Number(second) > 12;
  });
  return isMonthFirst ? 'mdy' : 'dmy';
}
