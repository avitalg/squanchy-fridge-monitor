export type DateOrder = 'dmy' | 'mdy';

const pad = (value: number): string => String(value).padStart(2, '0');

const digitGroups = (text: string): string[] => text.match(/\d+/g) ?? [];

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

  const [a, b, c, hourText = '0', minuteText = '0', secondText = '0'] = groups;
  let year: number;
  let month: number;
  let day: number;
  if (a.length === 4) {
    [year, month, day] = [Number(a), Number(b), Number(c)];
  } else {
    [day, month] = order === 'dmy' ? [Number(a), Number(b)] : [Number(b), Number(a)];
    year = c.length === 2 ? 2000 + Number(c) : Number(c);
  }

  let hour = Number(hourText);
  const minute = Number(minuteText);
  const second = Number(secondText);
  const meridiem = text.match(/\b([ap])\.?m\.?\b/i)?.[1]?.toLowerCase();
  if (meridiem !== undefined && hour <= 12) {
    hour = (hour % 12) + (meridiem === 'p' ? 12 : 0);
  }

  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  const isRealDate =
    year >= 1000 &&
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day &&
    hour < 24 &&
    minute < 60 &&
    second < 60;
  if (!isRealDate) {
    return null;
  }

  return `${year}-${pad(month)}-${pad(day)}T${pad(hour)}:${pad(minute)}:${pad(second)}`;
}

/** Day-first (Israel) unless some date in the file has a middle value above 12. */
export function detectDateOrder(texts: string[]): DateOrder {
  const isMonthFirst = texts.some((text) => {
    const [first, second] = digitGroups(text);
    return first !== undefined && first.length !== 4 && Number(second) > 12;
  });
  return isMonthFirst ? 'mdy' : 'dmy';
}
